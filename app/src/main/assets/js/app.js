/**
 * CyberTruck GPS - main controller.
 * Real GPS only (no simulated driving, no invented data). Values that are not
 * known yet are shown as "--" or hidden.
 */
'use strict';

class CtApp {
  constructor() {
    this.map = null;
    this.layers = {};
    this.mapStyle = CtSettings.get('mapStyle') === 'standard' ? 'standard' : 'neon';
    this.vehicleMarker = null;
    this.accuracyCircle = null;
    this.routeLine = null;
    this.destMarker = null;
    this.cameraLayer = null;

    this.position = null;        // [lat, lng] of the last real fix
    this.prevPosition = null;
    this.speedKmh = null;
    this.heading = null;
    this.accuracy = null;
    this.gpsStatus = 'waiting';

    this.route = null;
    this.destination = null;     // { name, lat, lng }
    this.nextStepIdx = 1;
    this.lastSpokenKey = '';
    this.isNavigating = false;
    this.userPanned = false;
    this.offRouteCount = 0;
    this.lastRerouteTime = 0;
    this.is3D = true;
    this.cameraAlertSilencedId = null;

    this.initMap();
    this.bindUi();
    this.loadSettingsIntoUi();
    this.startClock();
    this.startBattery();
    CtNative.watchPosition((fix) => this.onFix(fix), (s) => this.onGpsStatus(s));
    setInterval(() => this.refreshDrivingTimerUi(), 1000);
  }

  // ------------------------------------------------------------------ map

  initMap() {
    this.map = L.map('map', {
      center: CT_CONFIG.defaultCenter,
      zoom: CT_CONFIG.defaultZoom,
      zoomControl: false,
      attributionControl: true,
    });
    this.map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');

    const osmOptions = {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    };
    // Same OSM tiles; the neon look is only a CSS filter applied on the client.
    this.layers.neon = L.tileLayer(CT_CONFIG.osmTilesUrl, Object.assign({ className: 'tiles-neon' }, osmOptions));
    this.layers.standard = L.tileLayer(CT_CONFIG.osmTilesUrl, osmOptions);
    this.layers[this.mapStyle].addTo(this.map);
    this.updateLayerLabels();

    this.cameraLayer = L.layerGroup().addTo(this.map);

    this.map.doubleClickZoom.disable();
    this.map.on('dragstart', () => {
      if (!this.isNavigating) return;
      this.userPanned = true;
      document.getElementById('btn-floating-recenter')?.classList.add('visible');
    });
  }

