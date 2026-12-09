#!/usr/bin/env python3
# Added 2026-12-09 in a local fork of RideTube (Music, app 0.6.74, service 0.5.82): README.md, This fork.
"""Deliberate breaks of Music; each must make its NAMED test fail (a crash elsewhere or a timeout counts as missed).
   Never edits the repo: every mutant runs in its own temporary copy. Every anchor is checked before the first mutant
   runs, and a missing one fails the run (a stale anchor would otherwise "pass" by mutating nothing).
   python3 tools/mutate_music.py .         the service (native/jap-ridetube-d: ytd.js's audio-only play and Liked songs,
                                           ytmusic.js) against its test/test_ytd.js
   python3 tools/mutate_music.py . --app   the app's side against kit/tools/test_ridetube.js; needs dist/jap_ridetube built
   Prints one CAUGHT / MISSED line per mutant and a summary; exit 1 on any miss or missing anchor."""
import os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
repo, app = os.path.abspath(sys.argv[1]), '--app' in sys.argv[2:]
NODE = os.environ.get('NODE', 'node')
D, YM = 'native/jap-ridetube-d/ytd.js', 'native/jap-ridetube-d/ytmusic.js'
T_PLAY = 'music: hello names the cap; play audio: --audio-only, never --stream, no ytdec, state audio: true, plays on audio_ready alone'
T_GUARDS = 'music: seek, fill, video, quality and pause/resume on a song start no video work (no ytdec, no new fetch)'
T_LOOP = 'music: Repeat (loop) plays the song again from 0 with no ytdec; a stop keeps no position for it'
T_BAD = 'music: a bad id or query answers an error and sends nothing'
T_SEARCH = 'music search: 3 WEB_REMIX requests (songs, albums, artists), hello\'s hl and gl, no Authorization even signed in; parsed'
T_LIKED = 'music: Liked songs (playlist LM): signed out sends nothing; VLLM 200; VLLM 400 then WEB_REMIX 200; both refused: an error'
# (name, file, anchor, replacement, the test that must fail)
SERVICE = [
    ('drop --audio-only', D, "const sargs = audioOnly ? ['--audio-only'] :", "const sargs = audioOnly ? [] :", T_PLAY),
    ('no spawnYtdec guard (ytdec for a song)', D, "    if (c.audioOnly) return undefined;   // a song: no picture, no ytdec (its seek, pause, loop and watchdog need none then)\n", "", T_PLAY),
    ('no requality guard (a quality restart of a song)', D, "if (!c || c.stopped || c.audioOnly || h ===", "if (!c || c.stopped || h ===", T_GUARDS),
    ('no bad-id check (album)', YM, "if (typeof id !== 'string' || !ALBUM_RE.test(id)) return", "if (typeof id !== 'string') return", T_BAD),
    ('the token sent with a search', YM, "{ query: s, params: FILTERS[k] }, false, note)", "{ query: s, params: FILTERS[k] }, true, note)", T_SEARCH),
    ('no Liked songs fallback (VLLM only)', D, "        if (!items.length) {\n            const ask", "        if (false) {\n            const ask", T_LIKED),
    ('a song\'s position saved', D, "    if (c.audioOnly) return;   // a song (Music): no place kept, never in Continue watching\n", "", T_LOOP),
]
DIST = 'dist/jap_ridetube/source/javascript/'
# the built copy of each app source a mutant edits too (the app side adds music.js here when it has its twin)
TWIN = {'apps/jap_ridetube/main.js': DIST + 'app.js', 'apps/jap_ridetube/yt.js': DIST + 'yt.js', 'apps/jap_ridetube/music.js': DIST + 'music.js'}
M, Y = 'apps/jap_ridetube/main.js', 'apps/jap_ridetube/yt.js'
T_FRAMES = 'Music: hidden without the cap; the page; Search music under Typing while driving; a late answer ignored; a song plays audio:true with no video, the Music view; next and previous (screen, wheel); ended hidden: the next, the hold kept; the radio; Repeat; failures (3 stop, offline none, Try again); album, artist, mixes not offered, signed out; after a restart; long titles: the album only where it clears the second line; fit keeps a text that fits its own box'
T_MODEL = 'Music model: no cap nothing sent; bad ids and queries never sent; late answers dropped; songs marked, " - Topic" gone; radio asked once and told; mixes kept 10 min, refused said; audio from play and state; every string in every catalog'
# (name, file, anchor, replacement, the test that must fail)
APP_MUTANTS = [
    ('a song played without audio:true', M, "song ? { audio: true } : {}", "{}", T_FRAMES),
    ('the video gate on for a song (no && !model.audio)', M, "&& !noVideo() && !model.audio;", "&& !noVideo();", T_FRAMES),
    ('Search music opens the keyboard while driving (no noTyping())', M, "            if (noTyping()) return flash(translate('Typing works only in P (Park)'));   // (the same rule as every search)\n            const typing = openSpell(translate('Search music'));",
     "            const typing = openSpell(translate('Search music'));", T_FRAMES),
    ('no next song on ended', M, "else if (m.ev === 'state' && m.state === 'ended' && !repeatOn()) skipNext(mode !== 'player', true);", "else if (false) skipNext(mode !== 'player', true);", T_FRAMES),
    ('the next song with Repeat on', M, "m.state === 'ended' && !repeatOn()) skipNext", "m.state === 'ended') skipNext", T_FRAMES),
    ('no cap of 3 failed songs', M, "if (++songFails < 3) skipNext", "if (++songFails < 99) skipNext", T_FRAMES),
    ('an offline failure skips too', M, "model.state === 'error' && !model.errorOffline && model.id", "model.state === 'error' && model.id", T_FRAMES),
    ('the radio\'s songs without music:true', Y, "rd.items = err ? [] : songs(m.items, SONGS);", "rd.items = err ? [] : valid(m.items, SONGS);", T_FRAMES),
    ('the big next seeks 10 s for a song', M, "song ? () => (dir < 0 ? skipPrev(false) : wheelNext(false)) : () => model.skip(dir * 10000)", "() => model.skip(dir * 10000)", T_FRAMES),
    ('no hold while the radio comes', M, "model.active() || (model.audio && !!relWait)", "model.active()", T_FRAMES),
    ('album over a two-line title (no clear check)', M, "const under = tl.length < 2 || ah - 6 >= 136 + 40;", "const under = true;", T_FRAMES),
    ('fit without float slack', M, "const lim = w + 0.5;", "const lim = w;", T_FRAMES),
    ('a late answer of another search taken', Y, "if (!mu.searching || m.q !== mu.q) return;", "if (!mu.searching) return;", T_MODEL),
    ('no id check on a list page', Y, "if (!re || typeof id !== 'string' || !re.test(id) || !this.can('music')) return false;", "if (!re || typeof id !== 'string' || !this.can('music')) return false;", T_MODEL),
]


