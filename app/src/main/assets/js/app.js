/**
 * CyberTruck GPS - main controller.
 * Real GPS only (no simulated driving, no invented data). Values that are not
 * known yet are shown as "--" or hidden.
 */
'use strict';

const T = (k, v) => CtI18n.t(k, v);
const CtDgt_inSpain = (pos) => {
  if (!pos) return false;
  const [la, lo] = pos;
  return (la > 35.8 && la < 43.9 && lo > -9.5 && lo < 4.5) || (la > 27.5 && la < 29.5 && lo > -18.3 && lo < -13.3);
};

class CtApp {
  constructor() {
    this.map = null;
    this.layers = {};
    this.mapStyle = CtSettings.get('mapStyle') === 'standard' ? 'standard' : 'neon';
    this.vehicleMarker = null;
    this.accuracyCircle = null;
    this.routeLine = null;
    this.routeCasing = null;
    this.destMarker = null;
    this.cameraLayer = null;
    this.poiLayer = null;

    this.position = null;        // [lat, lng] of the last real fix
    this.prevPosition = null;
    this.speedKmh = null;
    this.heading = null;
    this.accuracy = null;
    this.gpsStatus = 'waiting';
    this.lastFixWall = 0;

    this.route = null;
    this.destination = null;     // { name, lat, lng }
    this.via = [];               // intermediate stops [{ name, lat, lng }]
    this.nextStepIdx = 1;
    this.spoken = new Set();
    this.isNavigating = false;
    this.offRouteCount = 0;
    this.lastRerouteTime = 0;
    this.is3D = !!CtSettings.get('map3d');   // 2D by default: much lighter on phones
    this.cameraAlertSilencedId = null;
    this.distToNextManeuver = null;
    this.alongM = 0;
    this.remainingM = null;
    this.remainingS = null;
    this.currentLimit = null;
    this.overSpeedCount = 0;
    this.lastOverSpeedWarn = 0;
    this.lastLimitSpoken = null;
    this.movingFixes = 0;
    this.slowSince = 0;
    this.cleanUi = false;
    this.poiCat = CtSettings.get('poiCat') || 'truckfuel';
    this.announcedPois = new Set();

    const safe = (name, fn) => { try { fn(); } catch (e) { this.reportError(`${name}: ${e.message || e}`); } };
    safe('i18n', () => { CtI18n.apply(); CtNative.setTtsLanguage(CtI18n.TAGS[CtI18n.lang]); });
    this.initMap();
    this.camera = new CtCamera(this);
    // GPS first: nothing below may stop the position updates from starting.
    CtNative.watchPosition((fix) => { try { this.onFix(fix); } catch (e) { this.reportError(`gps: ${e.message || e}`); } }, (s) => this.onGpsStatus(s));
    safe('ui', () => this.bindUi());
    safe('settings', () => this.loadSettingsIntoUi());
    safe('poi', () => { this.buildPoiCats(); this.buildPoiMapSettings(); });
    safe('layout', () => this.applyLayout());
    safe('view', () => this.syncViewToggles());
    this.startClock();
    this.startBattery();
    setInterval(() => this.refreshDrivingTimerUi(), 1000);
    setInterval(() => this.watchdog(), 3000);
    safe('ui2', () => { this.refreshZoomUi(); this.refreshCompassUi(); this.refreshIdleTexts(); this.renderRecents(); this.renderMyPlaces(); });
    // "data not available" notices for OSRM / Overpass / Nominatim / DGT
    CtNet.onChange((host, reason) => this.refreshNetStatus(host, reason));
    // No fix after a while: show a clear GPS banner with a button that asks again.
    setTimeout(() => { if (!this.position) this.showGpsHelp(true); }, 8000);
    setInterval(() => this.updatePoiMap(), 10000);
  }

  refreshNetStatus(host, reason) {
    const names = { 'router.project-osrm.org': 'net_osrm', 'api.openrouteservice.org': 'net_ors', 'overpass-api.de': 'net_overpass', 'nominatim.openstreetmap.org': 'net_nominatim', 'infocar.dgt.es': 'net_dgt' };
    const down = CtNet.down().filter((h) => names[h]);
    const chip = document.getElementById('net-chip');
    if (chip) {
      chip.style.display = down.length ? '' : 'none';
      const short = { 'router.project-osrm.org': 'OSRM', 'api.openrouteservice.org': 'ORS', 'overpass-api.de': 'POI', 'nominatim.openstreetmap.org': '🔎', 'infocar.dgt.es': 'DGT' };
      chip.textContent = `⚠ ${T('net_short')}: ${down.map((h) => short[h]).join(' ')}`;
      chip.title = down.map((h) => T(names[h])).join(' · ');
    }
    if (host && names[host]) {
      this.netToasted = this.netToasted || {};
      if (!this.netToasted[host] || Date.now() - this.netToasted[host] > 120000) {
        this.netToasted[host] = Date.now();
        this.toast(T('net_down', { what: T(names[host]) }));
      }
    }
  }

  /** Errors are shown on screen (short) instead of leaving the app silently stuck. */
  reportError(msg) {
    console.error(msg);
    this.toast(`⚠ ${msg}`.slice(0, 140));
  }

  showGpsHelp(show) {
    const el = document.getElementById('gps-help');
    if (el) el.style.display = show ? '' : 'none';
  }

  // ------------------------------------------------------------------ map

  initMap() {
    this.map = L.map('map', {
      center: CT_CONFIG.defaultCenter,
      zoom: CT_CONFIG.defaultZoom,
      zoomControl: false,
      attributionControl: false,   // attribution is shown in the cockpit (the map container is oversized)
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 90,
    });

    const osmOptions = { maxZoom: 19, keepBuffer: 1, updateWhenZooming: false };
    // Same OSM tiles; the neon look is only a CSS filter applied on the client.
    this.layers.neon = L.tileLayer(CT_CONFIG.osmTilesUrl, Object.assign({ className: 'tiles-neon' }, osmOptions));
    this.layers.standard = L.tileLayer(CT_CONFIG.osmTilesUrl, osmOptions);
    this.layers[this.mapStyle].addTo(this.map);
    this.updateLayerLabels();

    this.cameraLayer = L.layerGroup().addTo(this.map);
    this.poiLayer = L.layerGroup().addTo(this.map);
    this.poiAutoLayer = L.layerGroup().addTo(this.map);

    this.map.doubleClickZoom.disable();
    this.map.on('dragstart', () => {
      this.camera.release();
      document.getElementById('btn-floating-recenter')?.classList.add('visible');
      this.revealUi();
    });
    this.map.on('dragend', () => this.camera.frame(true));
    this.map.on('moveend', () => { if (!this.camera || !this.camera.follow) { clearTimeout(this.poiMoveT); this.poiMoveT = setTimeout(() => { this.lastPoiMapLoad = 0; this.updatePoiMap(true); }, 600); } });
    this.map.on('click', () => this.revealUi());
  }

  vehicleIcon() {
    return L.divIcon({
      className: 'truck-custom-icon',
      iconSize: [60, 60],
      iconAnchor: [30, 30],
      html: '<div id="truck-marker-element">' +
        '<svg viewBox="0 0 54 54" width="60" height="60" style="filter: drop-shadow(0 0 12px #00f5ff);">' +
        '<circle cx="27" cy="27" r="22" fill="rgba(0,245,255,0.15)" stroke="#00f5ff" stroke-width="1.5" stroke-dasharray="4 2"/>' +
        '<polygon points="27,6 42,42 27,33 12,42" fill="#00f5ff" stroke="#ffffff" stroke-width="2"/>' +
        '<polygon points="27,14 36,36 27,30 18,36" fill="#00ff88"/></svg></div>',
    });
  }

  toggleMapStyle() {
    this.map.removeLayer(this.layers[this.mapStyle]);
    this.mapStyle = this.mapStyle === 'neon' ? 'standard' : 'neon';
    this.layers[this.mapStyle].addTo(this.map);
    CtSettings.set('mapStyle', this.mapStyle);
    this.updateLayerLabels();
    this.syncViewToggles();
  }

  /** Menu "VISTA" buttons reflect the current state. */
  syncViewToggles() {
    document.getElementById('map-viewport')?.classList.toggle('mode-3d', this.is3D);
    document.getElementById('btn-toggle-3d')?.classList.toggle('active', this.is3D);
    CtUtil.setText('btn-3d-label', T(this.is3D ? 'map3d' : 'map2d'));
    document.getElementById('btn-toggle-map-layer')?.classList.toggle('active', this.mapStyle === 'neon');
    document.getElementById('btn-toggle-cameras')?.classList.toggle('active', !!CtSettings.get('cameraAlerts'));
    document.getElementById('btn-toggle-hud')?.classList.toggle('active', document.body.classList.contains('hud-windscreen-mode'));
  }

  updateLayerLabels() {
    CtUtil.setText('neo-layer-name-badge', this.mapStyle === 'neon' ? 'OSM NEÓN' : 'OSM');
    CtUtil.setText('map-layer-label', this.mapStyle === 'neon' ? 'NEÓN' : 'OSM');
  }

  toggle3D(force) {
    this.is3D = typeof force === 'boolean' ? force : !this.is3D;
    CtSettings.set('map3d', this.is3D);
    document.getElementById('map-viewport')?.classList.toggle('mode-3d', this.is3D);
    document.getElementById('btn-toggle-3d')?.classList.toggle('active-3d', this.is3D);
    this.syncViewToggles();
    this.camera.frame(true);
  }

  /** Drive view = the camera follows the truck and the map rotates/zooms by itself. */
  isDriveView() {
    return this.camera ? this.camera.follow && (this.isNavigating || this.movingFixes >= 2) : false;
  }

  // ------------------------------------------------------------------ layout

  applyLayout() {
    const update = () => {
      const w = window.innerWidth, h = window.innerHeight;
      const land = w > h && w >= 640;
      document.body.classList.toggle('layout-landscape', land);
      document.body.classList.toggle('layout-tablet', Math.min(w, h) >= 560);
      if (this.camera) this.camera.frame(true);
    };
    update();
    window.addEventListener('resize', () => setTimeout(update, 120));
    window.addEventListener('orientationchange', () => setTimeout(update, 300));
  }

  /** Clean interface while moving (Google Maps / Waze style). */
  updateCleanUi() {
    const fast = this.speedKmh != null && this.speedKmh > CT_CONFIG.cleanUiSpeedKmh;
    if (fast) { this.movingFixes++; this.slowSince = 0; } else if (this.speedKmh != null && this.speedKmh < 3) {
      if (!this.slowSince) this.slowSince = Date.now();
    }
    if (!fast && this.speedKmh == null) this.movingFixes = Math.max(0, this.movingFixes - 1);
    let clean = this.cleanUi;
    if (this.movingFixes >= 3) clean = true;
    if (this.slowSince && Date.now() - this.slowSince > CT_CONFIG.cleanUiRestoreDelayMs) { clean = false; this.movingFixes = 0; }
    if (clean !== this.cleanUi) {
      this.cleanUi = clean;
      document.body.classList.toggle('ui-clean', clean);
      this.camera.frame(true);
    }
  }

  revealUi() {
    if (!this.cleanUi) return;
    document.body.classList.add('ui-reveal');
    clearTimeout(this.revealTimer);
    this.revealTimer = setTimeout(() => document.body.classList.remove('ui-reveal'), CT_CONFIG.revealUiMs);
  }

  // ------------------------------------------------------------------ GPS

  onGpsStatus(status) {
    if (status === this.gpsStatus) return;
    const prev = this.gpsStatus;
    this.gpsStatus = status;
    const dot = document.getElementById('neo-gps-dot');
    if (dot) dot.classList.toggle('live', status === 'ok');
    if (status === 'denied') {
      CtUtil.setText('neo-status-system-text', T('gps_denied'));
      this.toast(T('perm_toast'));
    } else if (status === 'unavailable') {
      CtUtil.setText('neo-status-system-text', T('gps_unavailable'));
    } else if (status === 'waiting') {
      CtUtil.setText('neo-status-system-text', T('gps_waiting'));
    }
    if (prev === 'ok' && status === 'lost' && this.isNavigating) window.ctAudio.say(['gps_lost'], T('v_gps_lost'), { priority: 1 });
  }

  /** Detects a GPS that stopped delivering fixes while navigating. */
  watchdog() {
    if (this.gpsStatus === 'ok' && this.lastFixWall && Date.now() - this.lastFixWall > 12000) {
      this.onGpsStatus('lost');
      CtUtil.setText('neo-status-system-text', T('gps_waiting'));
    }
  }

