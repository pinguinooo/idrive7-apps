# RideTube

## This fork (local, one car)

A local fork of RideTube for one BMW G01 X3 (iDrive 7), modified 2026-11-27. Upstream: `JustAnotherPU/ridetube` at
commit `fbd895390e56c15d42774b4ad6e34e9ad7e3b58a` (main, 2026-11-26, "README: link the write-up"), app 0.6.7. This
repository has no remote and is not published. App version 0.6.74, app id `jap_ridetube` (kept: the service
`jap-ridetube-d` only answers that id). Service: upstream's works for everything but Read aloud, Collect logs for
Claude and Music, which need this fork's `jap-ridetube-d` 0.5.82 (upstream 0.5.8 plus `say` / `hush`, `collect_logs`
and `music` / `play` `audio`).

What changed against upstream:

- **Picture while driving, a setting, on by default.** The video shows in every gear and at any speed. Switched off
  (the app's menu, the settings at its end: "Picture while driving"), the picture shows only while the selector is in
  P (VehicleInformation `statusGearboxDrive` / `DataPowerTrain2`, the same signals the car's other apps read), the
  speed reads exactly 0 km/h and both signals are fresh; D, R or N (a red light in D included), any speed above 0, no
  gear reading yet, an unknown value or a lost signal then play the sound on with the audio-only view and the reason.
  The gear and speed reading runs either way. A saved value that is not true or false comes back on. The upstream
  "Video while driving" setting and its disclaimer are removed. Code: `apps/jap_ridetube/main.js` (`noVideo`),
  `apps/jap_ridetube/yt.js` (`drivingGate`, `migrateSettings`), `kit/runtime/parked.js` (`park: true`); tests:
  `kit/tools/test_parked.js`, `kit/tools/test_ridetube.js`, `tools/mutate_parked.py`.
  Video the driver can see is illegal in many places, including New York (VAT 375(24)); the app does not decide that for you.
- **Typing while driving, a setting, on by default.** The HMI's keyboard (the Search page's Type a search, the menu's
  Search, Subscriptions' Search channels) opens in every gear and at any speed. Off, it is 0.6.71's rule exactly
  (stricter than upstream's speed-only one): only in P at 0 km/h with fresh signals, else "Typing works only in P
  (Park)" and no keyboard. The same gate as the
  picture (`drivingGate`), its own switch (`noTyping` in main.js). Typing while driving is restricted in many places
  too; the app does not decide that for you.
- **Read aloud, a setting, off by default** (needs this fork's service 0.5.80; an older one: presses play as before,
  and the app says what it needs once). On, a video tile's first press says its title through the car's speakers and
  the page says "Press again to play"; the second press on it plays it (every video page and Up next). The watch
  page has a speaker at the end of the title and podcast mode a Read aloud button: they say the title playing, and
  stop it while it speaks. Nothing is said unasked. The service pauses a playing video for the speech and resumes it
  where it was (as the app's own pause and resume), through the same BMW media source as the video's sound: on the
  car, `tts.js` (jap-node22) speaks with eSpeak NG compiled to WebAssembly (voices for the app's ten languages; Hangul,
  Han or Cyrillic text gets its own voice) into an MP3 that the player says. Code: `apps/jap_ridetube/main.js`
  (`pressVideo`, `sayTitle`), `apps/jap_ridetube/yt.js` (`speak`, `hush`), `native/jap-ridetube-d/ytd.js` (`say`),
  `native/jap-ridetube-d/tts.js`, `native/jap-ridetube-d/tools/build_tts.sh`.
  **Voice search is not possible** on iDrive 7 for an app like this: apps get no microphone (their uids are not in the
  car's audio group), BMW's speech system offers apps only intents of its own grammar over SOME/IP (no dictation
  text), and its dictation runs on BMW's servers through the signed-in ConnectedDrive telematics. BMW's own voice for
  prompts is not offered to apps either, hence the synthesizer on the car.
- **A YouTube-style dark look**, self-drawn: `#0f0f0f` background, white and grey text, red accent, a top bar with
  the search box and the account, a row of chips for the pages, video cards (thumbnail, length, round channel
  initial, two lines of title, channel, views and age), a watch page (the video in a 16:9 box with its controls,
  title, channel row, the actions and Up next) and a full-screen view. The mark is a plain red play triangle beside
  the word YouTube; the tile icon is the plain red triangle. No YouTube logo artwork is used.
- **No internet** (the car has no cellular data of its own here; a phone hotspot joined through the MGU Store's
  Wi-Fi): when the Store's uplink (`/run/mgu-uplink/status.json`) says it is not online, pages say "No internet:
  connect the phone hotspot" with the uplink's reason, and the page loads again once it is back.
- **Collect logs for Claude** (2026-12, a menu entry; this fork's service 0.5.81, cap `carlogs`): the car gathers, read-only,
  what idrive7-apps' `tools/car-logs.sh` reads over root SSH (cluster-render, the apps' logs and settings, the Store's
  logs, mgu-deploy's state, the journal, the processes, the head-unit sleep sections) into one `.tar.gz` on `/run`,
  redacted as a log report, and serves it once to a phone on the car's own Wi-Fi hotspot: the page shows a QR code,
  the phone downloads the file, the car deletes it (or after 10 minutes). No SSH into the car. Code:
  `apps/jap_ridetube/carlogs.js`, `native/jap-ridetube-d/carlogs.js` (`collect_logs` in `ytd.js`); tests:
  `kit/tools/test_ridetube.js` and idrive7-apps' `test/ridetube_plus/carlogs*.test.js`. Steps:
  [docs/CAR-DAY-SAFETY.md](docs/CAR-DAY-SAFETY.md), "Collect logs from the car".
- **Music** (2026-12-09, a chip after Home and a menu entry; this fork's service 0.5.82, cap `music`): YouTube Music's
  catalogue inside the app. Search music (the HMI's keyboard, under Typing while driving), Liked songs, the account's
  playlists and mixes, a search's songs, albums and artists; an album, an artist, a playlist or a mix opens as its
  songs. A song plays the sound only (no picture and no video fetched, so no picture rule): `ytfetch.py --audio-only`
  writes a tagged `audio.m4a` and the car's own media player plays it, as a video's sound, so the media screen, the
  cluster's title and the steering wheel's next and previous work as they do for videos. The player is the audio-only
  view titled Music (previous / next song, the bar seeks, Repeat, Up next). A list plays on by itself, the app shown or
  hidden, then YouTube Music's radio after the last song; a song YouTube refuses shows why and the next plays (three in
  a row stop). What works anonymously and was proven against music.youtube.com on 2026-12-09: search, albums,
  artists, radio, and playing free songs (AAC or Opus, no DRM). Unproven until the car: Liked songs and mixes with the
  car's TV sign-in (its token on YouTube Music's web client may be refused; the page says so for mixes). Not possible
  or not built: Premium audio (256 kbps), tracks limited to Music Premium or a region, the account's own uploads,
  downloading songs, YouTube Music's own history (plays go to the account's YouTube history as videos do). Labels say
  plain "Music", no YouTube Music artwork. Code: `apps/jap_ridetube/music.js`, `main.js` (`play`, `songNext`,
  `relatedNext`, `drawPodcast`), `yt.js` (`musicSearch`, `openMusic`, `loadRadio`, `loadMixes`, `ev_music`),
  `native/jap-ridetube-d/ytmusic.js`, `ytd.js` (`music`, `play` `audio`, Liked songs `LM`), `ytfetch.py --audio-only`;
  tests: `kit/tools/test_ridetube.js` (Music), `native/jap-ridetube-d/test/test_ytd.js`, `test/test_ytfetch.py`,
  `tools/test_sequences.js`, `tools/mutate_music.py`; screens: `tools/shoot.js` 20 to 29. Steps:
  [docs/CAR-DAY-SAFETY.md](docs/CAR-DAY-SAFETY.md), Step J.
- **From upstream** (2026-12-09, cherry-picked from RideTube after this fork's base, authors kept): the sound fixes
  after a pause, a resume or a call (`d4454aa`, `5281ec8`, `4bbb808`, `d4c3fd4`), the volume pill's 0-100 visual volume
  (#27, `494f19a`), Korean atlases in pieces (#28, `a0bc78e`, `0151c37`), the cluster's and head-up display's list of
  the video playing and the next 5 (#25, `acfca42`, resolved by hand onto Music) and the touchpad pointer over a
  full-screen video (`578589b`, the kit `display.js` part only). Not taken: the Comments / Gemini side pane, Polish,
  upstream's docs and version bumps. "Music" shows once in the car's menu, and Liked songs show artists without
  " - Topic". Tests: `tools/mutate_upstream.py`; CHANGELOG, 0.6.74.
- The app's title on the car is "YouTube".

Not possible on iDrive 7: a separate source named "YouTube" in the car's Media menu. Apps cannot register a new
named media source there (the car's audio manager refuses a new source); the sound already plays through BMW's own
OAP media source, so the car's media screen and the cluster show the video's title and picture while it plays.

Trademark: "YouTube" and a look close to YouTube's are Google's brand. Fine on your own car; anything published
would need another name and look (and YouTube's terms bar unofficial clients from using its name).

**Publishing:** this fork is GPL-3.0-or-later like RideTube. Giving the package or the code to anyone requires the
complete source of this fork to be public under the same licence, with `LICENSE`, `THIRD_PARTY_LICENSES` and the
notices kept.

First install and the parked test steps: [docs/CAR-DAY-SAFETY.md](docs/CAR-DAY-SAFETY.md).

## RideTube (upstream README)

Upstream's own text, about upstream 0.6.7: where it differs (the picture while driving, its settings, the look), This
fork above is what this repository does.

[English](README.md) · [简体中文](README.zh-CN.md)

RideTube shows in English, French, Dutch, German, Spanish, Italian, Portuguese, Russian, Simplified Chinese or Korean
(Language setting). Chinese translation by 小白151
(JackieZ123430). The [Chinese guide](README.zh-CN.md) includes setup, playback settings, and font coverage.

Write-up: [RideTube on Everything Patched](https://everythingpatched.com/posts/ridetube/).

> **Experimental and unofficial.** RideTube is an unofficial client for YouTube. It is not affiliated with,
> endorsed by or sponsored by Google or YouTube. Use it at your own risk. You are responsible for following
> YouTube's Terms of Service and the laws of your country, and for using it safely: by default the picture
> shows only while the car is parked.

| | |
|---|---|
| ![Home](docs/media/home.png) | ![Player](docs/media/player.png) |
| Home: your shelves, Continue watching first | The player, with chapters on the progress bar |
| ![Podcast mode while driving](docs/media/driving.png) | ![Sign in](docs/media/signin.png) |
| While driving: the sound plays on, no picture | Sign in with a code on your phone |

Rendered on a computer with demo data (Blender open movie titles), not photographed in a car.

RideTube plays videos on the BMW iDrive 7 head unit (MGU), installed from the MGU Store. Everything runs on
the car, over the car's own internet connection:

- **Home**, **Subscriptions**, **Watch later**, **History** and your **Playlists**, once you sign in on the car
  with the TV device sign-in (a code to enter on your phone; RideTube never sees your password).
- When a list runs out, the first related video plays after a 5 s countdown. The steering wheel's next button
  skips a segment, a video or a chapter, or goes to a related video.
- Search, channel pages, chapters, the video quality and fill or fit for the picture.
- Skip segments from [SponsorBlock](https://sponsor.ajay.app) (sponsors, self-promotion, intros and similar).
- The sound plays through the car's own media player.
- While driving, the picture is replaced by a podcast view (title, progress, controls) and the sound plays on.
  The picture comes back when the car is parked again.
- Videos stream. The head unit fetches about 2 minutes ahead of where you are, keeps that part in RAM (a few
  tens of MB at most) and drops what you have watched, so stopping after five minutes uses about five minutes of
  data. A far seek, forward or back, usually starts playing in a second or two.
- **Download** in the player keeps a video on the car until you remove it (press **Downloaded**). Downloads play
  with no internet, from **Library** on the rail or **On this car** on Home, signed in or not. One downloads at a
  time, never while a video plays, and only with at least 4 GB free on the head unit.
- A setting can download the 3, 5 or 10 newest Subscriptions videos by itself, only on Wi-Fi and only signed in.
  It is off by default. Those videos go once watched.
- Signed in, what you watch goes to your YouTube history, as on a TV.
- **Send logs to the developer** (in the menu, and on the error screen when a video fails) sends RideTube's
  recent service log and the health check result once, after you confirm, with the account details and the
  videos you watched removed. The health check lines carry no IP or MAC address, video id or title. You get a
  short code to add to your GitHub issue. Nothing is sent otherwise.
- **Health check** (in the menu) checks the service and its tools, the internet connection, free space and the
  car's audio service, one row per check.

## Requirements

- A BMW with iDrive 7 (MGU, `ID7`) and the [MGU Store](https://github.com/robertnisipeanu/mgu-store) installed.
- The car online through the Store's uplink (`mgu-uplink`).
- Installed for you as requirements, so keep their sources in the Store: from the Store's own source, the
  renderer `mgu-render` 0.6.11 or newer, `mgu-deploy` 0.7.0 and `mgu-python` 1.0.2; from the Store's default
  `cauliflowermossgrape/idrive7-apps` source, the controller gate `mgu-inputgate` 1.0.0.

## Install

In the MGU Store, add the source

```
JustAnotherPU/ridetube
```

and pick **Releases** when the Store asks what to follow. Type only `owner/repo`: the Store refuses a `:releases` at the end.

Then install RideTube. The Store installs its service (`jap-ridetube-d`, the player, the yt-dlp fetcher and the
video decoder) and `jap-node22`, the Node.js 22 that the service runs on, with it. Since 0.4.0 this source carries
`jap-node22` itself (the same file as `JustAnotherPU/mgu-apps` publishes), so you no longer need to add mgu-apps.

Optional, on iDrive 7: Full-width touch (`mgu-render-id7-touch`, from this source) lets RideTube use the strip
at the screen's left edge where the car's back arrow usually is, for a wider rail and tiles. Without it RideTube
keeps out of that strip. Health check's width row says which one you have.

## Settings

- **Language**: Auto (follows the car's language when RideTube has it, else English), English, Français,
  Nederlands, Deutsch, Español, Italiano, Português, Русский, 中文 or 한국어. YouTube's language and country follow the car's iDrive language setting (on Auto; the
  country always), so feeds and search match what the car is set to.
- **Video while driving**: off by default. Leave it off unless the car is coded for video in motion and only
  passengers can see the screen. Switched on, it first shows a disclaimer and counts only once you press I agree;
  Cancel turns it off again. You use it at your own risk: RideTube's authors are not responsible for any misuse,
  accident, fine or damage. It takes effect only once switched on while the car is parked: pressed while driving,
  the picture stays off until the next stop.
- **Fill the screen**: off by default (black bars); on, the picture is cropped to fill the screen.
- **Video quality**: auto (720p on Wi-Fi, 480p on phone data), 720p, 480p or 360p.
- **Show members-only videos**: off by default. A channel can also be hidden from its page.
- **Show Shorts**: off by default.
- **SponsorBlock**, per category: skip, show a Skip button, or off.
- **Parked: pause when the 12 V battery is under** 60, 65 (default) or 70 %, or never.
- **Sign in** / **Sign out** in the app's menu.

The parked check reads the car's speed. A reading older than 5 seconds counts as driving.

## Tested on

| | |
|---|---|
| Car | BMW X5 xDrive45e (G05), iDrive 7 (MGU, ID7 HMI), firmware P18_23w44.2-1-3 |
| Internet | the Store's uplink over home Wi-Fi and an iPhone hotspot |

One car only so far. Reports from other cars are welcome in the issues.

## Known limits

- yt-dlp breaks now and then when YouTube changes. With "Update yt-dlp by itself" on (the default), the service
  fetches the newest yt-dlp release on the car, checked against the release's sha256 sums, daily and after a play
  fails; off, a fixed RideTube release brings a new yt-dlp (see `native/jap-ridetube-d/README.md`, "Updating
  yt-dlp").
- H.264 or VP9 (profile 0), up to 720p with 30 fps preferred, decoded on the head unit's GPU. Videos offered
  only in other formats (AV1, HDR) do not play.
- Signing in uses the TV device sign-in that YouTube's TV apps use. The client id is read from YouTube's TV
  page when you sign in; RideTube ships none.
- The switch from the first seconds of sound to the full file may be heard as a short break.
- A wrong head unit clock. If the head unit's date is earlier than this release's day, the clock is wrong for
  sure. RideTube then skips one TLS check, the certificate's dates, so videos still play. The certificate must
  still come from a trusted authority and name the right host. The app warns you once, and the menu says "Wrong
  clock" until you set the car's date and time. The risk while it lasts: someone who holds an old, expired
  certificate of YouTube or another host RideTube uses, with its private key, and can reach the car's traffic,
  could pose as that host. Thumbnails do not show while the clock is wrong. See
  `native/jap-ridetube-d/README.md`, "Security notes".
- RideTube's service runs as root. Its control socket is open only to the RideTube app's own user. If the
  service cannot read which user that is on a fresh install, the socket is open to every app until it can; see
  `native/jap-ridetube-d/README.md`, "Security notes".

## Uninstall

1. In RideTube, **Sign out** (or later, remove "YouTube on TV" at https://myaccount.google.com/permissions):
   uninstalling deletes the sign-in from the car, but Google keeps the grant until it is revoked.
2. In the MGU Store, uninstall **RideTube**, then its service `jap-ridetube-d`. A bad update can be undone in the
   Store while the previous version is kept.

## Layout

| Path | |
|---|---|
| `apps/jap_ridetube` | the app (Node 8, the iDrive's own app runtime) |
| `kit/` | the idrive7-apps app kit, trimmed to the modules RideTube uses |
| `native/jap-ridetube-d` | the service on the car: player, fetcher, account, search, thumbnails |
| `native/ytdec` | the H.264 decoder that draws into the renderer's video layer |
| `native/mgu-render-id7-touch` | Full-width touch, the optional Store tool that gives apps the screen's left edge |
| `tools/release.py` | lays out the Store catalog (`catalog.json` and its assets) |

## Build and test on a computer

```sh
node kit/tools/test_runtime.js && node kit/tools/test_life.js && node kit/tools/test_parked.js \
  && node kit/tools/test_qr.js
(cd native/jap-ridetube-d && node test/test_ytd.js && node test/test_thumb.js && python3.12 -I test/test_ytfetch.py)
(cd native/ytdec && make test && make target)     # make target needs Docker
node tools/test_sequences.js --seed 1     # command sequences against the service (stop, quality, pause, seek during a start)
tools/check_node8.sh     # the car runs ytd.js and the app on Node 8: node --check in the node:8 image (Docker)
```

`kit/tools/test_ridetube.js` runs the app itself (the picture and typing rules, Read aloud, the saved settings) only
against a built `dist/jap_ridetube`, and `build.py` wants an `oap-sdk` folder, which is not in this repository. Without
the build those tests say `skipped`, the last line counts them, and `REQUIRE_DIST=1 node kit/tools/test_ridetube.js`
fails instead; `python3 tools/mutate_parked.py . --app` needs the build too. For the tests alone (never for a package
that goes on a car) a placeholder SDK is enough, since the stubbed head unit never loads it:

```sh
mkdir -p oap-sdk && echo 'module.exports = {};' > oap-sdk/index.js \
  && echo '{"name": "oap-sdk", "version": "0.0.0-placeholder", "main": "index.js"}' > oap-sdk/package.json
python3 kit/tools/build.py jap_ridetube && REQUIRE_DIST=1 node kit/tools/test_ridetube.js
python3 tools/mutate_parked.py . && python3 tools/mutate_parked.py . --app
```

A release needs an `oap-sdk` folder extracted from a BMW app you own (`node kit/tools/extract_sdk.js
<javascript/app.js of a BMW app>`; never commit it), then:

```sh
python3 kit/tools/build.py jap_ridetube && node kit/tools/test_ridetube.js
export MGU_STORE=<a clone of the MGU Store>
(cd native/jap-ridetube-d && ./build.sh)      # jap-node22 is built in github.com/JustAnotherPU/mgu-apps
python3 tools/release.py      # dist/release/ (with mgu-apps' jap-node22, sha256-pinned): upload every file to a GitHub release tagged "catalog"
```

The tests need Node 18 or newer, Python 3.12 and ffmpeg.

## Translations

The app's menus come in English, French, Dutch, German, Spanish, Italian, Portuguese, Russian, Simplified
Chinese and Korean. Pull requests that add a language are welcome, and I will merge them. If you would rather not do it
yourself, open an issue that names the language you want.

To add one:

1. Copy `kit/runtime/locales/fr.json` to `kit/runtime/locales/<code>.json`, where `<code>` is the two-letter
   language code (`sv` for Swedish, `pl` for Polish). Keep the keys, which are the English text, and translate
   the values.
2. Keep every `{placeholder}` as it is. A key with `|` in it is a plural: write the singular and the plural form,
   separated by `|`.
3. Keep the rail names (Home, Subs, Later, Playlists, History) short: each has about 90 pixels.
4. Add the language to the Language setting in `apps/jap_ridetube/app.json`: its code and its own name
   (`["sv", "Svenska"]`).
5. Run `node kit/tools/test_runtime.js`. It checks that every string has a row, that the placeholders match and
   that the fonts have every letter.

Auto and the car's menu for RideTube pick up the new language by themselves. A language that needs more than
two plural forms, or letters outside the Latin fonts, takes a little more work in the code: say so in the pull
request and I will help.

## Contributors

Thanks to everyone whose code is in RideTube:

- @cars-done: your playlists on the rail, Cyrillic text, touch seeking, the video's title and picture on the
  cluster and the media screen, the steering wheel's next and previous buttons, and Repeat.
- @alexarghir98: Romanian ș ț, and accented letters the fonts lack drawn as their base letter.
- @marilykinson-glitch: the History and Liked feeds, related videos, the Shorts handling, the dropout recovery
  and the command-sequence tests, from their fork.
- @JackieZ123430 (小白151): the Simplified Chinese translation.
- @Asksket: Close ends the video and goes back to the list.
- @istt1899: the HTTP and SOCKS5 tunnels used for the MGU Store's proxy, from their fork.
- @7amoody1985: streaming the playing video in a window that follows playback, and seeks and resumes that start
  where you are, from #20.
- @jaimeen77-cmyk: the Korean translation and the Hangul font.

## License

GPL-3.0-or-later, Copyright (c) 2026 JustAnotherPU ([LICENSE](LICENSE)). Parts come from others under their
own licences (the app kit: MIT; parts of `native/ytdec`: GPL-3.0-or-later; yt-dlp: Unlicense, fetched at
build time; SponsorBlock data: CC BY-NC-SA 4.0): see [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES).
