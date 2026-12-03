# Changelog

There is no 1.2.x release. Version codes: 1.1.0 = 2, 1.3.1 = 4, 1.4.0 = 5, 1.5.0 = 6, 1.6.0 = 7, 1.6.1 = 8, 1.6.2 = 9, 1.6.3 = 10, 1.6.4 = 11 (3 is unused). There is no separate 1.5.x build: the fixes labelled 1.5.1 in the source are part of 1.6.0.

## 1.6.4 - stable voice search fallback (2026-12)

Release build in this repo: `versionCode 11`. Differences are against 1.6.3. This is the recommended (Latest) version.

### Changed
- **Voice search:** when the voice-input screen is closed without text, the search box opens with the keyboard (and its own microphone key) instead of a message asking to check Google's microphone permission. Real errors (no match, no connection, failure) still show their own message.

### Notes
- The owner's test APK for this version is labelled `1.6.3-debug` with versionCode 8, like all 1.6.x test builds. This repo numbers it 1.6.4 (versionCode 11).

## 1.6.3 - road name in the sign, clearer voice search (2026-12)

Release build in this repo: `versionCode 10`. Differences are against 1.6.2.

### Added
- **The road you are on is shown inside the manoeuvre sign** (top of the screen); the thin street bar at the bottom is gone.
- **Voice search feedback:** "processing", "did not catch that", "needs a connection" and "failed" messages. The Android host now reports the voice-input screen's error codes (`window.ctOnVoiceError`) and can open the app's settings page (`openAppSettings`).

### Changed
- Landscape phones: MENU in the bottom-left corner with a compact sign above it; on the right one row of four buttons and the zoom as a horizontal row (− AUTO +).
- Portrait phones: the manoeuvre sign is full width again.
- Button labels that overflowed on phones (gear, services, arrival) are smaller; very low landscape screens hide the progress bar and use one line of text.

## 1.6.2 - right-hand button rail (2026-12)

Release build in this repo: `versionCode 9`. Differences are against 1.6.1.

### Added
- **Button rail always visible on the right**, as in Google Maps or Waze: sound on/off (the icon shows 🔊 / 🔇), compass, zoom with AUTO lock, **ROUTE** (whole route on screen; the GPS button brings the map back) and **SERVICES** (truck fuel stations ahead on the route).
- Landscape phones: MENU in the bottom-left corner, buttons in two short columns on the right; tablets in landscape get the rail in the middle of the right edge.

### Changed
- Portrait data box slightly wider with smaller digits so long values do not wrap.

## 1.6.1 - Overpass mirror, DGT data optional (2026-12)

Release build in this repo: `versionCode 8`. Differences are against 1.6.0.

### Added
- **Second Overpass server:** when `overpass-api.de` is busy, down or too slow, POI, camera and speed-limit queries go to the public mirror `overpass.private.coffee` instead of waiting 5 s and retrying. The new host is in the allowlist, the CSP and `config.js`.
- **GPS fixes pushed by the Android host:** every new fix is handed to the page at once (`window.ctOnNativeFix`), so the position no longer waits up to 1 s for the next poll. Polling stays as a fallback.
- Portrait phone layout: MENU in the bottom-left corner, a smaller data box in the bottom-right corner, and a narrower, shorter manoeuvre sign so more of the map is visible.

### Changed
- **DGT data is now optional and off by default** (setting *DGT data: official cameras and traffic jams in Spain (experimental)*). The feeds often failed on the road; OpenStreetMap cameras work everywhere without them. When it is off, no DGT request is made and DGT cameras are not merged.
- *POI* list can be opened directly on a category (used by the services button in 1.6.2).

### Not included from the test build
- A hard-coded list of one company's factories and its brand names (personal use, not suitable for a public app).

## 1.6.0 - voice in five languages, smarter speed limits (2026-12)

Release build in this repo: `versionCode 7`. Differences are against 1.5.0.

