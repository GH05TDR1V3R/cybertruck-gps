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
    this.searchCache = new Map();   // query -> results (this session)
    this.reverseCache = new Map();  // ~100 m grid -> { road, place }
  }

  async search(query, near) {
    const key = `${CtI18n.lang}|${query.toLowerCase()}`;
    if (this.searchCache.has(key)) return this.searchCache.get(key);
    const res = await this.searchOnline(query, near);
    if (this.searchCache.size > 50) this.searchCache.delete(this.searchCache.keys().next().value);
    this.searchCache.set(key, res);
    return res;
  }

  async searchOnline(query, near) {
    const wait = 1100 - (Date.now() - this.lastSearchTime);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.lastSearchTime = Date.now();
    const params = new URLSearchParams({ format: 'jsonv2', q: query, limit: '6', addressdetails: '1', 'accept-language': (window.CtI18n ? CtI18n.lang : 'es') });
    if (near) {
      const d = 2.5; // prefer (not restrict to) results around the current position
      params.set('viewbox', `${near[1] - d},${near[0] + d},${near[1] + d},${near[0] - d}`);
    }
    const data = await CtUtil.fetchJsonRetry(`${CT_CONFIG.nominatimUrl}/search?${params}`, {}, 10000);
    return (data || []).map((r) => ({
      name: r.display_name,
      shortName: r.name || (r.display_name || '').split(',')[0],
      lat: parseFloat(r.lat),
      lng: parseFloat(r.lon),
    }));
  }

  /** Returns { road, place } or null if throttled / failed. */
  async reverse(pos) {
    const cell = `${Math.round(pos[0] * 1000)}:${Math.round(pos[1] * 1000)}`;
    if (this.reverseCache.has(cell)) return this.reverseCache.get(cell);
    const now = Date.now();
    const last = this.lastReverse;
    if (now - last.time < CT_CONFIG.reverseGeocodeMinIntervalMs) return null;
    if (last.pos && CtUtil.distance(pos[0], pos[1], last.pos[0], last.pos[1]) < CT_CONFIG.reverseGeocodeMinDistanceM) return null;
    this.lastReverse = { time: now, pos: pos.slice() };
    try {
      const params = new URLSearchParams({ format: 'jsonv2', lat: pos[0].toFixed(5), lon: pos[1].toFixed(5), zoom: '17', addressdetails: '1', 'accept-language': (window.CtI18n ? CtI18n.lang : 'es') });
      const r = await CtUtil.fetchJson(`${CT_CONFIG.nominatimUrl}/reverse?${params}`, {}, 10000);
      const a = r.address || {};
      const out = {
        road: a.road || a.motorway || a.trunk || a.pedestrian || r.name || '',
        place: a.city || a.town || a.village || a.municipality || a.county || '',
      };
      if (this.reverseCache.size > 300) this.reverseCache.delete(this.reverseCache.keys().next().value);
      this.reverseCache.set(cell, out);
      return out;
    } catch (e) {
      return null;
    }
  }
}

window.ctGeocoder = new CtGeocoder();