def edit(d, rel, old, new):
    p = os.path.join(d, rel)
    s = open(p, encoding='utf-8').read()
    assert s.count(old) == 1, ('anchor', rel, old)
    open(p, 'w', encoding='utf-8').write(s.replace(old, new))


def run(name, prepare, test, must, timeout):
    d = tempfile.mkdtemp(prefix='mut-music-')
    try:
        prepare(d)
        try:
            r = subprocess.run([NODE, os.path.join(d, test)], capture_output=True, text=True, timeout=timeout, cwd=d)
            out = (r.stdout + r.stderr).splitlines()
            # test_ytd.js says FAIL <name>; test_ridetube.js says ok <name> only when it passed
            hit = r.returncode != 0 and (('FAIL ' + must) in out or (('ok   ' + must) not in out and any('AssertionError' in l for l in out)))
            why = next((l.strip() for l in out if 'AssertionError' in l), out[-1] if out else '')
        except subprocess.TimeoutExpired:
            hit, why = False, 'timed out (inconclusive)'
        return hit, ('CAUGHT ' if hit else 'MISSED ') + name + ' [' + must[:60] + '] :: ' + why[:160]
    finally:
        shutil.rmtree(d, ignore_errors=True)


def anchors(muts):
    bad = [m[0] for m in muts if open(os.path.join(repo, m[1]), encoding='utf-8').read().count(m[2]) != 1]
    if bad:
        sys.exit('mutate_music: anchor not found exactly once: ' + '; '.join(bad))


if not app:
    anchors(SERVICE)
    ignore = shutil.ignore_patterns('build', 'dist')
    jobs = [(n, lambda d, f=f, o=o, w=w: (shutil.copytree(os.path.join(repo, 'native/jap-ridetube-d'), os.path.join(d, 'native/jap-ridetube-d'),
                                                          symlinks=True, ignore=ignore), edit(d, f, o, w)),
             'native/jap-ridetube-d/test/test_ytd.js', t, 900) for n, f, o, w, t in SERVICE]
else:
    if not APP_MUTANTS:
        sys.exit('mutate_music: no app mutants listed')
    if not os.path.exists(os.path.join(repo, DIST + 'app.js')):
        sys.exit('dist/jap_ridetube is not built: python3 kit/tools/build.py jap_ridetube first')
    for rel, twin in TWIN.items():   # the built copies are the sources as they are (an English build copies them)
        assert open(os.path.join(repo, rel), 'rb').read() == open(os.path.join(repo, twin), 'rb').read(), ('stale build', twin)
    anchors(APP_MUTANTS)

    def prepare(d, rel, old, new):
        for p in ('apps', 'kit', 'dist/jap_ridetube'):
            shutil.copytree(os.path.join(repo, p), os.path.join(d, p), symlinks=True)
        edit(d, rel, old, new)
        if rel in TWIN:
            edit(d, TWIN[rel], old, new)
    jobs = [(n, lambda d, f=f, o=o, w=w: prepare(d, f, o, w), 'kit/tools/test_ridetube.js', t, 420) for n, f, o, w, t in APP_MUTANTS]
with ThreadPoolExecutor(3) as ex:
    results = list(ex.map(lambda j: run(*j), jobs))
for hit, line in results:
    print(line)
caught = sum(1 for hit, _ in results if hit)
print('%d of %d mutants caught' % (caught, len(results)))
sys.exit(0 if caught == len(results) else 1)
