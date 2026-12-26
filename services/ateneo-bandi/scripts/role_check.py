"""Cross-check MUR roles against explicit job descriptions across all categories."""
import re
import unicodedata

FULL = 'Professore ordinario'
ASSOCIATE = 'Professore associato'
UNRANKED = 'Professore · fascia da verificare'
RANKS = {FULL, ASSOCIATE}
RESEARCH = {'RTT', 'RTD-A', 'RTD-B'}
PROF = r'\bprofessor(?:e|i|ess[ae])(?:/professor[ei])?(?: universitari[oaie])?(?: di ruolo)?[, ]+(?:di )?'
# Stop before eligibility clauses. A position may be reserved for applicants
# holding the other rank (e.g. upgrades under art. 24 c. 6).
ELIGIBILITY = re.compile(
    r'\b(?:riservat[aoie](?! (?:art\.|articolo))|ris\.t[aoie]|per ex ricercator[ei]|requisiti (?:di|per)|'
    r'possono (?:partecipare|presentare|concorrere)|sono (?:ammess|esclus)|'
    r'in possesso|in servizio (?:come|quale)|titolari di|abilitazione|idoneita)\b'
)
PATTERNS = {
    FULL: PROF + r'(?:ordinari[oaie]|(?:prima|i|1)[°^ªa.]? *fascia)\b|\bfull professors?\b',
    ASSOCIATE: PROF + r'(?:associat[oaie]|(?:seconda|ii|2)[°^ªa.]? *fascia)\b|\bassociate professors?\b',
    'RTT': r'\brtt\b|\btenure[ -]track\b',
    'RTD-A': r'\brtd[ -]?\(?a\b|\bricercator[ei] a tempo determinato.{0,60}?\b(?:tipo|lett(?:era)?\.?) *\(?a\b',
    'RTD-B': r'\brtd[ -]?\(?b\b|\bricercator[ei] a tempo determinato.{0,60}?\b(?:tipo|lett(?:era)?\.?) *\(?b\b',
    'Ricercatore PNRR': r'\bricercator[ei] pnrr\b',
    'Contratto di ricerca': r'\bcontratt[oi] di ricerca\b',
    'Incarico post-doc': r'\bincaric(?:o|hi) (?:di )?post[ -]?doc\b',
    'Incarico di ricerca': r'\bincaric(?:o|hi) di ricerca\b',
    'Assegno di ricerca': r'\bassegn[oi] (?:di|per lo svolgimento di attivita di) ricerca\b',
    'Dottorato': r'\b(?:ammissione|accesso|iscrizione) .{0,70}?\bdottorat[oi]\b|^bando (?:di )?dottorato\b',
    'Tecnologo': r'\b(?:di |per |assunzione (?:di )?(?:n\.? ?\d+ )?)tecnolog(?:o|i)\b',
}
PATTERNS = {role: re.compile(pattern) for role, pattern in PATTERNS.items()}


def offered_roles(text):
    text = unicodedata.normalize('NFD', (text or '').lower())
    text = ''.join(c for c in text if unicodedata.category(c) != 'Mn')
    text = ' '.join(re.sub(r'(?:https?://|www\.)\S+', ' ', text).split())
    text = ELIGIBILITY.split(text, 1)[0]
    roles = {role for role, pattern in PATTERNS.items() if pattern.search(text)}
    if re.search(r'\b(?:i|prima)(?: fascia)? (?:e|o|e/o) (?:ii|seconda) fascia\b', text):
        roles.update(RANKS)
    return roles


def check_role(call):
    # Re-running on archived rows must never treat an earlier inference as MUR data.
    source = call.setdefault('roleSource', call['role'])
    call['role'] = source
    call.pop('roleOptions', None)
    title = offered_roles(call.get('title'))
    description = offered_roles(call.get('description'))
    if source == 'Ricercatore PNRR':
        # The funding programme can coexist with a contract subtype.
        title -= RESEARCH
        description -= RESEARCH
    evidence = title | description
    if title == description and len(title) == 1 and source not in title and (call.get('detailVerified') or call.get('detailFromCache')):
        target = next(iter(title))
        # Never move a record across legal call families based on keywords.
        if (source in RANKS | {UNRANKED} and target in RANKS) or (source in RESEARCH and target in RESEARCH):
            call.update(role=target, roleCheck='corrected')
            return
    if evidence - {source} or source == UNRANKED:
        options = evidence | {source}
        if source in RANKS | {UNRANKED}:
            options.update(RANKS)
            options.discard(UNRANKED)
            call['role'] = UNRANKED
        else:
            call['role'] = 'Ruolo da verificare'
        call.update(roleCheck='review', roleOptions=sorted(options))
    else:
        call['roleCheck'] = 'consistent' if evidence else 'source'
