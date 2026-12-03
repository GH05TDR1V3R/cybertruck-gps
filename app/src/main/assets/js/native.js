/**
 * CyberTruck GPS - thin wrapper around the Android bridge (window.AndroidGps)
 * with standard Web API fallbacks so the UI also runs in a desktop browser.
 */
'use strict';

window.CtNative = (function () {
  const bridge = window.AndroidGps || null;

  function call(name, ...args) {
    try {
      if (bridge && typeof bridge[name] === 'function') return bridge[name](...args);
    } catch (e) {
      console.warn(`[native] ${name} failed`, e);
    }
    return undefined;
  }

  const isAndroid = !!(bridge && call('isAvailable'));

  /**
   * Starts position updates. onFix receives
   * { lat, lng, accuracy, speedKmh (number|null), bearing (number|null), time }.
   * onStatus receives 'waiting' | 'denied' | 'unavailable' | 'ok'.
   */
  function watchPosition(onFix, onStatus) {
    if (isAndroid) {
      call('requestGps');
      let lastTime = 0;
      const handle = (raw) => {
        if (!raw) return;
        let g;
        try { g = JSON.parse(raw); } catch (e) { return; }
        if (!g.hasLocation) {
          onStatus(g.permission === false ? 'denied' : 'waiting');
          return;
        }
        if (g.time === lastTime) return;
        lastTime = g.time;
        onStatus('ok');
        onFix({
          lat: g.lat,
          lng: g.lng,
          accuracy: g.accuracy >= 0 ? g.accuracy : null,
          speedKmh: g.speed >= 0 ? g.speed * 3.6 : null,
          bearing: g.bearing >= 0 ? g.bearing : null,
          time: g.time,
        });
      };
      // The Android host pushes every fix as soon as it arrives (no up-to-1 s polling delay);
      // polling stays as a fallback. lastTime avoids handling the same fix twice.
      window.ctOnNativeFix = handle;
      setInterval(() => handle(call('getGpsJson')), 1000);
      return;
    }

    if (!('geolocation' in navigator)) {
      onStatus('unavailable');
      return;
    }
    onStatus('waiting');
    navigator.geolocation.watchPosition(
      (pos) => {
        onStatus('ok');
        const c = pos.coords;
        onFix({
          lat: c.latitude,
          lng: c.longitude,
          accuracy: c.accuracy,
          speedKmh: (c.speed != null && !isNaN(c.speed)) ? c.speed * 3.6 : null,
          bearing: (c.heading != null && !isNaN(c.heading)) ? c.heading : null,
          time: pos.timestamp,
        });
      },
      (err) => onStatus(err && err.code === 1 ? 'denied' : 'waiting'),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }
    );
  }

  function requestGps() { call('requestGps'); }

  /** Resolves to { level: 0-100, charging: bool } or null when unknown. */
  async function battery() {
    if (isAndroid) {
      try {
        const b = JSON.parse(call('getBatteryJson') || '{}');
        return typeof b.level === 'number' ? b : null;
      } catch (e) { return null; }
    }
    if (navigator.getBattery) {
      try {
        const b = await navigator.getBattery();
        return { level: Math.round(b.level * 100), charging: b.charging };
      } catch (e) { return null; }
    }
    return null;
  }

  /** Returns true if the native TTS accepted the text. */
  function speak(text) { return isAndroid && call('speak', text) === true; }
  function stopSpeech() { call('stopSpeech'); }
  function setRobotVoice(on) { call('setRobotVoice', !!on); }
  function setKeepScreenOn(on) { call('setKeepScreenOn', !!on); }
  function openAppSettings() { call('openAppSettings'); }
  /* v2.0 native additions; older APKs simply do not have them */
  function has(name) { return !!(bridge && typeof bridge[name] === 'function'); }
  /** true = may play (focus granted or no native focus support). */
  function duck(on) { if (!has('duckAudio')) return true; return call('duckAudio', !!on) !== false; }
  function isInCall() { return has('isInCall') && call('isInCall') === true; }
  function setTtsLanguage(tag) { if (has('setTtsLanguage')) call('setTtsLanguage', String(tag)); }
  function hasVoiceInput() { return has('hasVoiceInput') && call('hasVoiceInput') === true; }
  function startVoiceInput(tag, prompt) { if (has('startVoiceInput')) call('startVoiceInput', String(tag), String(prompt || '')); }

  return { isAndroid, watchPosition, requestGps, battery, speak, stopSpeech, setRobotVoice, setKeepScreenOn, duck, isInCall, setTtsLanguage, hasVoiceInput, startVoiceInput, openAppSettings };
})();

// Called by MainActivity after the runtime permission dialog.
window.ctOnNativePermission = function (granted) {
  if (window.ctApp) window.ctApp.onPermissionResult(!!granted);
};
