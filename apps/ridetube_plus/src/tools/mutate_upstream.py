#!/usr/bin/env python3
# Added 2026-12-09 in a local fork of RideTube (upstream's sound fixes, volume pill, Korean atlases, cluster list and
# touchpad pointer on the Music build; app 0.6.74, service 0.5.82): README.md, This fork.
"""Deliberate breaks of each fix taken from upstream RideTube and of the two Music leftovers; each must make the test(s)
   it names fail (a crash elsewhere or a timeout counts as missed). Never edits the repo: every mutant runs in its own
   temporary copy. Every anchor is checked before the first mutant runs; a missing one fails the run.
   python3 tools/mutate_upstream.py .         the service against native/jap-ridetube-d/test/test_ytd.js (every named
                                              test must print FAIL)
   python3 tools/mutate_upstream.py . --app   the app against kit/tools/test_ridetube.js (its assertion message must show);
                                              needs dist/jap_ridetube built (the dist twin is mutated too)
   python3 tools/mutate_upstream.py . --kit   the kit's fonts against kit/tools/test_runtime.js
   Prints one CAUGHT / MISSED line per mutant and a summary; exit 1 on any miss or missing anchor."""
import os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
repo = os.path.abspath(sys.argv[1])
mode = 'app' if '--app' in sys.argv[2:] else 'kit' if '--kit' in sys.argv[2:] else 'service'
NODE = os.environ.get('NODE', 'node')
D = 'native/jap-ridetube-d/ytd.js'
T_DEEP = 'paused before the first tick of a play resuming past the head, then resumed: no head replay there; audio.m4a at the place (HKYYWJ)'
T_DEEP_SAY = 'say while paused past the head before its first tick, then resumed (the say ended by the resume, or said first): no head replay, audio.m4a at the place'
T_HEALTH = 'health: every key once, as {ev, key, ok, text}, then done; check --json run as the fetch uid with the cache and the lease'
T_7CHD6S = '7CHD6S: resumed after a STOP, the car dropped ours and holds our source on a connection of its own: that one goes, ours is made anew, then playFile'
T_SAY_PAUSE = 'say during a pause, the car holding our source on its own connection (E_ALREADY_EXISTS): that one goes, the clip plays on a new one; resumed at the place'
T_TIMEEV = 'a new play\'s first time goes out even when the last play\'s went out just before (the throttle reset per play)'
T_BUSY = 'WP2 audio start: a refused route (E_NOT_POSSIBLE) is asked again after each busy wait and plays; refused past them -> error; another failure: once more only; nothing left connected'
T_HELD = 'head: the car holds our sound (no times) when audio.m4a comes: same connection, setTime at where the times stopped'
T_HELD_SAY = 'head: a say just said, then the car holds our sound (no times) when audio.m4a comes: setTime where the times stopped'
T_LIST = 'cluster list: this video then play\'s next, given just before playFile; ids checked, at most 5; the list mode once'
T_LIST_OFF = 'cluster list: a player that refuses it or lacks it: logged once, playback goes on, not asked again'
T_LIST_SAY = 'cluster list and say: no createPlaylist for the clip; the video\'s file after it gets the list again, the same next'
T_QUALITY = 'quality restart of a video with next: the video fetched again (not audio only), ytdec, its list again before the new playFile'
T_SONG = 'music: a song with next: the cluster\'s list is the song (its artist without " - Topic") then the songs; no ytdec'
# (name, file, anchor, replacement, [the tests that must fail])
SERVICE = [
    ('d4454aa: no deep-resume wait', D, '    if (this.head && this.stoppedAt > this.head.ms - this.opts.headMarginMs) return this.waitFull(this.stoppedAt);\n', '', [T_DEEP, T_DEEP_SAY]),
    ('d4454aa: health always (bundled)', 'native/jap-ridetube-d/health.js', "(pyz.length ? ' (updated)' : ' (bundled)')", "' (bundled)'", [T_HEALTH]),
    ('5281ec8: no reconnect on E_ALREADY_EXISTS', D, "    if (r && r.amError === 'E_ALREADY_EXISTS') {", '    if (false) {', [T_7CHD6S, T_SAY_PAUSE]),
    ('5281ec8: the time throttle not reset per play', D, '    this.lastTimeEv = 0;   // its first `time` goes out even right after the last play\'s\n', '', [T_TIMEEV]),
    ('4bbb808: E_NOT_POSSIBLE treated like any error', D, '/E_NOT_POSSIBLE/.test(e.message) ? this.opts.audioBusyWaitsMs[n] :', 'false ? this.opts.audioBusyWaitsMs[n] :', [T_BUSY]),
    ('d4c3fd4: a held switch runs the clock on', D, 'target = held ? this.elapsed :', 'target = false ? this.elapsed :', [T_HELD, T_HELD_SAY]),
    ('acfca42: no list before playFile', D, '    await this.beforePlayFile();\n', '', [T_LIST]),
    ('acfca42: a refused list asked again', D, '        this.hudOff = true;\n', '', [T_LIST_OFF]),
    ('port: refetch puts next in the audio slot', D, 'restore, c.noUpscale, c.audioOnly, c.next);', 'restore, c.noUpscale, c.next);', [T_QUALITY]),
    ('port: play line drops next', D, "m.noUpscale === true, m.audio === true, m.next);", "m.noUpscale === true, m.audio === true);", [T_SONG]),
    ('port: a list for the Read aloud clip', D, 'this.audio.preList = () => (this.speech ? undefined : this.hudList());', 'this.audio.preList = () => this.hudList();', [T_LIST_SAY]),
    ('port: a song\'s list item keeps " - Topic"', D, "c.audioOnly ? hudText(meta.channel).replace(/ - Topic$/, '') : hudText(meta.channel)", 'hudText(meta.channel)', [T_SONG]),
]
DIST = 'dist/jap_ridetube/source/javascript/'
M, MU = 'apps/jap_ridetube/main.js', 'apps/jap_ridetube/music.js'
TWIN = {M: DIST + 'app.js', 'apps/jap_ridetube/yt.js': DIST + 'yt.js', MU: DIST + 'music.js', 'kit/runtime/display.js': DIST + 'kit/display.js'}
# (name, file, anchor, replacement, the assertion message that must show)
APP = [
    ('494f19a: volume of any sink shown', M, "            if (sink !== mainSink || typeof v !== 'number' || v < 0) return;", "            if (typeof v !== 'number' || v < 0) return;", 'non-MainSink volume ignored'),
    ('494f19a: raw volume over the visual one', M, '            if (visSeen) return;\n', '', 'raw volumeChanged suppressed once visual event seen'),
    ('acfca42: play without next', M, 'noUpscale: true, next: upcoming() }', 'noUpscale: true }', 'next: the following 5'),
    ('leftover a: Music back in the suggestions', M, "const SUGGEST = ['News',", "const SUGGEST = ['Music', 'News',", 'first suggestion (Music is its own menu entry)'),
    ('leftover a: the empty slot shown', M, '            if (ui.visible) SLOTS.forEach((b, i) => ui.visible(b, i < s.length));', '            ;', 'S6 hidden'),
    ('leftover b: Liked songs keep " - Topic" (music.js)', MU, 'Object.assign({}, r, { music: true, channel: songArtist(r.channel) })', 'Object.assign({}, r, { music: true })', 'the tiles: the artist without " - Topic"'),
    ('leftover b: the song stepped back over keeps " - Topic" (current())', M, 'if (model.audio) return Object.assign({}, r, { music: true, channel: songArtist(r.channel) });', 'if (model.audio) return Object.assign({}, r, { music: true });', 'the song stepped back over: as shown'),
    ('578589b: no frame kept over the full-screen video (display.js)', 'kit/runtime/display.js', '} else if (this.place.full && this.own() && this.screen.chrome !== false) {', '} else if (false) {', 'one finger over the full-screen video: the pointer drawn over it'),
]
F = 'kit/runtime/fonts.js'
T_ATLAS = 'a tall atlas (the Korean one) goes to the GPU in pieces of at most 512 rows, and draws the same'
KIT = [
    ('a0bc78e: no atlas split', F, 'if (!(f.atlasH > SPLIT_OVER)) return (f._pieces = null);', 'if (!(f.atlasH > 1e9)) return (f._pieces = null);', T_ATLAS),
    ('0151c37: split over PIECE_H again (the Cyrillic and Latin atlases too)', F, 'if (!(f.atlasH > SPLIT_OVER)) return (f._pieces = null);', 'if (!(f.atlasH > PIECE_H)) return (f._pieces = null);', T_ATLAS),
]


