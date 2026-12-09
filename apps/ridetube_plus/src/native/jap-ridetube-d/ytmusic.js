'use strict';
// SPDX-License-Identifier: GPL-3.0-or-later
// Added 2026-12-09 in a local fork of RideTube (Music, service 0.5.82): README.md, This fork.
// `music` {op, ...}: YouTube Music's catalogue through its web client (WEB_REMIX InnerTube at music.youtube.com):
// search (songs, albums, artists), an album, an artist, a queue (radio RDAMVM<id>, a mix RDTMAK...) and, signed in,
// the account's mixes. A song is an ordinary video id: the daemon plays it as audio only (`play` {audio: true}).
// Everything is anonymous but the mixes (and Liked songs' fallback in ytd.js): the account's TV token goes only there.
// Answers: music{op, ...} or music{op, error}. The log says the op, endpoint, status, counts and time only: never the
// query (its length), a title or a token. Node 8: no ?. / ?? / catch without binding.

const MUSIC_URL = 'https://music.youtube.com/youtubei/v1/';
// pinned like ytd.js's TV_CLIENT (2026-12-09: search, browse and next answer 200 with it, anonymously)
const MUSIC_CLIENT = { clientName: 'WEB_REMIX', clientVersion: '1.20251201.01.00' };
// the search filters YouTube Music's own chips send: songs, albums, artists
const FILTERS = { songs: 'EgWKAQIIAWoKEAMQBBAJEAoQBQ==', albums: 'EgWKAQIYAWoKEAMQBBAJEAoQBQ==', artists: 'EgWKAQIgAWoKEAMQBBAJEAoQBQ==' };
const ALBUM_RE = /^MPREb_[\w-]{5,40}$/, ARTIST_RE = /^UC[\w-]{22}$/, QUEUE_RE = /^RD[\w-]{2,64}$/, VID_RE = /^[\w-]{11}$/;
const MIX_RE = /^RDTMAK[\w-]{2,58}$/;
const SONGS_MAX = 20, ALBUMS_MAX = 20, ARTISTS_MAX = 10, QUEUE_MAX = 200, LIST_MAX = 1000;
const ARTIST_PAGE = 'MUSIC_PAGE_TYPE_ARTIST', ALBUM_PAGE = 'MUSIC_PAGE_TYPE_ALBUM';
const DUR_RE = /^\d+:\d\d(:\d\d)?$/;

function client(hl, gl) { return Object.assign({}, MUSIC_CLIENT, { hl: hl || 'en' }, gl ? { gl: gl } : {}); }
const arr = (x) => (Array.isArray(x) ? x : []);
const runs = (t) => arr(t && t.runs).filter((r) => r && typeof r.text === 'string');
const text = (t) => (!t ? '' : typeof t.simpleText === 'string' ? t.simpleText : runs(t).map((r) => r.text).join(''));
const pageType = (r) => {
    const b = r && r.navigationEndpoint && r.navigationEndpoint.browseEndpoint;
    const c = b && b.browseEndpointContextSupportedConfigs && b.browseEndpointContextSupportedConfigs.browseEndpointContextMusicConfig;
    return c ? c.pageType : null;
};
const browseId = (e) => (e && e.browseEndpoint && typeof e.browseEndpoint.browseId === 'string' ? e.browseEndpoint.browseId : null);
const topic = (s) => String(s || '').replace(/ - Topic$/, '');
function secs(s) { return DUR_RE.test(s) ? s.split(':').reduce((a, p) => a * 60 + Number(p), 0) : null; }