  vehicleIcon() {
    return L.divIcon({
      className: 'truck-custom-icon',
      iconSize: [54, 54],
      iconAnchor: [27, 27],
      html: '<div id="truck-marker-element" style="transition: transform 0.25s linear;">' +
        '<svg viewBox="0 0 54 54" width="54" height="54" style="filter: drop-shadow(0 0 12px #00f5ff);">' +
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
  }

  updateLayerLabels() {
    CtUtil.setText('neo-layer-name-badge', this.mapStyle === 'neon' ? 'OSM NEÓN' : 'OSM ESTÁNDAR');
    CtUtil.setText('map-layer-label', this.mapStyle === 'neon' ? 'NEÓN' : 'OSM');
  }

  toggle3D(force) {
    this.is3D = typeof force === 'boolean' ? force : !this.is3D;
    document.getElementById('map-viewport')?.classList.toggle('mode-3d', this.is3D);
    document.getElementById('btn-toggle-3d')?.classList.toggle('active-3d', this.is3D);
    CtUtil.setText('btn-3d-label', this.is3D ? 'MAPA 3D' : 'MAPA 2D');
    setTimeout(() => this.map.invalidateSize(), 650);
  }

  // ------------------------------------------------------------------ GPS

  onGpsStatus(status) {
    if (status === this.gpsStatus) return;
    this.gpsStatus = status;
    const dot = document.getElementById('neo-gps-dot');
    if (dot) dot.classList.toggle('live', status === 'ok');
    if (status === 'denied') {
      CtUtil.setText('neo-status-system-text', 'GPS: PERMISO DENEGADO');
      this.toast('Sin permiso de ubicación. Actívalo en los ajustes de Android.');
    } else if (status === 'unavailable') {
      CtUtil.setText('neo-status-system-text', 'GPS: NO DISPONIBLE');
    } else if (status === 'waiting') {
      CtUtil.setText('neo-status-system-text', 'GPS: ESPERANDO SEÑAL…');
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
    this.accuracy = fix.accuracy;
    this.speedKmh = fix.speedKmh != null ? fix.speedKmh : this.estimateSpeed(fix);
    if (fix.bearing != null && (this.speedKmh == null || this.speedKmh > 3)) {
      this.heading = fix.bearing;
    } else if (this.prevPosition && CtUtil.distance(this.prevPosition[0], this.prevPosition[1], pos[0], pos[1]) > 8) {
      this.heading = CtUtil.bearing(this.prevPosition[0], this.prevPosition[1], pos[0], pos[1]);
    }
    this.lastFixTime = fix.time;

    this.updateVehicleMarker(first);
    this.updateStatusBar();
    this.updateSpeedUi();
    window.ctDrivingTimer.update(this.speedKmh);
    CtUtil.setText('search-origin-text', `${pos[0].toFixed(5)}, ${pos[1].toFixed(5)} (GPS)`);

    this.updateStreetName();
    this.updateCameras();
    if (this.route) this.updateNavigation();
  }

  estimateSpeed(fix) {
    if (!this.prevPosition || !this.prevFixTime) { this.prevFixTime = fix.time; return null; }
    const dt = (fix.time - this.prevFixTime) / 1000;
    this.prevFixTime = fix.time;
    if (dt < 0.5 || dt > 10) return null;
    const kmh = CtUtil.distance(this.prevPosition[0], this.prevPosition[1], fix.lat, fix.lng) / dt * 3.6;
    return kmh > 160 ? null : kmh; // ignore GPS jumps
  }

  updateVehicleMarker(first) {
    if (!this.vehicleMarker) {
      this.vehicleMarker = L.marker(this.position, { icon: this.vehicleIcon(), interactive: false }).addTo(this.map);
    } else {
      this.vehicleMarker.setLatLng(this.position);
    }
    const el = document.getElementById('truck-marker-element');
    if (el && this.heading != null) el.style.transform = `rotate(${this.heading}deg)`;

    if (this.accuracy) {
      if (!this.accuracyCircle) {
        this.accuracyCircle = L.circle(this.position, { radius: this.accuracy, color: '#00f5ff', weight: 1, fillOpacity: 0.06, interactive: false }).addTo(this.map);
      } else {
        this.accuracyCircle.setLatLng(this.position).setRadius(this.accuracy);
      }
    }

    if (first) {
      this.map.setView(this.position, 15);
    } else if (this.isNavigating && !this.userPanned) {
      this.map.setView(this.position, Math.max(this.map.getZoom(), CT_CONFIG.drivingZoom - 1), { animate: true });
    }
  }

  updateStatusBar() {
    const acc = this.accuracy != null ? `±${Math.round(this.accuracy)} m` : 'sin dato';
    CtUtil.setText('neo-status-system-text', `GPS ACTIVO · PRECISIÓN ${acc}`);
    CtUtil.setText('hud-gps-accuracy', `Precisión GPS: ${acc}`);
  }

  updateSpeedUi() {
    CtUtil.setText('hud-speed-value', this.speedKmh == null ? '--' : String(Math.round(this.speedKmh)));
  }

  async updateStreetName() {
    const r = await window.ctGeocoder.reverse(this.position);
    if (!r) return;
    CtUtil.setText('hud-current-road', r.road ? r.road.toUpperCase() : '--');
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
    this.renderCameraList();
    const cam = window.ctCameras.ahead(this.position, this.heading);
    if (!cam) { this.hideCameraAlert(); return; }

    CtUtil.setText('radar-alert-distance', CtUtil.formatDistance(cam.distanceM));
    CtUtil.setText('radar-alert-limit', cam.maxspeed ? String(cam.maxspeed) : '?');
    if (this.cameraAlertSilencedId !== cam.id) CtUtil.show('hud-radar-alert', true);
    if (!window.ctCameras.warned.has(cam.id)) {
      window.ctCameras.warned.add(cam.id);
      window.ctAudio.cameraBeep();
      const limit = cam.maxspeed ? `, límite ${cam.maxspeed}` : '';
      window.ctAudio.speak(`Radar a ${Math.round(cam.distanceM / 50) * 50} metros${limit}.`);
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
        className: 'radar-map-bubble',
        iconSize: [26, 26],
        iconAnchor: [13, 13],
        html: `<div class="camera-dot">${c.maxspeed ? Number(c.maxspeed) : '📷'}</div>`,
      });
      const popup = document.createElement('div');
      const title = document.createElement('b');
      title.textContent = 'Radar (OpenStreetMap)';
      const info = document.createElement('div');
      info.textContent = c.maxspeed ? `Límite etiquetado: ${c.maxspeed} km/h` : 'Sin límite etiquetado';
      popup.append(title, info);
      L.marker([c.lat, c.lng], { icon }).bindPopup(popup).addTo(this.cameraLayer);
    });
  }

