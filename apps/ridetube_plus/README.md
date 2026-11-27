<img src="icon.png" width="70" alt="RideTube Plus icon">

# RideTube Plus for iDrive 7

Online video on the BMW iDrive 7 head unit (MGU), for the [mgu-store](https://github.com/robertnisipeanu/mgu-store):
a fork of [RideTube](https://github.com/JustAnotherPU/ridetube) 0.6.7 (GPL-3.0-or-later, see `NOTICE`) with three
changes:

- **Picture while driving**, a setting, on by default: the picture shows in every gear and at any speed. Off, it
  shows only in P at exactly 0 km/h with fresh gear and speed signals; anything else plays the sound with an
  audio-only view. Typing a search needs P either way. Video the driver can see while moving is illegal in many
  places (New York: VAT 375(24)); the app does not decide that for you.
- A dark look the app draws itself: a top bar with search and the account, page chips, video cards, a watch page.
- A note when the car has no internet (from the Store's uplink); the page loads again once it is back.

Everything else is RideTube's: sign-in on the car, feeds, search, chapters, SponsorBlock, downloads, the sound
through the car's media player. RideTube's own README, with the fork's notes on top, is `src/README.md`.

## Status

Nothing of this fork has run on a car yet. It is tested in software only (`src/README.md`, "This fork", and the
parked test steps in `src/docs/CAR-DAY-SAFETY.md`).

## Install

RideTube Plus keeps RideTube's app id, `jap_ridetube`: RideTube's service `jap-ridetube-d` answers only that id.
App ids are global on the car, so RideTube Plus takes the RideTube app's place and uses RideTube's service and tools.

1. In the Store: Settings, **Add source** `JustAnotherPU/ridetube`, follow **Releases**, and install **RideTube**.
   The Store adds its service `jap-ridetube-d`, `jap-node22` and the renderer and tools they need. Check that a
   video plays.
2. Store, RideTube, **Remove**. Keep `jap-ridetube-d` and `jap-node22`.
3. Add this repo as a source (the repo's README, "Install an app"). RideTube Plus is listed as
   `jap_ridetube@<this source>`, version 0.6.71. While RideTube's own app is installed it shows
   `jap_ridetube is already installed from ...` and does not install.
4. Install **RideTube Plus**. The head unit builds it from `src/` with its own oap-sdk.

The Store lists it as RideTube Plus; on the car the app keeps the fork's own title and tile
(`src/apps/jap_ridetube/app.json` and `icon.png`). Updates come from this repo's `main` only.

Back to RideTube: remove RideTube Plus, then install RideTube from its source. To uninstall everything, sign out in
the app first (`src/README.md`, "Uninstall"), then remove the app, `jap-ridetube-d` and `jap-node22`.

## How this folder works

| Path | What |
|---|---|
| `src/` | the fork's whole tree, unchanged: its own app kit, the app (`src/apps/jap_ridetube`), RideTube's service, decoder and touch tool sources (`src/native`), its tests and tools |
| `store.json` | what the Store lists: id, version (always the same as `src/apps/jap_ridetube/app.json`), title, description |
| `icon.png` | the Store's icon (drawn from `kit/icons/ridetube_plus.svg`); the car's tile comes from `src/apps/jap_ridetube/icon.png` |
| `NOTICE` | licence, upstream credit and the commits this is made from |

`mgu-repo.json` lists it as a component of its own (the `apps/*` pattern excludes this folder): built by
`src/kit/tools/build.py jap_ridetube` with the oap-sdk the Store makes in `src/oap-sdk`, which leaves
`src/dist/jap_ridetube@<version>.tgz`; it requires `jap-ridetube-d` 0.5.8, `mgu-render` 0.6.11 and `mgu-inputgate`
1.0.0, as RideTube's own catalog does. The folder is not named `jap_ridetube` on purpose: the Store builds an app
whose folder is named for its id under another id (`jap_ridetube2`) beside another source's app of that id, and the
service refuses that one. `test/ridetube_plus` checks all of this; `tools/check.sh` checks the app and its kit
under Node 8. The fork's own tests (Node 18 or newer, Python 3.12, ffmpeg) are in `src/` (`src/README.md`, "Build and
test on a computer").

To update: replace `src/` with the fork's new tree
(`git -C <fork> archive <commit> -- . ':(exclude)kit/tools/.font-cache' | tar -x -C src`), set `store.json`'s version
to the app's, put the new commit in `NOTICE`, and run `tools/check.sh`.
