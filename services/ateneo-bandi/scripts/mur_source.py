"""Read the public MUR pages. Keep the same session across normal navigations."""
import re
import shutil
import time
from contextlib import ExitStack
from urllib.parse import urlsplit

import requests
from playwright.sync_api import Error as BrowserError
from bs4 import BeautifulSoup

BASE = 'https://bandi.mur.gov.it'
CLIENT = 'AteneoBandi/2.1 (+https://tacc-code-tacclab.github.io/services/ateneo-bandi/)'


class IncompletePage(ValueError):
    """The portal returned something other than the requested page."""


def page_kind(url):
    path = urlsplit(url).path
    if '/public/cerca' not in path:
        return 'detail'
    return 'list' if '?' in url else 'catalog'


SELECTORS = {
    'catalog': 'select[name="idgsd24"] option',
    'list': '.result > p, h2.risultato, h2:has-text("Totale bandi aperti")',
    'detail': 'table tr th:has-text("Titolo"), table tr td:has-text("Titolo")',
}


def has_content(body, kind):
    # A 200 response may be an intermediate HTML document instead of a list.
    if kind == 'list':
        return re.search(rb'trovat[io]\s+[\d.]+\s+band[io]\b|totale bandi aperti|non sono presenti bandi', body, re.I)
    if kind == 'catalog':
        return b'idgsd24' in body and b'bb_type_code' in body
    return b'<table' in body.lower() and b'titolo' in body.lower()


class MurSession(ExitStack):
    """One HTTP session and, only if needed, one browser per worker."""
    def __init__(self):
        super().__init__()
        self.http = self.enter_context(requests.Session())
        self.http.headers['User-Agent'] = CLIENT
        self.page = None

    def render(self, url, kind):
        if self.page is None:
            from playwright.sync_api import sync_playwright
            pw = self.enter_context(sync_playwright())
            # GitHub's Ubuntu runners have Chrome. Also support local Chromium.
            executable = shutil.which('google-chrome') or shutil.which('chromium')
            browser = pw.chromium.launch(executable_path=executable, headless=True)
            self.callback(browser.close)
            self.page = browser.new_page(locale='it-IT')
        for attempt in range(3):
            response = self.page.goto(url, wait_until='domcontentloaded', timeout=45000)
            if not response or response.status not in (408, 500, 502, 503, 504) or attempt == 2:
                break
            print(f'MUR {kind}: temporary HTTP {response.status}, retrying', flush=True)
            time.sleep(2 ** (attempt + 1))
        if not response or not response.ok:
            raise IncompletePage(f'MUR {kind}: HTTP {response.status if response else "no response"}')
        try:
            self.page.locator(SELECTORS[kind]).first.wait_for(state='attached', timeout=20000)
        except Exception as exc:
            raise IncompletePage(f'MUR {kind}: no data after rendering, page title {self.page.title()[:100]!r}') from exc
        return self.page.content().encode('utf-8')

    def get(self, url, cache=None):
        if not url.startswith(BASE + '/'):
            raise ValueError('Unexpected MUR URL')
        if cache and cache.exists():
            return cache.read_bytes()
        kind = page_kind(url)
        if self.page is None:
            for attempt in range(3):
                try:
                    response = self.http.get(url, timeout=(15, 55))
                    response.raise_for_status()
                    body = response.content
                    break
                except requests.RequestException as exc:
                    if attempt == 2 or (exc.response is not None and exc.response.status_code < 500 and exc.response.status_code != 408):
                        raise
                    time.sleep(2 ** attempt)
            if not has_content(body, kind):
                title = BeautifulSoup(body, 'html.parser').title if body else None
                print(f'MUR {kind}: HTTP {response.status_code}, {len(body)} bytes, '
                      f'title={title.get_text(strip=True)[:100] if title else None!r}. Rendering in Chrome.', flush=True)
                body = self.render(url, kind)
        else:
            body = self.render(url, kind)
        if cache:
            cache.parent.mkdir(parents=True, exist_ok=True)
            cache.write_bytes(body)
        return body

    def browser_details(self, urls):
        if not urls:
            return
        # Use the same first-party session as the national lists. Keep concurrency
        # bounded and navigate only when the detail actually needs rendering.
        if not self.page or not self.page.url.startswith(BASE + '/'):
            raise IncompletePage('Missing MUR browser session')
        if any(not url.startswith(BASE + '/') for url in urls):
            raise ValueError('Unexpected MUR URL')
        responses = self.page.evaluate('''urls => Promise.all(urls.map(async url => {
            try {
                const r = await fetch(url, {mode: 'same-origin', signal: AbortSignal.timeout(12000)});
                return [r.status, r.ok ? await r.text() : ''];
            } catch {
                return [0, ''];
            }
        }))''', urls)
        for url, (status, text) in zip(urls, responses, strict=True):
            if status in (401, 403, 429):
                raise IncompletePage(f'MUR detail: HTTP {status}')
            body = text.encode('utf-8')
            if has_content(body, 'detail'):
                yield body
                continue
            if status in (0, 408, 500, 502, 503, 504):
                # Defer isolated timeouts until the rest of the batch is read.
                print('MUR detail timeout or temporary error:', url, status, flush=True)
                yield None
                continue
            try:
                yield self.render(url, 'detail')
            except (BrowserError, IncompletePage) as exc:
                print('MUR detail unavailable:', url, type(exc).__name__, flush=True)
                yield None
