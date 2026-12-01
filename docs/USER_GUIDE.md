# CyberTruck GPS — User Guide

This guide covers installing, configuring and using CyberTruck GPS on an Android phone or tablet. The app's interface is in Spanish, so each control below gives the Spanish label first, then an English explanation.

> **Read first:** with the default router (OSRM), routes are calculated for a **car**. They do not avoid low bridges, weight limits or HGV bans. Always follow road signs.

## Contents

1. [Installation](#1-installation)
2. [First launch and permissions](#2-first-launch-and-permissions)
3. [The screen at a glance](#3-the-screen-at-a-glance)
4. [Planning a route](#4-planning-a-route)
5. [Navigating](#5-navigating)
6. [Settings panel](#6-settings-panel)
7. [Truck routing with OpenRouteService](#7-truck-routing-with-openrouteservice)
8. [Speed-camera alerts](#8-speed-camera-alerts)
9. [Driving-time assistant](#9-driving-time-assistant)
10. [Voice and sound](#10-voice-and-sound)
11. [Map styles, 3D and HUD mode](#11-map-styles-3d-and-hud-mode)
12. [Data usage and battery](#12-data-usage-and-battery)
13. [Privacy](#13-privacy)
14. [Troubleshooting](#14-troubleshooting)
15. [Uninstalling](#15-uninstalling)

---

## 1. Installation

- **From a release:** download the APK from the GitHub *Releases* page, allow installs from that source, and open the file.
- **From source:** see [Build from source](../README.md#build-from-source) in the README.

Requirements: Android 7.0 or newer, an up-to-date *Android System WebView*, GPS and mobile data.

## 2. First launch and permissions

1. Open **CyberTruck GPS**.
2. Android asks for **location**. Choose *While using the app*, and keep *Precise* enabled.
3. Wait for the status bar (top left) to change from `GPS: ESPERANDO SEÑAL…` to `GPS ACTIVO · PRECISIÓN ±X m`.

The app asks for three permissions only: internet and precise/approximate location. It never tracks you in the background; GPS turns off when you leave the app.

## 3. The screen at a glance

| Area | What it shows |
|---|---|
| **Status bar** | GPS status and accuracy, map style, clock and real battery level |
| **Banner** (top) | Destination, the next instruction, the routing engine badge and the distance to the next maneuver |
| **Left buttons** | MENÚ, BÚSQUEDA, MAPA 3D, RADARES, AJUSTES |
| **Right buttons** | Map style (NEÓN/OSM), GPS re-centre, VOZ/ROBOT, SONIDO/MUDO, HUD |
| **Radar widget** (top right) | Decorative sweep; tap it to open the panel |
| **Cockpit** (bottom) | Start/stop button and four cards: speed (with GPS accuracy), distance to destination (with ETA), remaining time (with continuous driving time) and current street |
| **Attribution line** | © OpenStreetMap contributors · Leaflet · routing engine (tap a link to open it in the browser) |

Values the app does not know yet show `--`. They are never invented.

## 4. Planning a route

1. Tap **BÚSQUEDA**.
2. Type a destination (a city, industrial estate, street or full address) and tap **BUSCAR**.
   - Search uses OpenStreetMap's Nominatim. Results near your position are preferred.
   - Nominatim does not allow autocomplete, so press the button to search.
3. Tap a result. You can also tap one of the **quick destinations**, which are examples of large logistics hubs.
4. The route appears on the map:
   - **Cyan line:** an OSRM car route, with the yellow warning *"Ruta de COCHE (OSRM)…"*.
   - **Green line:** an OpenRouteService truck route.
5. The cockpit shows the total distance, the remaining time and the ETA.

If you choose a destination before the GPS has a fix, the app waits and calculates the route as soon as the position arrives.

## 5. Navigating

- Tap **INICIAR RUTA** to start. The button changes to **FINALIZAR RUTA**.
- The map follows the vehicle at driving zoom. If you drag the map, a **RE-CENTRAR** button appears.
- The banner shows the next maneuver and the distance to it.
- Voice prompts play at about **1 km**, **300 m** and at the maneuver.
- **Off-route:** if you are more than about 80 m (plus GPS accuracy) away from the route for three fixes in a row, the app recalculates. It does this at most once every 20 seconds.
- **Arrival:** within 30 m of the destination the app says *"Has llegado a tu destino"* and stops navigation.
- The screen stays on while navigating, and returns to normal when you stop.

## 6. Settings panel

Open it with **MENÚ**, **AJUSTES** or the radar widget.

| Setting | Description |
|---|---|
| **Motor de rutas** (routing engine) | *OSRM · perfil COCHE* (default, no key) or *OpenRouteService · CAMIÓN* (needs a key) |
| **Clave API de OpenRouteService** (OpenRouteService API key) | Shown only when ORS is selected. Saved on this device only. |
| **Velocidad media del camión** (average truck speed) | Used to give a realistic ETA on OSRM routes. 30–100 km/h; default 75. |
| **Avisos de radares de OpenStreetMap** (speed-camera alerts) | Turns speed-camera alerts on or off |
| **Vehículo** (vehicle) | Height, weight, length, width and ADR. Used **only** by OpenRouteService. |
| **Asistente de tiempo de conducción** (driving-time assistant) | Continuous driving counter and a reset button |
| **Radares cercanos** (nearby speed cameras) | Up to 10 nearest OSM speed cameras with their distance |

Settings are saved automatically in the app's local storage.

## 7. Truck routing with OpenRouteService

1. Create a free account at <https://openrouteservice.org/dev/#/signup>.
2. Create a token (API key) in the dashboard.
3. In the app, open **AJUSTES** and set **Motor de rutas** to *OpenRouteService · CAMIÓN*.
4. Paste the key and tap **GUARDAR**. The field then shows `••••••••`.
5. Fill in the **Vehículo** section with your real dimensions.
6. Plan a route. The badge reads **ORS · CAMIÓN** and the line is green.

To remove the key, clear the field and tap **GUARDAR**.

Notes:
- The free ORS plan has daily request limits.
- ORS can only avoid restrictions that are tagged in OpenStreetMap. Missing tags mean missing restrictions.

## 8. Speed-camera alerts

- Data source: OpenStreetMap nodes tagged `highway=speed_camera`, read through the public Overpass API.
- The app loads cameras within **15 km** and refreshes them after you move about **7 km**.
- An alert card, three beeps and a voice message appear when a camera is less than **700 m ahead** in your direction of travel.
- Tap the card to silence it for that camera.
- The number in the red circle is the camera's `maxspeed` tag, or `?` if the tag is missing.
- Use the **RADARES** button to turn alerts on or off.

> Check local law. Speed-camera warnings are banned or restricted in some countries.

## 9. Driving-time assistant

- It counts **continuous driving** while the GPS speed is above 5 km/h, and switches to *PARADO / PAUSA* at or below 3 km/h.
- A **45-minute** stop resets the continuous counter.
- Voice reminders play 15 minutes before **4h30** and again when 4h30 is exceeded.
- It is a memory aid only. It is **not** a tachograph, has no legal value, and resets when the app is closed.

## 10. Voice and sound

- **VOZ / ROBOT:** switches between a normal Spanish voice and a lower-pitched "robot" voice.
- **SONIDO / MUDO:** mutes or unmutes all voice prompts and tones.
- If you hear nothing, install a Spanish voice under Android *Settings → System → Languages → Text-to-speech*.

## 11. Map styles, 3D and HUD mode

- **NEÓN / OSM:** switches between the neon look and the standard map. Both show the same OpenStreetMap tiles; the neon look is a colour filter applied on the phone.
- **MAPA 3D / 2D:** switches the perspective tilt on or off.
- **HUD:** mirrors the screen horizontally with high contrast, so you can place the phone under the windscreen at night. Use it only if it is safe and legal where you drive.

## 12. Data usage and battery

- The app downloads map tiles, route requests, occasional street-name lookups (at most every 30 s) and speed-camera queries (every few km).
- GPS and a screen that stays on use battery, so keep the phone charging on long trips.

## 13. Privacy

- There are no accounts, analytics or ads.
- Your coordinates are sent only to the services needed for the feature you use: OSRM or ORS (routes), Nominatim (search and street name) and Overpass (speed cameras). Map tiles reveal the area you are viewing to the OSM tile server.
- Android backups are disabled for the app, and settings never leave the device.

## 14. Troubleshooting

| Symptom | Fix |
|---|---|
| Stuck on `ESPERANDO SEÑAL…` | Go outdoors, enable Location and precise permission, and wait 30–60 s |
| `PERMISO DENEGADO` | Android Settings → Apps → CyberTruck GPS → Permissions → Location |
| Black or grey map | Check mobile data; the tile server may be rate-limiting |
| Route error | Retry; if you use ORS, check the key and quota, or switch to OSRM |
| No camera list | The Overpass server is busy; it retries later |
| No voice | Install a Spanish TTS voice; make sure the app is not muted |
| Wrong street name | Street names refresh at most every 30 s or 200 m (Nominatim policy) |

## 15. Uninstalling

Long-press the app icon, choose *Uninstall*, and confirm. This removes all settings, including any saved OpenRouteService key.
