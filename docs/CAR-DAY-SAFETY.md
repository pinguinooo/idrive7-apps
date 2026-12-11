# Car day: apps outside RideTube Plus

RideTube Plus keeps its own list in `apps/ridetube_plus/src/docs/CAR-DAY-SAFETY.md`. This file is for the other apps
that bring a root component of their own.

## Car Logs 0.2.0 (adam_carlogs, helper adam-carlogs-d)

What it is: [apps/adam_carlogs/README.md](../apps/adam_carlogs/README.md). It gathers the same read-only evidence as
`tools/car-logs.sh` (including the head-unit sleep sections) without SSH and without RideTube Plus. Nothing on the car
changes but one file in RAM (`/run/adam-carlogs-d/`) and one firewall rule while it is offered.

Installing it is itself a Store update (the head-unit sleep problem shows after Store updates): **write down the time
of the install** so the evidence can be read against it.

The sleep plan these captures serve is section S of the car-day list (iDrive-Apps `docs/CAR-DAY-SAFETY.md`).

### Install

- [ ] Store > Car Logs > Install. The Store installs the helper **adam-carlogs-d** 0.2.0 with it (a root tool: its
      socket and template unit, the files under `/var/opt/adam-carlogs-d`). Car Logs is not on the car yet, so this
      is a first install. Write down the time.
- [ ] The helper's socket starts only when the head unit starts again (recmgr reads its new entries at boot; a car
      sleep is not a start). Before that the app says "The Car Logs helper is not running yet". Store > Settings >
      Restart head unit, once, then wait 2 minutes, then go on.

### Parked flow (in P)

- [ ] If your phone's hotspot is giving the car internet, turn it off: this needs no internet, and the phone must
      join the car's Wi-Fi instead. Turn on the car's own Wi-Fi hotspot in iDrive.
- [ ] Open **Car Logs**. It asks "Collect the car's logs into one file for your phone?": press **Collect**.
- [ ] "Collecting..." for up to about two minutes, then a QR code with three steps and "Address <ip>:8473 · turns off
      by itself in 10 min". "Waiting for the car's Wi-Fi hotspot" instead: the hotspot has no address yet; the file is
      kept 10 minutes and the code shows once it has one.
- [ ] On the phone: join the car's hotspot, scan the code with the camera. The page "Car logs for Claude" opens: tap
      **Download the logs**, then **Save car-logs-<date>.tar.gz** (iPhone: Files > Downloads).
- [ ] The car screen says "Downloaded. The file is gone from the car." Send the file to Claude. Turn your phone's
      hotspot back on if the car needs internet.

### What the 0.2.0 capture answers (for Claude reading the archive)

- How the stop before this start ended: `files/var/opt/mgu-deploy/last-shutdown` ("<boot id> crash|normal <uptime s>"),
  `files/var/opt/mgu-render/hmi-shutdown` ("<boot id> hmi|other|none") and `files/var/opt/waze-on-cluster/shutdown`
  ("<boot id> running|failed|stopped ... up <s>"). A mark with the previous boot id means that shutdown reached the
  read-only step; no mark for it means it was cut or reset before.
- Why this start happened: commands.txt "head-unit start: reset reason, boot time, filesystem" (`ABL.reset=`,
  `bootmode=`, `btime`, the ext4 error counters of /var/opt, watchdog bootstatus, pstore), "head-unit start: kernel
  filesystem and reset lines" (journal recovery at mount) and "systemd: the shutdown units in this boot"
  (`var-opt-rw.service` started in this boot means a resume happened).
- What happened around the stop: `files/var/opt/waze-on-cluster/journal/journal-*-shutdown.log` (the kept journal of
  a shutdown) and the `/run` ring.
- Who kept the unit awake: "wakeup sources" (`/sys/class/wakeup` counters, debugfs `wakeup_sources`).
- What changed and when: "installed: tools, apps and when each changed" (each tool's `versions/<v>` times and
  `current`, each app's folder times, mgu-deploy's drop-ins, the snapshots with their `created` and `command`).
- Every app's and tool's own lines: `files/var/opt/public/oap/oap_<uid>/data/*.log*`, `files/var/opt/<tool>/log/`.
- The whole `var-opt-ro.service` with every drop-in (0.1.0 cut it at 40 lines).

### What each message means

- "Could not collect the logs: only the Car Logs app may use this": the helper did not find Car Logs' uid in MainApp's
  registry, or another uid asked. Photo it; remove and reinstall Car Logs once.