// every object under key in document order, each renderer once (a deep walk: YouTube moves shelves around)
function each(o, key, out) {
    out = out || [];
    if (Array.isArray(o)) o.forEach((x) => each(x, key, out));
    else if (o && typeof o === 'object') Object.keys(o).forEach((k) => { if (k === key) out.push(o[k]); each(o[k], key, out); });
    return out;
}
// the artists of a line: from its first to its last artist run ("A & B"), else its text before the first " • "
function artistOf(t) {
    const rs = runs(t), at = rs.map((r, i) => (pageType(r) === ARTIST_PAGE ? i : -1)).filter((i) => i >= 0);
    if (at.length) return topic(rs.slice(at[0], at[at.length - 1] + 1).map((r) => r.text).join(''));
    return topic(text(t).split(' • ')[0]);
}
const albumOf = (t) => { const r = runs(t).filter((x) => pageType(x) === ALBUM_PAGE)[0]; return r ? r.text : null; };
function song(id, title, channel, dur, album) {
    const o = { id: id, title: title, channel: channel, duration_s: dur, music: true };
    if (album) o.meta = [album];
    return o;
}
// one musicResponsiveListItemRenderer -> a song, album or artist ({kind, item}), or null
function row(r) {
    if (!r || /GREY_OUT/.test(String(r.musicItemRendererDisplayPolicy || ''))) return null;
    const cols = arr(r.flexColumns).map((c) => (c && c.musicResponsiveListItemFlexColumnRenderer && c.musicResponsiveListItemFlexColumnRenderer.text) || {});
    const fixed = arr(r.fixedColumns).map((c) => (c && c.musicResponsiveListItemFixedColumnRenderer && c.musicResponsiveListItemFixedColumnRenderer.text) || {});
    const title = text(cols[0]);
    const pid = r.playlistItemData && r.playlistItemData.videoId;
    const ov = r.overlay && r.overlay.musicItemThumbnailOverlayRenderer;
    const pe = ov && ov.content && ov.content.musicPlayButtonRenderer && ov.content.musicPlayButtonRenderer.playNavigationEndpoint;
    const id = typeof pid === 'string' ? pid : pe && pe.watchEndpoint && pe.watchEndpoint.videoId;
    if (typeof id === 'string' && VID_RE.test(id)) {
        let dur = null;
        cols.slice(1).concat(fixed).some((c) => runs(c).some((x) => (dur = secs(x.text)) !== null));
        return { kind: 'song', item: song(id, title, artistOf(cols[1]), dur, albumOf(cols[1])) };
    }
    const b = browseId(r.navigationEndpoint), pt = pageType(r);
    if (b && pt === ALBUM_PAGE && ALBUM_RE.test(b)) return { kind: 'album', item: { id: b, title: title, sub: text(cols[1]) } };
    if (b && pt === ARTIST_PAGE && ARTIST_RE.test(b)) return { kind: 'artist', item: { id: b, title: title, sub: text(cols[1]) } };
    return null;
}
// one answer's rows by kind, each id once
function searchRows(j) {
    const out = { songs: [], albums: [], artists: [] }, seen = {};
    each(j, 'musicResponsiveListItemRenderer').forEach((r) => {
        const x = row(r);
        if (!x || seen[x.item.id]) return;
        seen[x.item.id] = true;
        out[x.kind + 's'].push(x.item);
    });
    return out;
}
// an album page: {title, sub, items}; its tracks carry the album's title (their rows name none)
function albumPage(j) {
    const h = each(j, 'musicResponsiveHeaderRenderer')[0] || each(j, 'musicDetailHeaderRenderer')[0] || {};
    const title = text(h.title), sub = [text(h.straplineTextOne), text(h.subtitle)].filter(Boolean).join(' • ');
    const items = searchRows(j).songs.map((s) => (s.meta || !title ? s : Object.assign({}, s, { meta: [title] })));
    return { title: title, sub: sub, items: items.slice(0, LIST_MAX) };
}
// an artist page: {title, sub, items: its top songs, albums: every carousel item that opens an album (MPREb_), by id,
// whatever the shelf's title says (it changes with hl)}
function artistPage(j) {
    const h = each(j, 'musicImmersiveHeaderRenderer')[0] || each(j, 'musicVisualHeaderRenderer')[0] || {};
    const items = [], albums = [], seen = {};
    each(j, 'musicShelfRenderer').forEach((s) => searchRows(s).songs.forEach((x) => { if (!seen[x.id]) { seen[x.id] = true; items.push(x); } }));
    each(j, 'musicTwoRowItemRenderer').forEach((t) => {
        const b = browseId(t.navigationEndpoint);
        if (!b || !ALBUM_RE.test(b) || seen[b]) return;
        seen[b] = true;
        albums.push({ id: b, title: text(t.title), sub: text(t.subtitle) });
    });
    return { title: text(h.title), sub: text(h.monthlyListenerCount), items: items.slice(0, LIST_MAX), albums: albums.slice(0, ALBUMS_MAX) };
}
// a watch-next queue (radio, a mix): its songs, the seed included (playlistPanelVideoRenderer, wrapped or not)
function queueItems(j) {
    const out = [], seen = {};
    each(j, 'playlistPanelVideoRenderer').forEach((p) => {
        const id = p && p.videoId;
        if (typeof id !== 'string' || !VID_RE.test(id) || seen[id]) return;
        seen[id] = true;
        out.push(song(id, text(p.title), artistOf(p.longBylineText || p.shortBylineText), secs(text(p.lengthText)), albumOf(p.longBylineText)));
    });
    return out.slice(0, QUEUE_MAX);
}
const queueTitle = (j) => { const p = each(j, 'playlistPanelRenderer')[0]; return !p ? '' : typeof p.title === 'string' ? p.title : text(p.title); };
// the home page's mixes (My Supermix, My Mix 1...): every two-row item that plays or opens an RDTMAK playlist
function homeMixes(j) {
    const out = [], seen = {};
    each(j, 'musicTwoRowItemRenderer').forEach((t) => {
        const e = t.navigationEndpoint || {}, w = e.watchPlaylistEndpoint || e.watchEndpoint || {};
        const b = browseId(e), id = typeof w.playlistId === 'string' ? w.playlistId : b && b.indexOf('VL') === 0 ? b.slice(2) : null;
        if (!id || !MIX_RE.test(id) || seen[id]) return;
        seen[id] = true;
        out.push({ id: id, title: text(t.title), sub: text(t.subtitle) });
    });
    return out;
}
// the account's Liked songs (FEmusic_liked_videos): its songs
function likedRows(j) { return searchRows(j).songs.slice(0, LIST_MAX); }

