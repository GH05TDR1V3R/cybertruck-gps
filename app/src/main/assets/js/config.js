/**
 * CyberTruck GPS - configuration and persisted user settings.
 * Network endpoints must stay in sync with:
 *   - the Content-Security-Policy in offline.html
 *   - WebPolicy.ALLOWED_HOSTS in the Android app
 */
'use strict';

window.CT_CONFIG = Object.freeze({
  appName: 'CyberTruck GPS',
  // Network hosts: keep in sync with WebPolicy.ALLOWED_HOSTS (Android) and the CSP in offline.html.
  //   tile.openstreetmap.org, router.project-osrm.org, api.openrouteservice.org,
  //   nominatim.openstreetmap.org, overpass-api.de, infocar.dgt.es (fetched natively)
  //   overpass.private.coffee (public Overpass mirror, used when overpass-api.de is busy or down)
  dgtRadarsUrl: 'https://infocar.dgt.es/datex2/dgt/PredefinedLocationsPublication/radares/content.xml',
  dgtIncidentsUrl: 'https://infocar.dgt.es/datex2/v3/dgt/SituationPublication/incidencias.xml',
  // Optional recorded clips, if added later, can be served by the Android host.
  assetHost: '',
  // Work done every N metres / seconds instead of on every GPS fix
  camerasEveryM: 50,
  camerasEveryMs: 5000,
  speedLimitEveryM: 250,
  speedLimitEveryMs: 45000,
  listsEveryMs: 8000,
  // Search and settings are locked above this speed (use the microphone instead)
  lockAboveKmh: 10,
  osmTilesUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  osmCopyrightUrl: 'https://www.openstreetmap.org/copyright',
  osrmRouteUrl: 'https://router.project-osrm.org/route/v1/driving/',
  orsHgvUrl: 'https://api.openrouteservice.org/v2/directions/driving-hgv/geojson',
  nominatimUrl: 'https://nominatim.openstreetmap.org',
  overpassUrl: 'https://overpass-api.de/api/interpreter',
  // second public Overpass instance, used when the main one is busy or fails
  overpassMirrorUrl: 'https://overpass.private.coffee/api/interpreter',
  // Neutral start view (whole Iberian Peninsula) until the first GPS fix arrives.
  defaultCenter: [40.0, -3.7],
  defaultZoom: 6,
  drivingZoom: 17,
  // Speed-camera lookup (OSM highway=speed_camera via Overpass)
  cameraSearchRadiusM: 15000,
  cameraRefreshDistanceM: 7000,
  cameraMinQueryIntervalMs: 90000,
  cameraAlertDistanceM: 700,
  // Reverse geocoding throttle (Nominatim usage policy: max 1 request/second)
  reverseGeocodeMinIntervalMs: 30000,
  reverseGeocodeMinDistanceM: 200,
  // Off-route detection
  offRouteDistanceM: 80,
  rerouteMinIntervalMs: 20000,
  // Driving camera (Google Maps / Waze style)
  autoZoomBySpeed: [          // [min km/h, zoom] - farther view at higher speed
    [0, 17], [35, 16.5], [60, 16], [85, 15.5], [105, 15],
  ],
  zoomMin: 12,
  zoomMax: 18,
  maneuverZoomInM: 350,       // zoom in a little when the next turn is this close
  cleanUiSpeedKmh: 8,         // above this speed the interface goes "clean"
  cleanUiRestoreDelayMs: 12000,
  revealUiMs: 7000,           // tap the map in clean mode to show buttons for a while
  // Service areas (OSM via Overpass)
  servicesSearchRadiusM: 35000,
  servicesRefreshDistanceM: 15000,
  servicesMaxFromRouteM: 600,
  // Sign panel: show the lane / signpost panel from this distance
  signpostShowM: 2500,
});