- "... the helper could not tell which app asked": this car's systemd does not name connections `<n>-<pid>-<uid>`.
  Car Logs cannot work on this firmware as built (it fails closed). Photo it and stop.
- "... the helper stopped": the helper process ended before the share was over (photo it; the journal has
  `adam-carlogs-d@...` lines).
- "... not allowed to reach the helper": the app may not open the socket (group tm_oap_app). Photo it and stop.
- "... no answer": nothing came back in 150 s. Press Collect once more; a second time, stop.
- "... the server did not start" or "... the file: ...": the helper could not hand the file over. Photo it.
- "The Car Logs helper is not running yet": the socket is not up. Still there after that restart (Store > Settings >
  Restart head unit, then 2 minutes): Store > remove Car Logs, install it again, restart the head unit the same
  way once.

### After-checks (read-only; over SSH if you are on it anyway, or from a second collection's `commands.txt`)

- [ ] no car-logs file left: `ls -la /run/adam-carlogs-d/` lists only `ctl.sock`;
- [ ] no firewall rule left: `nft -a list chain ip filter input | grep -c 'comment "adam-carlogs-d"'` prints 0;
- [ ] nothing new open on /var/opt: `for p in /proc/[0-9]*; do ls -l $p/fd 2>/dev/null; done | grep -E 'car-logs|adam-carlogs'`
      prints nothing;
- [ ] the helper idle: `systemctl list-units 'adam-carlogs-d@*' --no-legend` prints nothing,
      `systemctl is-active adam-carlogs-d.socket` prints `active`, `pgrep -f carlogsd.js` prints nothing;
- [ ] without SSH, a second collection's `commands.txt`: under "processes" exactly one `carlogsd.js` (the one
      collecting), under "files open on /var/opt" no `adam-carlogs` line.
- [ ] RideTube Plus untouched if installed: `nft -a list chain ip filter input | grep -c jap-ridetube-d` as before.

### Stop and undo

- Turn off on the page ends the share at once; leaving the app ends it too (the helper goes with the connection).
- Stop at once and remove if anything else on the car behaves differently after the install.
- Undo: Store > Car Logs > Remove, then Store > adam-carlogs-d (Car Logs helper) > Remove. Nothing stays on /var/opt;
  the socket goes with its unit.

### Proven on the desk vs untested until the car

| What | Where proven |
|---|---|
| The flow, the one download, every way out deleting the file and removing the rule, uid refusals, no RideTube needed, RideTube's rule and files untouched | `test/adam_carlogs/helper.test.js` (Node 8, the real helper under an Accept=yes-like harness) |
| 0.2.0's files and sections on a fake head-unit tree: missing, unreadable and linked files named, never a failure; the redaction; the caps and their order; read-only commands only | `test/adam_carlogs/collect.test.js`, `collect_020.test.js` |
| systemd names an Accept=yes unix connection `<n>-<pid>-<uid>`, closes a second one, leaves no instance or process after | claudius-vm, systemd 255 (job 12062036 `vm-systemd-proof.txt`) |
| The idle footprint from the unit files | `test/adam_carlogs/units.test.js` |
| The car's systemd instance naming, recmgr and the per-connection exit, tm_oap_app reaching the socket, the phone reaching 8473; 0.2.0's files present and readable on the car, debugfs readable, the redaction on real journals, the archive's real size and time | Untested: this section |

## Engine Vitals 0.2.1 sleep guard (adam_vitals, kit `diag.js` + `condition.js`)

