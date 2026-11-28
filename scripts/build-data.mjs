// Geocodeert de adressen uit scripts/input/*.txt via PDOK Locatieserver (BAG)
// en schrijft data/vergunningen.json en data/data.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free';
const FL = 'weergavenaam,centroide_rd,centroide_ll,postcode,huis_nlt,adresseerbaarobject_id';

const parsePoint = (wkt) => wkt.match(/POINT\(([\d.]+) ([\d.]+)\)/).slice(1).map(Number);

async function lookup(q) {
  const url = `${API}?q=${encodeURIComponent(q)}&fq=type:adres&fq=gemeentenaam:Zaanstad&rows=20&fl=${FL}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`PDOK ${res.status} voor ${q}`);
  return (await res.json()).response.docs;
}

async function geocode(line) {
  const [straatNr, plaats, postcode] = line.split(' - ').map((s) => s.trim());
  const m = straatNr.match(/^(.*?)\s+(\d+)([A-Za-z]?)(?:[\s-]+([A-Za-z0-9]+))?$/);
  if (!m) throw new Error(`Kan adres niet lezen: ${line}`);
  const nummer = m[2] + m[3] + (m[4] ? `-${m[4]}` : '');
  const wanted = nummer.toUpperCase();
  const docs = [...(await lookup(`${postcode} ${m[2]}`)), ...(await lookup(`${postcode} ${nummer}`))];
  const adres = `${straatNr}, ${postcode} ${plaats}`;
  const hit = docs.find((d) => d.postcode === postcode && String(d.huis_nlt).toUpperCase() === wanted);
  if (hit) {
    const [x, y] = parsePoint(hit.centroide_rd);
    const [lon, lat] = parsePoint(hit.centroide_ll);
    return { adres, bagId: hit.adresseerbaarobject_id, x, y, lat, lon };
  }
  // Vergunning op een pand waarvan alleen de letter-adressen (2A, 2B, ...) in de BAG staan
  const inPostcode = [...new Map(docs.filter((d) => d.postcode === postcode).map((d) => [d.adresseerbaarobject_id, d])).values()];
  const upper = (d) => String(d.huis_nlt).toUpperCase();
  const prefixed = inPostcode.filter((d) => upper(d).startsWith(wanted) && upper(d) !== wanted && !/\d/.test(upper(d)[wanted.length]));
  const siblings = prefixed.length ? prefixed : inPostcode.filter((d) => upper(d).replace(/\D+.*$/, '') === m[2] && /^\d+[A-Z]/.test(upper(d)));
  if (!siblings.length) throw new Error(`Geen BAG-match voor ${line}`);
  const avg = (i, pick) => siblings.map((d) => pick(d.centroide_rd)[i]).reduce((a, b) => a + b, 0) / siblings.length;
  const avgLl = (i) => siblings.map((d) => parsePoint(d.centroide_ll)[i]).reduce((a, b) => a + b, 0) / siblings.length;
  console.warn(`Benaderd (gemiddelde van ${siblings.map((d) => d.huis_nlt).join(', ')}): ${line}`);
  return { adres, bagId: `benaderd-${postcode}-${nummer}`, x: avg(0, parsePoint), y: avg(1, parsePoint), lat: avgLl(1), lon: avgLl(0), benaderd: true };
}

async function build(type, file) {
  const lines = readFileSync(join(root, 'scripts/input', file), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const byBag = new Map();
  for (const line of lines) {
    const g = await geocode(line);
    const key = g.bagId;
    if (!byBag.has(key)) byBag.set(key, { ...g, type, aantal: 0 });
    byBag.get(key).aantal += 1;
  }
  return [...byBag.values()];
}

const [start] = await lookup('Stadhuisplein 100 1506MZ Zaandam');
const [sx, sy] = parsePoint(start.centroide_rd);
const [slon, slat] = parsePoint(start.centroide_ll);

const vergunningen = [
  ...(await build('omzetting', 'omzetting.txt')),
  ...(await build('woningvorming', 'woningvorming.txt')),
];

const out = {
  gegenereerd: new Date().toISOString().slice(0, 10),
  start: { naam: 'Gemeentehuis Zaanstad', adres: start.weergavenaam, x: sx, y: sy, lat: slat, lon: slon },
  vergunningen,
};
writeFileSync(join(root, 'data/vergunningen.json'), JSON.stringify(out, null, 1));
writeFileSync(join(root, 'data/data.js'), `window.VERGUNNINGEN = ${JSON.stringify(out)};\n`);
const count = (t) => vergunningen.filter((v) => v.type === t).length;
console.log(`omzetting: ${count('omzetting')} locaties, woningvorming: ${count('woningvorming')} locaties`);
