#!/usr/bin/env python3
# Added 2026-11-27 in a local fork of RideTube: README.md, This fork.
"""Deliberate breaks of the picture rule; each must make its test fail with an assertion (a crash or a timeout counts
   as missed). Never edits the repo: every mutant runs in its own temporary copy.
   python3 tools/mutate_parked.py .         the parked gate (kit/runtime/parked.js, Picture while driving off) against
                                            kit/tools/test_parked.js
   python3 tools/mutate_parked.py . --app   the app's side (the setting, its default, its migration, the off mode and
                                            typing) against kit/tools/test_ridetube.js; needs dist/jap_ridetube built"""
import json, os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
repo, app = os.path.abspath(sys.argv[1]), '--app' in sys.argv[2:]
DIST = 'dist/jap_ridetube/source/javascript/'
TWIN = {'apps/jap_ridetube/main.js': DIST + 'app.js', 'apps/jap_ridetube/yt.js': DIST + 'yt.js', 'kit/runtime/parked.js': DIST + 'kit/parked.js'}
PARKED = [
    ('no selector rule (speed only)', "return speed > 0 || !inP(stage, sel);", "return speed > 0;"),
    ('speed threshold back to 3 km/h', "return speed > 0 || !inP(stage, sel);", "return speed > MAX_KMH || !inP(stage, sel);"),
    ('moving does not forget the selector', "if (park && speed > 0) forget();", ""),
    ('no stale window', "if (speed === null || (strict && now() - at > staleMs)) return strict;", "if (speed === null) return strict;"),
    ('lost provider ignored', "if (lost()) return true;", ""),
    ('loss does not forget', "else if (answered && a === false) { answered = false; forget();", "else if (answered && a === false) { answered = false;"),
    ('a P in either field wins (no disagreement check)', "&& [stage, sel].every((g) => g === 'P' || !opinion(g))", ""),
    ('NP counts as P', "n === 4 ? 'NP'", "n === 4 ? 'P'"),
    ('D wire number read as P', "1: 'P', 2: 'R', 3: 'N', 4: 'D'", "1: 'P', 2: 'R', 3: 'N', 4: 'P'"),
    ('subscription error ignored', "return !!(sub && sub.error);", "return false;"),
    ('park not strict', "strict = park || !!(opts && opts.strict)", "strict = !!(opts && opts.strict)"),
]
M, Y, K = 'apps/jap_ridetube/main.js', 'apps/jap_ridetube/yt.js', 'kit/runtime/parked.js'
APP = [
    ('app: the picture always', M, "const noVideo = pictureGate(parked, pictureDriving);", "const noVideo = () => false;"),
    ('app: P only always (0.6.70)', M, "const noVideo = pictureGate(parked, pictureDriving);", "const noVideo = () => parked.moving();"),
    ('gate: the picture always', Y, "return !on() && moving;", "return false;"),
    ('gate: P only always', Y, "return !on() && moving;", "return moving;"),
    ('gate: the parked rule not asked while on (a lost gear signal forgotten)', Y, "const moving = parked.moving(); return !on() && moving;", "return !on() && parked.moving();"),
    ('setting read inverted', M, "const pictureDriving = () => settings.get(PICTURE) !== false;", "const pictureDriving = () => settings.get(PICTURE) === false;"),
    ('default off', 'json', None, None),
    ('migration leaves a broken value', Y, "typeof get(PICTURE) === 'boolean' ? [] : [[PICTURE, true]]", "[]"),
    ('migration turns a saved off on', Y, "typeof get(PICTURE) === 'boolean' ? [] : [[PICTURE, true]]", "get(PICTURE) === true ? [] : [[PICTURE, true]]"),
    ('migration never applied', M, "moves.forEach((w) => settings.set(w[0], w[1]));", ""),
    ('typing follows the picture setting', M, "if (parked.moving()) {", "if (noVideo()) {"),
    ('off: a red light shows the picture (speed only)', K, "return speed > 0 || !inP(stage, sel);", "return speed > 0;"),
    ('off: a lost speed signal keeps the picture', K, "if (speed === null || (strict && now() - at > staleMs)) return strict;", "if (speed === null) return strict;"),
]


def copy(d, parts):
    for p in parts:
        shutil.copytree(os.path.join(repo, p), os.path.join(d, p), symlinks=True)


def edit(d, rel, old, new):
    p = os.path.join(d, rel)
    s = open(p, encoding='utf-8').read()
    assert s.count(old) == 1, ('anchor', rel, old)
    open(p, 'w', encoding='utf-8').write(s.replace(old, new))


def default_off(d):
    for rel in ('apps/jap_ridetube/app.json', DIST + 'kit/app-spec.json'):
        p = os.path.join(d, rel)
        j = json.load(open(p, encoding='utf-8'))
        hit = [s for s in j['settings'] if s['key'] == 'picture_driving']
        assert len(hit) == 1 and hit[0]['default'] is True, ('default anchor', rel)
        hit[0]['default'] = False
        json.dump(j, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


def run(name, prepare, test, timeout):
    d = tempfile.mkdtemp(prefix='mut-picture-')
    try:
        prepare(d)
        try:
            r = subprocess.run(['node', os.path.join(d, test)], capture_output=True, text=True, timeout=timeout, cwd=d)
            out = (r.stdout + r.stderr).strip().splitlines()
            hit = r.returncode != 0 and any('AssertionError' in l for l in out)
            why = next((l.strip() for l in out if 'AssertionError' in l or 'message' in l), out[-1] if out else '')
        except subprocess.TimeoutExpired:
            hit, why = False, 'timed out (inconclusive)'
        return hit, ('CAUGHT ' if hit else 'MISSED ') + name + ' :: ' + why[:200]
    finally:
        shutil.rmtree(d, ignore_errors=True)


if not app:
    src = open(os.path.join(repo, K), encoding='utf-8').read()
    jobs = []
    for name, old, new in PARKED:
        assert src.count(old) == 1, ('anchor', name)
        jobs.append((name, lambda d, o=old, n=new: (copy(d, ['kit']), edit(d, K, o, n)), 'kit/tools/test_parked.js', 60))
    workers = 1
else:
    if not os.path.exists(os.path.join(repo, DIST + 'app.js')):
        sys.exit('dist/jap_ridetube is not built: python3 kit/tools/build.py jap_ridetube first')
    for rel, twin in TWIN.items():     # the built copies are the sources as they are (an English build copies them)
        assert open(os.path.join(repo, rel), 'rb').read() == open(os.path.join(repo, twin), 'rb').read(), ('stale build', twin)
    jobs = []
    for name, rel, old, new in APP:
        def prepare(d, rel=rel, old=old, new=new):
            copy(d, ['apps', 'kit', 'dist/jap_ridetube'])
            if rel == 'json':
                default_off(d)
            else:
                edit(d, rel, old, new)
                edit(d, TWIN[rel], old, new)
        jobs.append((name, prepare, 'kit/tools/test_ridetube.js', 420))
    workers = 3
with ThreadPoolExecutor(workers) as ex:
    results = list(ex.map(lambda j: run(*j), jobs))
for hit, line in results:
    print(line)
caught = sum(1 for hit, _ in results if hit)
print('%d of %d mutants caught' % (caught, len(results)))
sys.exit(0 if caught == len(results) else 1)
