import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from fetch_mur import parse_list, due_for_detail, compatible, reuse_detail
from datetime import datetime, timezone, timedelta
from mur_source import BASE, IncompletePage, MurSession
from role_check import check_role, FULL, ASSOCIATE, UNRANKED


class RoleTests(unittest.TestCase):
    def checked(self, source, title, description, verified=True):
        row = dict(role=source, title=title, description=description, detailVerified=verified)
        check_role(row)
        self.assertEqual(row['roleSource'], source)
        original = row.copy()
        check_role(row)
        self.assertEqual(row, original)
        return row

    def test_padova_and_inverse(self):
        for source, expected, title, description in (
            (FULL, ASSOCIATE, '3 posto di professore di II fascia (art. 18 c. 4) 2026PA186.4',
             'Procedure selettive per la chiamata di n 3 Professori di seconda fascia'),
            (ASSOCIATE, FULL, 'Professore universitario di ruolo di I^ fascia',
             'Selezione per professore ordinario'),
            (ASSOCIATE, FULL, 'Professoressa/professore ordinaria/o', 'Full professor'),
        ):
            row = self.checked(source, title, description)
            self.assertEqual((row['roleCheck'], row['role']), ('corrected', expected))
            self.assertNotIn('roleOptions', row)

    def test_do_not_guess(self):
        for t, d, verified in [
            ('Professore di seconda fascia', '', True),
            ('Professore associato', 'Professore di prima fascia', True),
            ('Professore di I e II fascia', '', True),
            ('Professore associato', 'Professore di II fascia', False),
        ]:
            row = self.checked(FULL, t, d, verified)
            self.assertEqual((row['roleCheck'], row['role']), ('review', UNRANKED))
            self.assertCountEqual(row['roleOptions'], [FULL, ASSOCIATE])
        self.assertEqual(self.checked(UNRANKED, '', '')['roleCheck'], 'review')
        self.assertEqual(self.checked(FULL, 'elettronica', 'https://example.it/professore-associato')['roleCheck'], 'source')

    def test_requirements_are_not_offers(self):
        description = 'Professore di I fascia, riservata ai Professori Universitari di II fascia'
        self.assertEqual(self.checked(FULL, 'Informatica', description)['roleCheck'], 'consistent')
        description = 'RTT riservate RTD A PNRR'
        self.assertEqual(self.checked('RTT', description, 'Tenure Track per ex ricercatori RTDA')['roleCheck'], 'consistent')
        self.assertEqual(self.checked(FULL, 'Chiamata', 'Idoneità di seconda fascia')['roleCheck'], 'source')

    def test_non_professor_roles(self):
        for label, text in [('RTD-A', 'RTD-A'), ('RTD-B', 'RTD-B'), ('RTT', 'tenure track'),
                            ('Ricercatore PNRR', 'Ricercatore PNRR'), ('Contratto di ricerca', 'Contratti di ricerca'),
                            ('Incarico post-doc', 'Incarico post doc'), ('Incarico di ricerca', 'Incarichi di ricerca'),
                            ('Assegno di ricerca', 'Assegni di ricerca'), ('Dottorato', 'Ammissione al dottorato di ricerca'),
                            ('Tecnologo', 'Assunzione di un posto di tecnologo')]:
            self.assertEqual(self.checked(label, text, '')['roleCheck'], 'consistent', label)
        row = self.checked('Incarico di ricerca', 'Incarichi post-doc', 'Selezione per incarichi post-doc')
        self.assertEqual(row['roleCheck'], 'review')
        self.assertCountEqual(row['roleOptions'], ['Incarico di ricerca', 'Incarico post-doc'])


class DetailTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 26, 12, tzinfo=timezone.utc)
        self.row = dict(id='professors-155268', category='professors', role=FULL,
                        url=BASE + '/profcalls.php/public/job/id_job/155268',
                        institutionLabel='Univ. PADOVA', title='Professore di II fascia',
                        deadlineAt='2027-01-11T13:00:00+01:00', codes=['BIOS-08/A'])
        self.previous = dict(self.row, roleSource=FULL, role=ASSOCIATE, checkedAt=self.now.isoformat(),
                             presentInLatestSource=True, description='Professori di seconda fascia',
                             detailVerified=True, sourceCity='Padova')

    def test_isolated_failure_keeps_prior_detail_and_timestamp(self):
        self.assertFalse(due_for_detail(self.row, self.previous, self.now))
        self.assertTrue(due_for_detail(self.row, self.previous, self.now + timedelta(days=1)))
        cached = reuse_detail(self.row.copy(), self.previous, failed=True)
        self.assertFalse(cached['detailVerified'])
        self.assertTrue(cached['detailFromCache'])
        self.assertEqual(cached['checkedAt'], self.previous['checkedAt'])
        check_role(cached)
        self.assertEqual(cached['role'], ASSOCIATE)
        self.assertTrue(due_for_detail(self.row, cached, self.now))

    def test_no_details_reused_after_revision(self):
        for field in ('url', 'role', 'institutionLabel', 'title', 'deadlineAt', 'codes'):
            changed = dict(self.row, **{field: ['BIOS-14/A'] if field == 'codes' else 'changed'})
            self.assertFalse(compatible(changed, self.previous))
            self.assertNotIn('description', reuse_detail(changed, self.previous, failed=True))

    def test_unchanged_non_professor_rotation(self):
        current = dict(self.row, id='contracts-1', category='contracts', role='Contratto di ricerca')
        previous = dict(self.previous, roleSource=current['role'])
        self.assertFalse(due_for_detail(current, previous, self.now))
        self.assertTrue(due_for_detail(current, previous, self.now + timedelta(days=3)))
        self.assertTrue(due_for_detail(current, dict(previous, roleCheck='review'), self.now + timedelta(days=1)))
        self.assertTrue(due_for_detail(current, None, self.now))


