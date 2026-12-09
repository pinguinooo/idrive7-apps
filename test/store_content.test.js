'use strict';
/**
 * The car's Store lists an installed app as an update when its content changes, even at the same version
 * (tools/store-content.js, the Store's rule, pinned below to mgu-updater 0.8.69's own results). This layout keeps that
 * to one app per change: a change in one component's folder or in its own mgu-repo.json entry lists only that
 * component, a new or removed entry lists nothing else, and files no build reads (the kit's icons and notices, docs,
 * tests, tools) list nothing. What stays shared, by design: the kit's runtime, platform and build tools go into every
 * app the kit builds, so a change there lists each of them. Each of those apps builds from just the files the Store
 * downloads for it (its folder, its build's shared paths and script).
 */
const assert = require('assert');
const cp = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const store = require('../tools/store-content');

const ROOT = path.join(__dirname, '..');
const KIT_BUILD = 'kit/tools/build.py';
const doc = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'mgu-repo.json'), 'utf8'));
const FILES = store.files(ROOT);
const at = (d, touched, extra) => {
    const out = {};
    store.listing(d, store.treeOf(extra ? FILES.concat(extra) : FILES, touched)).forEach((c) => { out[c.id] = c; });
    return out;
};
const BASE = at(doc());
const COMPS = Object.keys(BASE).map((id) => BASE[id]);
/** What the car lists after a change: the components whose content differs from now, added or removed ones too. */
const lists = (d, touched, extra) => {
    const now = at(d || doc(), touched, extra);
    return Object.keys(Object.assign({}, BASE, now))
        .filter((id) => !BASE[id] || !now[id] || BASE[id].content !== now[id].content).sort();
};
const kitApps = COMPS.filter((c) => c.entry.build && c.entry.build.python === KIT_BUILD);
const entryOf = (d, c) => c.entry.pattern ? [].concat(d.apps).filter((p) => c.path.indexOf(p.path.slice(0, -1)) === 0)[0]
    : (d.components || []).concat(d.tools || []).filter((e) => e.id === c.id)[0];

// A made-up tree (an apps pattern with excludes, a narrower shared, a whole-repo build, a tool inside an app's folder,
// a service tool) and the content of each component that mgu-updater 0.8.69's repoCatalog gives for it (the Go code
// fed the same tree by job 12091329's tools/store_content_test.go). Ids are sha1('fixture ' + path).
const FIXTURE = {
    files: ['apps/_x/app.json', 'apps/one/app.json', 'apps/one/main.js', 'apps/two/app.json', 'apps/own/app.json', 'apps/own/main.js',
        'apps/own/helper/component.json', 'apps/whole/app.json', 'kit/runtime/a.js', 'kit/icons/one.svg', 'kit/tools/build.py',
        'native/t-one/component.json', 'native/svc/svc', 'tools/b.js', 'mgu-repo.json'],
    doc: {
        schema: 1,
        apps: { path: 'apps/*', manifest: 'app.json', exclude: ['_x', 'own', 'whole'], build: { python: 'kit/tools/build.py', args: ['{id}'], shared: ['kit'] } },
        components: [
            { id: 'own_app', kind: 'app', path: 'apps/own', manifest: 'app.json', build: { python: 'kit/tools/build.py', args: ['{id}'], shared: ['kit/runtime'] } },
            { id: 'whole', kind: 'app', path: 'apps/whole', build: { node: 'tools/b.js', args: [] } },
            { id: 't-one', kind: 'tool', path: 'native/t-one' },
            { id: 't-in', kind: 'tool', path: 'apps/own/helper' }
        ],
        tools: [{ id: 't-svc', path: 'native/svc', version: '1.0.0', service: { exec: 'svc' } }]
    },
    content: {
        own_app: '40610b364e3243fe90876d6ba81841d519c7207c6528c57a7536b6ac4a4ecfd8',
        whole: 'd967b7d0b5e60ffca5202a18c6cae4fcb4c4f88bdb00e2447192500f7e70185c',
        't-one': 'e3449bf4370aa7aa73c4d85f5f84f79c894c0a40e396d57e9bc2ee8d1ccbb471',
        't-in': 'fdd60a99c2a99ba0dd1fccfecc6dd960aef8790f1039c30b9305736d00f50719',
        't-svc': '2ee126bddf255220aac7b3c6d06df3c5fac7cca5cd84af9116d2dc592f12cece',
        one: '983e05f35757cd3c30845a98881509a91ebf29419354cb74634e4c40450868e3',
        two: 'ef53085fb8539d58d6f099dcd33687f404e95b307c585876f23a8b3e05701821'
    }
};

const mkdirp = (d) => { if (!fs.existsSync(d)) { mkdirp(path.dirname(d)); fs.mkdirSync(d); } };
function rmrf(p) {
    let st;
    try { st = fs.lstatSync(p); } catch (e) { return; }
    if (st.isDirectory()) fs.readdirSync(p).forEach((n) => rmrf(path.join(p, n)));
    if (st.isDirectory()) fs.rmdirSync(p); else fs.unlinkSync(p);
}

