(function () {
  const { start, vergunningen, gegenereerd } = window.VERGUNNINGEN;
  const COLORS = { omzetting: '#e07b00', woningvorming: '#7b3fe4' };
  const TYPE_NAME = { omzetting: 'Omzettingsvergunning', woningvorming: 'Woningvormingsvergunning' };
  const PDOK_REVERSE = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/reverse';

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDist = (m) => (m >= 1000 ? `${(m / 1000).toFixed(2).replace('.', ',')} km` : `${Math.round(m)} m`);
  const label = (v) => esc(v.adres) + (v.benaderd ? ' <em>(benaderd)</em>' : '');

  const map = L.map('map', { zoomControl: true }).setView([start.lat, start.lon], 16);
  L.tileLayer('https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/standaard/EPSG:3857/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: 'Kaartgegevens &copy; <a href="https://www.pdok.nl">PDOK</a>/Kadaster, adressen: BAG',
  }).addTo(map);

  vergunningen.forEach((v) => {
    L.circleMarker([v.lat, v.lon], {
      radius: 6, weight: 2, color: '#fff', fillColor: COLORS[v.type], fillOpacity: 1,
    }).bindTooltip(`${label(v)}<br>${TYPE_NAME[v.type]}${v.aantal > 1 ? ` (${v.aantal}×)` : ''}`).addTo(map);
  });

  const houseSvg = '<svg width="34" height="34" viewBox="0 0 24 24"><path d="M12 2.5 1.5 12h3v9h6v-6h3v6h6v-9h3z" fill="#00457c" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const houseIcon = L.divIcon({ className: 'house-icon', html: houseSvg, iconSize: [34, 34], iconAnchor: [17, 17] });
  const houseMarker = L.marker([start.lat, start.lon], { icon: houseIcon, zIndexOffset: 1000, interactive: false }).addTo(map);
  const radius = L.circle([start.lat, start.lon], { radius: Geo.RADIUS_M, color: '#00457c', weight: 1.5, dashArray: '6 5', fillOpacity: 0.06, interactive: false }).addTo(map);
  const overlay = L.layerGroup().addTo(map);

  let origin = { name: start.naam, address: start.adres, lat: start.lat, lon: start.lon, x: start.x, y: start.y };
  let results = [];
  let reverseToken = 0;

  function arrow(from, to, color) {
    const p0 = map.latLngToLayerPoint(from);
    const p1 = map.latLngToLayerPoint(to);
    const len = p0.distanceTo(p1);
    if (len < 1) return;
    const dir = p1.subtract(p0).divideBy(len);
    const perp = L.point(-dir.y, dir.x);
    const tip = p1.subtract(dir.multiplyBy(Math.min(8, len / 2)));
    const base = tip.subtract(dir.multiplyBy(13));
    const ll = (p) => map.layerPointToLatLng(p);
    L.polyline([from, ll(base)], { color, weight: 3, opacity: 0.9, interactive: false }).addTo(overlay);
    L.polygon([ll(tip), ll(base.add(perp.multiplyBy(6))), ll(base.subtract(perp.multiplyBy(6)))], {
      color, fillColor: color, fillOpacity: 1, weight: 1, interactive: false,
    }).addTo(overlay);
  }

  function render() {
    overlay.clearLayers();
    const from = L.latLng(origin.lat, origin.lon);
    houseMarker.setLatLng(from);
    radius.setLatLng(from);
    const placed = [];
    results.forEach((r) => {
      const to = L.latLng(r.vergunning.lat, r.vergunning.lon);
      arrow(from, to, COLORS[r.type]);
      const midPoint = map.latLngToLayerPoint(L.latLng((from.lat + to.lat) / 2, (from.lng + to.lng) / 2));
      for (let step = 0; step < 12; step++) {
        const offset = Math.ceil(step / 2) * 20 * (step % 2 ? 1 : -1);
        const candidate = L.point(midPoint.x, midPoint.y + offset);
        if (!placed.some((p) => Math.abs(p.x - candidate.x) < 60 && Math.abs(p.y - candidate.y) < 20)) {
          midPoint.y = candidate.y;
          break;
        }
      }
      placed.push(midPoint);
      const mid = map.layerPointToLatLng(midPoint);
      const cls = r.afstand <= Geo.RADIUS_M ? 'near' : 'far';
      L.marker(mid, {
        interactive: false,
        zIndexOffset: 2000,
        icon: L.divIcon({ className: 'label-icon', html: `<span class="dist-label ${cls}">${fmtDist(r.afstand)}</span>`, iconSize: null }),
      }).addTo(overlay);
    });
  }

  function renderPanel() {
    document.getElementById('origin-name').textContent = origin.name;
    document.getElementById('origin-address').textContent = origin.address || '';
    document.getElementById('origin-coords').textContent = `RD ${Math.round(origin.x)}, ${Math.round(origin.y)}`;
    document.getElementById('results').innerHTML = results.map((r) => {
      const cls = r.afstand <= Geo.RADIUS_M ? 'near' : 'far';
      return `<li><span class="num ${r.type}">${r.rang}</span><span class="addr">${label(r.vergunning)}<br><span class="type">${TYPE_NAME[r.type]}</span></span><span class="dist chip ${cls}">${fmtDist(r.afstand)}</span></li>`;
    }).join('');
    const inside = results.filter((r) => r.afstand <= Geo.RADIUS_M);
    const verdict = document.getElementById('verdict');
    verdict.className = inside.length ? 'near' : 'far';
    verdict.textContent = inside.length
      ? `Binnen 100 m ligt al ${inside.length} vergunning${inside.length > 1 ? 'en' : ''}: op deze plek zou een nieuwe aanvraag op het afstandscriterium worden geweigerd.`
      : 'Binnen 100 m ligt geen vergunning: het afstandscriterium staat een aanvraag niet in de weg.';
  }

  function setOrigin(o) {
    origin = o;
    results = Geo.nearest(origin, vergunningen);
    render();
    renderPanel();
  }

  async function reverseGeocode(lat, lon) {
    const token = ++reverseToken;
    try {
      const res = await fetch(`${PDOK_REVERSE}?lat=${lat}&lon=${lon}&type=adres&rows=1&fl=weergavenaam`);
      const doc = (await res.json()).response.docs[0];
      if (doc && token === reverseToken) {
        origin.address = `Dichtstbijzijnde adres: ${doc.weergavenaam}`;
        document.getElementById('origin-address').textContent = origin.address;
      }
    } catch (e) { /* adres is bijzaak; de berekening werkt ook zonder */ }
  }

  function pulse(latlng) {
    const m = L.marker(latlng, { interactive: false, icon: L.divIcon({ className: 'target-icon', html: '<div class="ring"></div>', iconSize: [0, 0] }) }).addTo(map);
    setTimeout(() => m.remove(), 1200);
  }

  map.on('click', (e) => {
    const { lat, lng } = e.latlng;
    const { x, y } = Geo.toRD(lat, lng);
    pulse(e.latlng);
    setOrigin({ name: 'Gekozen plek op de kaart', address: '', lat, lon: lng, x, y });
    reverseGeocode(lat, lng);
  });

  map.on('zoomend', render);

  document.getElementById('reset').addEventListener('click', () => {
    reverseToken++;
    setOrigin({ name: start.naam, address: start.adres, lat: start.lat, lon: start.lon, x: start.x, y: start.y });
    map.setView([start.lat, start.lon], 16);
  });

  document.getElementById('meta').textContent = `Gegevens: verleende vergunningen (${vergunningen.filter((v) => v.type === 'omzetting').length} omzetting, ${vergunningen.filter((v) => v.type === 'woningvorming').length} woningvorming; unieke adressen), peildatum ${gegenereerd}.`;

  setOrigin(origin);
})();