  onPermissionResult(granted) {
    if (granted) CtNative.requestGps();
    else this.onGpsStatus('denied');
  }

  onFix(fix) {
    const pos = [fix.lat, fix.lng];
    const first = !this.position;
    this.prevPosition = this.position;
    this.position = pos;
    if (this.prevPosition) {
      const step = CtUtil.distance(this.prevPosition[0], this.prevPosition[1], pos[0], pos[1]);
      if (step < 200) this.odometer = (this.odometer || 0) + step;   // ignore GPS jumps
    }
    this.lastFixWall = Date.now();
    if (first) this.showGpsHelp(false);
    if (this.gpsStatus !== 'ok') this.onGpsStatus('ok');
    this.accuracy = fix.accuracy;
    this.speedKmh = fix.speedKmh != null ? fix.speedKmh : this.estimateSpeed(fix);
    if (fix.bearing != null && (this.speedKmh == null || this.speedKmh > 3)) {
      this.heading = fix.bearing;
    } else if (this.prevPosition && CtUtil.distance(this.prevPosition[0], this.prevPosition[1], pos[0], pos[1]) > 8) {
      this.heading = CtUtil.bearing(this.prevPosition[0], this.prevPosition[1], pos[0], pos[1]);
    }
    this.lastFixTime = fix.time;

    this.updateCleanUi();
    if (first) {
      this.map.setView(pos, 15);
      this.camera.pos = pos.slice();
    }
    this.camera.onFix(pos, this.heading, this.speedKmh);
    this.updateAccuracyCircle();
    this.updateStatusBar();
    this.updateSpeedUi();
    window.ctDrivingTimer.update(this.speedKmh);
    CtUtil.setText('search-origin-text', `${pos[0].toFixed(5)}, ${pos[1].toFixed(5)} (GPS)`);

    // Navigation needs every fix; everything else runs every N metres or seconds.
    if (this.route) this.updateNavigation();
    window.ctSpeedLimit.maybeUpdate(pos, this.heading);
    this.updateSpeedLimit();
    this.updateSection();
    this.updateStreetName();
    if (this.every('cams', CT_CONFIG.camerasEveryMs, CT_CONFIG.camerasEveryM)) this.updateCameras();
    if (this.every('lists', CT_CONFIG.listsEveryMs)) {
      this.updateNextServices();
      this.updateTraffic();
      this.maybeRefreshDgtRadars();
      this.updatePoiMap();
      if (document.getElementById('poi-panel')?.classList.contains('open')) this.renderPoiList();
    }
    this.applyDrivingLock();
  }

  /** Road we are on: shown inside the top sign (and in the bottom bar where that is still used). */
  setRoadName(text) {
    CtUtil.setText('hud-current-road', text);
    CtUtil.setText('nav-road', text && text !== '--' ? text : '');
  }

  /** true when at least ms have passed or m metres were driven since the last time for this key */
  every(key, ms, m = null) {
    this.lastRun = this.lastRun || {};
    const r = this.lastRun[key];
    const now = Date.now();
    const moved = r && m != null && this.position ? CtUtil.distance(r.pos[0], r.pos[1], this.position[0], this.position[1]) : 0;
    if (!r || now - r.t >= ms || (m != null && moved >= m)) {
      this.lastRun[key] = { t: now, pos: this.position ? this.position.slice() : [0, 0] };
      return true;
    }
    return false;
  }

  estimateSpeed(fix) {
    if (!this.prevPosition || !this.prevFixTime) { this.prevFixTime = fix.time; return null; }
    const dt = (fix.time - this.prevFixTime) / 1000;
    this.prevFixTime = fix.time;
    if (dt < 0.5 || dt > 10) return null;
    const kmh = CtUtil.distance(this.prevPosition[0], this.prevPosition[1], fix.lat, fix.lng) / dt * 3.6;
    return kmh > 160 ? null : kmh; // ignore GPS jumps
  }

  /** Called by the camera animation loop with the interpolated position. */
  drawVehicle(p) {
    if (!this.vehicleMarker) {
      this.vehicleMarker = L.marker(p, { icon: this.vehicleIcon(), interactive: false, zIndexOffset: 1000 }).addTo(this.map);
    } else {
      this.vehicleMarker.setLatLng(p);
    }
    const el = document.getElementById('truck-marker-element');
    if (el && this.heading != null) el.style.transform = `rotate(${this.heading}deg)`;
  }

  updateAccuracyCircle() {
    if (!this.accuracy) return;
    if (!this.accuracyCircle) {
      this.accuracyCircle = L.circle(this.position, { radius: this.accuracy, color: '#00f5ff', weight: 1, fillOpacity: 0.06, interactive: false }).addTo(this.map);
    } else {
      this.accuracyCircle.setLatLng(this.position).setRadius(this.accuracy);
    }
  }

  updateStatusBar() {
    const acc = this.accuracy != null ? `±${Math.round(this.accuracy)} m` : T('no_data');
    CtUtil.setText('neo-status-system-text', T('gps_active', { acc }));
    CtUtil.setText('hud-gps-accuracy', T('gps_accuracy', { acc }));
  }

