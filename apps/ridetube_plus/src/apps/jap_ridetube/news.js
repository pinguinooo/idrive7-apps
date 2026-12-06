'use strict';
/**
 * news.js - What's new: one page at the first open after an update that starts a new series (0.4 -> 0.5), with
 * the series' notes below. A first install shows nothing (nothing is new to them); a series without notes neither.
 * The notes are catalog keys (kit/runtime/locales): each one a line on the page, so keep them short.
 */
const NOTES = {
    '0.5': [
        'Playlists and Watch later show all their videos, not just the first 15',
        'Hold -10 s or +10 s and it turns into previous or next video',
        'Two fingers on the controller\'s touchpad scroll the page, as on a phone',
        'One finger on the touchpad moves a pointer: tap, or press the knob, to play the video under it',
        'Turning the volume shows the level, and whether it goes up or down',
        'The knob goes straight from video to video',
        'With Video while driving agreed to, you can type a search while driving',
    ],
    '0.6': [
        'Picture and Typing while driving are on by default: Settings turns them off',
        'Download a video to watch it with no internet: Download in the player',
        'Library on the rail: your downloads and Continue watching',
        'Signed out, Home shows Continue watching and your downloads',
        'Settings can download your newest Subscriptions videos, on Wi-Fi only',
        'More videos play: VP9 is used when YouTube offers it',
        'Pausing in the first minute now stops the sound too',
    ],
};
// A series whose notes got a line everyone must see once more (0.6, the fork: its two switches are on after an update
// from RideTube 0.6.7, 0.6.70 or 0.6.71, which all remembered '0.6'): its mark, remembered in place of the bare series,
// so that page shows once again within the series
const AGAIN = { '0.6': '0.6+1' };
const TITLE = 'What\'s new in RideTube {version}';

const series = (v) => String(v).split('.').slice(0, 2).join('.');
/**
 * What to show at this start: { show: series with notes, or null; seen: the series (or its mark, AGAIN) to remember }. seen: what was
 * remembered last time (undefined: none yet); existed: the app had saved settings before this start (an update).
 */
function due(seen, existed, version) {
    const now = series(version), mark = AGAIN[now] || now;
    if (seen === mark || (seen === undefined && !existed)) return { show: null, seen: mark };
    // shortcut: an update from before 0.5 with no saved setting at all counts as a first install; fine, it is rare
    return { show: NOTES[now] ? now : null, seen: mark };
}

module.exports = { NOTES, TITLE, series, due };