const tests = [
    ['the content is the Store\'s: a made-up tree gives what mgu-updater 0.8.69\'s own code gives', () => {
        const sha = (s) => crypto.createHash('sha1').update('fixture ' + s).digest('hex');
        const dirs = {};
        FIXTURE.files.forEach((p) => { for (let i = p.indexOf('/'); i > 0; i = p.indexOf('/', i + 1)) dirs[p.slice(0, i)] = true; });
        const tree = store.treeFrom(sha('root'), Object.keys(dirs).map((d) => [d, 'tree', sha(d)])
            .concat(FIXTURE.files.map((p) => [p, 'blob', sha(p)])));
        const got = {};
        store.listing(FIXTURE.doc, tree).forEach((c) => { got[c.id] = c.content; });
        assert.deepStrictEqual(got, FIXTURE.content);
    }],
    ['every app folder has its own mgu-repo.json entry (the Store lists only entries), none is built from the whole repo', () => {
        const paths = COMPS.map((c) => c.path);
        fs.readdirSync(path.join(ROOT, 'apps')).filter((d) => d[0] !== '_' && fs.statSync(path.join(ROOT, 'apps', d)).isDirectory())
            .forEach((d) => assert.ok(paths.indexOf('apps/' + d) >= 0, 'apps/' + d + ' has no components entry in mgu-repo.json, so the Store does not list it'));
        assert.ok(doc().apps === undefined, 'no apps pattern: its one entry is every app\'s, so an edit to it (an exclude for a new app) lists them all');
        COMPS.forEach((c) => assert.notStrictEqual(c.spec.paths[0], '', c.id + ': a build without shared paths counts every file in the repo'));
    }],
    ['a change in one component\'s folder lists that component and no other', () => {
        COMPS.forEach((c) => {
            const own = [c.manifest].concat(c.spec.paths).filter((p) => p.indexOf(c.path + '/') === 0 && FILES.indexOf(p) >= 0);
            assert.ok(own.length > 0, c.id + ': no file of its own to change');
            own.forEach((f) => assert.deepStrictEqual(lists(null, [f]), [c.id], 'a change to ' + f));
        });
    }],
    ['a change to one component\'s mgu-repo.json entry lists only that component', () => {
        COMPS.forEach((c) => {
            const d = doc();
            entryOf(d, c).title = 'Changed';
            assert.deepStrictEqual(lists(d), [c.id], 'an edit to ' + c.id + '\'s entry');
        });
    }],
    ['a new app or tool with its own entry lists only itself; removing one lists only that one', () => {
        const d = doc();
        d.components.push(Object.assign({}, kitApps[0].entry, { id: 'adam_zz_new', path: 'apps/adam_zz_new' }),
            { id: 'adam-zz-new-d', kind: 'tool', path: 'native/adam-zz-new-d' });
        assert.deepStrictEqual(lists(d, null, ['apps/adam_zz_new/app.json', 'apps/adam_zz_new/main.js', 'native/adam-zz-new-d/component.json']),
            ['adam-zz-new-d', 'adam_zz_new']);
        COMPS.forEach((c) => {
            const r = doc();
            r.components = r.components.filter((e) => e.id !== c.id);
            assert.deepStrictEqual(lists(r), [c.id], 'removing ' + c.id);
        });
    }],
    ['files no build reads list nothing: the kit\'s icons and notices, docs, tests, tools, the template', () => {
        const none = FILES.filter((f) => /^(kit\/(icons\/|NOTICE|LICENSE)|docs\/|test\/|tools\/|apps\/_template\/|README\.md$|LICENSE$)/.test(f));
        assert.ok(none.filter((f) => /^kit\/icons\//.test(f)).length >= 5 && none.length > 30, none.length + ' files');
        none.forEach((f) => assert.deepStrictEqual(lists(null, [f]), [], 'a change to ' + f));
    }],
    ['what stays shared: a change to the kit\'s runtime, platform or build tools lists every app the kit builds, nothing else', () => {
        const ids = kitApps.map((c) => c.id).sort();
        assert.deepStrictEqual(ids, ['adam_carlogs', 'adam_mtrack', 'adam_shiftlights', 'adam_vitals']);
        const kit = FILES.filter((f) => /^kit\/(runtime|platform|tools)\//.test(f));
        assert.ok(kit.length > 30, kit.length + ' kit files');
        kit.forEach((f) => assert.deepStrictEqual(lists(null, [f]), ids, 'a change to ' + f));
    }]
];

// each app the kit builds, from only what the Store downloads for it (mgu-updater buildPaths): its folder, its build's
// shared paths and script, and an oap-sdk where the Store generates one (a placeholder here)
kitApps.forEach((c) => tests.push([c.id + ' builds from only the files the Store downloads for it', () => {
    const b = c.entry.build, version = JSON.parse(fs.readFileSync(path.join(ROOT, c.manifest), 'utf8')).version;
    const fill = (s) => s.replace(/\{id\}/g, c.id).replace(/\{version\}/g, version).replace(/\{dir\}/g, c.path);
    const want = [c.path].concat(b.shared, [b.python, b.node].filter(Boolean));
    const t = fs.mkdtempSync(path.join(os.tmpdir(), 'store-build-'));
    try {
        FILES.filter((f) => want.some((p) => f === p || f.indexOf(p + '/') === 0)).forEach((f) => {
            mkdirp(path.dirname(path.join(t, f)));
            fs.copyFileSync(path.join(ROOT, f), path.join(t, f));
        });
        mkdirp(path.join(t, b.sdk));
        fs.writeFileSync(path.join(t, b.sdk, 'index.js'), 'module.exports = {};\n');
        fs.writeFileSync(path.join(t, b.sdk, 'package.json'), '{"name": "oap-sdk", "version": "0.0.0-placeholder", "main": "index.js"}\n');
        const r = cp.spawnSync('python3', [b.python].concat(b.args.map(fill)), { cwd: t, encoding: 'utf8' });
        assert.strictEqual(r.status, 0, 'the build failed: ' + (r.stderr || r.error || '').toString().slice(-600));
        assert.ok(fs.existsSync(path.join(t, fill(b.output))), fill(b.output) + ' was not made');
    } finally {
        rmrf(t);
    }
}]));

module.exports = tests;