def edit(d, rel, old, new):
    p = os.path.join(d, rel)
    s = open(p, encoding='utf-8').read()
    assert s.count(old) == 1, ('anchor', rel, old)
    open(p, 'w', encoding='utf-8').write(s.replace(old, new))


def caught(out, rc, must):
    if rc == 0:
        return False
    if mode == 'service':
        return all(('FAIL ' + t) in out for t in must)
    if mode == 'kit':
        return ('FAIL  ' + must) in out
    return any(must in l for l in out)


def run(name, prepare, test, must, timeout):
    d = tempfile.mkdtemp(prefix='mut-up-')
    try:
        prepare(d)
        try:
            r = subprocess.run([NODE, os.path.join(d, test)], capture_output=True, text=True, timeout=timeout, cwd=d)
            out = (r.stdout + r.stderr).splitlines()
            hit = caught(out, r.returncode, must)
            why = next((l.strip() for l in out if l.startswith('FAIL') or 'AssertionError' in l), out[-1] if out else '')
        except subprocess.TimeoutExpired:
            hit, why = False, 'timed out (inconclusive)'
        label = must[0] if isinstance(must, list) else must
        return hit, ('CAUGHT ' if hit else 'MISSED ') + name + ' [' + label[:60] + (' +%d' % (len(must) - 1) if isinstance(must, list) and len(must) > 1 else '') + '] :: ' + why[:160]
    finally:
        shutil.rmtree(d, ignore_errors=True)