window.CtSettings = (function () {
  const STORAGE_KEY = 'ctgps.settings.v1';
  const defaults = {
    routingEngine: 'osrm',      // 'osrm' (car profile, no truck restrictions) | 'ors' (driving-hgv, needs user key)
    orsApiKey: '',              // stored only on this device (WebView localStorage), never in the repo
    cameraAlerts: true,
    // DGT feeds (official Spanish cameras + live incidents). Off by default since 1.6.1:
    // they failed often on the road; OSM cameras work everywhere without them.
    dgtData: false,
    robotVoice: false,          // legacy flag (migrated to voice: 'robot')
    voice: 'system',            // 'system' (Android TTS) | 'robot' (TTS, low pitch). 'male'/'female' need optional recorded voice packs (not shipped)
    voiceVolume: 1.6,           // WebAudio gain for the voice clips (1.0 - 2.5)
    speakStreetNames: false,    // add street names with the device TTS after the clip
    muted: false,
    headingUp: true,
    map3d: false,               // tilted 3D view (heavier on phones)            // map rotates with the direction of travel
    zoomLocked: false,          // keep the driving zoom fixed instead of auto zoom by speed
    lockedZoom: 15.5,
    zoomCity: 16.5,             // < 40 km/h: close, for city streets
    zoomRoad: 14.75,            // 40-75 km/h: wide
    zoomHighway: 13.75,         // > 75 km/h: very wide, see far ahead
    zoomInForTurns: true,       // zoom in a bit before each maneuver
    signDistanceM: 4000,        // show the big sign (signpost + lanes) from this distance
    truckMaxSpeedKmh: 90,       // speed warnings use min(road limit, this)
    speedWarnings: true,
    trafficAlerts: true,
    lockWhileDriving: false,     // no typing in search / settings while moving
    myPlaces: [],               // user's own saved places, only on this device
    poiOnMap: ['truckfuel', 'services', 'truckpark'],   // POI categories drawn on the map while driving        // DGT real-time incidents ahead on the route
    avgTruckSpeedKmh: 75,       // used to give a more realistic ETA for OSRM car routes
    mapStyle: 'neon',           // 'neon' (filtered OSM) | 'standard' (plain OSM)
    truck: { height: 4.0, weight: 40, length: 16.5, width: 2.55, hazmat: false },
  };

  let state = load();

  function load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredCloneSafe(defaults);
      const parsed = JSON.parse(raw);
      if (parsed.voice == null && parsed.robotVoice) parsed.voice = 'robot';
      return Object.assign(structuredCloneSafe(defaults), parsed, {
        truck: Object.assign({}, defaults.truck, parsed.truck || {}),
      });
    } catch (e) {
      return structuredCloneSafe(defaults);
    }
  }

  function structuredCloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      /* storage unavailable: settings live for this session only */
    }
  }

  return {
    get(key) { return state[key]; },
    set(key, value) { state[key] = value; save(); },
    all() { return structuredCloneSafe(state); },
    hasOrsKey() { return typeof state.orsApiKey === 'string' && state.orsApiKey.trim().length > 10; },
  };
})();

/**
 * Overpass (public OSM server) allows ~2 parallel queries per IP and answers
 * 429/504 when busy. All app queries go through this queue, one at a time.
 */
window.CtOverpass = (function () {
  let chain = Promise.resolve();
  let busyUntil = 0;
  async function run(query, timeoutMs) {
    const wait = busyUntil - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const req = (url) => CtUtil.fetchJson(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(query),
    }, timeoutMs);
    try {
      return await req(CT_CONFIG.overpassUrl);
    } catch (e) {
      // main server busy, down or too slow: ask the mirror instead of waiting
      if (CT_CONFIG.overpassMirrorUrl) {
        try {
          const r = await req(CT_CONFIG.overpassMirrorUrl);
          CtNet.ok('overpass-api.de');
          return r;
        } catch (e2) { /* both failed */ }
      }
      if (e.status === 429) busyUntil = Date.now() + 5000;
      throw e;
    }
  }
  return {
    /** Queued query. Rejects after timeoutMs (per attempt). */
    query(q, timeoutMs = 25000) {
      const p = chain.then(() => run(q, timeoutMs));
      chain = p.catch(() => {});
      return p;
    },
  };
})();