class SourceTests(unittest.TestCase):
    def test_intermediate_document_requires_real_results(self):
        fixture = (Path(__file__).parent / 'fixtures' / 'professors.html').read_bytes()
        url = BASE + '/profcalls.php/public/cercaJobs?azione=cerca'
        with MurSession() as session, patch.object(session.http, 'get') as fetch, patch.object(session, 'render') as render:
            fetch.return_value.content = b'<title>Loading</title><body>Loading</body>'
            fetch.return_value.status_code = 200
            render.return_value = fixture
            self.assertEqual(parse_list(session.get(url), 'professors')[2], 1)
            render.assert_called_once_with(url, 'list')
            render.return_value = b'<title>Loading</title>'
            with self.assertRaises(ValueError):
                parse_list(session.get(url), 'professors')

    def test_browser_reuses_the_list_session_and_keeps_detail_order(self):
        fixture = (Path(__file__).parent / 'fixtures' / 'professor-detail.html').read_text()
        urls = [BASE + '/profcalls.php/public/job/id_job/' + code for code in ('10', '11')]
        with MurSession() as session, patch.object(session, 'render', return_value=b'rendered') as render:
            session.page = Mock(url=BASE + '/profcalls.php/public/cercaJobs')
            session.page.evaluate.return_value = [[200, fixture], [202, '']]
            self.assertEqual(list(session.browser_details(urls)), [fixture.encode(), b'rendered'])
            render.assert_called_once_with(urls[1], 'detail')
            session.page.evaluate.return_value = [[429, '']]
            with self.assertRaises(IncompletePage):
                list(session.browser_details(urls[:1]))
            with self.assertRaises(ValueError):
                list(session.browser_details(['https://example.org/']))

    def test_single_timeout_does_not_discard_its_neighbour(self):
        fixture = (Path(__file__).parent / 'fixtures' / 'professor-detail.html').read_text()
        with MurSession() as session:
            session.page = Mock(url=BASE + '/profcalls.php/public/cercaJobs')
            session.page.evaluate.return_value = [[0, ''], [200, fixture]]
            output = list(session.browser_details([BASE + '/one', BASE + '/two']))
            self.assertEqual(output, [None, fixture.encode()])

    @patch('mur_source.time.sleep')
    def test_temporary_timeout_can_recover(self, sleep):
        with MurSession() as session:
            session.page = Mock()
            session.page.goto.side_effect = [Mock(status=408, ok=False), Mock(status=200, ok=True)]
            session.page.content.return_value = '<table></table>'
            self.assertEqual(session.render(BASE + '/profcalls.php', 'detail'), b'<table></table>')
            self.assertEqual(session.page.goto.call_count, 2)
            sleep.assert_called_once()

    def test_pagination_mirror_is_not_an_additional_call(self):
        fixture = (Path(__file__).parent / 'fixtures' / 'professors.html').read_text()
        header, entries = fixture.split('</h2>')
        page = header + '</h2><div id="Searchresult">' + entries + '</div><div id="hiddenresult">' + entries + '</div>'
        self.assertEqual(len(parse_list(page, 'professors')[0]), 1)
        with self.assertRaises(ValueError):
            parse_list(page.replace('trovati 1', 'trovati 2'), 'professors')

    def test_filtered_zero_needs_explicit_confirmation(self):
        html = '<form><select name="idqualifica"></select></form><h2>Risultato della ricerca bandi</h2>'
        with self.assertRaises(ValueError):
            parse_list(html, 'researchers', True)
        html += 'Non sono presenti bandi per i criteri di ricerca selezionati.'
        self.assertEqual(parse_list(html, 'researchers', True)[2], 0)