  renderCameraList() {
    const box = document.getElementById('sidebar-radars-list');
    if (!box) return;
    box.replaceChildren();
    const err = window.ctCameras.lastError;
    if (!this.position || !CtSettings.get('cameraAlerts')) {
      box.append(this.emptyItem(CtSettings.get('cameraAlerts') ? 'Esperando GPS…' : 'Avisos de radares desactivados'));
      CtUtil.setText('cameras-count', '');
      return;
    }
    const list = window.ctCameras.nearby(this.position, 10);
    CtUtil.setText('cameras-count', `${window.ctCameras.cameras.length} en ${Math.round(CT_CONFIG.cameraSearchRadiusM / 1000)} km`);
    if (err) box.append(this.emptyItem(`No se pudieron cargar los radares (${err}).`));
    if (!list.length && !err) box.append(this.emptyItem('No hay radares mapeados en OSM cerca.'));
    list.forEach((c) => {
      const row = document.createElement('div');
      row.className = 'radar-list-item';
      const left = document.createElement('span');
      left.textContent = `📷 ${c.maxspeed ? c.maxspeed + ' km/h' : 'límite desconocido'}`;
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
    this.closeSearch();
    if (!this.position) {
      this.toast('Esperando señal GPS para calcular la ruta…');
      CtUtil.setText('maneuver-dest-title', dest.name.toUpperCase());
      this.pendingRoute = true;
      return;
    }
    await this.calculateRoute();
  }

  async calculateRoute(isReroute = false) {
    if (!this.destination || !this.position) return;
    const d = this.destination;
    if (!isReroute) this.toast('Calculando ruta…');
    try {
      const route = await window.ctRouter.route(this.position, [d.lat, d.lng], d.name);
      this.route = CtApp.prepareRoute(route);
      this.nextStepIdx = route.steps.length > 1 ? 1 : 0;
        this.offRouteCount = 0;
      this.renderRoute(!isReroute);
      this.updateRouteSummary();
      this.updateNavigation();
      if (!isReroute) {
        window.ctAudio.chime();
        const btn = document.getElementById('btn-start-route');
        if (btn) btn.disabled = false;
        if (!this.isNavigating) CtUtil.setText('start-btn-text', 'INICIAR RUTA');
      } else {
        window.ctAudio.speak('Ruta recalculada.');
      }
    } catch (e) {
      this.toast(`No se pudo calcular la ruta: ${e.message || e}`);
    }
  }

  renderRoute(fit) {
    if (this.routeLine) this.map.removeLayer(this.routeLine);
    if (this.destMarker) this.map.removeLayer(this.destMarker);
    this.routeLine = L.polyline(this.route.coordinates, { color: this.route.truckAware ? '#00ff88' : '#00f5ff', weight: 6, opacity: 0.9, lineJoin: 'round' }).addTo(this.map);
    const last = this.route.coordinates[this.route.coordinates.length - 1];
    this.destMarker = L.circleMarker(last, { radius: 8, color: '#ff00ff', fillColor: '#ff00ff', fillOpacity: 0.8 }).addTo(this.map);
    if (fit) this.map.fitBounds(this.routeLine.getBounds(), { padding: [60, 60], maxZoom: 15 });
  }

  updateRouteSummary() {
    const r = this.route;
    CtUtil.setText('maneuver-dest-title', r.destinationName.toUpperCase());
    CtUtil.setText('hud-engine-badge', r.truckAware ? 'ORS · CAMIÓN' : 'OSRM · COCHE');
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

    // Nearest route segment = where we are on the route (also used for off-route detection).
    let seg = 0, minSeg = Infinity;
    for (let i = 0; i < c.length - 1; i++) {
      const d = CtUtil.distanceToSegment(pos, c[i], c[i + 1]);
      if (d < minSeg) { minSeg = d; seg = i; }
    }
    const tolerance = CT_CONFIG.offRouteDistanceM + (this.accuracy || 0);
    if (this.isNavigating && minSeg > tolerance) {
      this.offRouteCount++;
      if (this.offRouteCount >= 3 && Date.now() - this.lastRerouteTime > CT_CONFIG.rerouteMinIntervalMs) {
        this.lastRerouteTime = Date.now();
        this.toast('Fuera de ruta: recalculando…');
        this.calculateRoute(true);
        return;
      }
    } else {
      this.offRouteCount = 0;
    }

    const toSegEnd = CtUtil.distance(pos[0], pos[1], c[seg + 1][0], c[seg + 1][1]);
    const remaining = Math.max(0, r.lengthM - r.cum[seg + 1] + toSegEnd);
    const secs = r.lengthM > 0 ? r.durationS * (remaining / r.lengthM) : 0;

    // Next maneuver = first step located after our position on the route.
    let idx = r.steps.findIndex((st, i) => i > 0 && st.coordIdx > seg);
    if (idx < 0) idx = r.steps.length - 1;
    this.nextStepIdx = idx;
    const step = r.steps[idx];
    const distToNext = step ? Math.max(0, r.cum[step.coordIdx] - r.cum[seg + 1] + toSegEnd) : 0;

    CtUtil.setText('stat-route-distance', (remaining / 1000).toFixed(1));
    CtUtil.setText('stat-route-time', String(Math.round(secs / 60)));
    const eta = new Date(Date.now() + secs * 1000);
    CtUtil.setText('stat-route-eta', `${String(eta.getHours()).padStart(2, '0')}:${String(eta.getMinutes()).padStart(2, '0')}`);

    if (!step) return;
    if (!this.isNavigating) {
      CtUtil.setText('maneuver-instruction-text', `${(remaining / 1000).toFixed(1)} km hasta ${r.destinationName}. Pulsa INICIAR RUTA.`);
      CtUtil.setText('maneuver-distance-text', 'LISTO');
      CtUtil.setText('maneuver-street-name', step.name || '');
      return;
    }
    CtUtil.setText('maneuver-instruction-text', step.text);
    CtUtil.setText('maneuver-distance-text', CtUtil.formatDistance(distToNext));
    CtUtil.setText('maneuver-street-name', step.name || '');
    this.announce(step, distToNext);

    if (remaining < 30) {
      window.ctAudio.speak('Has llegado a tu destino.');
      this.stopNavigation();
    }
  }

  announce(step, dist) {
    const thresholds = [1000, 300, 60];
    const t = thresholds.find((x) => dist <= x && dist > x / 3);
    if (!t) return;
    const key = `${this.nextStepIdx}:${t}`;
    if (key === this.lastSpokenKey) return;
    this.lastSpokenKey = key;
    window.ctAudio.speak(t === 60 ? step.text : `En ${CtUtil.formatDistance(dist).replace('km', 'kilómetros').replace(' m', ' metros')}, ${step.text}`);
  }

  startNavigation() {
    if (!this.route) return;
    this.isNavigating = true;
    this.userPanned = false;
    CtNative.setKeepScreenOn(true);
    CtUtil.setText('start-btn-text', 'FINALIZAR RUTA');
    CtUtil.setText('start-btn-icon', '■');
    document.getElementById('btn-start-route')?.classList.add('navigating');
    window.ctAudio.speak(`Iniciando ruta hacia ${this.route.destinationName}.`);
    if (this.position) this.map.setView(this.position, CT_CONFIG.drivingZoom);
    this.updateNavigation();
  }

  stopNavigation() {
    this.isNavigating = false;
    CtNative.setKeepScreenOn(false);
    CtUtil.setText('start-btn-text', this.route ? 'INICIAR RUTA' : 'ELIGE UN DESTINO');
    CtUtil.setText('start-btn-icon', '▶');
    document.getElementById('btn-start-route')?.classList.remove('navigating');
    document.getElementById('btn-floating-recenter')?.classList.remove('visible');
  }

  // ------------------------------------------------------------------ search

  openSearch() {
    document.getElementById('search-modal')?.classList.add('active');
    setTimeout(() => document.getElementById('search-input-field')?.focus(), 150);
  }

  closeSearch() {
    document.getElementById('search-modal')?.classList.remove('active');
  }

  async doSearch() {
    const input = document.getElementById('search-input-field');
    const q = (input && input.value || '').trim();
    const box = document.getElementById('search-results');
    if (!box || q.length < 3) return;
    box.replaceChildren(this.emptyItem('Buscando…'));
    try {
      const results = await window.ctGeocoder.search(q, this.position);
      box.replaceChildren();
      if (!results.length) box.append(this.emptyItem('Sin resultados.'));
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
        box.append(b);
      });
    } catch (e) {
      box.replaceChildren(this.emptyItem(`Error de búsqueda: ${e.message || e}`));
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
    CtUtil.setText('mute-label', s.muted ? 'MUDO' : 'SONIDO');
    CtUtil.setText('voice-label', s.robotVoice ? 'ROBOT' : 'VOZ');
    document.getElementById('btn-toggle-cameras')?.classList.toggle('active', !!s.cameraAlerts);
    this.refreshEngineNotice();
  }

  refreshEngineNotice() {
    const engine = CtSettings.get('routingEngine');
    CtUtil.show('ors-key-row', engine === 'ors');
    let text;
    if (engine === 'ors') {
      text = CtSettings.hasOrsKey()
        ? 'Rutas de camión con OpenRouteService usando las medidas del vehículo. Aun así, verifica la señalización.'
        : 'Falta la clave. Créala gratis en openrouteservice.org y pégala arriba. Sin clave no se pueden calcular rutas de camión.';
    } else {
      text = 'OSRM usa el perfil de COCHE: no tiene en cuenta altura, peso, longitud, ADR ni prohibiciones para camiones.';
    }
    CtUtil.setText('engine-notice', text);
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
    CtUtil.setText('tacho-status-text', st.state === 'DRIVING' ? 'CONDUCIENDO' : 'PARADO / PAUSA');
    const bar = document.getElementById('tacho-progress-bar');
    if (bar) bar.style.width = `${st.percent}%`;
  }

  // ------------------------------------------------------------------ misc UI

  startClock() {
    const tick = () => {
      const d = new Date();
      CtUtil.setText('neo-live-clock', `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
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
    document.addEventListener('pointerdown', unlock, { once: true });

    on('btn-start-route', 'click', () => (this.isNavigating ? this.stopNavigation() : this.startNavigation()));
    const toggleSidebar = () => document.getElementById('tablet-telemetry-sidebar')?.classList.toggle('open');
    on('btn-open-menu', 'click', toggleSidebar);
    on('btn-toggle-sidebar', 'click', toggleSidebar);
    on('btn-radar-widget', 'click', toggleSidebar);
    on('btn-close-sidebar', 'click', () => document.getElementById('tablet-telemetry-sidebar')?.classList.remove('open'));
    on('btn-toggle-3d', 'click', () => this.toggle3D());
    on('btn-toggle-map-layer', 'click', () => this.toggleMapStyle());

    const recenter = () => {
      this.userPanned = false;
      document.getElementById('btn-floating-recenter')?.classList.remove('visible');
      if (this.position) this.map.setView(this.position, this.isNavigating ? CT_CONFIG.drivingZoom : 16);
      else { CtNative.requestGps(); this.toast('Esperando señal GPS…'); }
    };
    on('btn-recenter-map', 'click', recenter);
    on('btn-floating-recenter', 'click', recenter);

    on('btn-toggle-voice', 'click', () => {
      const robot = window.ctAudio.toggleRobotVoice();
      CtUtil.setText('voice-label', robot ? 'ROBOT' : 'VOZ');
      window.ctAudio.speak(robot ? 'Voz robot activada.' : 'Voz normal activada.');
    });
    on('btn-toggle-mute', 'click', () => {
      const muted = window.ctAudio.toggleMute();
      CtUtil.setText('mute-label', muted ? 'MUDO' : 'SONIDO');
      document.getElementById('btn-toggle-mute')?.classList.toggle('is-muted', muted);
    });
    on('btn-toggle-hud', 'click', () => {
      const onHud = document.body.classList.toggle('hud-windscreen-mode');
      document.getElementById('btn-toggle-hud')?.classList.toggle('active', onHud);
    });
    on('btn-toggle-cameras', 'click', () => {
      const v = !CtSettings.get('cameraAlerts');
      CtSettings.set('cameraAlerts', v);
      document.getElementById('setting-camera-alerts').checked = v;
      document.getElementById('btn-toggle-cameras')?.classList.toggle('active', v);
      this.toast(v ? 'Avisos de radares (OSM) activados' : 'Avisos de radares desactivados');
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

    // Search
    on('btn-open-search', 'click', () => this.openSearch());
    on('btn-close-modal', 'click', () => this.closeSearch());
    on('search-form', 'submit', (e) => { e.preventDefault(); this.doSearch(); });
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
        this.toast('Clave guardada en este dispositivo');
      } else if (!v) {
        CtSettings.set('orsApiKey', '');
        this.toast('Clave borrada');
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

    window.addEventListener('resize', () => setTimeout(() => this.map.invalidateSize(), 200));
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
