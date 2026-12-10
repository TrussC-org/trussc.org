#!/usr/bin/env python3
"""Write the shared nav and footer into every page.

The site has no build step, so the nav and footer are plain HTML repeated in each page.
Edit them here, then run:  python3 _scripts/stamp_nav.py
Each page keeps them between <!-- nav:start --> ... <!-- nav:end --> and
<!-- footer:start --> ... <!-- footer:end -->.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GH = 'https://github.com/TrussC-org/TrussC'
SPONSOR = 'https://github.com/sponsors/TrussC-org'
ASK = 'https://gemini.google.com/gem/16aq3ccVPl33j6xSMyE7MWXDjaZvauL0I'
DISCORD = 'https://discord.gg/7MRRny56VQ'
LANG_NAMES = {'en': 'EN', 'ja': '日本語', 'ko': '한국어'}

WORDS = {
    'en': dict(home='/', reference='Reference', examples='Examples', addons='Addons', of='For oF Users', ask='Ask Gemini ↗', sponsor='Sponsor',
               start='Get Started', start_url=GH + '/blob/main/docs/GET_STARTED.md', menu='MENU', close='CLOSE',
               tagline='Post-OpenGL creative coding.', language='Language'),
    'ja': dict(home='/ja/', reference='リファレンス', examples='サンプル', addons='Addons', of='oFユーザーへ', ask='Geminiに聞く ↗', sponsor='Sponsor',
               start='始める', start_url=GH + '/blob/main/docs/GET_STARTED_jp.md', menu='MENU', close='CLOSE',
               tagline='GPUネイティブなクリエイティブコーディング。', language='言語'),
    'ko': dict(home='/ko/', reference='레퍼런스', examples='예제', addons='Addons', of='oF사용자에게', ask='Gemini에게 물어보기 ↗', sponsor='Sponsor',
               start='시작하기', start_url=GH + '/blob/main/docs/GET_STARTED.md', menu='MENU', close='CLOSE',
               tagline='GPU 네이티브 크리에이티브 코딩.', language='언어'),
}

# page -> (language, nav item it belongs to, the same page in each language or None when it has no translation)
TOP = {'en': '/', 'ja': '/ja/', 'ko': '/ko/'}
REFERENCE = {'en': '/reference/', 'ja': '/ja/reference/', 'ko': '/ko/reference/'}
OF = {'en': '/for-of-users.html', 'ja': '/ja/for-of-users.html', 'ko': '/ko/for-of-users.html'}
PAGES = {
    'index.html': ('en', None, TOP), 'ja/index.html': ('ja', None, TOP), 'ko/index.html': ('ko', None, TOP),
    'reference/index.html': ('en', 'reference', REFERENCE),
    'ja/reference/index.html': ('ja', 'reference', REFERENCE), 'ko/reference/index.html': ('ko', 'reference', REFERENCE),
    'for-of-users.html': ('en', 'of', OF), 'ja/for-of-users.html': ('ja', 'of', OF), 'ko/for-of-users.html': ('ko', 'of', OF),
    'examples/index.html': ('en', 'examples', None), 'examples/player.html': ('en', 'examples', None),
    'addons/index.html': ('en', 'addons', None),
    'license.html': ('en', None, None),
}


def nav(lang, here, same):
    w = WORDS[lang]
    # pages that exist in this language; the rest are English only
    link = {'reference': REFERENCE[lang], 'examples': '/examples/', 'addons': '/addons/', 'of': OF[lang]}

    def item(key):
        cur = ' aria-current="page"' if key == here else ''
        return f'            <li><a href="{link[key]}"{cur}>{w[key]}</a></li>'

    rows = [item(k) for k in ('reference', 'examples', 'addons', 'of')]
    rows.append(f'            <li><a href="{ASK}" target="_blank" rel="noopener">{w["ask"]}</a></li>')
    rows.append(f'            <li><a href="{SPONSOR}" target="_blank" rel="noopener">{w["sponsor"]} ↗</a></li>')
    rows.append(f'            <li><a href="{w["start_url"]}" class="nav-cta" target="_blank" rel="noopener">{w["start"]}</a></li>')
    if same:
        langs = '\n'.join(
            f'                    <li><a href="{same[k]}" lang="{k}"{" aria-current=\"true\"" if k == lang else ""}><span>{LANG_NAMES[k]}</span></a></li>'
            for k in LANG_NAMES)
        rows.append(f'''            <li class="nav-lang">
                <button type="button" aria-haspopup="true" aria-expanded="false" aria-label="{w["language"]}">{LANG_NAMES[lang]}</button>
                <ul>
{langs}
                </ul>
            </li>''')
    body = '\n'.join(rows)
    return f'''    <nav class="nav"><div class="nav-in">
        <a href="{w["home"]}" class="nav-logo"><img src="/assets/images/logo-navigator.svg" alt="TrussC"></a>
        <button type="button" class="nav-menu-btn rule-btn" aria-expanded="false" aria-controls="nav-links" data-open="{w["menu"]}" data-close="{w["close"]}">{w["menu"]}</button>
        <ul class="nav-links" id="nav-links">
{body}
        </ul>
    </div></nav>'''


def footer(lang):
    w = WORDS[lang]
    return f'''    <footer class="footer"><div class="container footer-in">
        <div><img src="/assets/images/logo-navigator.svg" alt="TrussC"><p>{w["tagline"]}</p>
            <p class="footer-legal">&copy; 2026 TrussC. Released under the <a href="/license.html">MIT License</a>.</p></div>
        <div class="footer-cols">
            <div><h4>Resources</h4><ul>
                <li><a href="{GH}" target="_blank" rel="noopener">GitHub</a></li>
                <li><a href="{GH}/wiki" target="_blank" rel="noopener">Documentation</a></li>
                <li><a href="/examples/">Examples</a></li></ul></div>
            <div><h4>Community</h4><ul>
                <li><a href="{DISCORD}" target="_blank" rel="noopener">Discord</a></li>
                <li><a href="{GH}/discussions" target="_blank" rel="noopener">Discussions</a></li>
                <li><a href="{GH}/issues" target="_blank" rel="noopener">Issues</a></li>
                <li><a href="{SPONSOR}" target="_blank" rel="noopener">Sponsor</a></li></ul></div>
        </div>
    </div></footer>'''


def stamp(text, name, html):
    pattern = re.compile(rf'[ \t]*<!-- {name}:start -->.*?<!-- {name}:end -->', re.S)
    if not pattern.search(text):
        return None
    return pattern.sub(lambda m: f'    <!-- {name}:start -->\n{html}\n    <!-- {name}:end -->', text)


def main():
    missing = []
    for rel, (lang, here, same) in PAGES.items():
        path = ROOT / rel
        if not path.exists():
            missing.append(f'{rel}: no such file')
            continue
        text = path.read_text(encoding='utf-8')
        for name, html in (('nav', nav(lang, here, same)), ('footer', footer(lang))):
            out = stamp(text, name, html)
            if out is None:
                missing.append(f'{rel}: no {name} markers')
            else:
                text = out
        path.write_text(text, encoding='utf-8')
    for line in missing:
        print('skipped', line, file=sys.stderr)


if __name__ == '__main__':
    main()
