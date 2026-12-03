# Architecture

CyberTruck GPS is a **hybrid app**: a minimal, hardened Android host renders a local HTML/JavaScript navigation UI.

## Contents

- [Overview](#overview)
- [Android layer](#android-layer)
- [Web layer](#web-layer)
- [Data flow](#data-flow)
- [Navigation algorithm](#navigation-algorithm)
- [Security model](#security-model)
- [External services](#external-services)
- [Adding a host or provider](#adding-a-host-or-provider)
- [Build](#build)

## Overview

```mermaid
flowchart TB
  subgraph Device
    subgraph Android["Android host (Java, no third-party libraries)"]
      MA[MainActivity<br/>WebView + clients]
      GB[GpsBridge<br/>window.AndroidGps (GPS, TTS, battery, keep-awake, audio focus, in-call)]
      WP[WebPolicy<br/>allowlist]
      LM[(LocationManager)]
      TTS[(TextToSpeech)]
      MA --- WP
      MA --- GB
      GB --- LM
      GB --- TTS
    end
    subgraph Web["Local web UI (file:///android_asset)"]
      HTML[offline.html + CSP]
      CFG[config.js<br/>settings + utils]
      NAT[native.js<br/>bridge / Web API fallback]
      APP[app.js<br/>controller]
      RT[routing.js]
      CAM[cameras.js]
      GEO[geocode.js]
      AUD[audio.js]
      DT[driving-timer.js]
      LF[Leaflet 1.9.4]
    end
  end
  MA --> HTML
  NAT -. JS bridge .-> GB
  APP --> RT & CAM & GEO & AUD & DT & LF
  LF --> OSM[(OSM tiles)]
  RT --> OSRM[(OSRM car)]
  RT --> ORS[(ORS driving-hgv)]
  GEO --> NOM[(Nominatim)]
  CAM --> OVP[(Overpass)]
```

## Android layer

| Class | Responsibility |
|---|---|
| `MainActivity` | Creates the WebView, applies all `WebSettings` hardening, requests location permission, applies system-bar insets, starts and stops GPS on `onStart`/`onStop`, and recovers if the renderer crashes |
| `MainActivity.LocalOnlyClient` | `shouldOverrideUrlLoading` keeps navigation on `file:///android_asset/` and opens other links in the browser. `shouldInterceptRequest` returns a 403 for any host that is not allowlisted. It also tracks the current URL for the bridge. |
| `MainActivity.LocalChromeClient` | Grants geolocation only to the local origin, denies camera, microphone and MIDI requests, and forwards console logs in debug builds only |
| `GpsBridge` | `window.AndroidGps (GPS, TTS, battery, keep-awake, audio focus, in-call)`: GPS and network fixes (GPS preferred for 5 s), TTS in the UI language on the navigation audio stream (other apps are ducked while it speaks), robot-voice option, system voice input for search, battery level, keep-screen-on. Every method checks that the local page is showing. |
| `WebPolicy` | Start URL, allowlisted HTTPS hosts and URL classification helpers |

Manifest highlights:
- Permissions: `INTERNET`, `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` only.
- `allowBackup="false"`, plus data-extraction rules that exclude everything.
- `networkSecurityConfig` that allows HTTPS only and trusts system CAs only.
- `<queries>` for the TTS service, the system voice-input screen (`RECOGNIZE_SPEECH`) and HTTPS browser intents (Android 11+ package visibility).

### Bridge API (`window.AndroidGps (GPS, TTS, battery, keep-awake, audio focus, in-call)`)

| Method | Returns / effect |
|---|---|
| `isAvailable()` | `true` when called from the local page |
| `hasPermission()` | Location permission granted |
| `requestGps()` | Asks for permission if needed, then starts updates |
| `hasLocation()` | A fix is available |
| `getGpsJson()` | `{hasLocation, permission, lat, lng, accuracy, speed (m/s or -1), bearing (deg or -1), time, provider}` |
| `getBatteryJson()` | `{level, charging}` from `ACTION_BATTERY_CHANGED` |
| `speak(text)` / `stopSpeech()` | TTS (max. 400 characters), ducks other audio while speaking |
| `setTtsLanguage(tag)` | TTS language (BCP 47 tag such as `es-ES`, `en-GB`), follows the UI language |
| `duckAudio(bool)` / `isInCall()` | Transient audio focus with ducking / phone call in progress |
| `hasVoiceInput()` / `startVoiceInput(tag, prompt)` | Opens the system voice-input screen; the text comes back in `window.ctOnVoiceResult(text)`, errors in `window.ctOnVoiceError(code)` (`no_match`, `network`, `failed`). The app has no microphone permission. |
| `openAppSettings()` | Opens the app's page in the system settings |
| `setRobotVoice(bool)` | Pitch 0.7 and rate 1.05, or normal |
| `setKeepScreenOn(bool)` | Toggles `FLAG_KEEP_SCREEN_ON` |

## Web layer

| File | Responsibility |
|---|---|
| `offline.html` | Markup, Content-Security-Policy and script order |
| `js/config.js` | `CT_CONFIG` (endpoints and thresholds), `CtSettings` (localStorage), `CtUtil` (geo maths, DOM helpers, `fetchJson` with timeout) |
| `js/native.js` | `CtNative`: polls the bridge once per second, or falls back to `navigator.geolocation`, `speechSynthesis` and `navigator.getBattery` |
| `js/audio.js` | `ctAudio`: Web Audio tones (chime, camera beep, alarm) and speech (Android TTS) with mute/robot state. Optional recorded voice packs are supported by the code but not shipped. |
| `js/i18n.js` | `CtI18n`: interface strings in es, en, fr, de, it |
| `js/driving-timer.js` | `ctDrivingTimer`: continuous-driving counter from real speed |
| `js/routing.js` | `ctRouter`: OSRM car or ORS HGV, normalised to one route format; builds Spanish OSRM instructions |
| `js/cameras.js` | `ctCameras`: Overpass `highway=speed_camera` query, merge with DGT cameras, refresh policy, "camera ahead" detection |
| `js/dgt.js` | `ctDgt`: DGT DATEX II cameras (incl. section control) and incidents, jams ahead on the route |
| `js/speedlimit.js` | `ctSpeedLimit`: OSM `maxspeed` / `maxspeed:hgv` for the road you are on, throttled |
| `js/signs.js` | Lane and signpost panel built from OSRM step data |
| `js/camera.js` | Driving camera: follow, heading-up, zoom by speed |
| `js/pois.js` | `ctPois`: truck-driver places from OpenStreetMap through Overpass, "next services" |
| `js/geocode.js` | `ctGeocoder`: Nominatim search (≥ 1.1 s between calls) and throttled reverse geocoding |
| `js/app.js` | `CtApp`: map, GPS handling, navigation state machine, UI bindings |
| `css/cyberpunk.css`, `css/app.css` | Neon theme and additions |

All dynamic text from network responses is inserted with `textContent`, never `innerHTML`.

## Data flow

```mermaid
sequenceDiagram
  participant GPS as GpsBridge (Android)
  participant N as native.js
  participant A as app.js
  participant R as routing.js
  participant S as OSRM / ORS
  GPS-->>N: ctOnNativeFix(json) on every new fix
  N->>GPS: getGpsJson() every 1 s (fallback)
  GPS-->>N: fix
  N->>A: onFix(lat, lng, speed, bearing, accuracy)
  A->>A: update marker, status, speed, timer
  A->>R: route(position, destination) on user request
  R->>S: HTTPS request
  S-->>R: geometry + steps
  R-->>A: normalised route
  A->>A: progress, next maneuver, ETA, voice prompts, off-route check
```

## Navigation algorithm

1. **Prepare the route:** compute cumulative distances along the polyline and map every maneuver to its nearest polyline index.
2. **On each fix:** find the nearest route segment (equirectangular distance to segment).
3. **Off-route:** if that distance is greater than 80 m plus GPS accuracy for three fixes in a row, reroute (at most once every 20 s).
4. **Progress:**
   - remaining distance = route length − cumulative distance at the segment end + distance to the segment end;
   - remaining time = route duration × remaining / total.
5. **Next maneuver:** the first step whose polyline index is after the current segment. Distance to it is measured along the route.
6. **Prompts:** spoken once per step at the 1000 m, 300 m and 60 m thresholds.
7. **Arrival:** when the remaining distance is under 30 m.

For OSRM, duration = max(OSRM car duration, distance ÷ average truck speed setting).

## Security model

| Threat | Mitigation |
|---|---|
| Remote page gets bridge access (location, TTS) | The WebView never navigates away from `file:///android_asset/`. Bridge methods check the current URL. The CSP sets `frame-src 'none'`. |
| Loading unexpected remote content | `shouldInterceptRequest` blocks every host outside `WebPolicy.ALLOWED_HOSTS`. Requests to the DGT DATEX II paths are fetched by `NativeHttp` (no CORS). The CSP limits `connect-src` and `img-src` to the same hosts. |
| Local file exfiltration | `setAllowFileAccess(false)`, `setAllowContentAccess(false)`, and file-URL and universal access disabled |
| Geolocation abuse | Granted only to the local origin, and only with the Android permission |
| Cleartext / MITM | HTTPS only, system CAs only, `MIXED_CONTENT_NEVER_ALLOW` |
| XSS from API responses | Responses are rendered with `textContent` and `script-src file:` only (no inline scripts) |
| Secret leakage | No keys in the repo. The optional ORS key is user-entered and stored locally. Backups are disabled. Release signing uses a git-ignored `keystore.properties`. |
| Debug leftovers | WebView remote debugging and console forwarding are enabled only in debug builds |

## External services

| Host | Used by | Policy notes |
|---|---|---|
| `tile.openstreetmap.org` | Leaflet tiles | Custom User-Agent identifies the app; attribution always visible |
| `router.project-osrm.org` | `routing.js` (default) | Demo server, light use only |
| `api.openrouteservice.org` | `routing.js` (optional) | User's own key, sent in the `Authorization` header |
| `nominatim.openstreetmap.org` | `geocode.js` | ≤ 1 request/s, no autocomplete, reverse lookups throttled to 30 s / 200 m |
| `overpass-api.de` | `cameras.js`, `pois.js` | Cameras: 15 km radius, refreshed every ~7 km and at most every 90 s. All queries go through one queue and back off on HTTP 429/502/504. |
| `overpass.private.coffee` | `config.js` (`CtOverpass`) | Public Overpass mirror, used only when `overpass-api.de` fails or is busy |
| `infocar.dgt.es` | `dgt.js` via `NativeHttp` | Off by default (setting *DGT data*). DATEX II XML feeds (Spain): cameras (cached on the device) and incidents (at most every 5 min). Fetched by the Android host. Whole-country files, no position sent. |

## Adding a host or provider

A new host must be added in **three** places, or it will be blocked:

1. `app/src/main/assets/js/config.js` (the URL)
2. The `Content-Security-Policy` in `app/src/main/assets/offline.html`
3. `WebPolicy.ALLOWED_HOSTS` in `app/src/main/java/.../WebPolicy.java`

## Build

- Gradle 8.9 (wrapper), Android Gradle Plugin 8.7.3, Java 17 bytecode, `compileSdk`/`targetSdk` 35, `minSdk` 24.
- No third-party Android dependencies.
- The release build uses R8 (minify and shrink resources). The bridge methods are kept by `proguard-rules.pro`.
- The debug build has the application ID suffix `.debug`.
