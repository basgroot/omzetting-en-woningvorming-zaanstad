// Controle van de berekening: node scripts/check.cjs
const assert = require('node:assert');
const Geo = require('../geo.js');
const { start, vergunningen } = require('../data/vergunningen.json');

// 1. WGS84 -> RD (voor klikpunten) moet binnen 1 m van de RD-waarden van PDOK liggen
let maxErr = 0;
for (const v of [start, ...vergunningen]) {
  const rd = Geo.toRD(v.lat, v.lon);
  maxErr = Math.max(maxErr, Math.hypot(rd.x - v.x, rd.y - v.y));
}
console.log(`max. afwijking omrekening WGS84->RD: ${maxErr.toFixed(2)} m`);
assert(maxErr < 1, 'omrekening te onnauwkeurig');

// 2. Afstand: 3-4-5 driehoek
assert.strictEqual(Geo.distance({ x: 0, y: 0 }, { x: 30, y: 40 }), 50);

// 3. Dichtstbijzijnde: 3 omzetting + 2 woningvorming, oplopend, vergeleken met brute force
const result = Geo.nearest(start, vergunningen);
assert.strictEqual(result.filter((r) => r.type === 'omzetting').length, 3);
assert.strictEqual(result.filter((r) => r.type === 'woningvorming').length, 2);
for (const type of ['omzetting', 'woningvorming']) {
  const all = vergunningen.filter((v) => v.type === type).map((v) => Math.hypot(v.x - start.x, v.y - start.y)).sort((a, b) => a - b);
  const got = result.filter((r) => r.type === type).map((r) => r.afstand);
  got.forEach((d, i) => assert(Math.abs(d - all[i]) < 1e-9));
}
console.log('Vanaf het gemeentehuis:');
result.forEach((r) => console.log(`  ${r.type} #${r.rang}: ${r.vergunning.adres} – ${Math.round(r.afstand)} m`));
console.log('OK');
