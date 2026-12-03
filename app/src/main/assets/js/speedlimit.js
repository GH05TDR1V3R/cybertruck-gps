/**
 * CyberTruck GPS - speed limit of the road you are on, from OpenStreetMap
 * (maxspeed, and maxspeed:hgv for trucks when mapped), via the queued Overpass
 * client. Asked every CT_CONFIG.speedLimitEveryM metres or speedLimitEveryMs,
 * never on every GPS fix. Unknown limits stay unknown (shown as "?").
 *
 * OpenRouteService directions do not return speed limits, so OSM is the
 * source for both routing engines.
 */
'use strict';

class CtSpeedLimit {
  constructor() {
    this.value = null;        // km/h or null (unknown)
    this.hgv = false;         // true when the value is the truck-specific limit
    this.lastPos = null;
    this.lastTime = 0;
    this.busy = false;
    this.stale = false;   // true right after a maneuver until the new road's limit is known
  }

  static parse(v) {
    if (!v) return null;
    const s = String(v).toLowerCase();
    if (s === 'none' || s === 'signals' || s === 'variable') return null;
    const zone = { 'es:urban': 50, 'es:rural': 90, 'es:motorway': 120, 'es:trunk': 100, 'fr:urban': 50, 'fr:rural': 80, 'fr:motorway': 130, 'de:urban': 50, 'de:rural': 100, 'it:urban': 50, 'it:rural': 90, 'it:motorway': 130 };
    if (zone[s]) return zone[s];
    const n = parseInt(s, 10);
    if (isNaN(n)) return null;
    return /mph/.test(s) ? Math.round(n * 1.609) : n;
  }

  /** After a maneuver (new road): the next maybeUpdate() asks right away. */
  force(pos) { this.lastPos = null; this.lastTime = 0; this.stale = true; this.forcePos = pos ? pos.slice() : null; }

  /** Called from onFix; does nothing most of the time. */
  maybeUpdate(pos, heading) {
    if (!pos || this.busy) return;
    // right after a maneuver the old road is still within 25 m: wait until we are 80 m into the new one
    if (this.forcePos && CtUtil.distance(pos[0], pos[1], this.forcePos[0], this.forcePos[1]) < 80) return;
    this.forcePos = null;
    const now = Date.now();
    const moved = this.lastPos ? CtUtil.distance(pos[0], pos[1], this.lastPos[0], this.lastPos[1]) : Infinity;
    if (moved < CT_CONFIG.speedLimitEveryM && now - this.lastTime < CT_CONFIG.speedLimitEveryMs) return;
    this.lastPos = pos.slice();
    this.lastTime = now;
    this.busy = true;
    const q = `[out:json][timeout:10];way(around:25,${pos[0].toFixed(6)},${pos[1].toFixed(6)})["highway"]["highway"!~"footway|path|cycleway|service|track|steps"];out tags geom 6;`;
    CtOverpass.query(q, 12000).then((data) => {
      this.stale = false;
      this.value = null;
      this.hgv = false;
      const ways = (data.elements || []).filter((w) => w.geometry && w.geometry.length > 1);
      let best = null, bestScore = Infinity;
      ways.forEach((w) => {
        let d = Infinity, brg = null;
        for (let i = 0; i < w.geometry.length - 1; i++) {
          const a = [w.geometry[i].lat, w.geometry[i].lon], b = [w.geometry[i + 1].lat, w.geometry[i + 1].lon];
          const dd = CtUtil.distanceToSegment(pos, a, b);
          if (dd < d) { d = dd; brg = CtUtil.bearing(a[0], a[1], b[0], b[1]); }
        }
        // prefer the way aligned with our heading (either direction of travel)
        let penalty = 0;
        if (heading != null && brg != null) penalty = Math.min(CtUtil.angleDiff(brg, heading), CtUtil.angleDiff((brg + 180) % 360, heading)) > 35 ? 40 : 0;
        if (d + penalty < bestScore) { bestScore = d + penalty; best = w; }
      });
      if (best && bestScore < 40) {
        const t = best.tags || {};
        const hgv = CtSpeedLimit.parse(t['maxspeed:hgv']);
        const gen = CtSpeedLimit.parse(t.maxspeed);
        this.value = hgv || gen;
        this.hgv = !!hgv;
      }
    }).catch(() => { /* unknown */ }).finally(() => { this.busy = false; });
  }
}

window.ctSpeedLimit = new CtSpeedLimit();