### Added
- **Spoken prompts in the interface language** (es, en, fr, de, it): every phrase (distances, turns, "then", cameras, speed, rest breaks, arrival) is translated, and the Android text-to-speech voice switches language with the UI (`setTtsLanguage`).
- **Prompts duck other audio:** speech uses the navigation audio stream and lowers music or radio apps while it talks.
- **Voice search through the system voice-input screen** (`hasVoiceInput` / `startVoiceInput`). The app still has no microphone permission: the recognizer app records, and only the text comes back.
- **Current road from the route:** while navigating, the road name comes from the route step you are on (ref and name, or the exit/destination on an unnamed slip road), with no network request and no delay at junctions.

### Changed
- **Speed limit after a manoeuvre:** the limit of the new road is requested 80 m after the turn, and the old limit is marked stale meanwhile.
- **Over-speed warning** only after about 6 s above the limit (was 3 s) and never while the limit belongs to the road you just left, so slip roads and short overtakes do not trigger it.
- Spoken distances match the announcement thresholds (2 km, 1 km, 500 m, 300 m, 100 m).
- Network status chip: short service names (OSRM, ORS, POI, DGT) so it never pushes the clock off the status bar.
- Phone layout fixes: *Where am I?* name field on its own line, two-line next manoeuvre in the compact sign, street name on its own line in portrait.

### Not included from the test build
- Recorded voice clips (MP3) and the local asset host that served them: Android text-to-speech only, as before.
- Hosts prepared for a 3D map (`tiles.openfreemap.org`, `elevation-tiles-prod.s3.amazonaws.com`) that the app does not use.

## 1.5.0 - speed limits, itinerary and driving lock (2026-12)

Release build in this repo: `versionCode 6`. Differences are against 1.4.0. 

### Added
- **Road speed limits from OpenStreetMap** (`speedlimit.js`): `maxspeed` and, when mapped, the truck-specific `maxspeed:hgv`. The sign shows "?" when the limit is unknown, and a truck mark when the HGV limit is used. Queries run every 250 m or 45 s, not on every GPS fix.
- **Itinerary panel:** tap the manoeuvre sign (or *ITINERARIO* on the route panel) to see the upcoming turns.
- **My places:** save destinations on the device (from search, places, or *Where am I?*). The old fixed quick-destination chips are gone.
- **POI on the map while driving:** choose which categories stay visible; they load as you move.
- **Optional typing lock** above 10 km/h (search and settings). The setting checkbox was missing in the original 1.5 test APK and is included here.
- **Service status chip:** a short "data not available" notice when OSRM, ORS, Nominatim, Overpass or the DGT fail, with automatic retries.
- **Native DGT fetch:** the Android host downloads the DGT DATEX II files with `HttpURLConnection`, so the missing CORS headers no longer block them. Audio focus (`duckAudio`) and `isInCall` are implemented so prompts can duck other apps and stay silent during a call.

### Changed
- The default OSRM router no longer requests the `maxspeed` annotation (the public demo server rejected it). Limits come from OSM instead.
- Search and reverse geocoding are cached for the session.
- Camera, list and POI updates are throttled by time and distance.
- Recorded voice clips are still not shipped (Android text-to-speech only).

### Known limitations
- Default OSRM routes are still car routes.
- OSM speed limits are only as good as the tags; many roads have none.
- The DGT feeds could not be reached from the test machine, so the native proxy is untested against a live DGT response.
- Not tested on physical devices; the UI was tested in headless Chrome with a simulated GPS.

## 1.4.0 - Spain traffic data (2026-12)

`versionCode 5`. Differences are against 1.3.1. Kept as an older release; 1.5.0 is the planned Latest.

### Added
- **DGT cameras (Spain):** the official DGT camera list is merged with the OpenStreetMap cameras (a DGT camera within 80 m replaces the OSM one and keeps its limit).
- **Section control:** a *TRAMO VIGILADO* card with your live average speed between the start and the end camera, and the section limit.
- **Traffic ahead (Spain):** jams, closures, accidents and roadworks on your route from the DGT incident feed, with distance, queue length, estimated minutes and cause, also spoken. New setting *Avisos de atascos e incidencias (DGT, España)*.
- Interface strings for the new features in all five languages.
- JavaScript hooks for audio ducking, TTS language and native voice input. The Java bridge does not implement them yet, so they do nothing.

