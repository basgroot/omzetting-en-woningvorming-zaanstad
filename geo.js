(function (root) {
  const proj4lib = root.proj4 || require('./lib/proj4.js');

  const RD = '+proj=sterea +lat_0=52.15616055555555 +lon_0=5.38763888888889 +k=0.9999079 +x_0=155000 +y_0=463000 +ellps=bessel +towgs84=565.4171,50.3319,465.5524,-0.398957,0.343988,-1.8774,4.0725 +units=m +no_defs';
  proj4lib.defs('EPSG:28992', RD);

  const RADIUS_M = 100;
  const COUNTS = { omzetting: 3, woningvorming: 2 };

  function toRD(lat, lon) {
    const [x, y] = proj4lib('EPSG:4326', 'EPSG:28992', [lon, lat]);
    return { x, y };
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function nearest(origin, vergunningen, counts = COUNTS) {
    const result = [];
    for (const type of Object.keys(counts)) {
      vergunningen
        .filter((v) => v.type === type)
        .map((v) => ({ vergunning: v, afstand: distance(origin, v) }))
        .sort((p, q) => p.afstand - q.afstand)
        .slice(0, counts[type])
        .forEach((r, i) => result.push({ ...r, type, rang: i + 1 }));
    }
    return result;
  }

  const api = { toRD, distance, nearest, RADIUS_M, COUNTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Geo = api;
})(typeof window !== 'undefined' ? window : globalThis);