// ---------------------------------------------------------------- the `music` command
// account: ytd.js's Account (json through the fetch uid, token, gen); ctx(): {hl, gl} of this connection
function Music(opts, emit, account, ctx) {
    this.log = opts.log;
    this.emit = emit;
    this.account = account;
    this.ctx = ctx || (() => ({}));
}
// one WEB_REMIX request -> {status, j}; auth: with the account's token (refreshed once on a 401); logged
Music.prototype.req = async function (op, endpoint, body, auth, note) {
    const t0 = Date.now(), c = this.ctx(), b = Object.assign({ context: { client: client(c.hl, c.gl) } }, body);
    const go = (tok) => this.account.json('POST', MUSIC_URL + endpoint + '?prettyPrint=false', b, tok ? { Authorization: 'Bearer ' + tok } : null);
    let r;
    try {
        r = await go(auth ? await this.account.token(false) : null);
        if (auth && r.status === 401) r = await go(await this.account.token(true));
    } catch (e) {
        if (!e.signedOut) this.log('music ' + op + ': web_remix ' + endpoint + ' ' + e.message + ' ' + (Date.now() - t0) + ' ms' + (note || ''));
        throw e;
    }
    return Object.assign(r, { t0: t0, line: 'music ' + op + ': web_remix ' + endpoint + ' ' + r.status });
};
Music.prototype.done = function (r, n, note) { this.log(r.line + ' ' + n + ' items ' + (Date.now() - r.t0) + ' ms' + (note || '')); };
Music.prototype.fail = function (head, e) {
    this.emit(Object.assign({}, head, { error: e.signedOut ? 'signed out' : e.noUid ? e.message : e.refused ? 'not offered' : 'feed offline' }));
};
// a 200 with JSON, or throw (refusedOk: a 400/401/403 is 'not offered', the answer the mixes give a TV token)
const ok = (r, refusedOk) => {
    if (r.status === 200 && r.j) return r.j;
    throw Object.assign(new Error('status ' + r.status), { refused: !!refusedOk && /^40[013]$/.test(String(r.status)) });
};
Music.prototype.run = function (m) {
    const op = String(m.op);
    const p = op === 'search' ? this.search(m.q) : op === 'album' ? this.album(m.id) : op === 'artist' ? this.artist(m.id)
        : op === 'queue' ? this.queue(m.id, m.video) : op === 'mixes' ? this.mixes() : null;
    if (!p) { this.emit({ ev: 'music', op: op.slice(0, 20), error: 'bad op' }); return Promise.resolve(); }
    return p.catch((e) => this.log('music ' + op + ': ' + e));   // (every op answers itself; this is a bug's last net)
};
Music.prototype.search = async function (q) {
    const s = typeof q === 'string' ? q.trim() : '';
    const head = { ev: 'music', op: 'search', q: s };
    if (!s || s.length > 200) return this.emit(Object.assign(head, { error: 'bad query' }));
    const note = ', q ' + s.length + ' chars';
    try {
        const rs = await Promise.all(Object.keys(FILTERS).map((k) => this.req('search', 'search', { query: s, params: FILTERS[k] }, false, note)));
        const got = rs.map((r) => searchRows(ok(r)));
        const v = { songs: got[0].songs.slice(0, SONGS_MAX), albums: got[1].albums.slice(0, ALBUMS_MAX), artists: got[2].artists.slice(0, ARTISTS_MAX) };
        rs.forEach((r, i) => this.done(r, [v.songs, v.albums, v.artists][i].length, note));
        return this.emit(Object.assign(head, v));
    } catch (e) { return this.fail(head, e); }
};
Music.prototype.album = async function (id) {
    if (typeof id !== 'string' || !ALBUM_RE.test(id)) return this.emit({ ev: 'music', op: 'album', id: String(id).slice(0, 80), error: 'bad id' });
    const head = { ev: 'music', op: 'album', id: id };
    try {
        const r = await this.req('album', 'browse', { browseId: id }), v = albumPage(ok(r));
        this.done(r, v.items.length);
        return this.emit(Object.assign(head, v));
    } catch (e) { return this.fail(head, e); }
};
Music.prototype.artist = async function (id) {
    if (typeof id !== 'string' || !ARTIST_RE.test(id)) return this.emit({ ev: 'music', op: 'artist', id: String(id).slice(0, 80), error: 'bad id' });
    const head = { ev: 'music', op: 'artist', id: id };
    try {
        const r = await this.req('artist', 'browse', { browseId: id }), v = artistPage(ok(r));
        this.done(r, v.items.length + v.albums.length);
        return this.emit(Object.assign(head, v));
    } catch (e) { return this.fail(head, e); }
};
// radio: id RDAMVM<video>, video <video>; a mix: id RDTMAK..., no video
Music.prototype.queue = async function (id, video) {
    const bad = typeof id !== 'string' || !QUEUE_RE.test(id) || (video !== undefined && (typeof video !== 'string' || !VID_RE.test(video)));
    if (bad) return this.emit({ ev: 'music', op: 'queue', id: String(id).slice(0, 80), error: 'bad id' });
    const head = { ev: 'music', op: 'queue', id: id };
    try {
        const r = await this.req('queue', 'next', Object.assign({ playlistId: id, isAudioOnly: true }, video ? { videoId: video } : {}));
        const j = ok(r), items = queueItems(j);
        this.done(r, items.length);
        return this.emit(Object.assign(head, { title: queueTitle(j), items: items }));
    } catch (e) { return this.fail(head, e); }
};
// signed in only: the home page with the account's TV token. Unproven: YouTube Music may refuse a TV token there
// (then 'not offered', never a silent empty shelf); radio from any song still works
Music.prototype.mixes = async function () {
    const head = { ev: 'music', op: 'mixes' };
    try {
        const r = await this.req('mixes', 'browse', { browseId: 'FEmusic_home' }, true);
        if (r.status !== 200) this.done(r, 0);
        const items = homeMixes(ok(r, true));
        this.done(r, items.length);
        return this.emit(Object.assign(head, { items: items }));
    } catch (e) { return this.fail(head, e); }
};

module.exports = { Music: Music, MUSIC_URL: MUSIC_URL, MUSIC_CLIENT: MUSIC_CLIENT, FILTERS: FILTERS, client: client, searchRows: searchRows, albumPage: albumPage,
    artistPage: artistPage, queueItems: queueItems, homeMixes: homeMixes, likedRows: likedRows, topic: topic };