/** Which online services are failing right now, so the UI can say "data not available". */
window.CtNet = (function () {
  const state = {};   // host -> { failedAt, reason }
  const listeners = [];
  return {
    ok(host) { if (state[host]) { delete state[host]; listeners.forEach((f) => f()); } },
    fail(host, reason) { state[host] = { failedAt: Date.now(), reason }; listeners.forEach((f) => f(host, reason)); },
    /** hosts that failed in the last 2 minutes */
    down() { const t = Date.now() - 120000; return Object.keys(state).filter((h) => state[h].failedAt > t); },
    onChange(f) { listeners.push(f); },
  };
})();

window.CtUtil = {
  /** Great-circle distance in metres. */
  distance(lat1, lon1, lat2, lon2) {
    const R = 6371e3;
    const p1 = lat1 * Math.PI / 180;
    const p2 = lat2 * Math.PI / 180;
    const dp = (lat2 - lat1) * Math.PI / 180;
    const dl = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  },
  /** Initial bearing in degrees (0 = north). */
  bearing(lat1, lon1, lat2, lon2) {
    const y = Math.sin((lon2 - lon1) * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180);
    const x = Math.cos(lat1 * Math.PI / 180) * Math.sin(lat2 * Math.PI / 180) -
      Math.sin(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.cos((lon2 - lon1) * Math.PI / 180);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  },
  angleDiff(a, b) {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  },
  /** Distance in metres from point p to segment a-b (all [lat, lng]); equirectangular approximation. */
  distanceToSegment(p, a, b) {
    const k = Math.cos(p[0] * Math.PI / 180);
    const ax = (a[1] - p[1]) * k, ay = a[0] - p[0];
    const bx = (b[1] - p[1]) * k, by = b[0] - p[0];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? -(ax * dx + ay * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const x = ax + t * dx, y = ay + t * dy;
    return Math.sqrt(x * x + y * y) * 111320;
  },
  formatDistance(m) {
    if (m == null || !isFinite(m)) return '--';
    if (m >= 10000) return `${Math.round(m / 1000)} km`;
    if (m >= 1000) return `${(m / 1000).toFixed(1)} km`;
    if (m >= 100) return `${Math.round(m / 50) * 50} m`;
    return `${Math.max(0, Math.round(m / 10) * 10)} m`;
  },
  setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  },
  show(id, visible) {
    const el = document.getElementById(id);
    if (el) el.style.display = visible ? '' : 'none';
  },
  async fetchJson(url, options = {}, timeoutMs = 10000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const host = (url.match(/^https?:\/\/([^/]+)/) || [])[1] || '';
    try {
      const res = await fetch(url, Object.assign({}, options, { signal: ctrl.signal }));
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      const data = await res.json();
      CtNet.ok(host);
      return data;
    } catch (e) {
      // 4xx from the user's own input (bad key, no route) is not an outage
      if (!e.status || e.status >= 500 || e.status === 429) CtNet.fail(host, e.name === 'AbortError' ? 'timeout' : (e.message || String(e)));
      throw e;
    } finally {
      clearTimeout(timer);
    }
  },
  /** GET JSON with one retry after a short pause (5xx, 429 or timeout). */
  async fetchJsonRetry(url, options = {}, timeoutMs = 10000) {
    try {
      return await CtUtil.fetchJson(url, options, timeoutMs);
    } catch (e) {
      if (e.status && e.status < 500 && e.status !== 429) throw e;
      await new Promise((r) => setTimeout(r, 2500));
      return CtUtil.fetchJson(url, options, timeoutMs);
    }
  },
};