### Changed
- `infocar.dgt.es` is now allowed consistently in `WebPolicy.ALLOWED_HOSTS`, the Content-Security-Policy and `config.js` (`dgtBaseUrl`). In the original 1.4.0 test build it was only in the CSP, so the WebView would have blocked it.
- Version name is now set in `build.gradle.kts` (1.4.0, version code 5), so the User-Agent and `BuildConfig` report the real version. The original test APK reported 1.1.0 there.

### Removed
- Unused CSP hosts `tiles.openfreemap.org` and `elevation-tiles-prod.s3.amazonaws.com`, and the unused `blob:` image and worker sources.
- The company-specific places category and the retailer / drinks brand lists. The *brands* category became neutral *distribution centres* (generic name patterns only).
- Recorded voice clips (male / female / robot). Voice is the Android text-to-speech engine until the licence of the clips is confirmed. Existing settings that selected a recorded voice fall back to the system voice.

### Known limitations
- Default OSRM routes are car routes.
- No road speed limits with the default router: the public OSRM demo answers HTTP 400 to the `maxspeed` annotation.
- DGT feeds could not be reached from the test machine and their CORS behaviour from the WebView is unverified.
- Not tested on physical devices; UI tested in headless Chrome with a simulated GPS.

## 1.3.1 - big drive UI, places and lane guidance (test build, 2026-12)

Debug / test build (`versionCode 4` in this numbering; the original test APK reports `versionCode 2`). Differences are against 1.1.0.

### Added
- **New drive UI:** menu with large tiles (search, places, recents, route, where am I, sound, settings), clean map above 8 km/h, speed bubble, bottom card with speed / distance / arrival, route panel with whole-route view, alternatives and intermediate stops.
- **Driving camera:** automatic zoom by speed (city / road / motorway) with manual lock, zoom in before turns, heading-up or north-up, optional 3D, GPS accuracy circle.
- **Lane and signpost panel** with exit and roundabout signs, lane arrows and destinations.
- **Places for truck drivers** from OpenStreetMap (about 25 categories) and *next services* along the route.
- **Recent destinations** and a *where am I?* panel with help nearby.
- **Five interface languages:** Spanish, English, French, German and Italian.
- **Voice options:** recorded voice clips, robot voice, system voice, volume and optional street names.
- **Speeding warning** from your truck maximum speed and the road limit when one is known.
- **GPS watchdog:** warns when no fix arrives for about 12 seconds; GPS help card.
- OSRM annotations for speed limits and better manoeuvre texts (destinations, exit numbers).

### Changed
- Overpass requests go through one queue with back-off on HTTP 429/502/504.
- Search and street names use the interface language.
- Driving-time reminder now plays 30 minutes before 4h30 (it was 15).

### Known limitations
- Default OSRM routes are car routes; no road speed limits with the demo router.
- Debug build; not tested on physical devices.

## 1.1.0 - clean rebuild (2026-12)

First public version, rebuilt from the earlier 1.0 prototype APK into a clean Gradle project.

### Changed
- New package name `io.github.gh05tdr1v3r.cybertruckgps` and a new adaptive launcher icon (neon pin + truck).
- Android host rewritten: single `MainActivity` with a hardened WebView and a small, audited `AndroidGps` bridge (GPS, Spanish TTS, battery, keep-screen-on).
- Map tiles switched from unofficial Google tile URLs to OpenStreetMap standard tiles with visible attribution.
- Leaflet and fonts are bundled locally (no CDN requests).
- Routing is honest: OSRM car profile by default with a visible warning, or OpenRouteService `driving-hgv` with the user's own key.
- Speed cameras now come from OpenStreetMap (`highway=speed_camera`) via Overpass.
- Driving-time assistant starts stopped and only counts real movement; clearly labelled as non-legal.

### Removed
- Leftovers of a third-party WebView template (including a redirect to an unrelated website).
- Invented radar list, invented low-bridge / weight-limit points, fake "safe truck detour", fixed demo route and fixed start location.
- Fake status values (battery, "signal strong", speed limit) and randomly generated community incidents.
- IP-geolocation call that failed with CORS.
- Permissions that were not used: background location, foreground service, wake lock, network state, notifications.
- Character voice pack and third-party brand names used for marketing.
