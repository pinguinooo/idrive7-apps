'use strict';
// Added 2026-12-09 in a local fork of RideTube (Music): README.md, This fork.
/**
 * Music (this local fork, cap music; the service's ytmusic.js): YouTube Music inside RideTube. A song is a video item
 * with music:true, which main.js plays as the sound only (no picture, so no picture rule), in podcast mode titled Music;
 * its list plays on, then YouTube Music's radio after the last song (main.js relatedNext).
 *   music   Search music (the HMI's keyboard, Typing while driving as every search) and Liked songs (the playlist LM),
 *           a search's Songs (a shelf), Albums (discs) and Artists (initials), then Your playlists and Mixes (signed in;
 *           a mix the service cannot get for this sign-in says so). Signed out: Search music and Sign in.
 *   mlist   an album (its songs), an artist (its top songs, its albums), a playlist (Liked songs too) or a mix: its songs.
 *
 *   const page = require('./music')({ model, drawPage, drawJump, say, sayOffline, net1, net2, netDown, t, whole, message, count,
 *       shown, typing, flash, show, openList, signIn, glyphs, OFF, OFF2 });
 *   page.open()      the page shown (mode music): the account's playlists and mixes asked (each once, as Playlists)
 *   page.search(q)   a search typed: its results brought up under the first row when they come
 *   page.draw(cv), page.drawList(cv)   from render, modes music and mlist
 */
