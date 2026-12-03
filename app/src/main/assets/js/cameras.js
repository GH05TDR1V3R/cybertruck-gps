/**
 * CyberTruck GPS - speed cameras from OpenStreetMap (highway=speed_camera),
 * fetched from the public Overpass API around the current position.
 *
 * Data comes from OSM contributors and may be incomplete or outdated.
 * Check local law: speed-camera warnings are restricted in some countries.
 */
'use strict';

class CtCameras {
  constructor() {
    this.cameras = [];          // { id, lat, lng, maxspeed (number|null), direction (number|null) }
    this.lastQueryCenter = null;
    this.lastQueryTime = 0;
    this.loading = false;
    this.warned = new Set();
    this.lastError = null;
  }

  shouldRefresh(pos) {
    if (this.loading) return false;
    if (Date.now() - this.lastQueryTime < CT_CONFIG.cameraMinQueryIntervalMs && this.lastQueryCenter) return false;
    if (this.lastError && Date.now() - this.lastQueryTime < 30000) return false;
    if (!this.lastQueryCenter) return true;
    return CtUtil.distance(pos[0], pos[1], this.lastQueryCenter[0], this.lastQueryCenter[1]) > CT_CONFIG.cameraRefreshDistanceM;
  }

  async refresh(pos) {
    this.loading = true;
    this.lastQueryTime = Date.now();
    const r = CT_CONFIG.cameraSearchRadiusM;
    const q = `[out:json][timeout:20];node["highway"="speed_camera"](around:${r},${pos[0].toFixed(5)},${pos[1].toFixed(5)});out body;`;
    try {
      const data = await CtOverpass.query(q, 25000);
      this.osm = (data.elements || []).map((e) => ({
        id: e.id,
        lat: e.lat,
        lng: e.lon,
        kind: 'osm',
        maxspeed: CtCameras.parseSpeed(e.tags && e.tags.maxspeed),
        direction: CtCameras.parseDirection(e.tags && e.tags.direction),
      }));
      this.merge(pos);
      this.lastQueryCenter = pos.slice();
      this.lastError = null;
    } catch (e) {
      this.lastError = e.message || String(e);
    } finally {
      this.loading = false;
    }
    return this.cameras;
  }

  /** OSM + official DGT list. A DGT camera within 80 m of an OSM one replaces it (keeps the OSM limit). */
  merge(pos) {
    const dgt = window.ctDgt && CtSettings.get('dgtData') ? window.ctDgt.radarsNear(pos, CT_CONFIG.cameraSearchRadiusM) : [];
    const osm = (this.osm || []).filter((o) => !dgt.some((d) => {
      if (CtUtil.distance(o.lat, o.lng, d.lat, d.lng) > 80) return false;
      if (d.maxspeed == null) d.maxspeed = o.maxspeed;
      if (d.direction == null) d.direction = o.direction;
      return true;
    }));
    this.cameras = dgt.concat(osm);
  }

  static parseSpeed(v) {
    if (!v) return null;
    const n = parseInt(v, 10);
    return isNaN(n) ? null : (/mph/.test(v) ? Math.round(n * 1.609) : n);
  }

  static parseDirection(v) {
    if (!v) return null;
    const n = parseFloat(v);
    return isNaN(n) ? null : n;
  }

  /** Cameras sorted by distance from pos, each with distanceM. */
  nearby(pos, limit = 10) {
    return this.cameras
      .map((c) => Object.assign({ distanceM: CtUtil.distance(pos[0], pos[1], c.lat, c.lng) }, c))
      .sort((a, b) => a.distanceM - b.distanceM)
      .slice(0, limit);
  }

  /**
   * Closest camera ahead within the alert distance. When heading is known,
   * cameras behind the vehicle (more than 60 degrees off) are ignored.
   */
  ahead(pos, heading) {
    let best = null;
    for (const c of this.cameras) {
      if (c.kind === 'section_end') continue;
      const d = CtUtil.distance(pos[0], pos[1], c.lat, c.lng);
      if (d > CT_CONFIG.cameraAlertDistanceM) continue;
      if (heading != null) {
        const brg = CtUtil.bearing(pos[0], pos[1], c.lat, c.lng);
        if (d > 40 && CtUtil.angleDiff(brg, heading) > 60) continue;
        if (c.direction != null && CtUtil.angleDiff(c.direction, heading) > 90 &&
            CtUtil.angleDiff((c.direction + 180) % 360, heading) > 90) continue;
      }
      if (!best || d < best.distanceM) best = Object.assign({ distanceM: d }, c);
    }
    return best;
  }
}

window.ctCameras = new CtCameras();
