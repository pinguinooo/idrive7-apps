# Adding an app

An app is a folder under `apps/` with its own entry in `mgu-repo.json`. The check script and the test runner
find it by listing `apps/`; the Store lists it from its entry.

## Steps

1. `cp -R apps/_template apps/<new_id>`.
2. Edit `apps/<new_id>/app.json`: `id` (the folder name), `title`, `description`, `version`, `loggingId`,
   `signals`, `screens`, `settings`.
3. Replace `apps/<new_id>/icon.png` (the template's is a placeholder, a copy of the Shift Lights icon).
4. Write `main.js` (and any modules next to it). Delete `README.md` from the copy or replace it with the app's own
   (what it does, settings, safety, status).
5. Add its entry to `components` in `mgu-repo.json`: a copy of another kit app's entry (`adam_shiftlights`) with
   its own `id` and `path` ("Which tools an app needs" below).
6. Optional: unit tests in `test/<new_id>/*.test.js` (the runner finds them).
7. Run `NODE=/path/to/node8 tools/check.sh`. Fix everything it reports.
8. Test it in the emulator (below), commit, run `node tools/store-content.js origin/main HEAD` (only the new app
   should be listed, "One app per update" below), push `main`. The Store picks up the new commit.

## Ids and versions

- `id` is the folder name, matches `[a-z0-9][a-z0-9_-]{0,63}`, and is global on a head unit: use the prefix
  `adam_` so it cannot collide with a BMW app id (`store`, `x_call`) or another source's app. `apps.test.js`
  fails when `id` differs from the folder name, or two apps share an id or `loggingId`.
- `version` is `x.y.z` (semver). Bump it on every change you want cars to update to. With the same version a
  commit that changes what the app is made of still shows as an update (a new revision, its short sha), so the
  bump is for people reading it.
- `loggingId` is a 4-character log tag, unique per app (BMW uses `OA1x`, upstream `OA93` to `OAA2`; the template
  uses `OAT0`, Shift Lights `OAD1`).
- A folder starting with `_` is never an app (an id cannot start with `_`), and `_template` has no entry, so the
  Store never lists it. Park a work-in-progress folder under a name starting with `_` too: the tests ask for an
  entry for every other folder in `apps/`.

## Icon

`apps/<id>/icon.png`: PNG, 140 x 140, at most 128 KiB (the Store's limit; the car's app list shows 140 x 140).
The self-check tests it. Draw it as SVG in `kit/icons/<id>.svg` and render it with
`python3 kit/tools/render_icons.py --tile <id>` (needs Pillow and headless Chromium), or supply your own PNG.

## Node 8 rules

The car runs Node 8. In `apps/<id>/*.js` use none of: `?.`, `??`, `import`/`export`, class fields, object
spread or rest in object literals, `Array.prototype.flat`/`flatMap`, optional catch binding, `Object.fromEntries`,
`String.prototype.matchAll`. `tools/check.sh` runs `node --check` on every app file, which only proves the syntax
under a real Node 8 (it warns when run under another). Pass `NODE=/path/to/node8`.

## Crash-loop safety

The platform treats a crash as a fault: an app's first crash wipes its data folder, its second uninstalls it, and
three MainApp deaths within about 33 seconds make it delete every app and its data. So:

- Nothing may throw out of a callback. The kit exits the app on an uncaught exception. Wrap every callback
  (samples, timers, settings changes, button clicks, draw loops, socket events) so an error is logged and counted,
  never thrown (the template's `guard`; Shift Lights' `safety.js`).
- Stop on repeated errors: after N errors in a short window, the app stops what it is doing (Shift Lights: 5
  in 10 seconds stop all output) and says so on screen, but keeps running.
- Give the owner kill switches, fastest first: a setting that turns the output off, a `DISABLE` file in the app's
  data folder (log its path at start), and Remove in the Store. Default anything that touches the cluster or HUD to
  off until the owner picks it.
- Never restart or kill an app or MainApp by hand while testing on a car; never reinstall an app that crashed,
  remove it with the Store.
- Bad saved settings fall back to defaults and log once; never throw.
- Demo or fake data must never reach the car's cluster or HUD.

## Which tools an app needs

Each app's entry in `mgu-repo.json` names its tools in `requires`: every kit app needs the GPU renderer and the
controller gate (`idrive7-renderd`, `mgu-inputgate`), and an app adds its own beside them (Car Logs' helper). The
entry's `requires` replaces any `requires` in `app.json`. An entry is `id`, `kind: "app"`, `path`, `manifest`,
`icon`, `mguHmi`, `requires` and the kit's `build`; `test/store_content.test.js` checks the layout with the Store's
own rules.

The kit build's `shared` is `["kit/runtime", "kit/platform", "kit/tools"]`: an install downloads the app's folder,
those and the build script, not the whole repo. An app whose build reads anything else in the repo needs it added
there (else the Store's first build fails and it builds again from the whole repo); the test builds each kit app
from exactly those files.

A tool that no other source has can be listed here too: a folder `native/<tool id>` holding its `component.json`
and every file it installs, prebuilt (a repo-tree tool has no build step), and a `components` entry
`{ "id": "<tool id>", "kind": "tool", "path": "native/<tool id>" }`. An app that requires it gets it from this repo
first. RideTube Plus brings its service and Node.js 22 this way (`native/`, `apps/ridetube_plus/README.md`). Car Logs brings its socket-activated
helper `adam-carlogs-d` this way (`native/adam-carlogs-d/README.md`).

## One app per update

The car's Store shows an installed app as updated when its version goes up, and also, at the same version, when
anything it is made of changes: its folder, its own entry in `mgu-repo.json`, and the shared paths and build script
its build names (mgu-updater, the content of a repo-tree component). So with one entry per app:

- a change in `apps/<id>/` or to that app's entry shows that app only; a new app's entry shows nothing else;
- the kit's icons and notices, `docs/`, `test/` and `tools/` show nothing;
- a change to `kit/runtime`, `kit/platform` or `kit/tools` shows every kit app (M Track, Shift Lights, Engine
  Vitals, Car Logs): that code is built into each of them, so each one does change.

Before a push, `node tools/store-content.js origin/main HEAD` prints what the car will show (exit 1 when an app
with an unchanged version is listed). One exception the layout cannot help: an app installed by a Store older than
0.8.33 has no content on record; the Store fills it in only while `mgu-repo.json` is still the file it was installed
at, and after that the app shows an update at every new commit until it is installed once more.

## An app that keeps another source's id

When two sources list one id, the Store builds a repo-tree app whose folder is named for its id under another id
(`<id>2`) so both install. An app that must keep the other source's id lives in a folder named otherwise, with
its own `components` entry: the Store then lists it as `<id>@<source>`, refused while the
other source's app is installed and installed under the id itself once that app is removed. RideTube Plus does
this (`apps/ridetube_plus`, id `jap_ridetube`, the only id RideTube's service answers); `test/ridetube_plus` keeps
it so.

## Testing in the emulator

The emulator is upstream's, not in this repo (it needs the app's own build):

1. `git clone https://github.com/cauliflowermossgrape/idrive7-apps` next to this repo, and link or copy your app:
   `ln -s <this repo>/apps/<id> idrive7-apps/apps/<id>`.
2. In the clone: `python3 kit/tools/build.py <id>` then `node kit/tools/emu.js <id>`, open http://localhost:8077.
   It rebuilds on each save. Its docs: `docs/emulator.md` in that clone.
3. Click through every screen and setting, set the signals to extremes and to nothing, and read the app log for
   `error in` lines. Node 22 runs the emulator; keep the app code Node 8 (the check script proves that).
4. Stop the emulator when done.

Nothing here talks to a car. First installs on a car follow the owner's car-day checklist.
