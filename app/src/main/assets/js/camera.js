/**
 * CyberTruck GPS - driving camera (Google Maps / Waze style), light version.
 *
 *  - Heading-up ("sentido de la marcha") or north-up, toggled with the compass.
 *  - While driving the vehicle sits in the lower part of the screen.
 *  - Auto zoom by speed or a fixed zoom (+ / - / lock).
 *
 * Performance (v1.2.1): no per-frame JavaScript. Each GPS fix starts ONE
 * Leaflet pan animation and ONE CSS rotation transition of about a second, so
 * the browser animates on the GPU. The rotating container is only as large as
 * needed to cover the screen corners (no 3D tilt by default), which keeps the
 * number of map tiles low on phones.
 */
'use strict';

class CtCamera {
  constructor(app) {
    this.app = app;
    this.map = app.map;
    this.viewport = document.getElementById('map-viewport');
    this.mapEl = document.getElementById('map');
    this.bearing = 0;          // continuous (unwrapped) rotation in degrees
    this.follow = true;
    this.frameKey = '';
    this.ourZoom = false;
    this.lastZoomChange = 0;
    this.tiltDeg = 0;
    this.pos = null;

    this.viewport.style.overflow = 'hidden';
    this.mapEl.style.transition = 'transform 0.9s linear';

    // A pinch / wheel by the driver while driving fixes that zoom ("dejarlo fijo").
    this.userGestureAt = 0;
    const mark = (e) => { if (!e.touches || e.touches.length >= 2) this.userGestureAt = Date.now(); };
    this.mapEl.addEventListener('wheel', mark, { passive: true });
    this.mapEl.addEventListener('touchstart', mark, { passive: true });
    this.map.on('zoomstart', () => {
      document.body.classList.add('map-zooming');
      if (!this.ourZoom && this.app.isDriveView() && Date.now() - this.userGestureAt < 2500) this.userZooming = true;
    });
    this.map.on('zoomend', () => {
      document.body.classList.remove('map-zooming');
      if (this.userZooming) {
        this.userZooming = false;
        CtSettings.set('zoomLocked', true);
        CtSettings.set('lockedZoom', this.map.getZoom());
        this.app.refreshZoomUi();
      }
      this.ourZoom = false;
    });
    window.addEventListener('resize', () => setTimeout(() => this.frame(true), 250));
    this.frame(true);
  }

  headingUp() { return !!CtSettings.get('headingUp'); }
  rotating() { return this.headingUp() && this.follow && this.app.isDriveView(); }

  leftInset() {
    if (!document.body.classList.contains('layout-landscape')) return 0;
    const col = document.querySelector('.top-hud-bar');
    return col ? col.getBoundingClientRect().right + 4 : 0;
  }