  /** iGO data box: cruising = speed / limit / time; navigating = speed / distance / arrival. */
  refreshDataFields() {
    const nav = !!this.route;
    document.getElementById('igo-data')?.classList.toggle('cruising', !nav);
    if (nav) return;
    const rows = document.querySelectorAll('#igo-data .igo-row');
    if (rows.length < 3) return;
    rows[1].querySelector('.igo-k').textContent = T('limit');
    CtUtil.setText('igo-dist', this.currentLimit ? String(this.currentLimit) : '?');
    CtUtil.setText('igo-dist-unit', 'km/h');
    rows[2].querySelector('.igo-k').textContent = T('clock');
    const d = new Date();
    CtUtil.setText('igo-eta', `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
    CtUtil.setText('igo-remaining', '');
  }

  updateSpeedUi() {
    this.refreshDataFields();
    const v = this.speedKmh == null ? '--' : String(Math.round(this.speedKmh));
    CtUtil.setText('hud-speed-value', v);
    CtUtil.setText('igo-speed', v);
    CtUtil.setText('speed-bubble-value', v);
  }

  // ------------------------------------------------------------------ speed limit

  updateSpeedLimit() {
    const limit = window.ctSpeedLimit.value;
    this.currentLimit = limit;
    const sign = document.getElementById('limit-sign');
    if (sign) {
      sign.style.display = '';
      sign.classList.toggle('unknown', !limit);
      sign.classList.toggle('hgv', !!(limit && window.ctSpeedLimit.hgv));
      sign.title = limit ? '' : T('limit_unknown');
    }
    CtUtil.setText('limit-value', limit ? String(limit) : '?');

    const truckMax = Number(CtSettings.get('truckMaxSpeedKmh')) || 90;
    const allowed = limit ? Math.min(limit, truckMax) : truckMax;
    // no warning while the limit belongs to the road we just left (after a maneuver), and only
    // after ~6 s above the limit, so a slip road or a short overtake does not trigger it
    const over = !window.ctSpeedLimit.stale && this.speedKmh != null && this.speedKmh > allowed + 4;
    this.overSpeedCount = over ? this.overSpeedCount + 1 : 0;
    const warn = this.overSpeedCount >= 6 && CtSettings.get('speedWarnings');
    document.body.classList.toggle('overspeed', warn);
    if (warn && Date.now() - this.lastOverSpeedWarn > 60000) {
      this.lastOverSpeedWarn = Date.now();
      window.ctAudio.alarm();
      window.ctAudio.say(['overspeed'], T('v_overspeed'), { priority: 1 });
    }
  }

  async updateStreetName() {
    const r = await window.ctGeocoder.reverse(this.position);
    if (!r) return;
    if (!this.routeRoad) this.setRoadName(r.road ? r.road.toUpperCase() : '--');
    CtUtil.setText('hud-current-place', r.place || '');
    if (!this.route) CtUtil.setText('maneuver-street-name', r.road || '');
  }

  // ------------------------------------------------------------------ speed cameras (OSM)

  async updateCameras() {
    const enabled = !!CtSettings.get('cameraAlerts');
    if (!enabled) { this.hideCameraAlert(); return; }
    if (window.ctCameras.shouldRefresh(this.position)) {
      await window.ctCameras.refresh(this.position);
      this.renderCameraMarkers();
    }
    if (document.getElementById('tablet-telemetry-sidebar')?.classList.contains('open')) this.renderCameraList();
    const cam = window.ctCameras.ahead(this.position, this.heading);
    if (!cam) { this.hideCameraAlert(); return; }

    CtUtil.setText('radar-alert-distance', CtUtil.formatDistance(cam.distanceM));
    const titleEl = document.querySelector('#hud-radar-alert .radar-title');
    if (titleEl) titleEl.textContent = T(cam.kind === 'section_start' ? 'radar_section' : cam.source === 'DGT' ? 'radar_dgt' : 'radar_osm');
    if (cam.kind === 'section_start' && cam.distanceM < 40 && (!this.section || this.section.id !== cam.sectionId)) {
      this.section = { id: cam.sectionId, odo0: this.odometer || 0, t0: Date.now(), limit: cam.maxspeed, lengthM: cam.sectionLengthM || 10000 };
    }
    CtUtil.setText('radar-alert-limit', cam.maxspeed ? String(cam.maxspeed) : '?');
    if (this.cameraAlertSilencedId !== cam.id) CtUtil.show('hud-radar-alert', true);
    if (!window.ctCameras.warned.has(cam.id)) {
      window.ctCameras.warned.add(cam.id);
      window.ctAudio.cameraBeep();
      const keys = ['radar'];
      const lim = cam.maxspeed && [30, 40, 50, 60, 70, 80, 90, 100, 110, 120].includes(Number(cam.maxspeed)) ? `lim${cam.maxspeed}` : null;
      if (lim) keys.push(lim);
      setTimeout(() => window.ctAudio.say(keys, T('v_radar') + (cam.maxspeed ? T('v_limit', { n: cam.maxspeed }) : ''), { priority: 2 }), 500);
    }
  }

  /** Section control: live average speed between the start and the end camera. */
  updateSection() {
    const sec = this.section;
    if (!sec) { CtUtil.show('hud-section', false); return; }
    const dist = (this.odometer || 0) - sec.odo0;
    const secs = (Date.now() - sec.t0) / 1000;
    const end = window.ctCameras.cameras.find((c) => c.kind === 'section_end' && c.sectionId === sec.id);
    const atEnd = end && this.position && CtUtil.distance(this.position[0], this.position[1], end.lat, end.lng) < 60;
    if (atEnd || dist > sec.lengthM + 1500 || secs > 3600) { this.section = null; CtUtil.show('hud-section', false); return; }
    const avg = secs > 5 ? dist / secs * 3.6 : null;
    CtUtil.show('hud-section', true);
    CtUtil.setText('sec-avg', avg == null ? '--' : String(Math.round(avg)));
    CtUtil.setText('sec-limit', sec.limit ? String(sec.limit) : '?');
    document.getElementById('hud-section')?.classList.toggle('over', !!(avg && sec.limit && avg > sec.limit));
  }

  /** Official DGT camera list (Spain): refreshed weekly, cached on the device. */
  maybeRefreshDgtRadars() {
    if (!CtSettings.get('dgtData') || !window.ctDgt || !CtDgt_inSpain(this.position)) return;
    if (this.dgtRadarsAsked && Date.now() - this.dgtRadarsAsked < 6 * 3600 * 1000) return;
    this.dgtRadarsAsked = Date.now();
    window.ctDgt.refreshRadars().then(() => {
      window.ctCameras.merge(this.position);
      this.renderCameraMarkers();
    });
  }

  /** DGT real-time incidents ahead on the route: queue length, minutes stuck and cause. */
  updateTraffic() {
    const card = document.getElementById('hud-traffic-alert');
    if (!card) return;
    if (!this.route || !this.isNavigating || !CtSettings.get('dgtData') || !window.ctDgt || !CtDgt_inSpain(this.position)) { card.style.display = 'none'; return; }
    window.ctDgt.refreshIncidents().then(() => {});
    const list = window.ctDgt.incidentsAhead(this.route, this.alongM || 0, 40000)
      .filter((x) => x.inc.isJam || x.inc.closure || x.inc.cause === 'accident' || x.inc.cause === 'works');
    const hit = list[0];
    if (!hit) { card.style.display = 'none'; return; }
    const inc = hit.inc;
    const title = inc.closure ? 'tr_closure' : inc.isJam ? (/slow/i.test(inc.jamKind) ? 'tr_slow' : 'tr_jam') : 'tr_incident';
    card.style.display = '';
    card.classList.toggle('severe', inc.closure || /stationary/i.test(inc.jamKind));
    CtUtil.setText('tc-icon', inc.cause === 'works' ? '🚧' : inc.cause === 'accident' ? '💥' : inc.closure ? '⛔' : inc.cause === 'weather' ? '🌨' : '🚗');
    CtUtil.setText('tc-title', T(title));
    CtUtil.setText('tc-dist', hit.inside ? T('tr_inside') : T('tr_in', { d: CtUtil.formatDistance(hit.distanceM) }));
    CtUtil.setText('tc-len', inc.lengthM > 150 ? T('tr_len', { d: CtUtil.formatDistance(inc.lengthM) }) : '');
    CtUtil.setText('tc-cause', `${T(`c_${inc.cause}`)}${inc.road ? ` · ${inc.road}` : ''} · ${T('tr_source')}`);
    CtUtil.setText('tc-delay', hit.delayMin != null ? `~${hit.delayMin}` : '--');
    // voice: once when it appears (< 15 km) and again at < 3 km
    this.spokenTraffic = this.spokenTraffic || new Set();
    const stage = hit.distanceM < 3000 ? 'near' : hit.distanceM < 15000 ? 'far' : null;
    const key = `${inc.id}:${stage}`;
    if (stage && !this.spokenTraffic.has(key)) {
      this.spokenTraffic.add(key);
      const kmN = Math.round(hit.distanceM / 1000);
      const km = hit.distanceM >= 950 ? (kmN <= 1 ? '1 kilómetro' : `${kmN} kilómetros`) : `${Math.round(hit.distanceM / 100) * 100} metros`;
      const what = inc.closure ? 'corte de carretera' : inc.isJam ? (/slow/i.test(inc.jamKind) ? 'circulación lenta' : 'retención') : (inc.cause === 'accident' ? 'accidente' : inc.cause === 'works' ? 'obras' : 'incidencia');
      const lenTxt = inc.lengthM > 900 ? ` de ${Math.round(inc.lengthM / 1000)} kilómetros` : '';
      const delayTxt = hit.delayMin ? ` Unos ${hit.delayMin} minutos.` : '';
      const why = inc.isJam && inc.cause !== 'other' ? ` Motivo: ${T(`c_${inc.cause}`).replace(/^[^:]*:\s*/, '')}.` : '';
      window.ctAudio.alarm();
      setTimeout(() => window.ctAudio.speak(`Atención, ${what}${lenTxt} a ${km}.${delayTxt}${why}`), 900);
    }
  }

  hideCameraAlert() {
    CtUtil.show('hud-radar-alert', false);
  }

  renderCameraMarkers() {
    this.cameraLayer.clearLayers();
    if (!CtSettings.get('cameraAlerts')) return;
    window.ctCameras.cameras.forEach((c) => {
      const icon = L.divIcon({
        className: 'radar-map-bubble upright',
        iconSize: [26, 26],
        iconAnchor: [13, 13],
        html: `<div class="camera-dot">${c.maxspeed ? Number(c.maxspeed) : '📷'}</div>`,
      });
      L.marker([c.lat, c.lng], { icon, interactive: false }).addTo(this.cameraLayer);
    });
  }

  renderCameraList() {
    const box = document.getElementById('sidebar-radars-list');
    if (!box) return;
    box.replaceChildren();
    const err = window.ctCameras.lastError;
    if (!this.position || !CtSettings.get('cameraAlerts')) {
      box.append(this.emptyItem(T(CtSettings.get('cameraAlerts') ? 'cams_waiting' : 'cams_disabled')));
      CtUtil.setText('cameras-count', '');
      return;
    }
    const list = window.ctCameras.nearby(this.position, 10);
    CtUtil.setText('cameras-count', T('cams_count', { n: window.ctCameras.cameras.length, km: Math.round(CT_CONFIG.cameraSearchRadiusM / 1000) }));
    if (err) box.append(this.emptyItem(T('cams_error', { e: err })));
    if (!list.length && !err) box.append(this.emptyItem(T('cams_none')));
    list.forEach((c) => {
      const row = document.createElement('div');
      row.className = 'radar-list-item';
      const left = document.createElement('span');
      left.textContent = `📷 ${c.maxspeed ? c.maxspeed + ' km/h' : T('limit_unknown')}`;
      const right = document.createElement('b');
      right.textContent = CtUtil.formatDistance(c.distanceM);
      row.append(left, right);
      box.append(row);
    });
  }

  emptyItem(text) {
    const d = document.createElement('div');
    d.className = 'notice-text';
    d.textContent = text;
    return d;
  }

  // ------------------------------------------------------------------ routing

  async setDestination(dest) {
    this.destination = dest;
    this.via = [];
    this.closeSearch();
    this.closePois();
    this.saveRecent(dest);
    CtUtil.setText('maneuver-dest-title', dest.name.toUpperCase());
    if (!this.position) {
      this.toast(T('waiting_gps_route'));
      CtUtil.setText('maneuver-instruction-text', T('waiting_gps_route'));
      this.pendingRoute = true;
      this.showGpsHelp(true);
      CtNative.requestGps();
      return;
    }
    await this.calculateRoute();
  }

  myPlaces() { return CtSettings.get('myPlaces') || []; }

  saveMyPlace(p) {
    const list = this.myPlaces().filter((x) => !(Math.abs(x.lat - p.lat) < 1e-4 && Math.abs(x.lng - p.lng) < 1e-4));
    list.unshift({ name: (p.name || '').slice(0, 60) || `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`, lat: p.lat, lng: p.lng });
    CtSettings.set('myPlaces', list.slice(0, 100));
    this.toast(T('myplace_saved', { name: list[0].name }));
    this.renderMyPlaces();
    this.updatePoiMap(true);
  }

  removeMyPlace(i) {
    const list = this.myPlaces();
    list.splice(i, 1);
    CtSettings.set('myPlaces', list);
    this.renderMyPlaces();
    this.updatePoiMap(true);
  }

  renderMyPlaces() {
    const box = document.getElementById('myplaces-list');
    if (!box) return;
    box.replaceChildren();
    const list = this.myPlaces();
    if (!list.length) { box.append(this.emptyItem(T('myplaces_empty'))); return; }
    list.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = 'myplace-row';
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'search-result-item';
      const b = document.createElement('b');
      b.textContent = `⭐ ${p.name}`;
      go.append(b);
      go.addEventListener('click', () => (this.destination ? this.addStop(p) : this.setDestination(p)));
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'rp-mini';
      del.textContent = '🗑';
      del.addEventListener('click', () => this.removeMyPlace(i));
      row.append(go, del);
      box.append(row);
    });
  }

  saveRecent(dest) {
    try {
      const list = (CtSettings.get('recents') || []).filter((r) => !(Math.abs(r.lat - dest.lat) < 1e-4 && Math.abs(r.lng - dest.lng) < 1e-4));
      list.unshift({ name: dest.name, lat: dest.lat, lng: dest.lng });
      CtSettings.set('recents', list.slice(0, 8));
      this.renderRecents();
    } catch (e) { /* ignore */ }
  }

  renderRecents() {
    const box = document.getElementById('recent-list');
    if (!box) return;
    box.replaceChildren();
    (CtSettings.get('recents') || []).forEach((r) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'search-result-item recent-item';
      const t = document.createElement('b');
      t.textContent = `🕑 ${r.name}`;
      b.append(t);
      b.addEventListener('click', () => this.setDestination(r));
      box.append(b);
    });
    CtUtil.show('recent-block', (CtSettings.get('recents') || []).length > 0);
  }

  setBusy(on, text) {
    const el = document.getElementById('busy-overlay');
    if (!el) return;
    el.style.display = on ? '' : 'none';
    if (text) CtUtil.setText('busy-text', text);
  }

  addStop(p) {
    if (!this.destination) { this.setDestination(p); return; }
    this.via = [p];
    this.closePois();
    this.toast(T('stop_added', { name: p.name }));
    this.calculateRoute(this.isNavigating);
  }

  async calculateRoute(isReroute = false) {
    if (!this.destination || !this.position) return;
    const d = this.destination;
    // drop a stop we already reached
    this.via = this.via.filter((v) => CtUtil.distance(v.lat, v.lng, this.position[0], this.position[1]) > 120);
    if (!isReroute) { this.setBusy(true, T('calculating')); window.ctAudio.say(['calc'], T('v_calc'), { priority: 1 }); }
    try {
      const route = await window.ctRouter.route(this.position, [d.lat, d.lng], d.name, this.via.map((v) => [v.lat, v.lng]));
      this.route = CtApp.prepareRoute(route);
      this.nextStepIdx = route.steps.length > 1 ? 1 : 0;
      this.offRouteCount = 0;
      this.spoken.clear();
      this.renderRoute(!isReroute && !this.isNavigating);
      this.updateRouteSummary();
      this.updateNavigation();
      this.prefetchServices();
      if (!isReroute) {
        window.ctAudio.chime();
        const btn = document.getElementById('btn-start-route');
        if (btn) btn.disabled = false;
        if (!this.isNavigating) { CtUtil.setText('start-btn-text', T('start_route')); this.openRoutePanel(); }
      } else {
        window.ctAudio.say(['reroute'], T('v_reroute'), { priority: 1 });
      }
    } catch (e) {
      const msg = e.name === 'AbortError' ? T('no_connection') : (e.message || String(e));
      this.toast(T('route_failed', { e: msg }));
      CtUtil.setText('maneuver-instruction-text', T('route_failed', { e: msg }));
    } finally {
      if (!isReroute) this.setBusy(false);
    }
  }

  renderRoute(fit) {
    [this.routeCasing, this.routeLine, this.destMarker].forEach((l) => l && this.map.removeLayer(l));
    const color = this.route.truckAware ? '#00ff88' : '#00f5ff';
    this.routeCasing = L.polyline(this.route.coordinates, { color: '#03141c', weight: 13, opacity: 0.85, lineJoin: 'round', interactive: false }).addTo(this.map);
    this.routeLine = L.polyline(this.route.coordinates, { color, weight: 8, opacity: 0.95, lineJoin: 'round', interactive: false, className: 'route-glow' }).addTo(this.map);
    const last = this.route.coordinates[this.route.coordinates.length - 1];
    this.destMarker = L.circleMarker(last, { radius: 9, color: '#ff00ff', fillColor: '#ff00ff', fillOpacity: 0.8 }).addTo(this.map);
    if (fit) {
      this.camera.release();
      this.map.fitBounds(this.routeLine.getBounds(), { padding: [60, 60], maxZoom: 15 });
    }
  }

  updateRouteSummary() {
    const r = this.route;
    CtUtil.setText('maneuver-dest-title', r.destinationName.toUpperCase());
    CtUtil.setText('hud-engine-badge', r.truckAware ? 'ORS · HGV' : 'OSRM · CAR');
    CtUtil.show('route-honesty-note', !r.truckAware);
    const attr = document.getElementById('attribution-routing');
    if (attr) {
      attr.replaceChildren();
      const a = document.createElement('a');
      a.href = r.truckAware ? 'https://openrouteservice.org' : 'https://project-osrm.org';
      a.textContent = r.truckAware ? 'openrouteservice' : 'OSRM';
      attr.append(a);
    }
  }

  /** Adds cumulative distances and the route index of every maneuver. */
  static prepareRoute(route) {
    const c = route.coordinates;
    const cum = [0];
    for (let i = 1; i < c.length; i++) cum.push(cum[i - 1] + CtUtil.distance(c[i - 1][0], c[i - 1][1], c[i][0], c[i][1]));
    let from = 0;
    route.steps.forEach((st) => {
      let best = from, bestD = Infinity;
      for (let i = from; i < c.length; i++) {
        const d = CtUtil.distance(st.location[0], st.location[1], c[i][0], c[i][1]);
        if (d < bestD) { bestD = d; best = i; }
        if (bestD < 1) break;
      }
      st.coordIdx = best;
      st.along = cum[best];
      from = best;
    });
    route.cum = cum;
    route.lengthM = cum[cum.length - 1] || route.distanceM;
    return route;
  }

  /** Progress along the route from the real position. */
  updateNavigation() {
    const r = this.route;
    if (!r || !this.position) return;
    const pos = this.position;
    const c = r.coordinates;

    // Nearest route segment, searched around the previous one first (fast on long routes).
    let seg = 0, minSeg = Infinity;
    const scan = (a, b) => {
      for (let i = Math.max(0, a); i < Math.min(c.length - 1, b); i++) {
        const d = CtUtil.distanceToSegment(pos, c[i], c[i + 1]);
        if (d < minSeg) { minSeg = d; seg = i; }
      }
    };
    if (this.currentSeg != null) scan(this.currentSeg - 30, this.currentSeg + 400);
    if (minSeg > 60) scan(0, c.length - 1);
    this.currentSeg = seg;

    const tolerance = CT_CONFIG.offRouteDistanceM + (this.accuracy || 0);
    if (this.isNavigating && minSeg > tolerance) {
      this.offRouteCount++;
      if (this.offRouteCount >= 3 && Date.now() - this.lastRerouteTime > CT_CONFIG.rerouteMinIntervalMs) {
        this.lastRerouteTime = Date.now();
        this.toast(T('offroute_toast'));
        window.ctAudio.say(['offroute'], T('v_offroute'), { priority: 2 });
        this.calculateRoute(true);
        return;
      }
    } else {
      this.offRouteCount = 0;
    }

    const toSegEnd = CtUtil.distance(pos[0], pos[1], c[seg + 1][0], c[seg + 1][1]);
    const remaining = Math.max(0, r.lengthM - r.cum[seg + 1] + toSegEnd);
    const secs = r.lengthM > 0 ? r.durationS * (remaining / r.lengthM) : 0;
    this.alongM = r.lengthM - remaining;
    this.remainingM = remaining;
    this.remainingS = secs;

    // Next maneuver = first non-silent step after our position on the route.
    let idx = r.steps.findIndex((st, i) => i > 0 && st.coordIdx > seg && !CtSigns.isSilent(st));
    if (idx < 0) idx = r.steps.length - 1;
    this.nextStepIdx = idx;
    // Road we are on = the step whose start we have passed. While on the route this is
    // better than reverse geocoding: no network, no delay, and it changes at the maneuver.
    let cur = 0;
    for (let i = 0; i < r.steps.length; i++) { if (r.steps[i].coordIdx <= seg) cur = i; else break; }
    if (cur !== this.curStepIdx) {
      this.curStepIdx = cur;
      window.ctSpeedLimit.force(this.position);   // new road: ask for its limit 80 m after the maneuver
    }
    const cs = r.steps[cur] || {};
    let road = [cs.ref, cs.name].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
    if (!road && (cs.destinations || cs.exitRef)) road = `➜ ${cs.destinations || `${T('exit')} ${cs.exitRef}`}`;   // unnamed slip road
    this.routeRoad = this.isNavigating && this.offRouteCount === 0 && road ? road : null;
    if (this.routeRoad) this.setRoadName(this.routeRoad.toUpperCase());
    const step = r.steps[idx];
    const distToNext = step ? Math.max(0, step.along - this.alongM) : 0;
    this.distToNextManeuver = this.isNavigating ? distToNext : null;

    this.updateTripUi(remaining, secs);

    if (!step) return;
    if (!this.isNavigating) {
      CtUtil.setText('maneuver-instruction-text', T('ready_hint', { km: (remaining / 1000).toFixed(1), dest: r.destinationName }));
      CtUtil.setText('maneuver-distance-text', T('ready'));
      CtUtil.setText('maneuver-street-name', step.name || '');
      return;
    }
    this.renderNavSign(step, distToNext, idx);
    this.announce(step, distToNext, idx);

    if (remaining < 30) {
      window.ctAudio.say(['arrive'], T('v_arrive'), { priority: 2 });
      this.stopNavigation();
    }
  }

  updateTripUi(remaining, secs) {
    const rows = document.querySelectorAll('#igo-data .igo-row');
    if (rows.length >= 3) { rows[1].querySelector('.igo-k').textContent = T('igo_dist'); rows[2].querySelector('.igo-k').textContent = T('igo_eta'); }
    document.getElementById('igo-data')?.classList.remove('cruising');
    const km = remaining / 1000;
    CtUtil.setText('stat-route-distance', km.toFixed(1));
    CtUtil.setText('stat-route-time', String(Math.round(secs / 60)));
    const eta = new Date(Date.now() + secs * 1000);
    const etaTxt = `${String(eta.getHours()).padStart(2, '0')}:${String(eta.getMinutes()).padStart(2, '0')}`;
    CtUtil.setText('stat-route-eta', etaTxt);
    CtUtil.setText('igo-dist', km >= 100 ? String(Math.round(km)) : km >= 1 ? km.toFixed(1) : String(Math.round(remaining)));
    CtUtil.setText('igo-dist-unit', km >= 1 ? 'km' : 'm');
    CtUtil.setText('igo-eta', etaTxt);
    const h = Math.floor(secs / 3600), m = Math.round((secs % 3600) / 60);
    CtUtil.setText('igo-remaining', h ? `${h}h${String(m).padStart(2, '0')}` : `${m} min`);
  }

  /** Big iGO-style sign: arrow, distance bar, instruction, signpost and lanes. */
  renderNavSign(step, dist, idx) {
    const r = this.route;
    const arrowBox = document.getElementById('nav-arrow');
    const key = `${idx}:${step.type}:${step.modifier}:${step.exit}`;
    const isFarNow = dist > (Number(CtSettings.get('signDistanceM')) || 4000) && step.type !== 'arrive';
    if (arrowBox && arrowBox.dataset.key !== key && !isFarNow) {
      arrowBox.dataset.key = key;
      arrowBox.replaceChildren(CtSigns.maneuverSvg(step));
      const sp = document.getElementById('nav-signpost');
      sp.replaceChildren();
      const post = CtSigns.signpost(step);
      if (post) sp.append(post);
      const ln = document.getElementById('nav-lanes');
      ln.replaceChildren();
      const lanes = CtSigns.lanesRow(step.lanes, step);
      if (lanes) ln.append(lanes);
      // "then" maneuver when it comes right after this one
      const nextIdx = r.steps.findIndex((st, i) => i > idx && !CtSigns.isSilent(st));
      const then = nextIdx > 0 ? r.steps[nextIdx] : null;
      const thenBox = document.getElementById('nav-then');
      this.thenStep = then && then.along - step.along < 250 ? then : null;
      if (thenBox) {
        thenBox.style.display = this.thenStep ? '' : 'none';
        document.getElementById('nav-then-arrow').replaceChildren(this.thenStep ? CtSigns.maneuverSvg(this.thenStep, '#ffaa00') : '');
      }
      this.stepStartDist = Math.max(dist, 1);
    }
    const f = CtUtil.formatDistance(dist);
    // Far from the next maneuver: one small line ("Continue straight · 106 km · A-3").
    const far = dist > (Number(CtSettings.get('signDistanceM')) || 4000) && step.type !== 'arrive';
    const signEl = document.getElementById('nav-sign');
    if (signEl && signEl.classList.contains('far') !== far) {
      signEl.classList.toggle('far', far);
      const a = document.getElementById('nav-arrow');
      if (a) { a.dataset.key = ''; }
    }
    if (far) {
      const arrowBox = document.getElementById('nav-arrow');
      if (arrowBox && arrowBox.dataset.key !== 'far') { arrowBox.dataset.key = 'far'; arrowBox.replaceChildren(CtSigns.maneuverSvg({ type: 'continue', modifier: 'straight' })); }
      const cur = r.steps.slice(0, idx).reverse().find((st) => st.coordIdx <= (this.currentSeg || 0)) || {};
      const road = cur.ref || cur.name || '';
      CtUtil.setText('nav-dist', f);
      CtUtil.setText('nav-text', `${T('far_straight')}${road ? ` · ${road}` : ''}`);
      CtUtil.setText('nav-far-next', T('far_next', { txt: CtSigns.instruction(step) }));
      CtUtil.setText('maneuver-instruction-text', `${T('far_straight')} ${f}`);
      CtUtil.setText('maneuver-distance-text', f);
      return;
    }
    CtUtil.setText('nav-dist', f);
    CtUtil.setText('nav-text', CtSigns.instruction(step));
    const bar = document.getElementById('nav-progress-bar');
    const span = Math.min(this.stepStartDist || 1000, 1000);
    if (bar) bar.style.width = `${Math.max(0, Math.min(100, 100 - (dist / span) * 100))}%`;
    document.getElementById('nav-sign')?.classList.toggle('imminent', dist < 120);
    // keep the old banner fields in sync (cockpit / HUD mirror)
    CtUtil.setText('maneuver-instruction-text', CtSigns.instruction(step));
    CtUtil.setText('maneuver-distance-text', f);
    CtUtil.setText('maneuver-street-name', step.name || '');
  }

  /** Voice prompts at distances that depend on the speed (more notice on the motorway). */
  announce(step, dist, idx) {
    const v = (this.speedKmh || 0) / 3.6;
    const nowDist = Math.max(35, v * 4.5);
    let plan;
    if (this.speedKmh > 75) plan = [[2000, 'd2000'], [1000, 'd1000'], [500, 'd500'], [nowDist, 'now']];
    else if (this.speedKmh > 40) plan = [[1000, 'd1000'], [300, 'd300'], [nowDist, 'now']];
    else plan = [[300, 'd300'], [100, 'd100'], [nowDist, 'now']];
    if (step.type === 'arrive') return;   // the arrival itself is announced in updateNavigation()
    // distance prompts only inside a narrow window, so "2 km" is never said at 1.5 km
    const hit = plan.find(([t, k]) => dist <= t && dist > t * (k === 'now' ? 0.4 : 0.82));
    if (!hit) return;
    const key = `${idx}:${hit[1]}`;
    if (this.spoken.has(key)) return;
    // do not repeat a farther prompt once a nearer one was spoken
    this.spoken.add(key);
    const action = CtSigns.actionKey(step);
    const keys = hit[1] === 'now' ? [action] : [hit[1], action];
    const lane = CtSigns.laneKey(step.lanes);
    if (lane && hit[1] !== 'd2000') keys.push(lane);
    if (this.thenStep && (hit[1] === 'now' || hit[1] === 'd100' || hit[1] === 'd300')) keys.push('then', CtSigns.actionKey(this.thenStep));
    // spoken distance = the announced threshold (same as the recorded clip), in the UI language
    const said = { d2000: T('v_km2'), d1000: T('v_km1'), d500: T('v_m', { n: 500 }), d300: T('v_m', { n: 300 }), d100: T('v_m', { n: 100 }) }[hit[1]];
    let instr = CtSigns.instruction(step);
    if (said && CtI18n.lang !== 'de') instr = instr.charAt(0).toLowerCase() + instr.slice(1);
    let text = (said ? T('v_in', { d: said }) : '') + instr + '.';
    if (keys.includes('then') && this.thenStep) {
      const t2 = CtSigns.instruction(this.thenStep);
      text += ' ' + T('v_then') + (CtI18n.lang === 'de' ? t2 : t2.charAt(0).toLowerCase() + t2.slice(1)) + '.';
    }
    window.ctAudio.ding();
    setTimeout(() => window.ctAudio.say(keys, text, { priority: 2, tail: step.name || '' }), 220);
  }

  startNavigation() {
    if (!this.route) return;
    this.isNavigating = true;
    this.camera.follow = true;
    document.body.classList.add('navigating');
    CtNative.setKeepScreenOn(true);
    CtUtil.setText('start-btn-text', T('end_route'));
    CtUtil.setText('start-btn-icon', '■');
    document.getElementById('btn-start-route')?.classList.add('navigating');
    document.getElementById('preview-banner').style.display = 'none';
    document.getElementById('nav-sign').style.display = '';
    window.ctAudio.say(['start'], T('v_start'), { priority: 2 });
    if (this.position) this.map.setView(this.position, this.camera.speedZoom(this.speedKmh));
    this.camera.frame(true);
    this.updateNavigation();
    this.updateNextServices();
  }

  stopNavigation() {
    this.isNavigating = false;
    this.distToNextManeuver = null;
    document.body.classList.remove('navigating');
    CtNative.setKeepScreenOn(false);
    CtUtil.setText('start-btn-text', T(this.route ? 'start_route' : 'choose_dest'));
    CtUtil.setText('start-btn-icon', '▶');
    document.getElementById('btn-start-route')?.classList.remove('navigating');
    document.getElementById('btn-floating-recenter')?.classList.remove('visible');
    document.getElementById('preview-banner').style.display = '';
    document.getElementById('nav-sign').style.display = 'none';
    CtUtil.show('next-services', false);
    this.camera.frame(true);
  }

  // ------------------------------------------------------------------ POI (iGO-style list)

  buildPoiCats() {
    const box = document.getElementById('poi-cats');
    if (!box) return;
    box.replaceChildren();
    window.ctPois.cats.forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'poi-cat' + (c.id === this.poiCat ? ' active' : '');
      b.dataset.cat = c.id;
      const i = document.createElement('span');
      i.className = 'poi-cat-icon';
      i.textContent = c.icon;
      const l = document.createElement('span');
      l.textContent = T(`poi_${c.id}`);
      b.append(i, l);
      b.addEventListener('click', () => this.selectPoiCat(c.id, true));
      box.append(b);
    });
  }

  openPois(catId) {
    if (typeof catId === 'string') this.poiCat = catId;
    this.closeAllPanels();
    document.getElementById('poi-panel')?.classList.add('open');
    document.getElementById('tablet-telemetry-sidebar')?.classList.remove('open');
    this.selectPoiCat(this.poiCat, false);
  }

  closePois() {
    document.getElementById('poi-panel')?.classList.remove('open');
    this.poiLayer.clearLayers();
    setTimeout(() => this.updatePoiMap(true), 50);
  }

  async selectPoiCat(id, userTap) {
    this.poiCat = id;
    CtSettings.set('poiCat', id);
    document.querySelectorAll('.poi-cat').forEach((b) => b.classList.toggle('active', b.dataset.cat === id));
    if (!this.position) { this.renderPoiList(); return; }
    const st = window.ctPois.state(id);
    const retry = userTap && st && st.error;
    const p = window.ctPois.load(id, this.position, retry);
    this.renderPoiList();
    await p;
    if (this.poiCat === id) this.renderPoiList();
  }

  poiCtx() {
    return { pos: this.position, heading: this.heading, route: this.isNavigating || this.route ? this.route : null, along: this.alongM || 0 };
  }

  renderPoiList() {
    const box = document.getElementById('poi-list');
    if (!box) return;
    const id = this.poiCat;
    box.replaceChildren();
    if (!this.position) { box.append(this.emptyItem(T('poi_need_gps'))); return; }
    const st = window.ctPois.state(id);
    const rows = window.ctPois.list(id, this.poiCtx(), 40);
    if (st && st.loading && !rows.length) {
      const secs = Math.round((Date.now() - st.time) / 1000);
      box.append(this.emptyItem(`${T('poi_loading')} ${secs > 3 ? `(${secs} s)` : ''}`));
      clearTimeout(this.poiTick);
      this.poiTick = setTimeout(() => { if (this.poiCat === id && document.getElementById('poi-panel')?.classList.contains('open')) this.renderPoiList(); }, 1000);
    } else if (st && st.error && !rows.length) {
      box.append(this.emptyItem(T('poi_error', { e: st.error })));
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'poi-btn poi-retry';
      b.textContent = '↻';
      b.addEventListener('click', () => this.selectPoiCat(id, true));
      box.append(b);
    }
    else if (!rows.length) box.append(this.emptyItem(T('poi_none')));
    const cat = window.ctPois.cat(id);
    rows.forEach((p) => box.append(this.poiRow(p, cat)));
    this.renderPoiMarkers(rows, cat);
  }

  poiRow(p, cat) {
    const row = document.createElement('div');
    row.className = 'poi-row' + (p.onRoute ? ' on-route' : '') + (p.ahead === false ? ' behind' : '');
    const icon = document.createElement('div');
    icon.className = 'poi-icon';
    icon.textContent = cat.icon;
    const main = document.createElement('div');
    main.className = 'poi-main';
    const name = document.createElement('div');
    name.className = 'poi-name';
    name.textContent = p.name || T('poi_unnamed');
    const sub = document.createElement('div');
    sub.className = 'poi-sub';
    const bits = [];
    if (p.onRoute) bits.push(T('poi_on_route'));
    if (p.side) bits.push(T(p.side === 'left' ? 'poi_side_left' : 'poi_side_right'));
    if (p.address) bits.push(p.address);
    else if (p.brand && p.brand !== p.name) bits.push(p.brand);
    sub.textContent = bits.join(' · ');
    const flags = document.createElement('div');
    flags.className = 'poi-flags';
    const flag = (txt, cls = '') => { const s = document.createElement('span'); s.className = `poi-flag ${cls}`; s.textContent = txt; flags.append(s); };
    if (p.h24) flag(T('f_24h'), 'f-green');
    if (p.hgv) flag(T('f_hgv'), 'f-cyan');
    if (p.diesel) flag(T('f_diesel'));
    if (p.adblue) flag(T('f_adblue'), 'f-blue');
    if (p.shower) flag(T('f_shower'));
    if (p.food) flag(T('f_food'));
    if (p.supervised) flag(T('f_secure'), 'f-green');
    if (p.fee) flag(T('f_fee'), 'f-amber');
    if (p.capacityHgv) flag(T('f_places', { n: p.capacityHgv }), 'f-cyan');
    if (p.hours) flag(`🕑 ${p.hours}`.slice(0, 30));
    main.append(name, sub);
    if (flags.childElementCount) main.append(flags);
    const side = document.createElement('div');
    side.className = 'poi-side';
    const dist = document.createElement('div');
    dist.className = 'poi-dist';
    dist.textContent = CtUtil.formatDistance(p.distanceM);
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'poi-btn';
    const dest = { name: p.name || T(`poi_${p.cat}`), lat: p.lat, lng: p.lng };
    if (this.destination) {
      go.textContent = T('poi_stop');
      go.addEventListener('click', (e) => { e.stopPropagation(); this.addStop(dest); });
    } else {
      go.textContent = T('poi_go');
      go.addEventListener('click', (e) => { e.stopPropagation(); this.setDestination(dest); });
    }
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'poi-btn poi-star';
    star.textContent = '☆';
    star.addEventListener('click', (e) => { e.stopPropagation(); this.saveMyPlace(dest); });
    side.append(dist, go, star);
    row.append(icon, main, side);
    row.addEventListener('click', () => {
      this.camera.release();
      document.getElementById('btn-floating-recenter')?.classList.add('visible');
      this.map.setView([p.lat, p.lng], 16);
    });
    return row;
  }

  renderPoiMarkers(rows, cat) {
    this.poiLayer.clearLayers();
    rows.slice(0, 40).forEach((p) => {
      const icon = L.divIcon({ className: 'poi-map-icon upright', iconSize: [30, 30], iconAnchor: [15, 15], html: `<div class="poi-dot">${cat.icon}</div>` });
      L.marker([p.lat, p.lng], { icon, interactive: false }).addTo(this.poiLayer);
    });
  }

  /** Loads service areas in the background when a route exists (for the side column and voice). */
  prefetchServices() {
    // queued one by one by CtOverpass, after the speed cameras
    if (!this.position) return;
    setTimeout(() => this.position && window.ctPois.load('services', this.position), 3000);
  }

  updateNextServices() {
    const box = document.getElementById('next-services-list');
    if (!box || !this.isNavigating || !this.position) { CtUtil.show('next-services', false); return; }
    if (window.ctPois.needsRefresh('services', this.position)) window.ctPois.load('services', this.position);
    const ctx = this.poiCtx();
    const rows = ['services', 'truckfuel'].filter((id) => window.ctPois.state(id)).flatMap((id) => window.ctPois.list(id, ctx, 6).filter((p) => p.onRoute).map((p) => Object.assign(p, { icon: window.ctPois.cat(id).icon })));
    const seen = new Set();
    const list = rows.sort((a, b) => a.distanceM - b.distanceM).filter((p) => {
      const k = `${Math.round(p.lat * 500)}:${Math.round(p.lng * 500)}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 3);
    CtUtil.show('next-services', list.length > 0);
    box.replaceChildren();
    list.forEach((p) => {
      const r = document.createElement('div');
      r.className = 'ns-row';
      const i = document.createElement('span');
      i.className = 'ns-icon';
      i.textContent = p.icon;
      const n = document.createElement('span');
      n.className = 'ns-name';
      n.textContent = p.name || T(`poi_${p.cat}`);
      const d = document.createElement('b');
      d.className = 'ns-dist';
      d.textContent = CtUtil.formatDistance(p.distanceM);
      r.append(i, n, d);
      box.append(r);
      if (p.cat === 'services' && p.distanceM < 2000 && p.distanceM > 1200 && !this.announcedPois.has(p.id)) {
        this.announcedPois.add(p.id);
        window.ctAudio.say(['services'], T('v_services'), { priority: 1 });
      }
    });
  }

