# Car day: apps outside RideTube Plus

RideTube Plus keeps its own list in `apps/ridetube_plus/src/docs/CAR-DAY-SAFETY.md`. This file is for the other apps
that bring a root component of their own.

## Car Logs 0.1.0 (adam_carlogs, helper adam-carlogs-d)

What it is: [apps/adam_carlogs/README.md](../apps/adam_carlogs/README.md). It gathers the same read-only evidence as
`tools/car-logs.sh` (including the head-unit sleep sections) without SSH and without RideTube Plus. Nothing on the car
changes but one file in RAM (`/run/adam-carlogs-d/`) and one firewall rule while it is offered.

Installing it is itself a Store update (the head-unit sleep problem shows after Store updates): **write down the time
of the install** so the evidence can be read against it.

### Install

- [ ] Store > Car Logs > Install. The Store installs the helper **adam-carlogs-d** with it (a root tool: its socket
      and template unit, the files under `/var/opt/adam-carlogs-d`). Write down the time.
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
| systemd names an Accept=yes unix connection `<n>-<pid>-<uid>`, closes a second one, leaves no instance or process after | claudius-vm, systemd 255 (job 12062036 `vm-systemd-proof.txt`) |
| The idle footprint from the unit files | `test/adam_carlogs/units.test.js` |
| The car's systemd instance naming, recmgr and the per-connection exit, tm_oap_app reaching the socket, the phone reaching 8473 | Untested: this section |
