# Changelog

## App 0.6.74 and service 0.5.82 (local fork, 2026-12-09)

Music: YouTube Music's songs inside RideTube, the sound only.

- A Music page (a chip after Home and a menu entry, both only with service 0.5.82, cap `music`): Search music (the HMI's
  keyboard under Typing while driving, as every search), Liked songs, your playlists and your mixes, a search's songs,
  albums and artists; an album, an artist, a playlist or a mix opens as its songs (`apps/jap_ridetube/music.js`).
- A song plays the sound only: no picture, so no picture rule and no video fetched (the service's `play` `audio`,
  `ytfetch.py --audio-only`: a tagged `audio.m4a`, no ytdec). The player is podcast mode titled Music with the album
  under the title; its big previous / next skip songs, the bar seeks. The car's media player, the cluster's title and
  the steering wheel work as for videos.
- A song's list plays on by itself, with the app shown or hidden, then YouTube Music's radio after the last one (`/next`
  `RDAMVM<id>`); Repeat plays the song again. A song YouTube refuses (Music Premium only, region) shows its reason and
  the next one plays; three in a row stop it; no internet stops it at once.
- Search, albums, artists and radio go to music.youtube.com anonymously. Liked songs and mixes use the TV sign-in's
  token: Liked songs tries the TV client's `VLLM`, then YouTube Music's `FEmusic_liked_videos`; mixes `FEmusic_home`. Both
  are unproven with a real account; a refusal says so ("Your mixes are not offered for this sign-in").
- Not built: Premium audio, uploads, downloading songs, YouTube Music history, repeat of a whole list.
- Fixed in the service: a quality change sent while a new play was stopping the old video restarted the old one and
  cancelled the new play (videos too).
- Long song or video titles: the album or chapter line shows only where it clears the title's second line (the chapter
  overprint on videos was older than Music). A text that fits its own box is no longer cut by a float rounding (the
  scrub time, Up next, the toast; older than Music too).
- The description says "only in P and stopped" (no km/h). No new setting, so no settings migration.
- Chinese: 8 characters added to `ridetube-zh-CN.json` (`tools/add_zh_glyphs.py`; the old glyphs byte for byte).
- Tests: `test_ridetube.js` (Music model, Music in the built app), the service's `test_ytd.js` (13 more),
  `test_ytfetch.py`, `test_sequences.js` (song scenarios); `tools/mutate_music.py` (service and `--app` mutants);
  `tools/shoot.js` adds 11 Music frames.
