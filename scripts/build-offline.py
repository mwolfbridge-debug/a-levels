"""Build or verify both static downloads. Run with Python 3 from any directory."""
import argparse
import base64
import io
import json
import re
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
game = root / "A-Levels-Relational.html"
archive = game.with_suffix(".zip")


def source(path):
    return (root / path).read_text(encoding="utf-8")


def b64(data):
    return base64.b64encode(data).decode("ascii")


def replace_once(text, pattern, content):
    result, count = re.subn(pattern, lambda _: content, text, flags=re.S)
    if count != 1:
        raise ValueError(f"Expected exactly one match for {pattern}, found {count}")
    return result


def local_navigation(text):
    # The site navigation is outside both downloads. Retain in-game buttons
    # and hashes, including the independent number trainer's return control.
    text = re.sub(r'<a class="back-link" href="[^"]*">[^<]*</a>', '', text)
    return re.sub(r'<a class="brand" href="[^"]*">(.*?)</a>',
                  r'<span class="brand">\1</span>', text, flags=re.S)


def number_game():
    # Supply the same independent document to the offline iframe without
    # requiring file:// access to neighbours or an internet connection.
    page = source("sentience.html")
    for name in ("portable-opus.js", "live-media.js"):
        script = source(name)
        if "</script" in script.lower():
            raise ValueError(f"Check inline script {name}")
        page = replace_once(page, rf'<script src="{re.escape(name)}[^"]*"></script>',
                            "<script>" + script + "</script>")
    numbers = source("speech/sentience-numbers.js")
    if "__numberSpeechData" not in numbers or "</script" in numbers.lower():
        raise ValueError("Missing or invalid number speech")
    page = replace_once(page, r'<script src="speech/sentience-numbers\.js[^"]*"></script>',
                        "<script>" + numbers + "</script>")
    for lane in ("left", "centre", "right"):
        script = source("speech/trio-" + lane + ".js")
        if "__numberSpeechData" not in script or "</script" in script.lower():
            raise ValueError("Missing or invalid headphone voice " + lane)
        page = replace_once(page, rf'<script src="speech/trio-{lane}\.js[^"]*"></script>',
                            "<script>" + script + "</script>")
    if re.search(r'<(?:script|img|audio|link)\b[^>]*\s(?:src|href)=', page, re.I) or "fetch(" in page:
        raise ValueError("Sentience still requests an external asset")
    if "__numberTrainer" not in page or "sentience:ready" not in page:
        raise ValueError("Sentience number trainer missing")
    # Prevent embedded end tags from escaping the outer script element.
    data = json.dumps(page, ensure_ascii=False).replace("<", r"\u003c")
    return '<script type="application/json" id="sentience-source">' + data + '</script>'


def audio_files():
    """Use the same bytes as the online player, without fetching file:// neighbours."""
    clips = json.loads(source('speech/small-digits.json'))
    if set(clips) != set("123456789") or not all(
            base64.b64decode(value, validate=True) for value in clips.values()):
        raise ValueError("Expected all nine spoken digits")
    files = {}
    for path in ('speech/small-digits.json', 'audio/palace-heart.mp3', 'audio/palace-emma.mp3'):
        data = (root / path).read_bytes()
        if not data:
            raise ValueError(f"Missing audio in {path}")
        files[path] = b64(data)
    return '<script>window.PHYSICS_FILES=' + json.dumps(files) + ';</script>'


def offline_html():
    html = source('index.html')
    html = replace_once(html, r'<title>.*?</title>', '<title>A-Levels Relational · Offline</title>')
    html = replace_once(html, r'<style id="download-styles">.*?</style>', '')
    html = replace_once(html, r'<!-- Downloads -->.*?<!-- End downloads -->',
                        '<span class="overline">Offline</span>')
    html = replace_once(html, r'<script id="download-actions">.*?</script>', '')
    html = re.sub(r'<script type="speculationrules">.*?</script>', '', html, flags=re.S)
    html = re.sub(r' data-page="sentience\.html[^"]*"', '', html)
    html = local_navigation(html)
    html = html.replace('This browser saves your settings and recent sessions.',
                        'Settings and history stay on this device if storage is available. Device voices may need a connection.')
    html = html.replace('mark.svg', 'data:image/svg+xml;base64,' + b64((root / 'mark.svg').read_bytes()))
    css = source("style.css") + "\n" + source("worlds.css")
    css = css.replace('stars.svg', 'data:image/svg+xml;base64,' + b64((root / 'stars.svg').read_bytes()))
    html = replace_once(html, r'<link rel="stylesheet" href="style.css[^"]*">\s*<link rel="stylesheet" href="worlds.css[^"]*">',
                        '<style>\n' + css + '\npre{white-space:pre-wrap;overflow-wrap:anywhere}</style>')
    credits = re.split(r'</(?:html|body)>', source("speech/credits.html").split("</h1>", 1)[1], 1)[0]
    html = replace_once(html, r'<a href="speech/credits.html[^"]*"[^>]*>[^<]*</a>\s*</p>',
                        '</p><details><summary>Voice credits</summary>' + credits + '</details>')
    tags = r'[ \t]*<script\b[^>]*\ssrc="([^"?]+)[^"]*"[^>]*>\s*</script>\n?'
    scripts = re.findall(tags, html)
    required = {'physics.js', 'subjects.js', 'guided.js', 'rounds.js', 'speech/physics-voices.js',
                'portable-opus.js', 'live-media.js', 'speech.js', 'cross-domain.js'}
    if (set(scripts) != required or len(scripts) != len(required)
            or scripts[-1] != 'cross-domain.js'
            or not scripts.index('physics.js') < scripts.index('subjects.js') < scripts.index('rounds.js')):
        raise ValueError(f"Check the local game script list: {scripts}")
    scripts.insert(scripts.index('speech/physics-voices.js')+1, 'speech/physics-headphones.js')
    html = re.sub(tags, '', html)
    if re.search(r'<script\s+[^>]*src=|<link[^>]*rel="stylesheet"|<img[^>]*src="(?!data:)', html):
        raise ValueError("Offline page still requests an external asset")
    parts = [html.split('</body>', 1)[0], number_game(), audio_files()]
    for script in scripts:
        js = source(script)
        if not js.strip() or '</script' in js.lower():
            raise ValueError(f"Missing or unsafe inline script {script}")
        if script == 'speech.js' and 'PHYSICS_FILES' not in js:
            raise ValueError("Missing offline recording adapter")
        if script == 'cross-domain.js':
            js = local_navigation(js)
        parts.append('<script>\n' + js + '\n</script>')
    parts.append('</body>\n</html>\n')
    document = '\n'.join(parts)
    if '/emergent-imagination/' in document or 'Cross-domain Worlds' in document:
        raise ValueError("Remove links or labels from the original game")
    return document.encode('utf-8')


def make_zip(data):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w') as bundle:
        member = zipfile.ZipInfo(game.name, (2026, 1, 1, 0, 0, 0))
        member.create_system = 3
        member.external_attr = 0o100644 << 16
        bundle.writestr(member, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
    return stream.getvalue()


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    data = offline_html()
    if not args.check:
        archive.write_bytes(make_zip(data))
        game.write_bytes(data)
    if game.read_bytes() != data:
        raise ValueError("Offline game needs rebuilding")
    with zipfile.ZipFile(archive) as bundle:
        if bundle.namelist() != [game.name] or bundle.read(game.name) != data:
            raise ValueError("ZIP needs rebuilding")
    print(f"Verified {game.name} ({len(data):,} bytes) and {archive.name} ({archive.stat().st_size:,} bytes)")


if __name__ == '__main__':
    main()
