'use strict';
/**
 * Collect logs for Claude (this local fork, cap carlogs; the service's carlogs.js): the car gathers its logs read-only
 * into one file and serves it once to a phone on its own Wi-Fi hotspot. The page asks first (Collect / Cancel; where the
 * HMI runs the screen, the menu entry pressed again collects), then "Collecting...", then the QR code of the file's URL
 * with the minutes left (or the hotspot it waits for), then "Downloaded" or why not. The service turns the share off by
 * itself after one download or 10 minutes; Close leaves the page with the share still on, Turn off ends it.
 *
 *   const page = require('./carlogs')({ model, send, changed, say, fit, t, message, C, QR, focus, X0, TOP, H, W, OFF, OFF2 });
 *   page.onBack = () => ...   main.js: leave the page (Cancel, Close)
 *   page.onMsg(m)    every daemon event: hello (a service with the cap: its state asked: a share may be on), carlogs
 *   page.open()      the page shown: the question, unless a collection or a share is under way
 *   page.asking()    the question (or why it failed) shows: where the HMI runs the screen, the menu entry collects
 *   page.collect()   {cmd:'collect_logs', on:true}
 *   page.down()      the service went away
 *   page.draw(cv)    from render, mode 'carlogs'
 */
const URL_RE = /^http:\/\/(\d{1,3}(?:\.\d{1,3}){3}):(\d{2,5})\/#[0-9a-f]{32}$/;
const COLLECT_MS = 150000;   // no answer by then: an error (the service gives its collector 120 s)

