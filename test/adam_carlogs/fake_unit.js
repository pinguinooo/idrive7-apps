'use strict';
/* One helper process as systemd's adam-carlogs-d@<instance>.service runs it (helper.test.js starts it with the
 * connection as stdin and stdout, as Accept=yes does): the real carlogsd.js run() with the test's options (a copy of a
 * unit's files, the fake nft, the hotspot on 127.0.0.1, no setuid) and chown recorded, not done (not root).
 *   node fake_unit.js <instance> <config.json>     config: {opts, nftState, chownLog, ifs} */
const fs = require('fs');
const path = require('path');

const cfg = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const FAKE_NFT = path.join(__dirname, '..', '..', 'apps', 'ridetube_plus', 'src', 'native', 'jap-ridetube-d', 'test', 'fake_nft.js');
fs.chownSync = (p, u, g) => fs.appendFileSync(cfg.chownLog, JSON.stringify([p, u, g]) + '\n');
const carlogsd = require(path.join(__dirname, '..', '..', 'native', 'adam-carlogs-d', 'carlogsd.js'));
const opts = Object.assign({}, cfg.opts, { nft: [process.execPath, FAKE_NFT, cfg.nftState], interfaces: () => cfg.ifs });
carlogsd.run(opts, { input: process.stdin, output: process.stdout, instance: process.argv[2] });