- From upstream RideTube (its 0.7.1 / service 0.5.12), taken by cherry-pick onto this build (authors kept, each with
  its upstream SHA):
  - The sound after a pause: a resume while paused past the 60 s head, before its first tick, waits for `audio.m4a`
    instead of giving the head again with a setTime past its end (`d4454aa`; it also makes the health check load the
    yt-dlp update the fetches use, shown as "(updated)").
  - The car keeping our source on a connection of its own after a pause (`connect` answers `E_ALREADY_EXISTS`, silence
    until play was pressed again): that connection goes and ours is made anew (`5281ec8`; a new play's first time event
    is no longer dropped right after the last play's).
  - A refused sound (`E_NOT_POSSIBLE`) is asked again after 1, 2, 3 and 4 s, 10 s in all (`4bbb808`).
  - A call or nav prompt during the head-to-full audio switch no longer skips the sound ahead (`d4c3fd4`).
  - The volume pill shows the car's 0-100 visual volume of MainSink (#27, Robert Nisipeanu; `494f19a`).
  - Korean text: tall glyph atlases go to the GPU in pieces (#28, jaimeen77-cmyk; `a0bc78e`), only atlases over 2048
    rows (`0151c37`).
  - The cluster and the head-up display list the video or song playing and the next 5 (#25, cars-done; `acfca42`,
    resolved by hand onto Music: `play` keeps `audio` and adds `next`, a quality restart keeps both, a Read aloud clip
    gets no list, a song's own item has no " - Topic").
  - The touchpad's pointer shows over a full-screen video (the kit `display.js` part of `578589b`).
  - Not taken: the Comments / Gemini side pane (Adam's call), the Polish catalog, upstream's README, guide and photos,
    and its version bumps (the fork keeps 0.6.74 / 0.5.82: neither has shipped).
- "Music" shows once in the car's menu: its own entry; the old video-search suggestion "Music" is gone (five
  suggestions, an empty slot hidden).
- Liked songs and playlist songs show the artist without YouTube's " - Topic" (tiles, the player, the cluster's list);
  the raw name stays where hidden channels match.
- Tests: `test_ytd.js` 6 more for the ported fixes with Read aloud, a song and a quality restart, and 1 for the time
  throttle; `test_ridetube.js` (the menu, Liked songs, `next`, the touchpad pointer); `tools/mutate_upstream.py`
  (service, `--app`, `--kit`); `tools/shoot.js` adds `21b-music-liked-songs` and `30-volume-pill`.

## App 0.6.73 and service 0.5.81 (local fork, 2026-12-06)

Collect logs for Claude, and fixes from a code review.

- Collect logs for Claude, a new menu entry (the service's cap `carlogs`, command `collect_logs`, `carlogs.js`): the car
  gathers, read-only, what idrive7-apps' `tools/car-logs.sh` reads over SSH (its sleep sections too) into one
  `.tar.gz` on `/run`, redacted as a log report, and serves it once to a phone on its own hotspot through a QR code;
  the file is deleted after the download or 10 minutes. Nothing else changes on the car but one firewall rule while
  it is served. Needs service 0.5.81. `docs/CAR-DAY-SAFETY.md`, "Collect logs from the car".

- The 12 V battery guard goes by speed alone. It asked the picture rule's P, which the car only sends when the selector
  moves, so with the engine off and no shift since the app started it never paused.
- Typing while driving off: the P rule is asked again right before the HMI's keyboard opens (the HMI takes seconds to
  get there), from Search and from Search channels. A car that left P meanwhile gets the note, no keyboard.
- What's new shows once more within 0.6, with a first line: Picture and Typing while driving are on by default, Settings
  turns them off. An update from RideTube 0.6.7, 0.6.70 or 0.6.71 switched them on without a word.
- A saved Picture or Typing while driving that says off in words ("false", "off": a hand edit) is off, not the default on.
- The Up next countdown waits while Read aloud says a title or a tile waits for its second press.
- Read aloud's busy and failed notes show in the audio-only view and over the full-screen video too. Its "needs
  RideTube service 0.5.80" note waits for the service's hello, and is due again after a reconnect.
- Where the HMI runs the screen, the video follows the picture rule in the same frame, not up to 250 ms later.
- The parked rule (`kit/runtime/parked.js`): a gear field that has answered and then sends a value the app does not
  know counts against P. A field that never sent a known value is still no opinion.
- The keyboard must be ready within 20 s or the press ends with "The keyboard did not open"; a second press while one is
  opening is ignored; Search channels says a failed keyboard on the page.
- The gear interface is optional in `app.json`: a unit without it installs the app (with a switch off: sound only, no
  keyboard).
- Tests: `test_parked.js` pins the 5 s windows itself and four more threshold cases; `mutate_parked.py` has 17 parked
  mutants; `test_ridetube.js` says `skipped` and fails under `REQUIRE_DIST=1` when the app is not built.

## App 0.6.72 and service 0.5.80 (local fork, 2026-11-27)

Typing works while driving unless you switch it off, and the car can read a video's title to you.

- A new setting, Typing while driving, on by default: the keyboard for a search or a channel search opens in every
  gear. Off, it is the old rule exactly: only in P at 0 km/h. The settings add a plain line: typing while driving is
  restricted in many places too.
- A new setting, Read aloud, off by default. On, the first press on a video says its title through the speakers and the
  second plays it. The watch page and the audio-only view get a button that says the title playing. A video playing
  pauses while its title is spoken and goes on where it was. Needs service 0.5.80.
- Service 0.5.80: `say` and `hush`. The text is spoken on the car by eSpeak NG (in jap-node22) into an MP3 that the car's
  media player says, the video paused for it and resumed after. The install check makes it say "ok" once.
- Voice search isn't possible: apps on iDrive 7 get no microphone, and BMW's dictation runs only in its own cloud.
- Saved settings: anything that is not on or off comes back as the default (Read aloud off).

## App 0.6.71 (local fork, 2026-11-27)

The picture shows in every gear and at any speed, unless you switch it off.

- A new setting, Picture while driving, on by default: the picture shows in P, N, D and R and while the car moves.
  Off, it is 0.6.70's rule exactly: the picture only in P at 0 km/h with fresh gear and speed signals, the sound only
  otherwise, with the reason on screen.
- The settings show two plain lines above it: video the driver can see is illegal in many places (New York: VAT
  375(24)), and the app does not decide that for you.
- Typing a search still needs P, whatever the setting says.
- A saved value for the setting that is not on or off (a hand edit, a broken file) comes back on; a saved off stays off.

## App 0.6.70 (local fork, 2026-11-27)

A local fork for one car: the picture only in P, a YouTube-style look, a no-internet note for the phone hotspot.

- The picture shows only in P at 0 km/h with fresh gear and speed signals; anything else plays the sound only and
  says why ("Audio only · not in Park", "No gear signal from the car yet"). "Video while driving" is gone.
- The look: a top bar with search, page chips, video cards, a watch page with Up next, a full-screen view.
- "No internet: connect the phone hotspot" from the MGU Store's uplink status, the page loading again once online.
- Title "YouTube", a plain red play triangle as the icon.

## App 0.6.7 and service 0.5.8

Repeat for a music video on repeat, and RideTube in Korean.

- Repeat is in the player's overlay (middle left, beside Close), in the podcast view's header while driving, and in the menu (Repeat on / off). It is also a setting and stays on until you switch it off.
- With Repeat on, the service plays the video again from 0:00 when it reaches the end, instead of ending it. There is no "Preparing", no Up next, and no new YouTube lookup. The audio, already complete on the car, plays again from the start. Of the video, only its first minutes are fetched again, because the car keeps just a window of it in memory. A downloaded video loops with nothing fetched at all.
- Repeat needs service 0.5.8. With an older service the control doesn't show.
- Fixed in the service: a stop that came while a resumed (or looped) video was restarting the car's player left a wait behind. The next video's first time update then went to that wait, so the video skipped its resume point.
- Translated into all the app's languages.
- RideTube now speaks Korean: menus, settings, the car's own RideTube menu and the phone remote page. Pick 한국어 under Language, or leave it on Auto with iDrive set to Korean. Korean video titles now draw with a Korean font.

## App 0.6.6 and service 0.5.7

Video playback uses less of the car's processor, and when the car's player refuses the sound at the start, the service tries once more.

- The video is no longer scaled up to the screen size before it is drawn. On phone data the stream is 854x480, and each frame used to be enlarged 2.25 times and padded with black bars on its way to the screen. Now the frame keeps the video's own size and the app draws it where the picture was. Measured parked on an 854x480 video, the decoder went from about 18.6 % to 15 % of a core, with no dropped frames.
- After a minute of pause the video decoder closes its session. Before, it woke up hundreds of times a second with nothing to decode, which cost about 4 % of a core for the whole pause. The paused picture stays on screen.
- A RideTube page that isn't changing is redrawn every 100 ms instead of every 16 ms. It goes back to full speed as soon as something moves or you touch the screen.
- Some cars refuse the sound with an "ITEM_UNPLAYABLE" error just after a video starts, before any of it has played. The service now waits 2 seconds and gives the player the same file again. A second refusal, or one later in the video, still shows the error. We don't know the cause yet, so this may not help every time.
- "Send logs" reports now name the audio stream the car got (format, codec, sample rate, channels) and the size of each file handed to the player, to help find that cause.

## App 0.6.4 and service 0.5.4

Resuming a video now picks up where you last stopped, even if that was on another device.

- A video starts at the later of two points: where you left it in the car, and where YouTube has you from your phone, tablet or TV. Before, the car's own position always won, so a video you had watched further on an iPad started again at the older point saved in the car.
- Videos opened from Continue watching carry no YouTube position. When you are signed in, the service now looks the video up in your YouTube history and waits at most 2.5 seconds for it. Signed out, or with no answer in time, the video starts where the car left it.
- A video you finished in the car but are partway through on YouTube resumes at YouTube's point instead of at the start.
- The resume notice is now two buttons. "Resumed at 22:40" keeps playing from there and closes the notice, and "Start over" goes back to the beginning. Before, the whole notice was one button, and pressing it always started over.
- The notice stays 10 seconds instead of 5, which leaves time to choose.

## App 0.6.3

- Video while driving now stays available when the app restarts while the car is moving, for example after an update
  or a head unit restart. Before, the passenger lost the picture until the car had been parked once, which looked as
  if the setting had switched itself off. Switching the setting on while moving still doesn't count until you park,
  and switching it off still works at once. If the setting was already on before this update, the picture is there
  right after it, even while driving.

## App 0.6.1 and service 0.5.3

RideTube can now use the proxy set in the MGU Store, for networks that block YouTube (#21).

- Set the proxy in the MGU Store (Settings → Proxy, or its phone page): `http://host:port` or `socks5://host:port`,
  with `user:password@` if the proxy needs one. RideTube reads the Store's setting and has no proxy address of its own.
- RideTube has a new setting, "Use the MGU Store's proxy". Until you change it, it is on when the Store has a proxy
  and off when it doesn't. After you switch it yourself, your choice stays. Off goes direct and leaves the Store's
  proxy alone.
- The proxy also does the name lookups, so the car's DNS doesn't matter. TLS still runs end to end to YouTube.
- If a proxy is set and can't be used (wrong setting, proxy down, password refused), RideTube fails with an error that
  names the proxy. It does not fall back to a direct connection. Diagnostics shows the proxy in the DNS and TLS rows.
- Log reports leave out the proxy's address, user name and password.
- The HTTP and SOCKS5 tunnels come from @istt1899's fork, and the parser for the setting from the MGU Store
  (mgu-updater's `tunnel.js`).
- Service 0.5.3 also includes the voice assistant pause from 0.5.2 (below), which was never released on its own.

## Service 0.5.2

- A root-only pause for a voice assistant on the car (Majordome) while it listens: SIGWINCH does what the app's
  pause does if a video plays, SIGUSR2 resumes it only if that pause is still the hold's (not after the user's own
  pause, stop or new play). A hold not released within 150 s resumes by itself. The daemon writes its pid to
  /run/jap-ridetube-d/ytd.pid once both listeners are in. The app's ctl socket is not touched.

## Service 0.5.1

Videos now stream while they play instead of being downloaded whole. This builds on @7amoody1985's work in #20.

- The service fetches only the part of the video around where you are watching, up to 2 minutes ahead and at most
  48 MB, and drops what is behind. Before, every play fetched the whole video, so a long video cost its full size in
  mobile data even if you watched five minutes of it.
- A far seek, ahead or back, starts from that point. On a 10 Mbit link, a seek to minute 50 of a 67 minute video had
  not started after 20 minutes; it now plays in about 2 s once the audio is in.
- The video part sits in RAM, in a 256 MB tmpfs of which about 6 to 20 MB is used while playing. With less than
  600 MB of memory free on the head unit it goes to flash instead and works the same way. The audio file stays on
  flash.
- Flash writes per play drop from the whole video (up to about 500 MB) to about twice the audio file.
- VP9 and H.264 both stream. A video with no index to stream from is fetched whole, as before.
- Downloads are still fetched whole. Pressing Download on a video that is playing now downloads it once the play
  stops.
- A far seek made before the audio has finished downloading still waits for the audio, and no longer fetches video
  meanwhile that would only be thrown away.

## App 0.6.0 and service 0.5.0

You can now download videos and watch them with no internet.

App:
- The player has a Download button, left of On phone. It shows the progress while the video downloads and reads
  Downloaded once the video is on the car. To remove a download, press Downloaded, then press again within 5 seconds.
- Library is on the rail (and in the menu). It holds Continue watching and the videos on this car.
- Home has an On this car shelf. Signed out, Home now shows Continue watching and On this car, with a Sign in tile.
- A tile that is still downloading says so. If the download stopped, the tile says why (download failed, not enough
  space).
- When a video can't play for lack of internet, the player says that downloaded videos still play, in Library.
- New setting to download the 3, 5 or 10 newest Subscriptions videos on its own. It is off by default.
- What's new page for 0.6.
- The new texts are in all 9 languages.

Service:
- Videos play in VP9 when YouTube has it at the chosen quality, and in H.264 otherwise. Videos that YouTube offers
  only in VP9 used to fail with "YouTube offers this video in no format RideTube can play". They play now. If the
  head unit can't decode VP9, the video is fetched again in H.264 from the same place, and the service sticks to
  H.264 after that, restarts included. Deleting `state/codec.json` in the service's folder turns VP9 back on.
- New commands `library`, `download`, `remove` and `auto_download` (cap `download`).
- One download runs at a time. Starting a video stops the download, and it starts over from scratch afterwards.
- A download starts only with 4 GB free on the head unit. With less, it waits and its tile says not enough space.
  A download that is running stops if free space drops under 1 GB.
- Downloads stay until you remove them. The cleanup after a play, the cache limit and the thumbnail limit skip them.
- A download cut short by a reboot or a failure never counts as on the car. It is fetched again, up to 3 tries.
- A downloaded video plays from its files, with no network and no yt-dlp. Its thumbnail stays on the car as well.
- Auto-downloads run only when signed in and on Wi-Fi, never on the phone's data. They skip Shorts, live videos,
  members-only videos, videos over an hour and videos already watched.
- When a play fails with no network, the error tells the app (`offline`).
- Pausing in the first minute of a video now stops the sound. The car's player could keep playing the first
  minute's audio after a pause, with the clock still moving. The service now sends STOP a second time, and if the
  player still plays, it releases the audio. Resume starts again where you paused.
- The player could show no progress bar at the start of a play. This happened after a pause right at the start
  (the 12 V battery check can cause one), and while a video resumed past its first minute waited for the rest of its
  audio. After such a pause, resume also started at 0 instead of the saved place. All of this is fixed.

## Service 0.4.8

- Resuming after the player stopped mid-video could lose your place. While the audio restarted, the service took the
  new file's first times (from 0 s) as the position, so it saved 0 as the resume point and restarted the picture at 0.
  It now ignores those times until the resume lands.
- Pausing and resuming again while a resume was still starting could jump back to the start of the video. The newer
  resume now takes over.

## App 0.5.1 and service 0.4.7

Fixes found while testing 0.5.0 in the car and in the emulator.

Service:
- Changing the quality could leave the picture frozen while the sound went on. Two causes, both fixed. After a
  restart at a late point, ytdec seeked past the frames it knew about and decoded up to the target without showing
  anything (about 100 s on a 23-minute video). It now starts a new ytdec there, or right after the video it needs
  has arrived. And when the restart had to wait for the full audio, the player ignored the new file and the clock
  stayed where it was; the full audio now plays on a new connection, as a resume does.
- The frame watchdog counts audio played, not wall time. On a slow player the old count stopped videos that were
  fine and left them audio only.
- Saved Mixes ("Mix - ..." in Playlists) open. YouTube has no playlist page for them, so the service reads the Mix
  from its watch page.
- When YouTube asks to sign in to prove you are not a bot, the error says so and suggests another network, such as
  the phone's hotspot. The service no longer retries or updates yt-dlp for it.
- Some music videos are Premium only and point to a free version. RideTube now plays that version.
- "no avc1 video" now reads "YouTube offers this video in no format RideTube can play".

App:
- Where RideTube runs the whole screen, the rail entries spread over the full height of the strip, with no empty
  band above Search.
- Liked videos and Watch later: after the first 15 videos, the app waited only 15 s for the rest and then asked for
  the whole list again. It now waits up to 90 s and asks once. The header says "Loading..." until the rest is there.
- On phone: the QR code keeps the time of the press, so it no longer changes while someone scans it, and the car's
  home and back icons stay on screen.
- Phone remote: the description wraps to two lines (it was cut off in Russian).

## RideTube 0.5: app 0.5.0 and service 0.4.3

The first big update since 0.4. After the update, RideTube opens once on a "What's new" page with the list below
in short.

- What's new: the first time RideTube opens after an update to a new series (0.4 to 0.5, say), a page lists the
  new features, in the app's language, with OK to go on. A first install does not show it, and neither does a
  small update within the series.
- The selected video (by the knob or the touchpad's pointer) is easier to see: a lighter card in a white frame.
- Playlists show all their videos (#17). YouTube's TV answer holds 15 videos a page, and the service only read the
  first one. It now reads the next pages too, up to 1000 videos, for playlists and Watch later. The first 15 show
  at once while the rest load. If a later page fails, the videos already read still show.
- Previous and next on the -10 s and +10 s buttons (#18). In the player and in the podcast view, a tap still
  seeks 10 s. Held for over half a second, the button turns into previous or next, and letting go takes it. This
  works with a finger and with the controller's press. Next plays the next video in the list, then what YouTube
  plays after it. Previous goes back to the start, or to the video before when used in the first 3 seconds.
- Two fingers on the controller's touchpad scroll the page, as on an iPhone: fingers up, the videos go up. RideTube
  turns the touchpad's touch mode on while it shows and off again when it hides, as the HMI's speller does.
- One finger on the touchpad moves a pointer, a round dot. The video under it is selected, and a tap on the
  touchpad or a press of the knob plays it. Turning the knob hides the pointer; it also hides 5 s after the finger stops.
- With Video while driving switched on and its disclaimer agreed to (while parked), typing a search works while
  driving too, from the Search page and the menu. Before that, or with the setting off, it stays parked only.
- A volume display: turning the volume knob (or the wheel's buttons, or muting) shows the level as a bar and a
  number, with an arrow up or down, for 2 seconds. The car's own volume pop-up is hidden behind the video.
- The controller knob goes straight from tile to tile. Before, its first turn put a red frame round the whole page
  and scrolled it to the end before reaching any tile. A finger still drags the page.
- Where the car's own menu bar runs the screen (not the kit), its buttons are still -10 s and +10 s.
- Chinese: three texts no longer show gaps (the two full-width touch notices and the yt-dlp setting). The Chinese
  font was missing 7 of their characters; a test now checks every Chinese text against it.
- With an older service, playlists still stop at their first 15 videos. With an older app, at 100.

## Service 0.4.2 and app 0.4.5

- yt-dlp updates on the car, contributed by Alex Arghir (PR #15). When a YouTube change breaks yt-dlp, a fixed
  yt-dlp release usually comes out within days, and until now the car waited for the next RideTube service. The
  service now looks for the newest yt-dlp release itself: 2 minutes after it starts, then daily, and after a play
  fails past its retries. It checks the download against the release's `SHA2-256SUMS`, repacks and precompiles it
  as `build_pyz.sh` does, imports it once, and then fetches with it. The service's own `ytdlp.pyz` stays the
  fallback. All of it runs as the fetch user, never as root.
- App: the setting "Update yt-dlp by itself", on by default. Off, the service uses only its own yt-dlp. With an
  older service the setting does nothing.
- If an updated yt-dlp file is damaged (a power cut during an update, say) or does not import, the fetcher falls
  back to the service's own yt-dlp, so plays keep working. A release that fails its checks is tried again the next
  day, and a look that hangs is stopped after 15 minutes.
- Service: `ytfetch.py update`, the `ytdlp` command and event.

## What's new since the first release

The first public release was app 0.3.6 with service 0.3.7, on 4 November 2026. This is what came after it, in
short. Each version's own section below has the details.

### Watching

- History and Playlists pages: the videos you watched, Liked videos, and the playlists you made or saved. A video
  played from a grid or a playlist goes on through the rest of it. (0.3.10, 0.4.0)
- Watch next: when a list runs out, the first related video plays after a 5 s countdown. (0.4.0)
- A video you come back to starts where you left it, with Start over for 5 s. (0.4.0)
- Lists hold up to 100 videos. Shorts show only with the new Show Shorts setting, and live streams carry a LIVE
  tag. (0.4.0)
- Close ends a video at once and gives the speakers back to the car. (0.3.9)

### Controls

- Full screen: the car's title bar and left column are gone, so RideTube gets all 1920 × 720 pixels. (0.4.0)
- The steering wheel's next and previous buttons skip videos, and held they seek. Next also skips a SponsorBlock
  segment or goes to the next chapter. (0.3.13, 0.4.0)
- Drag the progress bar to seek, or double tap the left or right third of the video for 10 s back or forward.
  (0.3.13)
- The car's media screen and the cluster show the video's title, channel and picture. (service 0.3.12)

### Languages

- The app can show in French, Dutch, German, Spanish, Italian, Portuguese, Russian or Simplified Chinese (中文),
  from the same package. The Language setting's Auto follows the car. (0.4.0, 0.4.2)
- YouTube's language and country follow the car's iDrive setting. (0.4.1)
- Titles in Cyrillic, Romanian (ș ț) and Vietnamese keep their letters. (0.3.11, 0.3.14)

### Fewer failures

- Playback recovers by itself after a sound dropout, a failed audio start or a download that dies mid-video, and
  quick taps while a video starts no longer lose it. (service 0.4.0)
- Videos play on a head unit whose clock is wrong, with a one-time security warning. (0.4.0)
- Sound on 2021 head unit software (I_21w12, J18_21w42): the service now builds the audio descriptions those cars
  lack. Not confirmed on those cars yet. (service 0.4.0)
- Fixed: videos that would not play (`ITEM_UNPLAYABLE`), the Search menu closing by itself, live videos failing
  only after two retries, and Previous not going back to 0:00. (0.3.8 to 0.3.13)
- The download stops when the head unit has less than 256 MiB free. (0.3.7)
- yt-dlp updates itself on the car (a setting, on by default), so a fix for a YouTube change no longer waits for a
  RideTube release. Contributed by Alex Arghir. (service 0.4.2)

### Help and safety

- Send logs: one button sends a cleaned-up log and shows a code to add to your GitHub issue. Health check runs
  12 checks on the car and shows which one fails. (0.3.12, 0.4.0)
- Video while driving only turns on when you switch it on while parked, and only after you agree to its
  disclaimer. (0.3.7, 0.4.2)
- Only RideTube itself can talk to its service now; before, any app on the head unit could. (service 0.4.0)

Thanks to @marilykinson-glitch, whose fork brought the History and Liked feeds, related videos, the Shorts
handling, the dropout recovery and the command-sequence tests, and to 小白151 (JackieZ123430) for the Chinese
translation.

## App 0.4.4

- YouTube's dark greys: a #0f0f0f background with grey cards. In fill mode the pages use the whole screen: they
  start at the top, and four wider tiles reach the right edge, with a shelf's next arrow over the fourth tile.
- The rail sits at the screen's left edge, over the strip where the car's back arrow usually is, and the tiles get
  wider. That needs both renderers to give the app taps there, which Full-width touch (below) does. RideTube
  reads each renderer's touch area at start; where one keeps that strip for the car (its default today), the
  rail stays right of it, as in 0.4.3, so a tap meant for RideTube never lands on the hidden back arrow and closes
  the app.
- Health check has a width row: whether taps reach the left edge, and if not, that Full-width touch gives the full
  width.
- The player is grey when no video shows, and the phone remote's QR code is bigger.

## Full-width touch 1.4.0 (`mgu-render-id7-touch`, new Store tool)

- Optional, iDrive 7. It gives both renderers (the Store's `mgu-render` and the kit's `idrive7-renderd`) the
  whole screen as the area apps may claim, 0,0,1920,720 instead of 84,0,1836,720. Apps claim only what they
  draw, so the others still leave the back column to the car and keep its back arrow. Leave a full-screen app with
  the BACK or MENU button.
- Install restarts a renderer only when it runs without that area. Removal puts the renderers' settings back; the
  running renderers keep the area until the head unit's next start.
- The same default is proposed to the renderers themselves (robertnisipeanu/mgu-store and
  cauliflowermossgrape/idrive7-apps). Once it ships, the tool can be removed.

## App 0.4.3

- Search page on the rail: Type a search (typing works only while parked), your last 10 searches as tiles that
  run again with one press, a Clear tile, then the results. A Menu tile opens the car's RideTube menu (account,
  settings, logs). The search page idea comes from @marilykinson-glitch's fork.
- Phone remote (needs service 0.4.1): Phone remote in the menu shows a QR code. A passenger on the car's Wi-Fi
  hotspot scans it, then pastes a YouTube link or types a search on the phone. A link plays as if tapped, with the
  same parked rule; a search gets its results ready in RideTube. The phone page shows in the app's language.
- The iDrive controller reaches every tile on every page by turning, keeps its place when the page changes, and
  push left goes back on the logs, disclaimer and clock pages.

## Service 0.4.1

- The phone remote: a small web page served only while the remote is on, on the car's hotspot address, by a
  process under its own user. Each time it is turned on it gets a new 128-bit key, carried in the QR code. The
  phone can only search, play and ask what is playing; it never reaches the account, the feeds or the logs. At
  most one action a second. It turns off after an hour with no phone action, when RideTube closes, and when the
  service stops. One firewall rule opens the port while it is on, and is removed at off, at exit and at start.
- Fixed: no video would start ("lease DNS" error) when the car's network lease gives its DNS server with a
  port, such as `127.0.0.1:5354`. The fetcher now uses that port instead of 53.

## App 0.4.2

- Video while driving now asks first. Switched on, it shows a disclaimer: only for passengers in a car coded for
  video in motion, follow the law where you drive, and RideTube's authors are not responsible for any misuse,
  accident, fine or damage. The setting counts only once you press I agree; Cancel, or leaving the page, turns
  it off again. A car where it was already on keeps it.
- Six more languages for the app's menus, pages and settings: French, Dutch (also for Flemish), German, Spanish,
  Italian and Portuguese. On Auto, RideTube follows the car's iDrive language; the Language setting can also pick
  one. A car in a language RideTube does not have (Swedish, say) keeps the app in English, while YouTube still
  follows the car. The car's own menu for RideTube shows in the same languages. Texts the service sends (health
  check rows, its error messages) stay in English.

## App 0.4.1

- YouTube's language and country now follow the car's iDrive language setting (de_DE: German, Germany;
  en_GB: English, United Kingdom). The country always comes from the car. The language does on Auto; a language
  picked in Language is used as it is. The app's own text stays in English unless the car is set to Russian or
  Chinese. 0.4.0 sent Russia or China as the country for Russian or Chinese, wherever the car was.
- Needs nothing new on the service: 0.4.0 already takes a language and a country.

## App 0.4.0

- Full screen: RideTube now covers the whole screen. The car's title bar and left column are gone, so the rail,
  the tiles and the player get all 1920 × 720 pixels. Touch works as before. The rail sits just right of the
  car's back-arrow strip at the left edge, because a tap there still goes to the car and closes the app. The
  tiles are a little narrower so four still fit in a row.
- Error messages no longer start with "fetch:".
- A wrong head unit clock: while the service skips the certificate date check (see Service 0.4.0), a security
  warning shows once, until you press OK, and the menu's info line starts with "Wrong clock" until the clock is
  set. An older service sends nothing, so nothing shows.
- History: a new page on the rail and in the menu with the videos you watched, as YouTube lists them on your
  account. It needs you signed in, like Subscriptions.
- Health check: a new menu entry that runs the service's checks on the car and shows one row per check, ok or
  failed, with Run again. A result the service reports as unknown shows a grey dash and does not count as a
  failure.
- Watch next: when the list runs out, the first related video plays after the usual 5 s countdown. The related
  list comes from YouTube's own watch-next answer.
- The steering wheel's next picks the first that applies: skip the SponsorBlock segment you are in (one set to show
  a Skip button), the next video in the list, the next chapter, then the first related video. Held, it still seeks.
- A video that starts where you left it says "Resumed at 12:34 · Start over" for 5 s. Start over goes back to the
  start.
- Lists hold up to 100 videos. Feeds used to stop at 20 and a playlist at 50.
- Shorts show only when the new Show Shorts setting is on (it is off by default), and they never count toward a
  list's 100.
- Live streams and upcoming premieres show a red LIVE tag where the length goes. They can't be played yet, so a
  tap says so instead of trying.
- Russian: the app, its menus and its settings can now show in Russian, from the same package as English. A new
  Language setting offers Auto, English, Русский and 中文. Auto follows the car's language and falls back to
  English. Texts the service sends (health check rows, its error messages) stay in English. Russian YouTube feeds
  (Russian titles and shelves) need service 0.4.0; an older service keeps sending the feeds it sent before.
- Simplified Chinese (中文) comes in the same package: the rail, search, account, playback controls, settings,
  History, the health check and the log report. Chinese titles outside the UI font draw from a GB2312 title
  font. The package grows from about 2.5 MB to 3.2 MB.
- These need service 0.4.0. With an older service the new menu entries stay hidden and the app works as before.

## Service 0.4.0

- A wrong head unit clock. A Send logs report showed every video failing with a TLS error. The head unit's clock
  was 5 weeks behind, so YouTube's certificate looked not yet valid. When the clock reads a date before this
  release's day (`BUILT` in `ytd.js`), the clock is wrong for sure, and the service now skips one TLS check: the
  certificate's validity dates (OpenSSL's `X509_V_FLAG_NO_CHECK_TIME`). The certificate must still chain to a
  trusted CA and match the host name. This covers yt-dlp, the fetcher's own downloads, the health check and the
  service's other requests (feeds, search, SponsorBlock, Send logs). Those go through `ytfetch.py request` while
  the clock is wrong, because Node 8 cannot skip only the dates. Sign-in never skips the dates: with a wrong clock
  it fails with the clock error and you stay signed in, so signed-in feeds stop within about an hour until the
  clock is set. The skip only starts once the app has said `hello`, so the warning can show. The risk: someone
  who holds a certificate ever issued for one of these hosts by a trusted CA, expired or not, with its private
  key, could pose as that host.
  `hello` carries `clock` (the wrong date) and a `clock` event follows any change, so the app can warn the driver.
  The health check's TLS line says when the dates are skipped. A clock ahead of real time cannot be proven wrong:
  its error still says "Wrong head unit clock (date): set the car's date and time" and the video is not retried.
  Thumbnails keep the full check, so they do not show while the clock is wrong.
- `hello`: the app and the service say which version they are and what the service can do, so a new app knows
  what an older service lacks. The service README lists every command and event, and a test keeps that table in
  step with the code.
- New feeds `hist` (your watch history) and `liked` (your Liked videos), and a new `related` command with what
  YouTube plays after a video, kept 10 minutes. Feeds, search and related use the app's language and region.
- Shorts are no longer dropped: they come with `short: true` and the app decides whether to show them.
- Live streams and upcoming premieres come with `live: true` and no length.
- Lists go up to 100 videos (they stopped at 50).
- The History and Liked feed ids, the related videos and the Shorts handling come from @marilykinson-glitch's fork.
- Playback recovers instead of stopping. A buffer underrun from the car's player starts the sound again where it
  was (up to 3 times a minute), a failed audio start is tried once more, and a download that dies mid-video is
  fetched again (twice) while the sound plays on. A quality change keeps the place, even in the first 10 s, and a
  paused video stays paused. Quick taps (stop, quality, pause, seek) during a start no longer restart or lose the
  video. The underrun handling and the command-sequence tests (`tools/test_sequences.js`) come from
  @marilykinson-glitch's fork.
- Sound that does not start (#10): the audio start is now tried a second time, and the health check shows
  whether the car's audio service answers. This is not confirmed fixed yet: a log report from a car where it
  happens still helps.
- `health`: 12 checks (the service, Node, jap-node22, mgu-python, yt-dlp, the internet uid, the uplink lease,
  DNS, TLS to youtube.com, free space, the car's audio service, the control socket). A log report now ends with
  the same lines, redacted like the rest of the log.
- Security: the control socket is now open only to the RideTube app's own user. Before, every app on the head
  unit could use it. The service remembers that user across restarts, and makes the socket root only once
  RideTube is uninstalled. The service also no longer acts as root inside the folders the downloader writes to:
  it reads files there only as plain files and leaves deleting them to the downloader's user. It refuses to start
  if its cache folder is not root's own. Every app on the head unit can write the folder above MainApp's app
  registry, so the service trusts the registry only when MainApp (or root) owns each part of its path, with no
  symlink and nothing world-writable.
- Releases now ship `jap-node22` in RideTube's own catalog, the same file as mgu-apps publishes.
- Sound on 2021 head unit software (seen on `I_21w12` and `J18_21w42`): two Send logs reports showed the service
  never reaching the car's audio, because MainApp on those cars does not carry the description files the service
  read. The service now makes them itself from the head unit's own SOME/IP catalog, with the generator in the head
  unit's firmware, and falls back to a built-in description of what our car uses. This is not confirmed on those
  cars yet. When none of it works, the log and the health check say the car's software does not offer the audio
  connection RideTube uses, once, instead of the same error every minute. A Send logs report also says where each
  description came from, MainApp's version and what the catalog lists for the two audio services.

## App 0.3.14

- Romanian titles and channel names keep every letter. The fonts have the cedilla ş ţ Ş Ţ but not the comma-below
  ș ț Ș Ț that Romanian is written with, so "Știri și Țara" drew as "tiri i ara". A letter an atlas lacks now
  draws as the closest one it has: ș ț Ș Ț as ş ţ Ş Ţ, and an accented Latin letter outside the baked ranges
  (Vietnamese ạ ở, Latin Extended-B and Additional) as its base letter. The atlases are unchanged; an emoji or
  another script is still left out.

## App 0.3.13, service 0.3.12

- The progress bar follows a finger, in the player and in the podcast view while driving: dragged, the bar, the
  time and a bubble with the time it goes to (and its chapter) follow it, and the video goes there when it lets
  go; a tap on the bar jumps there. Pressing the controller on the bar still plays or pauses, and turning it still
  seeks 10 s a detent.
- A double tap on the left or right third of the video goes back or forward 10 s, each further quick tap 10 s
  more ("« 20 s"), as one seek once the taps stop. A single tap still shows or hides the controls, and a tap on a
  control is the control's. The podcast view while driving keeps its big buttons only.
- Service: the car's media player (the cluster, the media screen) can show the video's title, channel and
  thumbnail instead of "unknown title" and "unknown artist". BMW's media player is given only the audio file,
  so the service now writes them into it as standard MP4 tags. Videos already in the car's cache get them
  when they are fetched again.
- The steering wheel's next / previous buttons skip videos: next plays the next one in the row, shelf or playlist
  it came from, previous goes back to the start after 3 s, else to the one before it. Held, they seek instead
  (10 s a step, faster after 3 s), with one seek when let go. While browsing, a skip plays without bringing up the
  player. The car's media player never passes these buttons to an app, so the app reads
  the steering wheel's skip rocker itself (SteeringWheelPushButton), only while its own video is on. A car without
  that interface installs RideTube without it.
- Service: going back to the very start (Previous, or -10 s in the first 10 s) stays there. The car's player
  ignored a seek to 0:00, so the sound played on where it was and the picture jumped back to it a second later.
- Service: the `player metadata:` log line shows text values by their length only, so a log report never
  carries a title or a channel name.

## App 0.3.12, service 0.3.11

- Send logs to the developer: a new menu entry, and a button next to Try again when a video fails. It asks
  first, then sends the service's recent log and shows a short code to add to your GitHub issue (#10). Account
  details and the videos you watched are removed before anything leaves the car. If reporting is closed, busy or
  offline, it says so, and an older service says it needs an update.
- Service: `send_logs` sends the last 1500 lines of the service log (kept in memory) and the end of ytdec's log to
  the developer's log relay, only when the app asks. Account values (tokens, client id and secret, sign-in codes),
  e-mail addresses, VINs, public IP addresses, video titles and channel names are removed, URLs are cut to their
  host, and video, playlist and channel ids become tags (`v#1a2b`) that change with every report.

## App 0.3.11

- Cyrillic titles and channel names show every letter. The fonts the app draws with had only Latin letters, so
  "Поправка a B58" lost all its Cyrillic. Text with Cyrillic now draws from a companion font of the same weight
  and size, which also has every Latin letter the main fonts have, so mixed titles ("Café — Кофе",
  "Đorđe / Ђорђе") keep their accents. It covers Russian, Ukrainian, Belarusian, Bulgarian, Serbian, Macedonian
  and Kazakh. Latin-only text draws as before. The app grows by about 1 MiB (the companion fonts).

## App 0.3.10

- Playlists: a new page on the rail and in the Search menu with your playlists (Liked videos and the ones you
  made or saved), each with its first video's picture and its video count. A playlist opens as its videos; one
  played goes on through the rest of the playlist. Members-only videos are left out unless the setting is on, as
  in Watch later. Needs service 0.3.10: an older one says so on the page.
- A video played from a grid (Watch later, search results, a playlist) goes on through the whole grid, not just
  the rest of its row of four.

## App 0.3.9

- Close: the player's overlay (middle left), the podcast view while driving (after the controls) and the HMI menu
  (Close video) end the video at once: the service stops the sound, gives the speakers back and ends the decoder,
  nothing plays next, and the list it came from shows again. The service is unchanged (its `stop` command).

## Service 0.3.10

- Playlists: `playlists` lists the account's playlists from the TV app's Playlists page, or from the Save to
  playlist list when that page refuses or lists none; `playlist` gives one playlist's videos.
- A live video (or a premiere, or a live that just ended) now fails at once with "Live videos can't be played
  yet", with no retries. Before, it failed after two retries with yt-dlp's "m3u8 download detected but ffmpeg
  could not be found" (#2). YouTube offers those only as HLS, which needs ffmpeg, and the head unit has none.
- The video is picked from the plain https formats only, so an HLS format is never chosen for a normal video.

## Service 0.3.9

- Videos play again: each video's folder was 0700, so BMW's media engine (its own uid) could not open the audio
  and the car answered `ITEM_UNPLAYABLE`. The folders are now 0711: the engine opens the audio by name, and
  nobody can list them. Folders cached by 0.3.8 are fixed when they are played.

## App 0.3.8

- Search: the menu opened from the rail's Search stays open. Before, the video page came back over it about a
  second later, because the head unit keeps that page listed under the menu. The kit now shows the page only
  while it is the screen of ours that came to the front last.

## App 0.3.7, service 0.3.8

- Video while driving takes effect only once switched on while the car is parked.
- The download stops when less than 256 MiB is left free on the head unit.
- README: data use, tested on, uninstall.

## App 0.3.6, service 0.3.7

First public release.