const { songArtist } = require('./yt');
module.exports = function musicPage(o) {
    const { model, t } = o;
    let jump = false;                                    // a search just typed: its songs brought into view when they come
    let cur = null;                                      // the list page: {op: album|artist|queue|playlist, id, title}

    // a record: the disc, a sheen, the hole (an album); a heart (Liked songs). Canvas primitives both renderers have
    const DISC = (cv, cx, cy, c) => { cv.arc(cx, cy, 30, 37, 0, 360, c); cv.arc(cx, cy, 16, 19, 200, 290, c); cv.circle(cx, cy, 7, c); };
    const HEART = (cv, cx, cy, c) => {
        cv.circle(cx - 15, cy - 8, 17, c); cv.circle(cx + 15, cy - 8, 17, c);
        cv.quad([[cx - 31, cy - 3], [cx + 31, cy - 3], [cx, cy + 30], [cx - 31, cy - 3]], c);
    };
    const songsSub = (n) => o.count(n, '{count} song', '{count} songs');
    function openList(op, id, title) {
        cur = { op, id, title: String(title || '') };
        if (op === 'playlist') model.openPlaylist(id, title); else model.openMusic(op, id, title);
        o.openList();
    }

    function search(q) {
        if (!model.musicSearch(q)) return false;
        jump = true;
        return true;
    }
    function open() {
        if (model.auth.state !== 'signed_in') return;
        model.loadPlaylists();
        model.loadMixes();
    }

    // the search's rows: its songs, albums and artists (an empty list left out), or a line saying what became of it
    function results() {
        const mu = model.music, q = mu.q;
        if (!q) return [];
        if (mu.searching) return [{ title: o.message('Searching "{query}"...', { query: q }), items: [] }];
        if (mu.error && /offline/.test(mu.error)) return [{ title: o.net1(), sub: o.net2(), items: [] }];
        if (mu.error) return [{ title: t('Search: ') + o.whole(mu.error), sub: t('Try again from Search'), items: [] }];
        if (!mu.songs.length && !mu.albums.length && !mu.artists.length) return [{ title: t('No songs found'), sub: t('Try other words'), items: [] }];
        return [{ title: t('Songs'), sub: '“' + q + '”', items: mu.songs }]
            .concat({ title: t('Albums'), items: mu.albums.map((a) => Object.assign({}, a, { glyph: DISC, act: () => openList('album', a.id, a.title) })), chan: true })
            .concat({ title: t('Artists'), items: mu.artists.map((a) => Object.assign({}, a, { act: () => openList('artist', a.id, a.title) })), chan: true })
            .filter((s) => s.items.length);
    }
    function draw(cv) {
        if (!model.connected) return o.say(cv, o.OFF, o.OFF2);
        if (!model.can('music')) return o.say(cv, t('Music needs RideTube service 0.5.82'), t('Update the RideTube service in the MGU Store'));
        if (o.netDown()) return o.sayOffline(cv);
        const a = model.auth.state, signedIn = a === 'signed_in', mu = model.music;
        const find = { id: '::msearch', title: t('Search music'), sub: o.typing() ? t('Opens the keyboard') : t('Typing works only in P (Park)'), glyph: o.glyphs().KEYS,
            act: () => o.type() };
        const liked = { id: '::liked', title: t('Liked songs'), glyph: HEART, act: () => openList('playlist', 'LM', t('Liked songs')) };
        const signin = { id: '::signin', title: t('Sign in'), sub: t('Your liked songs and playlists'), glyph: o.glyphs().LOGO, act: o.signIn };
        const secs = [{ title: t('Music'), items: [find].concat(signedIn ? [liked] : a === 'unsupported' ? [] : [signin]), chan: true }].concat(results());
        if (signedIn) {
            const p = model.pls, x = mu.mixes;
            if (p && p.items.length) secs.push({ title: t('Your playlists'), sub: o.count(p.items.length, '{count} playlist', '{count} playlists'), pl: true,
                items: p.items.map((r) => Object.assign({}, r, { act: () => openList('playlist', r.id, r.title) })) });
            else if (p && (p.loading || p.error)) secs.push({ title: t('Your playlists'), sub: p.loading ? t('Loading...') : o.whole(p.error), items: [] });
            if (x && x.items.length) secs.push({ title: t('Mixes'), pl: true,
                items: x.items.map((r) => ({ id: r.id, title: r.title, meta: r.sub ? [r.sub] : [], act: () => openList('queue', r.id, r.title) })) });
            else if (x && (x.loading || x.error)) secs.push({ title: t('Mixes'), sub: x.loading ? t('Loading...') : x.error === 'not offered' ? t('Your mixes are not offered for this sign-in. Radio from any song still works') : o.whole(x.error), items: [] });
        }
        const go = jump && !mu.searching && (mu.songs.length || mu.albums.length || mu.artists.length);
        if (!mu.searching) jump = false;
        o.drawJump(cv, secs, go ? /^m:1:/ : null);
        return undefined;
    }

    // the list page, in the order the Playlist page checks: no service, offline with nothing, loading, why not, empty
    function drawList(cv) {
        if (!model.connected) return o.say(cv, o.OFF, o.OFF2);
        if (!cur) return o.say(cv, t('Music'));
        if (cur.op === 'playlist') {
            const p = model.plist;
            if (!p || p.id !== cur.id) return o.say(cv, o.message('Loading {name}...', { name: cur.title }));
            if (!p.items.length && (p.error === 'feed offline' || o.netDown())) return o.sayOffline(cv);
            if (!p.items.length) return o.say(cv, p.loading ? o.message('Loading {name}...', { name: p.title || cur.title }) : p.error ? o.whole(p.error) : t('This playlist is empty'), p.title || cur.title);
            // as the Playlist page: members-only (the setting off) and hidden channels left out; every one a song here
            const vids = o.shown(p.items), off = p.items.length - vids.length, title = cur.id === 'LM' ? t('Liked songs') : p.title || cur.title;
            if (!vids.length) return o.say(cv, o.message('Nothing to show in {name}', { name: title }), o.count(off, '{count} video hidden: members-only (Settings) or a hidden channel', '{count} videos hidden: members-only (Settings) or a hidden channel'));
            o.drawPage(cv, [{ title, sub: songsSub(vids.length) + (off ? ' · ' + o.count(off, '{count} hidden', '{count} hidden') : '') + (p.loading ? ' · ' + t('Loading...') : ''),
                items: vids.map((r) => Object.assign({}, r, { music: true, channel: songArtist(r.channel) })), grid: true }]);   // (o.shown matched the raw names)
            return undefined;
        }
        const l = model.music.list;
        if (!l || l.op !== cur.op || l.id !== cur.id) return o.say(cv, o.message('Loading {name}...', { name: cur.title }));
        const none = !l.items.length && !l.albums.length;
        if (none && (l.error === 'feed offline' || o.netDown())) return o.sayOffline(cv);
        if (none && l.loading) return o.say(cv, o.message('Loading {name}...', { name: l.title || cur.title }));
        if (none) return o.say(cv, l.error ? o.whole(l.error) : t('No songs found'), l.title || cur.title);
        if (cur.op === 'artist') {
            o.drawPage(cv, [{ title: l.title + ' · ' + t('Top songs'), items: l.items },
                { title: t('Albums'), items: l.albums.map((a) => Object.assign({}, a, { glyph: DISC, act: () => openList('album', a.id, a.title) })), chan: true }].filter((s) => s.items.length));
            return undefined;
        }
        o.drawPage(cv, [{ title: l.title, sub: songsSub(l.items.length) + (l.sub ? ' · ' + l.sub : ''), items: l.items, grid: true }]);
        return undefined;
    }
    return { open, search, draw, drawList, glyphs: { DISC, HEART } };
};
