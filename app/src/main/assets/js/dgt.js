/**
 * CyberTruck GPS - official Spanish data from the DGT National Access Point
 * (DATEX II, free reuse): speed cameras (fixed and section) and real-time
 * traffic incidents (queues, roadworks, accidents, closures).
 *
 *  - Cameras:   https://infocar.dgt.es/datex2/dgt/PredefinedLocationsPublication/radares/content.xml
 *  - Incidents: https://infocar.dgt.es/datex2/v3/dgt/SituationPublication/incidencias.xml
 *               (updated every 5 minutes; Spain except Basque Country and Catalonia)
 *
 * The parsers only use element local names and are tolerant: DATEX II profiles
 * vary between versions, and unknown records are skipped instead of failing.
 */
'use strict';

(function () {
  // Fetched by the Android host with HttpURLConnection (the DGT server sends no CORS headers).
  const RADARS_URL = CT_CONFIG.dgtRadarsUrl;
  const INCIDENTS_URL = CT_CONFIG.dgtIncidentsUrl;
  const RADAR_CACHE_KEY = 'ctgps.dgt.radars.v1';
  const RADAR_MAX_AGE_MS = 7 * 24 * 3600 * 1000;
  const INCIDENTS_MIN_INTERVAL_MS = 5 * 60 * 1000;

  const byLocal = (root, name) => Array.from(root.getElementsByTagNameNS('*', name));
  const firstText = (root, name) => { const e = byLocal(root, name)[0]; return e ? e.textContent.trim() : ''; };

  /** All lat/lon pairs inside an element, in document order. */
  function coords(el) {
    const lats = byLocal(el, 'latitude').map((e) => parseFloat(e.textContent));
    const lons = byLocal(el, 'longitude').map((e) => parseFloat(e.textContent));
    const out = [];
    for (let i = 0; i < Math.min(lats.length, lons.length); i++) {
      if (isFinite(lats[i]) && isFinite(lons[i]) && Math.abs(lats[i]) > 1) out.push([lats[i], lons[i]]);
    }
    return out;
  }

  async function fetchXml(url, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.status = res.status; CtNet.fail('infocar.dgt.es', e.message); throw e; }
      const text = await res.text();
      CtNet.ok('infocar.dgt.es');
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      if (doc.getElementsByTagName('parsererror').length) throw new Error('XML');
      return doc;
    } finally {
      clearTimeout(timer);
    }
  }

  // ------------------------------------------------------------------ speed cameras

  function parseRadars(doc) {
    const out = [];
    const items = byLocal(doc, 'predefinedLocation').length ? byLocal(doc, 'predefinedLocation') : byLocal(doc, 'predefinedLocationReference');
    items.filter((el) => !(el.parentElement && /predefinedLocation$/.test(el.parentElement.localName))).forEach((el, i) => {
      const pts = coords(el);
      if (!pts.length) return;
      const name = firstText(el, 'value') || firstText(el, 'predefinedLocationName');
      const id = el.getAttribute('id') || `dgt${i}`;
      const isSection = /tramo/i.test(name) || (pts.length >= 2 && CtUtil.distance(pts[0][0], pts[0][1], pts[pts.length - 1][0], pts[pts.length - 1][1]) > 300);
      const speedTxt = (name.match(/(\d{2,3})\s*km\/?h/i) || [])[1];
      const maxspeed = speedTxt ? parseInt(speedTxt, 10) : null;
      if (isSection) {
        const a = pts[0], b = pts[pts.length - 1];
        const len = CtUtil.distance(a[0], a[1], b[0], b[1]);
        out.push({ id: `${id}:s`, lat: a[0], lng: a[1], kind: 'section_start', sectionId: id, sectionLengthM: len, name, maxspeed, direction: null, source: 'DGT' });
        out.push({ id: `${id}:e`, lat: b[0], lng: b[1], kind: 'section_end', sectionId: id, name, maxspeed, direction: null, source: 'DGT' });
      } else {
        out.push({ id, lat: pts[0][0], lng: pts[0][1], kind: 'fixed', name, maxspeed, direction: null, source: 'DGT' });
      }
    });
    return out;
  }

  // ------------------------------------------------------------------ incidents

  const CAUSES = [
    [/roadworks|maintenance|construction|obras/i, 'works'],
    [/accident|collision|vehicleObstruction|accidente/i, 'accident'],
    [/brokenDown|breakdown|averia|avería/i, 'breakdown'],
    [/weather|snow|ice|fog|rain|wind|flood|nieve|hielo|niebla|lluvia/i, 'weather'],
    [/closure|closed|roadClosed|carriagewayClosures|corte/i, 'closure'],
    [/event|demonstration|march|eventos/i, 'event'],
    [/obstruction|animal|object|obstáculo/i, 'obstruction'],
  ];

  function classify(text) {
    for (const [re, k] of CAUSES) if (re.test(text)) return k;
    return 'other';
  }

  function parseIncidents(doc) {
    const out = [];
    byLocal(doc, 'situationRecord').forEach((rec, i) => {
      const pts = coords(rec);
      if (!pts.length) return;
      const type = (rec.getAttribute('xsi:type') || rec.getAttributeNS('http://www.w3.org/2001/XMLSchema-instance', 'type') || '').replace(/^.*:/, '');
      const all = rec.textContent || '';
      const abnormal = firstText(rec, 'abnormalTrafficType');           // stationaryTraffic, queuingTraffic, slowTraffic, heavyTraffic
      const causeTxt = [type, firstText(rec, 'causeType'), firstText(rec, 'detailedCauseType'), firstText(rec, 'roadMaintenanceType'), firstText(rec, 'accidentType'), firstText(rec, 'roadOrCarriagewayOrLaneManagementType'), firstText(rec, 'weatherRelatedRoadConditionType')].join(' ');
      const isJam = /AbnormalTraffic/i.test(type) || !!abnormal;
      const cause = classify(isJam ? causeTxt.replace(/AbnormalTraffic/i, '') : causeTxt);
      let delayS = parseFloat(firstText(rec, 'delayTimeValue') || firstText(rec, 'delaysValue'));
      if (!isFinite(delayS)) delayS = null;
      const lengthAttr = parseFloat(firstText(rec, 'lengthAffected') || firstText(rec, 'queueLength'));
      const a = pts[0], b = pts[pts.length - 1];
      let lengthM = isFinite(lengthAttr) ? lengthAttr : CtUtil.distance(a[0], a[1], b[0], b[1]);
      const severity = firstText(rec, 'severity') || firstText(rec, 'overallSeverity');
      const road = firstText(rec, 'roadName') || firstText(rec, 'roadNumber') || (all.match(/\b(A|AP|N|M|R|E)-\d{1,4}\b/) || [''])[0];
      out.push({
        id: rec.getAttribute('id') || `inc${i}`,
        type, isJam, jamKind: abnormal || (isJam ? 'queuingTraffic' : ''),
        cause, delayS, lengthM, severity, road,
        from: a, to: b, points: pts,
        closure: /closure|closed|roadClosed/i.test(causeTxt),
      });
    });
    return out;
  }

  /** Minutes stuck: DGT delay when given, otherwise length / typical jam speed. */
  function estimateDelayMin(inc) {
    if (inc.delayS != null) return Math.max(1, Math.round(inc.delayS / 60));
    const kmh = /stationary/i.test(inc.jamKind) ? 5 : /queuing/i.test(inc.jamKind) ? 10 : /slow/i.test(inc.jamKind) ? 25 : 15;
    return Math.max(1, Math.round((inc.lengthM / 1000) / kmh * 60));
  }

  class CtDgt {
    constructor() {
      this.radars = [];
      this.radarError = null;
      this.incidents = [];
      this.incidentsTime = 0;
      this.incidentsError = null;
      this.loadingIncidents = false;
      this.loadCachedRadars();
    }

    /** Only inside Spain (rough box incl. Balearics and Canaries). */
    static inSpain(pos) {
      if (!pos) return false;
      const [la, lo] = pos;
      return (la > 35.8 && la < 43.9 && lo > -9.5 && lo < 4.5) || (la > 27.5 && la < 29.5 && lo > -18.3 && lo < -13.3);
    }

    loadCachedRadars() {
      try {
        const c = JSON.parse(localStorage.getItem(RADAR_CACHE_KEY) || 'null');
        if (c && Array.isArray(c.items)) { this.radars = c.items; this.radarsTime = c.time; }
      } catch (e) { /* none */ }
    }

    async refreshRadars(force = false) {
      if (CtNative.isAndroid && !(window.AndroidGps && window.AndroidGps.duckAudio)) return; // APK built without the 1.5 Java host (no DGT proxy): skip
      if (!force && this.radarsTime && Date.now() - this.radarsTime < RADAR_MAX_AGE_MS && this.radars.length) return this.radars;
      try {
        const doc = await fetchXml(RADARS_URL, 30000);
        const items = parseRadars(doc);
        if (items.length) {
          this.radars = items;
          this.radarsTime = Date.now();
          try { localStorage.setItem(RADAR_CACHE_KEY, JSON.stringify({ time: this.radarsTime, items })); } catch (e) { /* quota */ }
        }
        this.radarError = null;
      } catch (e) {
        this.radarError = e.message || String(e);
      }
      return this.radars;
    }

    async refreshIncidents(force = false) {
      if (CtNative.isAndroid && !(window.AndroidGps && window.AndroidGps.duckAudio)) return; // APK built without the 1.5 Java host (no DGT proxy): skip
      if (this.loadingIncidents) return this.incidents;
      if (!force && Date.now() - this.incidentsTime < INCIDENTS_MIN_INTERVAL_MS) return this.incidents;
      this.loadingIncidents = true;
      try {
        const doc = await fetchXml(INCIDENTS_URL, 40000);
        this.incidents = parseIncidents(doc);
        this.incidentsTime = Date.now();
        this.incidentsError = null;
      } catch (e) {
        this.incidentsError = e.message || String(e);
        this.incidentsTime = Date.now() - INCIDENTS_MIN_INTERVAL_MS + 60000; // retry in 1 min
      } finally {
        this.loadingIncidents = false;
      }
      return this.incidents;
    }

    /**
     * Incidents lying on the route ahead: [{ inc, distanceM, delayMin }], nearest first.
     * route = prepared route (coordinates + cum), along = metres already driven.
     */
    incidentsAhead(route, along, maxAheadM = 40000) {
      if (!route || !this.incidents.length) return [];
      const c = route.coordinates;
      const res = [];
      this.incidents.forEach((inc) => {
        // quick reject by bounding box of the route
        let best = Infinity, bestI = -1;
        const p = inc.from;
        for (let i = 0; i < c.length - 1; i++) {
          if (Math.abs(c[i][0] - p[0]) > 0.02 && Math.abs(c[i + 1][0] - p[0]) > 0.02) continue;
          if (Math.abs(c[i][1] - p[1]) > 0.03 && Math.abs(c[i + 1][1] - p[1]) > 0.03) continue;
          const d = CtUtil.distanceToSegment(p, c[i], c[i + 1]);
          if (d < best) { best = d; bestI = i; }
        }
        if (bestI < 0 || best > 120) return;
        const at = route.cum[bestI] + CtUtil.distance(c[bestI][0], c[bestI][1], p[0], p[1]);
        // the incident must also follow the route direction: its other end on the route, ahead
        if (inc.lengthM > 200) {
          const q = inc.to;
          let bq = Infinity, bqi = -1;
          for (let i = Math.max(0, bestI - 5); i < Math.min(c.length - 1, bestI + 600); i++) {
            const d = CtUtil.distanceToSegment(q, c[i], c[i + 1]);
            if (d < bq) { bq = d; bqi = i; }
          }
          if (bqi >= 0 && bq < 150 && route.cum[bqi] < at - 50) return; // opposite carriageway
        }
        const dist = at - along;
        if (dist < -inc.lengthM || dist > maxAheadM) return;
        res.push({ inc, distanceM: Math.max(0, dist), inside: dist <= 0, delayMin: inc.isJam ? estimateDelayMin(inc) : null });
      });
      return res.sort((x, y) => x.distanceM - y.distanceM);
    }

    /** DGT cameras near pos, in the same shape as the OSM cameras. */
    radarsNear(pos, radiusM) {
      if (!pos) return [];
      return this.radars.filter((r) => Math.abs(r.lat - pos[0]) < radiusM / 90000 && Math.abs(r.lng - pos[1]) < radiusM / 70000)
        .filter((r) => CtUtil.distance(pos[0], pos[1], r.lat, r.lng) < radiusM);
    }
  }

  window.CtDgtParsers = { parseRadars, parseIncidents, estimateDelayMin };
  window.ctDgt = new CtDgt();
})();