  // ------------------------------------------------------------------ iGO-style menu and route summary

  openNavMenu() {
    this.closeAllPanels();
    CtUtil.setText('nm-route-sub', this.route ? `${(this.route.lengthM / 1000).toFixed(0)} km · ${this.route.destinationName}` : T('m_no_route'));
    document.getElementById('nm-route')?.classList.toggle('disabled', !this.route);
    this.refreshMuteUi();
    document.getElementById('nav-menu')?.classList.add('open');
  }

  closeNavMenu() { document.getElementById('nav-menu')?.classList.remove('open'); }

  closeAllPanels() {
    this.closeNavMenu();
    document.getElementById('itin-panel')?.classList.remove('open');
    document.getElementById('where-panel')?.classList.remove('open');
    this.closeRoutePanel();
    this.closeSearch();
    this.closePois();
    document.getElementById('tablet-telemetry-sidebar')?.classList.remove('open');
  }

  openRoutePanel() {
    if (!this.route) { this.toast(T('m_no_route')); return; }
    this.closeAllPanels();
    const r = this.route;
    const rem = this.remainingM != null ? this.remainingM : r.lengthM;
    const secs = this.remainingS != null ? this.remainingS : r.durationS;
    CtUtil.setText('rp-dest', r.destinationName);
    CtUtil.setText('rp-dist', `${(rem / 1000).toFixed(rem >= 100000 ? 0 : 1)} km`);
    const h = Math.floor(secs / 3600), m = Math.round((secs % 3600) / 60);
    CtUtil.setText('rp-time', h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`);
    const eta = new Date(Date.now() + secs * 1000);
    CtUtil.setText('rp-eta', `${String(eta.getHours()).padStart(2, '0')}:${String(eta.getMinutes()).padStart(2, '0')}`);
    CtUtil.setText('rp-engine', r.truckAware ? 'OpenRouteService · HGV' : T('honesty'));
    document.getElementById('rp-engine')?.classList.toggle('warn', !r.truckAware);
    const stops = document.getElementById('rp-stops');
    stops.replaceChildren();
    this.via.forEach((v, i) => {
      const row = document.createElement('div');
      row.className = 'rp-stop';
      const n = document.createElement('span');
      n.textContent = `📍 ${T('m_stop')}: ${v.name}`;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rp-mini';
      b.textContent = T('m_remove');
      b.addEventListener('click', () => { this.via.splice(i, 1); this.closeRoutePanel(); this.calculateRoute(this.isNavigating); });
      row.append(n, b);
      stops.append(row);
    });
    CtUtil.setText('rp-start-label', T(this.isNavigating ? 'end_route' : 'start_route'));
    document.getElementById('rp-start')?.classList.toggle('rp-danger', this.isNavigating);
    document.getElementById('route-panel')?.classList.add('open');
  }

  closeRoutePanel() {
    document.getElementById('route-panel')?.classList.remove('open');
    document.getElementById('rp-alt-list')?.replaceChildren();
  }

  /** iGO "Route alternatives": up to 3 OSRM routes to pick from. */
  async showAlternatives() {
    const box = document.getElementById('rp-alt-list');
    if (!box || !this.destination || !this.position) return;
    box.replaceChildren(this.emptyItem(T('poi_loading')));
    let alts = [];
    try { alts = this.via.length ? [] : await window.ctRouter.alternatives(this.position, [this.destination.lat, this.destination.lng], this.destination.name); } catch (e) { alts = []; }
    box.replaceChildren();
    if (alts.length < 2) { box.append(this.emptyItem(T('m_alt_none'))); return; }
    alts.forEach((r, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rp-alt' + (i === 0 ? ' current' : '');
      const h = Math.floor(r.durationS / 3600), m = Math.round((r.durationS % 3600) / 60);
      b.textContent = `${T('m_alt_n', { n: i + 1 })} · ${(r.distanceM / 1000).toFixed(1)} km · ${h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`}${i === 0 ? ` · ${T('m_alt_current')}` : ''}`;
      b.addEventListener('click', () => {
        this.route = CtApp.prepareRoute(r);
        this.spoken.clear();
        this.renderRoute(!this.isNavigating);
        this.updateRouteSummary();
        this.updateNavigation();
        this.closeRoutePanel();
        this.openRoutePanel();
      });
      box.append(b);
    });
  }

