/**
 * CyberTruck GPS - search and reverse geocoding with Nominatim (OpenStreetMap).
 * Usage policy: https://operations.osmfoundation.org/policies/nominatim/
 * (max. 1 request/second, no autocomplete, identify the application).
 */
'use strict';

class CtGeocoder {
  constructor() {
    this.lastReverse = { time: 0, pos: null };
    this.lastSearchTime = 0;
  }

  async search(query, near) {
    const wait = 1100 - (Date.now() - this.lastSearchTime);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.lastSearchTime = Date.now();
    const params = new URLSearchParams({ format: 'jsonv2', q: query, limit: '6', addressdetails: '1', 'accept-language': (window.CtI18n ? CtI18n.lang : 'es') });
    if (near) {
      const d = 2.5; // prefer (not restrict to) results around the current position
      params.set('viewbox', `${near[1] - d},${near[0] + d},${near[1] + d},${near[0] - d}`);
    }
    const data = await CtUtil.fetchJson(`${CT_CONFIG.nominatimUrl}/search?${params}`, {}, 10000);
    return (data || []).map((r) => ({
      name: r.display_name,
      shortName: r.name || (r.display_name || '').split(',')[0],
      lat: parseFloat(r.lat),
      lng: parseFloat(r.lon),
    }));
  }

  /** Returns { road, place } or null if throttled / failed. */
  async reverse(pos) {
    const now = Date.now();
    const last = this.lastReverse;
    if (now - last.time < CT_CONFIG.reverseGeocodeMinIntervalMs) return null;
    if (last.pos && CtUtil.distance(pos[0], pos[1], last.pos[0], last.pos[1]) < CT_CONFIG.reverseGeocodeMinDistanceM) return null;
    this.lastReverse = { time: now, pos: pos.slice() };
    try {
      const params = new URLSearchParams({ format: 'jsonv2', lat: pos[0].toFixed(5), lon: pos[1].toFixed(5), zoom: '17', addressdetails: '1', 'accept-language': (window.CtI18n ? CtI18n.lang : 'es') });
      const r = await CtUtil.fetchJson(`${CT_CONFIG.nominatimUrl}/reverse?${params}`, {}, 10000);
      const a = r.address || {};
      return {
        road: a.road || a.motorway || a.trunk || a.pedestrian || r.name || '',
        place: a.city || a.town || a.village || a.municipality || a.county || '',
      };
    } catch (e) {
      return null;
    }
  }
}

window.ctGeocoder = new CtGeocoder();
