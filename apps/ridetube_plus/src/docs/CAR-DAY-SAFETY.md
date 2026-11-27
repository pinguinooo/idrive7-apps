# Car day safety: YouTube (RideTube fork, jap_ridetube 0.6.71)

The first install of this fork on the G01 X3 (iDrive 7). Parked the whole time, in P, about 30 minutes. Nothing in
this repo has touched the car yet (written 2026-11-27, Picture while driving added the same day). Tick each box on the day. Every step ends with its undo, so
stopping at any step leaves the car as it was before that step. Stop at the first step that does not pass and send
what it asks for.

## 0. Before the car

- [ ] Do this after the head-unit sleep bisect (S0 to S2 in `~/Documents/Projects/iDrive-Apps/docs/CAR-DAY-SAFETY.md`),
      so a new root service can't muddy that result.
- [ ] The package: `car-day/jap_ridetube@0.6.71.tgz` in this folder, sha256
      `7002e7ac0dc1adfa6bd5e9bf8a2878893eedc0f1d45ba0d071a16b0a11e597e8` (`shasum -a 256` to check). Copy it to a USB stick
      (FAT32 or exFAT) into a folder named `oap` at the stick's root: `oap/jap_ridetube@0.6.71.tgz`, nothing else in it
      (not the older 0.6.70).
      It was built on claudius-vm with every test green but one upstream service test that also fails on upstream's
      own commit (`test_audio_flatten`, the VM's ffmpeg). It ships without `node_modules/oap-sdk` on purpose: the
      car's deploy tool makes that from the car's own copy of BMW's SDK.
- [ ] Your phone's hotspot works.

## 1. Power, internet, crash-loop rules

- [ ] Engine running (or the battery charger on), P, parking brake on.
- [ ] Phone hotspot on. MGU Store > Settings > **Wi-Fi**: join it until the Store says `Online`.
- Never kill an app or MainApp process by hand: a hand kill counts as a crash.
- Restart only through the Store (Settings, Restart head unit), at most once, then wait 2 minutes.
- Never reinstall an app that crashed: remove it.
- Why: three MainApp deaths in about 33 s make the platform delete every app and its data.

## 2. Step A, the trivial one: upstream RideTube as it ships

This proves the service, the renderer and the sound on this car before the fork is involved.

- [ ] Store > Settings > **Add source** `JustAnotherPU/ridetube`, follow **Releases** (type only `owner/repo`).
- [ ] Install **RideTube** (0.6.7). The Store adds `jap-ridetube-d`, `jap-node22`, `mgu-python`, `mgu-render` 0.6.11+,
      `mgu-deploy` 0.7.0 and `mgu-inputgate` with it.
- [ ] Open RideTube > menu > **Health check**. Photo the rows.
- [ ] Search, play one video: picture on the screen, sound from the speakers. Close it (the player's Close).
- Undo: Store > RideTube > Remove (and the tools it added, if you stop here).

## 3. Step B: remove the upstream app only

- [ ] Store > RideTube > **Remove**. Keep `jap-ridetube-d` and `jap-node22`: the fork uses that same service.
- Why: app ids are global on the car and the fork keeps the id `jap_ridetube` (the service only answers that id), so
  the Store refuses the fork while upstream's app is installed ("jap_ridetube is already installed from ...").
- Undo: Store > RideTube > Install.

## 4. Step C: install the fork from the stick

- [ ] Plug the stick in. Within about 5 s the Store lists the stick (`usb:<label>/oap`) with **YouTube** 0.6.71.
- [ ] Install it. Expect the Store's line `prepared jap_ridetube 0.6.71: marked local-only, node_modules/oap-sdk generated
      from ...`. Every running app restarts once: normal for any app install.
- [ ] If the Store refuses it, photo the message and stop. Do not try it more than once.
- Undo: Store > YouTube > Remove, then Step B's undo.

## 5. Step D: open it

- [ ] Apps menu: a tile **YouTube** with a plain red triangle. Open it: the top bar (the red triangle and the word
      YouTube, the search box, the account circle), the chips (Home, Subscriptions, Watch later, Playlists, ...).
- [ ] The knob: turn it through the chips and the cards (the card it is on gets a white frame), push to play.
- [ ] Menu > **Health check**: the same rows as in Step A.
- Undo: none needed (Back leaves).

## 6. Step E: the picture in P, N, D and R with Picture while driving on, then once with it off, foot on the brake

- [ ] The setting: the account circle (top right) opens the menu; at its end, under two lines ("Video the driver can see
      is illegal in many places (New York: VAT 375(24))." and "The app does not decide that for you."), the switch
      **Picture while driving (off: only in P)** is ticked (on is the default). Photo the three lines if any is cut off.
- [ ] In P, play a video: the watch page shows the picture in its box within a few seconds, title and channel under
      it, Up next on the right.
- [ ] Shift to **N**: the picture stays, the sound plays on. Then **D**, standing (the red-light case): the picture stays.
      Then **R**: the camera takes the screen; once it lets go, the picture is there. Back to **P**.
- [ ] Once with it off: menu > untick **Picture while driving**, back to the video. In P the picture shows. Shift to
      **N**: within about a second the picture goes, the screen says "Audio only · not in Park", the sound plays on.
      Back to **P**: the picture comes back.
- [ ] If, with it off, the screen says "No gear signal from the car yet" while in P: shift P > N > P once. If it stays,
      this car does not give apps the gear: off, the picture never shows (the safe side); on, it does not matter. Send
      the app's log lines that start with `parked check:` and `picture while driving:`.
- [ ] Tick **Picture while driving** again (on is how you asked for it).
- [ ] Full screen: the corner button at the bottom right of the video box. Back: the arrow top left, or the button at
      the bottom right.
- Undo: the player's **Close**; the switch back to how you want it.

## 7. Step F: no internet

- [ ] Turn the phone's hotspot off. Within about 5 s: "No internet: connect the phone hotspot", with the Store's reason
      under it (a note on an empty page, a strip at the bottom over a page with videos).
- [ ] Hotspot back on: the note goes and the page loads again.
- Undo: hotspot on.

## 8. Step G: the Media menu, photos only

- [ ] With a video playing in P, open the iDrive **Media** menu. Photo the source list, the now-playing screen and the
      cluster.
- What to expect: the sound is the car's active entertainment source (BMW's own OAP media source) with the video's
      title and picture on the media screen and the cluster, as upstream and a community probe saw on their cars. Not
      seen on this car yet, and which name the source row shows is unknown: the photo answers both. There is no
      separate "YouTube" source row: iDrive 7 does not let apps register a new named source.
- Undo: none needed.

## 9. Step H, optional, read-only over SSH: BMW's own menu entry ids

Only for a later "YouTube" launcher inside the Media menu. Nothing changes on the car.

- [ ] `ls /usr/lib/oap-mainapp/preinstalled_apps/`, then for each folder there
      `grep -o '"insertion[A-Za-z]*" *: *[0-9]*' /usr/lib/oap-mainapp/preinstalled_apps/<folder>/rhmiData/application.json`.
      Save the output and send it.
- Never guess such an id: an app entry under a wrong one can crash MainApp in a loop (rule 1).

## 10. Stop at once (Close, then Store > YouTube > Remove) if

- with Picture while driving **off**, the picture shows in N, D or R, or while the car rolls (on, it is meant to);
- the HMI or the sound misbehaves, or anything BMW shows is covered;
- the Health check fails again and again, or the app crashes (remove it, never reinstall it).

## 11. Undo everything

- [ ] In the app: Sign out (or revoke "YouTube on TV" at myaccount.google.com/permissions).
- [ ] Store > YouTube > Remove. Then either Store > RideTube > Install (upstream back), or remove `jap-ridetube-d` and
      `jap-node22` too.
- [ ] Before locking the car: Close the video (its decoder keeps a log open on `/var/opt` while a video is up).

## 12. Proven on the desk vs untested until the car

| Item | Status |
|---|---|
| Picture while driving on (the default): the picture at 50 km/h, in D at 0 km/h, R, N, rolling, with no gear signal yet and with a lost speed signal | Proven: `kit/tools/test_ridetube.js` (the app's frames, the decoder told to show it) and `tools/shoot.js` frames 04, 09, 10 |
| Picture while driving off: the picture only in P at 0 km/h; D at 0 km/h, R, N, any speed, no gear yet, unknown values, a lost signal (also one lost while the setting was on): sound only; switching it takes effect at once | Proven: `kit/tools/test_parked.js` (park mode) and `kit/tools/test_ridetube.js` (no video op in D, R, N, rolling or with a quiet speed signal; the gate with the real parked rule); deliberate breaks caught: 11 of 11 in the parked rule, 13 of 13 on the app's side (`tools/mutate_parked.py`, `--app`) |
| The setting saved: a first install, upstream's or 0.6.70's settings.json, a broken value or file come out on; a saved off stays off | Proven: the real app started on each saved file (`kit/tools/test_ridetube.js`, saved settings) |
| Typing a search needs P whatever the setting says | Proven: `kit/tools/test_ridetube.js` (WP10, the setting on, D at 0 km/h: no keyboard) |
| The settings text in the HMI menu (the switch's label and the two lines above it, in each language) | Untested: the HMI draws it (the package's string tables carry it, checked); Step E photographs it |
| The gear signals exist on this car and reach apps (`statusGearboxDrive`, `DataPowerTrain2`) with the values the code expects (P 1, R 2, N 3, D 4) | Untested: Step E (it matters only with the setting off). Shift Lights subscribes to the same interface, but its values on this car were never logged. With the setting off anything unexpected keeps the picture off, and the log's `parked check:` lines show the raw values |
| The YouTube-style screens (top bar, chips, cards, watch page, full screen, audio-only view, no internet, sign in) | Proven in software renders of the renderer stream (`tools/shoot.js`, 15 frames, byte-identical on the Mac and claudius-vm; RideTube sends no renderer animations, so these are the animations-off render); the car's renderer draws them on the GPU |
| Touch and knob reach every control | Proven in the stubbed head unit (every target reached by turning) |
| Install from a stick with the SDK generated on the car | Untested: Step C (the Store's documented `oap/` route and its deploy tool's package preparation) |
| Sound, title and picture on the media screen and cluster | Untested on this car: Step G |
| The no-internet note follows the Store's uplink | Proven against a status file; untested with the real uplink: Step F |