  /** iGO itinerary: the next maneuvers with their distance from here. */
  openItinerary() {
    if (!this.route) { this.toast(T('m_no_route')); return; }
    this.closeAllPanels();
    const r = this.route;
    const along = this.alongM || 0;
    const box = document.getElementById('itin-list');
    box.replaceChildren();
    const steps = r.steps.filter((st, i) => i > 0 && !CtSigns.isSilent(st) && st.along >= along - 30);
    steps.slice(0, 25).forEach((st, k) => {
      const row = document.createElement('div');
      row.className = 'itin-row' + (k === 0 ? ' next' : '');
      const ic = document.createElement('div');
      ic.className = 'itin-icon';
      ic.append(CtSigns.maneuverSvg(st, k === 0 ? '#00f5ff' : '#cfe3f0'));
      const main = document.createElement('div');
      main.className = 'itin-main';
      const t = document.createElement('div');
      t.className = 'itin-text';
      t.textContent = st.type === 'arrive' ? T('itin_arrive', { dest: r.destinationName }) : CtSigns.instruction(st);
      const sub = document.createElement('div');
      sub.className = 'itin-sub';
      const dest = CtSigns.parseDestinations(st.destinations);
      sub.textContent = [st.exitRef ? `${T('exit')} ${st.exitRef}` : '', st.ref || dest.refs.join(' '), dest.names.slice(0, 2).join(' · ')].filter(Boolean).join(' · ');
      main.append(t, sub);
      const d = document.createElement('div');
      d.className = 'itin-dist';
      const dist = st.along - along;
      d.textContent = dist < 30 ? T('itin_now') : CtUtil.formatDistance(dist);
      row.append(ic, main, d);
      box.append(row);
    });
    const tot = document.createElement('div');
    tot.className = 'itin-total';
    const eta = new Date(Date.now() + (this.remainingS || r.durationS) * 1000);
    tot.textContent = T('itin_total', { km: ((this.remainingM || r.lengthM) / 1000).toFixed(0), eta: `${String(eta.getHours()).padStart(2, '0')}:${String(eta.getMinutes()).padStart(2, '0')}` });
    box.append(tot);
    document.getElementById('itin-panel')?.classList.add('open');
  }