What it is: the kit stops every engine and gearbox request (UDS through the body module's gateway) 60 s after the
head unit says nobody is using it (its power mode off: any `*_USER_OFF` mode, sleep delay, power down) or the car says
it is locked and left (its state 1 to 3), and sends again as soon as the head unit is on, the ignition is on or someone
is in the car. With the ignition on or the engine running (state 7 or more) a switched-off screen stops nothing, so an
auto start-stop stop at a light changes nothing. Ported from upstream idrive7-apps `91a8036` (mgu-store issue 361:
requests after locking kept another owner's car awake and logged 801C16, 8040D2, 8040C6 and 030E43).

**What to expect.** The 2026-12-09 car log does not point at Engine Vitals for the head unit's cold boots (it ran
through nine good sleeps, and the head unit goes down 0 to 26 s after the cluster, before the 60 s grace ends). **The
head unit sleeping again is not expected from this update.** The guard is battery and network hygiene; the proof that
it works is the log lines in S3, not the head unit sleeping.

Logs: RideTube Plus > Collect logs for Claude (or Car Logs if installed); the app's log is `adam_vitals.log`. Every
step below changes nothing permanent: the guard lets go by itself when the car is used again.

- [ ] **S0. Before installing, read only.** Fault Scanner (installed): read the body module / gateway (BDC) and the
      engine unit (DME) fault memories. Write down 801C16, 8040C6, 8040D2 and 030E43 with their counts and dates.
      **Do not clear them.**
- [ ] **S1. Install.** Store > Engine Vitals > Update (0.2.1), and nothing else in this Store session. This is a Store
      session: write down the time. It changes Engine Vitals and its kit, so do it as a step of its own in the
      head-unit sleep bisect (iDrive-Apps `docs/CAR-DAY-SAFETY.md` section S), never in the same session as one of its
      undo steps. The same release lists Shift Lights 0.4.7, M Track 0.1.8 and RideTube Plus 0.6.74 (with its service
      0.5.82): each is a Store session of its own, later (iDrive-Apps CAR-DAY-SAFETY 0f and M019;
      `apps/ridetube_plus/src/docs/CAR-DAY-SAFETY.md` Steps J and K). Shift Lights 0.4.7 adds car-signal subscriptions
      only (boost, torque, pedal, lateral g, units; no diagnostic requests), and its HUD gauges default on. Car Logs (if
      installed) shows an update with the same version number: the shared kit changed; updating it is optional.
- [ ] **S2. Parked, ignition on, engine off, Engine Vitals open for 1 minute.** Collect logs. Expect:
      `sleep guard: the head unit FULL_ON_USER_ON` (or another on mode, or its number) and `sleep guard: the car's
      state 7`. No `the car's state` line at all: this car does not send its state to the app, and the guard works on
      the head unit's power mode only. Write it down and go on.
- [ ] **S3. The controlled proof.** Engine off, ignition off, stay in the car with the door closed. Switch the head
      unit off with its on/off button. Wait 2 minutes. Switch it on, open Engine Vitals, collect logs. Expect, in order:
      - `sleep guard: the car's state 5` and `sleep guard: the head unit <a *_USER_OFF mode or its number>`;
      - about 60 s later: `sleep guard: requests stopped (the head unit is off) so the car can sleep`;
      - after switching on: `sleep guard: the head unit FULL_ON_USER_ON` and `sleep guard: requests resumed (N held)`
        with N above 0 (N = requests that were held, not sent);
      - the engine values come back within about 30 s.

      No OFF line for the head unit: the button does not change the power mode on this car. Note the raw line and
      skip to S4.
- [ ] **S4. Drive, with an auto start-stop stop at a light.** Engine Vitals keeps updating through the stop and the
      restart. Collect logs after the drive: no `requests stopped` line between the start and the end of the drive.
      A `requests stopped` line while driving: stop using Engine Vitals, collect logs and send them. The car is not
      affected either way: only Engine Vitals' engine values pause.
- [ ] **S5. Lock the car and walk away, key out of range, 2 minutes.** Next time, collect logs before driving. Expect
      `sleep guard: the car's state 1`, `2` or `3`, or an OFF line for the head unit. `requests stopped` may not appear:
      on this car the head unit goes down before the 60 s grace ends, and then nothing is sent anyway.
- [ ] **S6. A week later, read only.** Fault Scanner again for the four codes of S0. Clearing them is Adam's call.

**Stop and undo.** Store > Engine Vitals > Remove stops every request it makes. The app's `DISABLE` kill file (its
path is in the log at start) stops all engine and gearbox reads within 2 s. Going back to 0.2.0 is not offered by the
Store.

| What | Where proven |
|---|---|
| No request 60 s after the head unit is off (state 5) or the car is locked (either state copy); resumes on ignition, head unit on or someone in the car; never with state 7 or more (start-stop stop, screen off while driving); the wall clock set back an hour changes nothing; a car that sends neither signal reads as before | `test/kit/diag_sleep_guard.test.js` (the kit), `test/adam_vitals/sleep_guard.test.js` (Engine Vitals on the real kit link) |
| The guard removed, never holding, without the ignition exemption, with no grace, or on the wall clock: each fails the checks | `test/kit/diag_sleep_guard_mutant.test.js` |
| The app starts and subscribes in the emulator | the Engine Vitals emulator sweep (the emulator sends no UDS, so it cannot show requests stopping) |
| What this car sends for its state and power mode, whether its catalog has `vehicleConditionNoCrc`, the lines above on the car | Untested: this section |
