# Car Logs changelog

## 0.1.0 (2026-12-06)

- New app: Collect logs for Claude as its own app, so it works with RideTube Plus not installed (the head-unit sleep
  problem it is for predates RideTube). Park, press Collect, scan the QR code with the phone on the car's Wi-Fi
  hotspot, download one .tar.gz; the car deletes it after the download or 10 minutes.
- New helper adam-carlogs-d 0.1.0 (a root tool the Store installs with the app): socket-activated, one process per
  connection of the app (systemd Accept=yes), so idle there is no process, no timer and nothing on the network. Only
  the Car Logs app's uid (the kernel's, through systemd, against MainApp's registry) may use it. The collection and
  the one-shot share are RideTube Plus's carlogs.js (service 0.5.81), copied byte for byte: read-only, redacted,
  capped, the file in RAM only, a one-shot token, one firewall rule (tag adam-carlogs-d, port 8473) only while served.