  // ------------------------------------------------------------------ POI on the map while driving

  buildPoiMapSettings() {
    const box = document.getElementById('poimap-grid');
    if (!box) return;
    box.replaceChildren();
    const sel = new Set(CtSettings.get('poiOnMap') || []);
    ['truckfuel', 'services', 'rest', 'truckpark', 'secured', 'shower', 'truckwash', 'repair', 'fuel'].forEach((id) => {
      const cat = window.ctPois.cat(id);
      if (!cat) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'poimap-btn' + (sel.has(id) ? ' active' : '');
      b.innerHTML = '';
      const i = document.createElement('span'); i.textContent = cat.icon;
      const l = document.createElement('span'); l.textContent = T(`poi_${id}`);
      b.append(i, l);
      b.addEventListener('click', () => {
        const cur = new Set(CtSettings.get('poiOnMap') || []);
        if (cur.has(id)) cur.delete(id); else cur.add(id);
        CtSettings.set('poiOnMap', Array.from(cur));
        this.buildPoiMapSettings();
        this.lastPoiMapLoad = 0;
        this.updatePoiMap(true);
      });
      box.append(b);
    });
  }

  /** Loads (queued, one category at a time) and draws the chosen POI near you / ahead on the route. */
  updatePoiMap(force = false) {
    if (!this.poiAutoLayer) return;
    // driving / following: around the truck; browsing the map: around what you are looking at
    const browsing = !this.camera.follow || !this.position;
    const c = this.map.getCenter();
    const origin = browsing ? [c.lat, c.lng] : this.position;
    if (!origin || this.map.getZoom() < 9) { this.poiAutoLayer.clearLayers(); return; }
    const cats = (CtSettings.get('poiOnMap') || []).filter((id) => window.ctPois.cat(id));
    const now = Date.now();
    if (!force && now - (this.lastPoiMapDraw || 0) < 8000) return;
    this.lastPoiMapDraw = now;
    if (force || now - (this.lastPoiMapLoad || 0) > 20000) {
      this.lastPoiMapLoad = now;
      cats.forEach((id) => { if (window.ctPois.needsRefresh(id, origin)) window.ctPois.load(id, origin).then(() => this.updatePoiMap(true)); });
    }
    this.poiAutoLayer.clearLayers();
    if (document.getElementById('poi-panel')?.classList.contains('open')) return; // the panel draws its own
    this.myPlaces().forEach((p) => {
      if (CtUtil.distance(origin[0], origin[1], p.lat, p.lng) > 60000) return;
      const icon = L.divIcon({ className: 'poi-map-icon upright', iconSize: [34, 34], iconAnchor: [17, 17], html: '<div class="poi-dot mine">⭐</div>' });
      const m = L.marker([p.lat, p.lng], { icon, keyboard: false, zIndexOffset: 300 });
      m.on('click', () => { this.openSearch(true); });
      m.addTo(this.poiAutoLayer);
    });
    const moving = !browsing && this.speedKmh != null && this.speedKmh > 8;
    const ctx = browsing ? { pos: origin, heading: null, route: null, along: 0 } : this.poiCtx();
    const seen = new Set();
    cats.forEach((id) => {
      const cat = window.ctPois.cat(id);
      window.ctPois.list(id, ctx, 60).filter((p) => p.distanceM < 30000 && (!moving || p.onRoute || p.ahead !== false)).slice(0, 30).forEach((p) => {
        const key = `${Math.round(p.lat * 2000)}:${Math.round(p.lng * 2000)}`;
        if (seen.has(key)) return;
        seen.add(key);
        const icon = L.divIcon({ className: 'poi-map-icon upright', iconSize: [34, 34], iconAnchor: [17, 17], html: `<div class="poi-dot auto${p.onRoute ? ' on-route' : ''}">${cat.icon}</div>` });
        const m = L.marker([p.lat, p.lng], { icon, keyboard: false, zIndexOffset: 200 });
        m.on('click', () => { this.poiCat = id; this.openPois(); });
        m.addTo(this.poiAutoLayer);
      });
    });
  }

  /** iGO "Where am I?": coordinates, address and help nearby. */
  async openWherePanel() {
    this.closeAllPanels();
    document.getElementById('where-panel')?.classList.add('open');
    if (!this.position) { CtUtil.setText('wp-address', T('waiting_gps')); return; }
    const [la, lo] = this.position;
    CtUtil.setText('wp-coords', `${la.toFixed(5)}, ${lo.toFixed(5)}`);
    CtUtil.setText('wp-speed', this.speedKmh == null ? '--' : `${Math.round(this.speedKmh)} km/h`);
    CtUtil.setText('wp-acc', this.accuracy == null ? '--' : `±${Math.round(this.accuracy)} m`);
    CtUtil.setText('wp-heading', this.heading == null ? '--' : `${Math.round(this.heading)}°`);
    CtUtil.setText('wp-address', document.getElementById('hud-current-road')?.textContent || '--');
    try {
      const params = new URLSearchParams({ format: 'jsonv2', lat: la.toFixed(6), lon: lo.toFixed(6), zoom: '18', addressdetails: '1', 'accept-language': CtI18n.lang });
      const r = await CtUtil.fetchJson(`${CT_CONFIG.nominatimUrl}/reverse?${params}`, {}, 10000);
      if (r && r.display_name) CtUtil.setText('wp-address', r.display_name.split(',').slice(0, 4).join(','));
    } catch (e) { /* keep the street name */ }
  }

  clearRoute() {
    if (this.isNavigating) this.stopNavigation();
    [this.routeCasing, this.routeLine, this.destMarker].forEach((l) => l && this.map.removeLayer(l));
    this.route = null; this.destination = null; this.via = [];
    this.remainingM = this.remainingS = null;
    CtUtil.show('route-honesty-note', false);
    const btn = document.getElementById('btn-start-route');
    if (btn) btn.disabled = true;
    ['igo-dist', 'igo-remaining'].forEach((id) => CtUtil.setText(id, '--'));
    CtUtil.setText('igo-eta', '--:--');
    this.refreshIdleTexts();
    this.refreshDataFields();
    this.closeRoutePanel();
    this.recenterCamera();
  }

  recenterCamera() {
    document.getElementById('btn-floating-recenter')?.classList.remove('visible');
    if (this.position) this.camera.recenter();
  }