def anchors(muts):
    bad = [m[0] for m in muts if open(os.path.join(repo, m[1]), encoding='utf-8').read().count(m[2]) != 1]
    if bad:
        sys.exit('mutate_upstream: anchor not found exactly once: ' + '; '.join(bad))


if mode == 'service':
    anchors(SERVICE)
    ignore = shutil.ignore_patterns('build', 'dist')
    jobs = [(n, lambda d, f=f, o=o, w=w: (shutil.copytree(os.path.join(repo, 'native/jap-ridetube-d'), os.path.join(d, 'native/jap-ridetube-d'),
                                                          symlinks=True, ignore=ignore), edit(d, f, o, w)),
             'native/jap-ridetube-d/test/test_ytd.js', t, 900) for n, f, o, w, t in SERVICE]
elif mode == 'kit':
    anchors(KIT)

    def prep_kit(d, rel, old, new):
        for p in ('kit', 'apps', 'dist/jap_ridetube'):   # (test_runtime reads the app's sources and the built package too)
            if os.path.exists(os.path.join(repo, p)):
                shutil.copytree(os.path.join(repo, p), os.path.join(d, p), symlinks=True, ignore=shutil.ignore_patterns('.font-cache'))
        edit(d, rel, old, new)
    jobs = [(n, lambda d, f=f, o=o, w=w: prep_kit(d, f, o, w), 'kit/tools/test_runtime.js', t, 300) for n, f, o, w, t in KIT]
else:
    if not os.path.exists(os.path.join(repo, DIST + 'app.js')):
        sys.exit('dist/jap_ridetube is not built: python3 kit/tools/build.py jap_ridetube first')
    for rel, twin in TWIN.items():   # the built copies are the sources as they are (an English build copies them)
        assert open(os.path.join(repo, rel), 'rb').read() == open(os.path.join(repo, twin), 'rb').read(), ('stale build', twin)
    anchors(APP)

    def prepare(d, rel, old, new):
        for p in ('apps', 'kit', 'dist/jap_ridetube'):
            shutil.copytree(os.path.join(repo, p), os.path.join(d, p), symlinks=True)
        edit(d, rel, old, new)
        if rel in TWIN:
            edit(d, TWIN[rel], old, new)
    jobs = [(n, lambda d, f=f, o=o, w=w: prepare(d, f, o, w), 'kit/tools/test_ridetube.js', t, 420) for n, f, o, w, t in APP]
with ThreadPoolExecutor(3) as ex:
    results = list(ex.map(lambda j: run(*j), jobs))
for hit, line in results:
    print(line)
n_caught = sum(1 for hit, _ in results if hit)
print('%d of %d mutants caught' % (n_caught, len(results)))
sys.exit(0 if n_caught == len(results) else 1)