  /** Sizes and places the map container around the vehicle point. */
  frame(force = false) {
    const W = this.viewport.clientWidth, H = this.viewport.clientHeight;
    if (!W || !H) return;
    const drive = this.app.isDriveView();
    const rot = this.rotating();
    const tilt = this.app.is3D ? 30 : 0;
    const inset = this.leftInset();
    const ox = inset + (W - inset) / 2;
    const low = drive && (rot || this.app.isNavigating);
    const oy = H * (low ? (W > H ? 0.66 : 0.70) : 0.5);
    const key = `${W}x${H}:${tilt}:${rot}:${Math.round(ox)}:${Math.round(oy)}`;
    if (!force && key === this.frameKey) return;
    this.frameKey = key;
    this.tiltDeg = tilt;
    let w, h, left, top;
    if (!rot && !tilt) {
      // plain map: exactly the screen, no oversizing at all
      // just big enough that the vehicle point is the centre and the screen is covered
      w = Math.ceil(2 * Math.max(ox, W - ox)); h = Math.ceil(2 * Math.max(oy, H - oy));
      left = ox - w / 2; top = oy - h / 2;
    } else {
      // radius from the vehicle point to the farthest corner (x1.25 when tilted)
      const R = Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => Math.hypot(x - ox, y - oy))) * (tilt ? 1.25 : 1);
      w = h = Math.ceil(R * 2 + 8);
      left = ox - w / 2; top = oy - h / 2;
    }
    const st = this.mapEl.style;
    st.position = 'absolute';
    st.width = `${w}px`;
    st.height = `${h}px`;
    st.left = `${left}px`;
    st.top = `${top}px`;
    st.transformOrigin = '50% 50%';
    this.viewport.style.perspective = tilt ? '1100px' : 'none';
    this.viewport.style.perspectiveOrigin = `${ox}px ${oy}px`;
    document.body.classList.toggle('map-tilted', !!tilt);
    if (!rot) this.bearing = Math.round(this.bearing / 360) * 360;   // north up
    this.applyTransform();
    const center = this.follow && this.pos ? L.latLng(this.pos[0], this.pos[1]) : this.map.getCenter();
    this.map.invalidateSize({ pan: false });
    this.map.setView(center, this.map.getZoom(), { animate: false });
  }

  applyTransform() {
    const tf = this.tiltDeg ? `rotateX(${this.tiltDeg}deg) rotateZ(${(-this.bearing).toFixed(1)}deg)` : `rotate(${(-this.bearing).toFixed(1)}deg)`;
    this.mapEl.style.transform = tf;
    this.mapEl.style.setProperty('--bearing', `${this.bearing.toFixed(1)}deg`);
    const needle = document.getElementById('compass-needle');
    if (needle) needle.style.transform = `rotate(${(-this.bearing).toFixed(1)}deg)`;
  }

  /** Called on every real GPS fix: one smooth pan + one smooth rotation. */
  onFix(pos, heading, speedKmh) {
    this.pos = pos.slice();
    this.frame();
    if (this.rotating() && heading != null && (speedKmh == null || speedKmh > 4)) {
      // continuous angle: always turn the short way (359 -> 1 is +2, not -358)
      const cur = ((this.bearing % 360) + 360) % 360;
      const diff = ((heading - cur + 540) % 360) - 180;
      if (Math.abs(diff) > 1.5) { this.bearing += diff; this.applyTransform(); }
    } else if (!this.rotating() && this.bearing % 360 !== 0) {
      this.bearing = Math.round(this.bearing / 360) * 360;
      this.applyTransform();
    }
    this.app.drawVehicle(pos);
    if (this.follow && this.app.isDriveView() && !this.map._animatingZoom) {
      this.map.panTo(pos, { animate: true, duration: 0.95, easeLinearity: 1, noMoveStart: true });
    }
    if (this.follow) this.updateZoom(speedKmh);
  }

  /** City / road / motorway zoom, calibrated by the driver in Settings. */
  speedZoom(speed) {
    const v = speed || 0;
    if (v < 40) return Number(CtSettings.get('zoomCity')) || 16.5;
    if (v < 75) return Number(CtSettings.get('zoomRoad')) || 14.75;
    return Number(CtSettings.get('zoomHighway')) || 13.75;
  }

  updateZoom(speed) {
    if (!this.app.isDriveView()) return;
    let z;
    if (CtSettings.get('zoomLocked')) {
      z = Number(CtSettings.get('lockedZoom')) || 15.5;
    } else {
      z = this.speedZoom(speed);
      const d = this.app.distToNextManeuver;
      if (CtSettings.get('zoomInForTurns') && d != null && d < CT_CONFIG.maneuverZoomInM) z = Math.min(CT_CONFIG.zoomMax, Math.max(z + 0.75, Math.min(16, z + 1.5)));
    }
    z = Math.max(CT_CONFIG.zoomMin, Math.min(CT_CONFIG.zoomMax, z));
    if (Math.abs(this.map.getZoom() - z) < 0.2) return;
    const now = Date.now();
    if (!CtSettings.get('zoomLocked') && now - this.lastZoomChange < 6000) return;
    this.lastZoomChange = now;
    this.ourZoom = true;
    this.map.setZoom(z, { animate: true });
  }

  setZoom(z) {
    this.ourZoom = true;
    this.map.setZoom(Math.max(CT_CONFIG.zoomMin, Math.min(CT_CONFIG.zoomMax, z)), { animate: true });
  }

  recenter() {
    this.follow = true;
    this.frame(true);
    if (this.pos) this.map.setView(this.pos, this.map.getZoom(), { animate: false });
  }

  release() {
    // user panned: north-up and plain while exploring, so dragging feels natural
    this.follow = false;
  }
}

window.CtCamera = CtCamera;