  /** Voice search: Web Speech when the browser has it, otherwise the keyboard's own microphone. */
  startVoiceSearch() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const input = document.getElementById('search-input-field');
    const hint = document.getElementById('mic-hint');
    // Native recognizer (app v2.0+): the system voice-input screen, result back in ctOnVoiceResult.
    if (CtNative.isAndroid && CtNative.hasVoiceInput()) {
      window.ctOnVoiceResult = (text) => {
        if (hint) hint.style.display = 'none';
        if (!text) {
          // old Java host (no ctOnVoiceError): the Google voice screen failed or was closed
          if (!window.ctVoiceErrorSeen) this.toast(T('mic_google_perm'));
          window.ctVoiceErrorSeen = false;
          return;
        }
        input.value = text;
        this.doSearch();
      };
      const mic = document.getElementById('btn-mic');
      const done = () => { mic?.classList.remove('listening'); if (hint) hint.style.display = 'none'; };
      window.ctOnVoiceState = (st) => {
        if (!hint) return;
        hint.textContent = T(st === 'processing' ? 'mic_processing' : 'mic_listening');
        hint.style.display = '';
      };
      window.ctOnVoiceError = (code) => {
        window.ctVoiceErrorSeen = true;
        done();
        if (code === 'mic_denied') {
          this.toast(T('mic_denied'));
          setTimeout(() => CtNative.openAppSettings(), 1800);
        } else if (code === 'no_match') this.toast(T('mic_no_match'));
        else if (code === 'network') this.toast(T('mic_network'));
        else { this.toast(T('mic_failed')); this.keyboardDictation(); }
      };
      const prevResult = window.ctOnVoiceResult;
      window.ctOnVoiceResult = (text) => { done(); prevResult(text); };
      mic?.classList.add('listening');
      if (hint) { hint.textContent = T('mic_listening'); hint.style.display = ''; }
      CtNative.startVoiceInput(CtI18n.TAGS[CtI18n.lang] || 'es-ES', T('mic_listening'));
      return;
    }
    // Older app or no recognizer: the keyboard's own microphone.
    if (CtNative.isAndroid || !SR) { this.keyboardDictation(); return; }
    if (SR) {
      try {
        const rec = new SR();
        rec.lang = { es: 'es-ES', en: 'en-GB', fr: 'fr-FR', de: 'de-DE', it: 'it-IT' }[CtI18n.lang] || 'es-ES';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        if (hint) { hint.textContent = T('mic_listening'); hint.style.display = ''; }
        document.getElementById('btn-mic')?.classList.add('listening');
        rec.onresult = (e) => { input.value = e.results[0][0].transcript; this.doSearch(); };
        rec.onend = () => { document.getElementById('btn-mic')?.classList.remove('listening'); if (hint) hint.style.display = 'none'; };
        rec.onerror = () => this.keyboardDictation();
        rec.start();
        return;
      } catch (e) { /* fall through */ }
    }
    this.keyboardDictation();
  }

  keyboardDictation() {
    const input = document.getElementById('search-input-field');
    const hint = document.getElementById('mic-hint');
    document.getElementById('btn-mic')?.classList.remove('listening');
    if (hint) { hint.textContent = T('mic_hint'); hint.style.display = ''; }
    if (input) { input.focus(); input.click(); }
  }

  // ------------------------------------------------------------------ search

  isLockedByMotion() {
    return false; // the driver/co-driver can always type and change settings (owner's decision)
  }

  /** While moving: no typing in search (microphone only) and no settings. */
  applyDrivingLock() {
    const locked = this.isLockedByMotion();
    if (locked === this.drivingLocked) return;
    this.drivingLocked = locked;
    document.body.classList.toggle('driving-locked', locked);
    const input = document.getElementById('search-input-field');
    if (input) { input.readOnly = locked; if (locked) input.blur(); }
    if (locked && document.getElementById('tablet-telemetry-sidebar')?.classList.contains('open')) {
      document.getElementById('tablet-telemetry-sidebar').classList.remove('open');
      this.toast(T('locked_settings'));
    }
    CtUtil.show('search-locked-note', locked);
  }

  openSettings() {
    if (this.isLockedByMotion()) { this.toast(T('locked_settings')); return; }
    this.closeAllPanels();
    document.getElementById('tablet-telemetry-sidebar')?.classList.add('open');
  }

  openSearch(showRecents = false) {
    this.applyDrivingLock();
    document.getElementById('search-modal')?.classList.add('active');
    if (this.isLockedByMotion()) { this.renderMyPlaces(); this.renderRecents(); return; }
    CtUtil.show('mic-hint', false);
    if (showRecents) setTimeout(() => document.getElementById('recent-block')?.scrollIntoView({ block: 'start' }), 120);
    else setTimeout(() => document.getElementById('search-input-field')?.focus(), 150);
  }

  closeSearch() {
    document.getElementById('search-modal')?.classList.remove('active');
  }

  async doSearch() {
    const input = document.getElementById('search-input-field');
    const q = (input && input.value || '').trim();
    const box = document.getElementById('search-results');
    if (!box || q.length < 3) return;
    const coord = q.match(/^\s*(-?\d{1,2}(?:[.,]\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:[.,]\d+)?)\s*$/);
    if (coord) {
      const la = parseFloat(coord[1].replace(',', '.')), lo = parseFloat(coord[2].replace(',', '.'));
      if (Math.abs(la) <= 90 && Math.abs(lo) <= 180) { this.setDestination({ name: `${la.toFixed(5)}, ${lo.toFixed(5)}`, lat: la, lng: lo }); return; }
    }
    box.replaceChildren(this.emptyItem(T('searching')));
    try {
      const results = await window.ctGeocoder.search(q, this.position);
      box.replaceChildren();
      if (!results.length) box.append(this.emptyItem(T('no_results')));
      results.forEach((r) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'search-result-item';
        const t = document.createElement('b');
        t.textContent = r.shortName;
        const s = document.createElement('span');
        s.textContent = r.name;
        b.append(t, s);
        b.addEventListener('click', () => this.setDestination({ name: r.shortName, lat: r.lat, lng: r.lng }));
        const row = document.createElement('div');
        row.className = 'myplace-row';
        const star = document.createElement('button');
        star.type = 'button';
        star.className = 'rp-mini star';
        star.textContent = '☆';
        star.addEventListener('click', () => this.saveMyPlace({ name: r.shortName, lat: r.lat, lng: r.lng }));
        row.append(b, star);
        box.append(row);
      });
    } catch (e) {
      box.replaceChildren(this.emptyItem(T('search_error', { e: e.message || e })));
    }
  }

  // ------------------------------------------------------------------ settings panel

  loadSettingsIntoUi() {
    const s = CtSettings.all();
    const byId = (id) => document.getElementById(id);
    byId('setting-routing-engine').value = s.routingEngine;
    byId('setting-ors-key').value = s.orsApiKey ? '••••••••' : '';
    byId('setting-avg-speed').value = s.avgTruckSpeedKmh;
    byId('setting-camera-alerts').checked = !!s.cameraAlerts;
    byId('truck-height').value = s.truck.height;
    byId('truck-weight').value = s.truck.weight;
    byId('truck-length').value = s.truck.length;
    byId('truck-width').value = s.truck.width;
    byId('truck-hazmat').checked = !!s.truck.hazmat;
    byId('setting-voice-volume').value = s.voiceVolume;
    byId('setting-street-names').checked = !!s.speakStreetNames;
    byId('setting-heading-up').checked = !!s.headingUp;
    byId('setting-speed-warn').checked = !!s.speedWarnings;
    if (byId('setting-traffic')) byId('setting-traffic').checked = !!s.dgtData;
    if (byId('setting-lock')) byId('setting-lock').checked = !!s.lockWhileDriving;
    byId('setting-truck-max').value = s.truckMaxSpeedKmh;
    document.getElementById('btn-toggle-cameras')?.classList.toggle('active', !!s.cameraAlerts);
    this.refreshMuteUi();
    this.refreshVoiceUi();
    this.buildLangSeg();
    this.loadZoomUi();
    this.refreshEngineNotice();
  }

  loadZoomUi() {
    document.querySelectorAll('.zoom-cal').forEach((row) => {
      const key = row.dataset.key;
      const input = row.querySelector('input');
      const val = row.querySelector('.zc-val');
      input.value = CtSettings.get(key);
      val.textContent = Number(input.value).toFixed(1);
      if (row.dataset.bound) return;
      row.dataset.bound = '1';
      const apply = () => {
        CtSettings.set(key, parseFloat(input.value));
        val.textContent = Number(input.value).toFixed(1);
        CtSettings.set('zoomLocked', false);
        this.refreshZoomUi();
        this.camera.lastZoomChange = 0;
        this.camera.updateZoom(this.speedKmh);
      };
      input.addEventListener('input', apply);
      row.querySelector('.zc-test').addEventListener('click', () => {
        apply();
        document.getElementById('tablet-telemetry-sidebar')?.classList.remove('open');
        this.camera.setZoom(parseFloat(input.value));
        this.toast(`${row.querySelector('label').textContent}: ${Number(input.value).toFixed(1)}`);
      });
    });
    const turns = document.getElementById('setting-zoom-turns');
    if (turns) turns.checked = !!CtSettings.get('zoomInForTurns');
    document.querySelectorAll('#sign-dist-seg button').forEach((b) => b.classList.toggle('active', Number(b.dataset.m) === Number(CtSettings.get('signDistanceM'))));
  }

  buildLangSeg() {
    const box = document.getElementById('lang-seg');
    if (!box) return;
    box.replaceChildren();
    CtI18n.LANGS.forEach((l) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = l.toUpperCase();
      b.title = CtI18n.NAMES[l];
      b.classList.toggle('active', l === CtI18n.lang);
      b.addEventListener('click', () => this.setLanguage(l));
      box.append(b);
    });
  }

  setLanguage(l) {
    CtI18n.setLang(l);
    this.buildLangSeg();
    this.buildPoiCats();
    this.buildPoiMapSettings();
    this.refreshVoiceUi();
    this.refreshMuteUi();
    this.refreshZoomUi();
    this.refreshCompassUi();
    this.refreshEngineNotice();
    this.refreshIdleTexts();
    CtUtil.setText('btn-3d-label', T(this.is3D ? 'map3d' : 'map2d'));
    if (this.position) this.updateStatusBar();
    if (this.route) { this.updateNavigation(); const a = document.getElementById('nav-arrow'); if (a) a.dataset.key = ''; }
    this.renderCameraList();
    if (document.getElementById('poi-panel')?.classList.contains('open')) this.renderPoiList();
  }

  refreshIdleTexts() {
    if (!this.route) {
      CtUtil.setText('maneuver-dest-title', this.destination ? this.destination.name.toUpperCase() : T('no_dest'));
      CtUtil.setText('maneuver-instruction-text', T('press_search'));
      CtUtil.setText('start-btn-text', T('choose_dest'));
    } else if (!this.isNavigating) {
      CtUtil.setText('start-btn-text', T('start_route'));
    } else {
      CtUtil.setText('start-btn-text', T('end_route'));
    }
    if (!this.position) CtUtil.setText('search-origin-text', T('waiting_gps'));
  }

  refreshVoiceUi() {
    const v = window.ctAudio.voice;
    CtUtil.setText('nm-voice-sub', T(`voice_${v}`));
    CtUtil.setText('voice-label', T(`voice_${v}`));
    CtUtil.setText('voice-icon', { male: '🧔', female: '👩', robot: '🤖', system: '📱' }[v] || '🗣');
    document.querySelectorAll('#voice-seg button').forEach((b) => b.classList.toggle('active', b.dataset.voice === v));
  }

  refreshMuteUi() {
    const muted = window.ctAudio.muted;
    CtUtil.setText('nm-sound-label', T(muted ? 'muted' : 'sound'));
    CtUtil.setText('nm-sound-icon', muted ? '🔇' : '🔊');
    CtUtil.setText('nm-voice-sub', T(`voice_${window.ctAudio.voice}`));
    document.getElementById('nm-sound')?.classList.toggle('is-muted', muted);
    CtUtil.setText('mute-label', T(muted ? 'muted' : 'sound'));
    CtUtil.setText('mute-icon', muted ? '🔇' : '🔊');
    document.getElementById('btn-toggle-mute')?.classList.toggle('is-muted', muted);
  }

  refreshZoomUi() {
    const locked = !!CtSettings.get('zoomLocked');
    CtUtil.setText('zoom-lock-icon', locked ? '🔒' : '🔓');
    CtUtil.setText('zoom-lock-label', locked ? T('zoom_fixed') : T('zoom_auto'));
    document.getElementById('btn-zoom-lock')?.classList.toggle('active', locked);
  }

  refreshCompassUi() {
    const up = !!CtSettings.get('headingUp');
    CtUtil.setText('compass-label', T(up ? 'heading_up' : 'north_up'));
    document.getElementById('btn-compass')?.classList.toggle('active', up);
    const cb = document.getElementById('setting-heading-up');
    if (cb) cb.checked = up;
  }

  setHeadingUp(on) {
    CtSettings.set('headingUp', on);
    this.refreshCompassUi();
    this.camera.follow = true;
    if (!on) this.camera.targetBearing = 0;
    else if (this.heading != null) this.camera.targetBearing = this.heading;
    this.camera.frame(true);
    this.toast(T(on ? 'heading_toast' : 'north_toast'));
  }

  refreshEngineNotice() {
    const engine = CtSettings.get('routingEngine');
    CtUtil.show('ors-key-row', engine === 'ors');
    const key = engine === 'ors' ? (CtSettings.hasOrsKey() ? 'eng_ors_ok' : 'eng_ors_nokey') : 'eng_osrm';
    CtUtil.setText('engine-notice', T(key));
  }

  saveTruckProfile() {
    const num = (id, fallback) => {
      const v = parseFloat(document.getElementById(id).value);
      return isNaN(v) ? fallback : v;
    };
    const t = CtSettings.get('truck');
    CtSettings.set('truck', {
      height: num('truck-height', t.height),
      weight: num('truck-weight', t.weight),
      length: num('truck-length', t.length),
      width: num('truck-width', t.width),
      hazmat: document.getElementById('truck-hazmat').checked,
    });
  }

  refreshDrivingTimerUi() {
    const st = window.ctDrivingTimer.status();
    CtUtil.setText('tacho-time-display', st.driving);
    CtUtil.setText('tacho-drive-time', st.driving);
    CtUtil.setText('tacho-status-text', T(st.state === 'DRIVING' ? 'driving' : 'stopped'));
    const bar = document.getElementById('tacho-progress-bar');
    if (bar) bar.style.width = `${st.percent}%`;
  }

  // ------------------------------------------------------------------ misc UI

  startClock() {
    const tick = () => {
      const d = new Date();
      const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      CtUtil.setText('neo-live-clock', hm);
      CtUtil.setText('menu-clock', hm);
      if (!this.route) this.refreshDataFields();
      if (this.route && this.remainingS != null) this.updateTripUi(this.remainingM, this.remainingS);
    };
    tick();
    setInterval(tick, 15000);
  }

  startBattery() {
    const update = async () => {
      const b = await CtNative.battery();
      const el = document.getElementById('neo-battery-indicator');
      if (!el) return;
      if (!b) { el.style.display = 'none'; return; }
      el.style.display = '';
      el.textContent = `${b.charging ? '⚡' : '🔋'} ${b.level}%`;
    };
    update();
    setInterval(update, 60000);
  }

  toast(text) {
    const el = document.getElementById('app-toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('visible'), 3500);
  }

  bindUi() {
    const on = (id, ev, fn) => document.getElementById(id)?.addEventListener(ev, fn);
    const unlock = () => window.ctAudio.unlock();
    document.addEventListener('pointerdown', unlock);

    on('btn-start-route', 'click', () => (this.isNavigating ? this.stopNavigation() : this.startNavigation()));
    const toggleSidebar = () => {
      const sb = document.getElementById('tablet-telemetry-sidebar');
      if (sb?.classList.contains('open')) sb.classList.remove('open');
      else this.openSettings();
      this.closePois();
    };
    on('btn-open-menu', 'click', () => this.openNavMenu());
    on('nm-close', 'click', () => this.closeNavMenu());
    on('nm-search', 'click', () => { this.closeNavMenu(); this.openSearch(); });
    on('nm-pois', 'click', () => { this.closeNavMenu(); this.openPois(); });
    on('nm-recents', 'click', () => { this.closeNavMenu(); this.openSearch(true); });
    on('nm-route', 'click', () => this.openRoutePanel());
    on('nm-sound', 'click', () => { window.ctAudio.unlock(); window.ctAudio.toggleMute(); this.refreshMuteUi(); });
    on('nm-settings', 'click', () => { this.closeNavMenu(); this.openSettings(); });
    on('rp-close', 'click', () => this.closeRoutePanel());
    on('rp-start', 'click', () => { this.closeRoutePanel(); if (this.isNavigating) this.stopNavigation(); else this.startNavigation(); });
    on('rp-overview', 'click', () => { this.closeRoutePanel(); this.camera.release(); document.getElementById('btn-floating-recenter')?.classList.add('visible'); if (this.routeLine) this.map.fitBounds(this.routeLine.getBounds(), { padding: [60, 60] }); });
    on('rp-addstop', 'click', () => { this.closeRoutePanel(); this.openPois(); });
    on('rp-cancel', 'click', () => this.clearRoute());
    on('btn-mic', 'click', () => this.startVoiceSearch());
    on('setting-lock', 'change', (e) => { CtSettings.set('lockWhileDriving', e.target.checked); this.drivingLocked = null; this.applyDrivingLock(); });
    on('setting-traffic', 'change', (e) => { CtSettings.set('dgtData', e.target.checked); if (!e.target.checked) { CtNet.ok('infocar.dgt.es'); if (window.ctCameras && this.position) window.ctCameras.merge(this.position); } });
    on('setting-zoom-turns', 'change', (e) => CtSettings.set('zoomInForTurns', e.target.checked));
    document.querySelectorAll('#sign-dist-seg button').forEach((b) => b.addEventListener('click', () => {
      CtSettings.set('signDistanceM', Number(b.dataset.m));
      this.loadZoomUi();
    }));
    on('btn-zoom-reset', 'click', () => {
      CtSettings.set('zoomCity', 16.5); CtSettings.set('zoomRoad', 14.75); CtSettings.set('zoomHighway', 13.75);
      CtSettings.set('zoomInForTurns', true); CtSettings.set('signDistanceM', 4000); CtSettings.set('zoomLocked', false);
      this.loadZoomUi(); this.refreshZoomUi();
      this.camera.lastZoomChange = 0; this.camera.updateZoom(this.speedKmh);
    });
    on('nm-where', 'click', () => this.openWherePanel());
    on('nav-sign', 'click', () => this.openItinerary());
    on('preview-banner', 'click', () => { if (this.route) this.openRoutePanel(); });
    on('itin-close', 'click', () => document.getElementById('itin-panel')?.classList.remove('open'));
    on('rp-itin', 'click', () => this.openItinerary());
    on('wp-save', 'click', () => {
      if (!this.position) return;
      const name = (document.getElementById('wp-name')?.value || '').trim() || (document.getElementById('wp-address')?.textContent || '').split(',')[0];
      this.saveMyPlace({ name, lat: this.position[0], lng: this.position[1] });
      const n = document.getElementById('wp-name'); if (n) n.value = '';
    });
    on('wp-close', 'click', () => document.getElementById('where-panel')?.classList.remove('open'));
    on('street-bar', 'click', () => this.openWherePanel());
    on('rp-alts', 'click', () => this.showAlternatives());
    on('next-services', 'click', () => { this.poiCat = 'services'; this.openPois(); });
    document.querySelectorAll('[data-help]').forEach((b) => b.addEventListener('click', () => {
      document.getElementById('where-panel')?.classList.remove('open');
      this.poiCat = b.dataset.help;
      this.openPois();
    }));
    on('igo-data', 'click', () => document.getElementById('igo-data')?.classList.toggle('compact'));
    on('btn-toggle-sidebar', 'click', toggleSidebar);
    on('btn-radar-widget', 'click', toggleSidebar);
    on('btn-close-sidebar', 'click', () => document.getElementById('tablet-telemetry-sidebar')?.classList.remove('open'));
    on('btn-toggle-3d', 'click', () => this.toggle3D());
    on('btn-toggle-map-layer', 'click', () => this.toggleMapStyle());

    const recenter = () => {
      this.closeAllPanels();
      document.getElementById('btn-floating-recenter')?.classList.remove('visible');
      if (this.position) {
        this.camera.recenter();
        if (!this.isDriveView()) this.map.setView(this.position, Math.max(this.map.getZoom(), 15));
      } else { CtNative.requestGps(); this.toast(T('waiting_gps')); }
    };
    on('btn-recenter-map', 'click', recenter);

    // right rail: whole route / services ahead (Google Maps "overview", Waze/iGO "along the route")
    on('btn-overview', 'click', () => {
      if (!this.routeLine) { this.toast(T('m_no_route')); return; }
      this.closeAllPanels();
      this.camera.release();
      document.getElementById('btn-floating-recenter')?.classList.add('visible');
      this.map.fitBounds(this.routeLine.getBounds(), { padding: [70, 70] });
    });
    on('btn-quick-services', 'click', () => this.openPois(this.route ? 'truckfuel' : (this.poiCat || 'truckfuel')));
    on('btn-floating-recenter', 'click', recenter);

    on('btn-gps-retry', 'click', () => { CtNative.requestGps(); this.toast(T('waiting_gps')); });

    // compass: heading up <-> north up
    on('btn-compass', 'click', () => this.setHeadingUp(!CtSettings.get('headingUp')));
    on('setting-heading-up', 'change', (e) => this.setHeadingUp(e.target.checked));

    // zoom: + / - fix the zoom, lock toggles auto / fixed
    const zoomBy = (d) => {
      const z = Math.max(CT_CONFIG.zoomMin, Math.min(CT_CONFIG.zoomMax, this.map.getZoom() + d));
      CtSettings.set('zoomLocked', true);
      CtSettings.set('lockedZoom', z);
      this.camera.setZoom(z);
      this.refreshZoomUi();
      this.toast(T('zoom_fixed_toast', { z: z.toFixed(1) }));
    };
    on('btn-zoom-in', 'click', () => zoomBy(0.5));
    on('btn-zoom-out', 'click', () => zoomBy(-0.5));
    on('btn-zoom-lock', 'click', () => {
      const locked = !CtSettings.get('zoomLocked');
      CtSettings.set('zoomLocked', locked);
      if (locked) CtSettings.set('lockedZoom', this.map.getZoom());
      this.refreshZoomUi();
      this.toast(locked ? T('zoom_fixed_toast', { z: this.map.getZoom().toFixed(1) }) : T('zoom_auto_toast'));
      if (!locked) { this.camera.lastZoomChange = 0; this.camera.updateZoom(this.speedKmh); }
    });

    // voice
    on('btn-toggle-voice', 'click', () => {
      const v = window.ctAudio.cycleVoice();
      this.refreshVoiceUi();
      window.ctAudio.unlock();
      setTimeout(() => window.ctAudio.say(['voice_on'], T('v_voice_on'), { priority: 2 }), 150);
      this.toast(T(`voice_${v}`));
    });
    document.querySelectorAll('#voice-seg button').forEach((b) => b.addEventListener('click', () => {
      window.ctAudio.setVoice(b.dataset.voice);
      this.refreshVoiceUi();
      setTimeout(() => window.ctAudio.say(['voice_on'], T('v_voice_on'), { priority: 2 }), 150);
    }));
    on('setting-voice-volume', 'input', (e) => CtSettings.set('voiceVolume', parseFloat(e.target.value)));
    on('btn-test-voice', 'click', () => window.ctAudio.say(['d300', 'right', 'lane_right'], T('v_test'), { priority: 2 }));
    on('setting-street-names', 'change', (e) => CtSettings.set('speakStreetNames', e.target.checked));
    on('setting-speed-warn', 'change', (e) => CtSettings.set('speedWarnings', e.target.checked));
    on('setting-truck-max', 'change', (e) => {
      const v = Math.min(130, Math.max(60, parseInt(e.target.value, 10) || 90));
      CtSettings.set('truckMaxSpeedKmh', v);
      e.target.value = v;
    });

    on('btn-toggle-mute', 'click', () => {
      window.ctAudio.toggleMute();
      this.refreshMuteUi();
    });
    on('btn-toggle-hud', 'click', () => {
      document.body.classList.toggle('hud-windscreen-mode');
      this.syncViewToggles();
    });
    on('btn-toggle-cameras', 'click', () => {
      const v = !CtSettings.get('cameraAlerts');
      CtSettings.set('cameraAlerts', v);
      document.getElementById('setting-camera-alerts').checked = v;
      document.getElementById('btn-toggle-cameras')?.classList.toggle('active', v);
      this.toast(T(v ? 'cams_on' : 'cams_off'));
      this.syncViewToggles();
      this.renderCameraMarkers();
      this.renderCameraList();
      if (!v) this.hideCameraAlert();
    });
    on('hud-radar-alert', 'click', () => {
      const cam = this.position && window.ctCameras.ahead(this.position, this.heading);
      this.cameraAlertSilencedId = cam ? cam.id : null;
      window.ctAudio.stop();
      this.hideCameraAlert();
    });

    // POI
    on('btn-pois', 'click', () => {
      const open = document.getElementById('poi-panel')?.classList.contains('open');
      if (open) this.closePois(); else this.openPois();
    });
    on('btn-close-pois', 'click', () => this.closePois());

    // Search
    on('btn-open-search', 'click', () => this.openSearch());
    on('btn-close-modal', 'click', () => this.closeSearch());
    on('search-form', 'submit', (e) => { e.preventDefault(); if (this.isLockedByMotion()) { this.startVoiceSearch(); return; } this.doSearch(); });
    on('btn-clear-search', 'click', () => {
      document.getElementById('search-input-field').value = '';
      document.getElementById('search-results').replaceChildren();
    });
    document.querySelectorAll('.chip-btn').forEach((b) => b.addEventListener('click', () => {
      this.setDestination({ name: b.dataset.name, lat: parseFloat(b.dataset.lat), lng: parseFloat(b.dataset.lng) });
    }));

    // Settings
    on('setting-routing-engine', 'change', (e) => {
      CtSettings.set('routingEngine', e.target.value === 'ors' ? 'ors' : 'osrm');
      this.refreshEngineNotice();
      if (this.destination && this.position) this.calculateRoute();
    });
    on('btn-save-ors-key', 'click', () => {
      const el = document.getElementById('setting-ors-key');
      const v = (el.value || '').trim();
      if (v && !v.startsWith('•')) {
        CtSettings.set('orsApiKey', v);
        el.value = '••••••••';
        this.toast(T('key_saved'));
      } else if (!v) {
        CtSettings.set('orsApiKey', '');
        this.toast(T('key_deleted'));
      }
      this.refreshEngineNotice();
    });
    on('setting-avg-speed', 'change', (e) => {
      const v = Math.min(100, Math.max(30, parseInt(e.target.value, 10) || 75));
      CtSettings.set('avgTruckSpeedKmh', v);
      e.target.value = v;
    });
    on('setting-camera-alerts', 'change', (e) => {
      CtSettings.set('cameraAlerts', e.target.checked);
      document.getElementById('btn-toggle-cameras')?.classList.toggle('active', e.target.checked);
      this.renderCameraMarkers();
      this.renderCameraList();
    });
    ['truck-height', 'truck-weight', 'truck-length', 'truck-width', 'truck-hazmat']
      .forEach((id) => on(id, 'change', () => this.saveTruckProfile()));
    on('btn-reset-timer', 'click', () => { window.ctDrivingTimer.reset(); this.refreshDrivingTimerUi(); });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.ctApp = new CtApp();
  // Route requested before the first GPS fix
  setInterval(() => {
    const app = window.ctApp;
    if (app.pendingRoute && app.position) {
      app.pendingRoute = false;
      app.calculateRoute();
    }
  }, 1000);
});