module.exports = function carlogsPage(o) {
    const { model, t, C, QR, H, W } = o;   // t: a whole sentence from the catalog; o.message: one with {values}
    const LIT = { literal: true }, LITB = { literal: true, font: 'bold' };
    const st = { state: 'confirm', url: null, expires: 0, at: 0, error: null };
    const page = {
        onBack: null,
        state: st,
        onMsg(m) {
            if (m.ev === 'hello') {
                if (Array.isArray(m.caps) && m.caps.indexOf('carlogs') >= 0) o.send({ cmd: 'collect_logs' });
                return;
            }
            if (m.ev !== 'carlogs') return;
            Object.assign(st, { at: Date.now(), url: null, expires: 0, error: null });
            if (m.state === 'collecting' || m.state === 'done') st.state = m.state;
            else if (m.state === 'ready') {
                st.state = 'ready';
                st.url = typeof m.url === 'string' && URL_RE.test(m.url) ? m.url : null;
                st.expires = typeof m.expires === 'number' && m.expires > 0 ? m.expires : 0;
            } else if (m.state === 'error') {
                st.state = 'error';
                st.error = typeof m.error === 'string' && m.error ? m.error.slice(0, 120) : 'failed';   // (the service's words, in English)
            } else st.state = 'confirm';   // off: asked first again
        },
        open() { if (st.state !== 'collecting' && st.state !== 'ready') Object.assign(st, { state: 'confirm', error: null }); },
        asking() { return st.state === 'confirm' || st.state === 'error'; },
        collect() {
            if (!model.can('carlogs') || st.state === 'collecting') return false;
            if (!o.send({ cmd: 'collect_logs', on: true })) Object.assign(st, { state: 'error', error: 'the RideTube service did not answer' });
            else Object.assign(st, { state: 'collecting', at: Date.now(), error: null });
            o.changed();
            return st.state === 'collecting';
        },
        down() { if (st.state === 'collecting' || st.state === 'ready') Object.assign(st, { state: 'confirm', url: null }); },
        draw(cv) {
            const X0 = o.X0, TOP = o.TOP;
            if (!model.connected) return o.say(cv, o.OFF, o.OFF2);
            if (st.state === 'collecting' && Date.now() - st.at > COLLECT_MS) Object.assign(st, { state: 'error', error: 'no answer' });
            const bottom = H + (cv.own ? cv.extra : 0);
            cv.text(t('Collect logs for Claude'), X0, TOP + 44, 30, '#ffffff', LITB);
            let y = TOP + 100;
            const line = (s, size, color, bold) => { cv.text(o.fit(cv, s, size, W - X0 - 40, bold ? LITB : LIT), X0, y, size, color, bold ? LITB : LIT); y += size + 18; };
            const back = (label) => ['carlogs:back', label, () => { if (st.state === 'collecting') off(); if (page.onBack) page.onBack(); }];
            const left = Math.max(1, Math.ceil((st.expires * 1000 - (Date.now() - st.at)) / 60000));
            if (st.state === 'ready' && st.url) {
                // the code on the left, as big as the page allows; the steps right of it (the phone remote's layout)
                const n = (() => { try { return QR.encode(st.url).length; } catch (e) { return 0; } })();
                const mod = n ? Math.max(4, Math.min(12, Math.floor((bottom - TOP - 40) / (n + 8)))) : 0, side = (n + 8) * mod;
                let x = X0;
                if (n) { QR.draw(cv, st.url, X0, TOP + 70, mod); x = X0 + side + 48; }
                const m = URL_RE.exec(st.url);
                y = TOP + 120;
                const step = (s, size, color, bold) => { cv.text(o.fit(cv, s, size, W - x - 40, bold ? LITB : LIT), x, y, size, color, bold ? LITB : LIT); y += size + 20; };
                step(t('1. Connect the phone to the car\'s Wi-Fi hotspot'), 32, C.text);
                step(t('2. Scan this code with its camera'), 32, C.text);
                step(t('3. Save the file, then send it to Claude'), 32, C.text);
                if (!n) step(m[1] + ':' + m[2], 24, C.amber, true);
                step(o.message('Address {address} · turns off by itself in {minutes} min', { address: m[1] + ':' + m[2], minutes: left }), 22, C.dim);
                buttons(cv, x, bottom, [back(t('Close')), ['carlogs:off', t('Turn off'), off]]);
            } else if (st.state === 'ready') {
                line(t('Waiting for the car\'s Wi-Fi hotspot'), 30, C.text, true);
                line(t('Turn on the car\'s Wi-Fi hotspot, then the code shows here'), 24, C.dim);
                line(o.message('The file is kept for {minutes} min', { minutes: left }), 24, C.dim);
                buttons(cv, X0, bottom, [back(t('Close')), ['carlogs:off', t('Turn off'), off]]);
            } else if (st.state === 'collecting') {
                line(t('Collecting...'), 30, C.text, true);
                buttons(cv, X0, bottom, [back(t('Cancel'))]);
            } else if (st.state === 'done') {
                line(t('Downloaded. The file is gone from the car.'), 30, C.text, true);
                buttons(cv, X0, bottom, [back(t('Close'))]);
            } else {
                line(t('Collect the car\'s logs into one file for your phone?'), 30, C.text, true);
                line(t('Read-only: nothing on the car changes. Addresses and ids are removed first.'), 24, C.dim);
                if (st.state === 'error') line(o.message('Could not collect the logs: {error}', { error: st.error }), 24, '#ffb3b3');
                buttons(cv, X0, bottom, [['carlogs:collect', st.state === 'error' ? t('Try again') : t('Collect'), () => page.collect(), true], back(t('Cancel'))]);
            }
            return undefined;
        }
    };
    function off() { o.send({ cmd: 'collect_logs', on: false }); o.changed(); }
    // where the kit runs the screen: the buttons; where the HMI does: only the menu entry, said when it would collect
    function buttons(cv, x, bottom, list) {
        const btnH = 76, by = bottom - btnH - 20;
        if (!cv.own) {
            if (page.asking()) cv.text(t('To collect them, press Collect logs for Claude in the menu again'), x, by + 48, 24, C.dim, LIT);
            return;
        }
        list.forEach((b) => {
            const bw = Math.max(260, cv.textWidth(b[1], 30, LITB) + 80), f = o.focus() === b[0];
            cv.roundRect(x, by, bw, btnH, 38, f ? '#ffffff' : b[3] ? C.red : C.card);
            cv.text(b[1], x + bw / 2, by + 49, 30, f ? '#0f0f0f' : '#ffffff', { literal: true, font: 'bold', align: 'center' });
            cv.target(x, by, bw, btnH, () => { b[2](); o.changed(); }, b[0], 38);
            x += bw + 24;
        });
    }
    return page;
};
