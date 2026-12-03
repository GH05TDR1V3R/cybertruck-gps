# CyberTruck GPS — User Guide

This guide covers installing, configuring and using CyberTruck GPS on an Android phone or tablet. The interface is mostly Spanish by default (you can switch it to English, French, German or Italian in the settings), so each control below gives the Spanish label first, then an English explanation.

> **Read first:** with the default router (OSRM), routes are calculated for a **car**. They do not avoid low bridges, weight limits or HGV bans. Always follow road signs.

## Contents

1. [Installation](#1-installation)
2. [First launch and permissions](#2-first-launch-and-permissions)
3. [The screen at a glance](#3-the-screen-at-a-glance)
4. [Planning a route](#4-planning-a-route)
5. [Navigating](#5-navigating)
6. [Settings panel](#6-settings-panel)
7. [Truck routing with OpenRouteService](#7-truck-routing-with-openrouteservice)
8. [Speed cameras, section control and traffic](#8-speed-cameras-section-control-and-traffic)
9. [Driving-time assistant](#9-driving-time-assistant)
10. [Voice and sound](#10-voice-and-sound)
11. [Map, zoom, 3D and HUD mode](#11-map-zoom-3d-and-hud-mode)
12. [Data usage and battery](#12-data-usage-and-battery)
13. [Privacy](#13-privacy)
14. [Troubleshooting](#14-troubleshooting)
15. [Uninstalling](#15-uninstalling)

---

## 1. Installation

- **From a release:** download the APK from the GitHub [*Releases* page (Latest)](https://github.com/GH05TDR1V3R/cybertruck-gps/releases/latest), allow installs from that source, and open the file. The release notes say how the APK is signed and give its SHA-256.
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
| **Status bar** (top) | GPS status and accuracy, clock and real battery level |
| **Banner** | The next manoeuvre with a large arrow and the distance to it, and at the bottom of the sign the road you are on. Before an exit or roundabout it becomes a big sign with lane arrows and destinations. Tap it to open the itinerary. |
| **Traffic card** (Spain) | A jam, closure, accident or roadworks ahead, with distance, queue length, estimated minutes and cause |
| **Section card** (Spain) | Live average speed inside a monitored section, with its limit |
| **Speed bubble** (bottom left) | Your current speed, with the road speed limit from OpenStreetMap (or "?" if unknown). A small truck mark means the limit is the HGV one. |
| **MENÚ** button | Opens the menu |
| **Right button rail** (always visible) | SONIDO (🔊/🔇), MARCHA/NORTE (map orientation), zoom + / − with AUTO lock, **RUTA** (whole route on screen) and **SERVICIOS** (truck fuel ahead on the route). In landscape the buttons sit in a row at the top right. |
| **Bottom card** | Speed, remaining distance and arrival time |
| **Attribution line** | © OpenStreetMap contributors · Leaflet · routing engine |

Above 8 km/h the interface goes **clean**: only the essentials stay on screen. Tap the map to show the buttons for a few seconds. Values the app does not know yet show `--`. They are never invented.

## 4. Planning a route

1. Tap **MENÚ**, then **BUSCAR DIRECCIÓN**.
2. Type a destination (a city, industrial estate, street or full address) and tap **BUSCAR**. You can also tap 🎤 to say it: the phone's voice-input screen (usually Google) opens and the text comes back to the search box. If no voice-input app is installed, or you close it, the keyboard opens and you can use its microphone key.
   - Search uses OpenStreetMap's Nominatim. Results near your position are preferred.
   - Nominatim does not allow autocomplete, so press the button to search.
3. Tap a result. You can also tap a **recent** destination or one of **Mis sitios**. **LUGARES** finds truck fuel, service areas, parking, showers, repair shops, weighbridges, ports and other places, and you can route to any of them.
4. The **route panel** opens with the distance, time and arrival, and:
   - **Orange warning** *"Ruta de COCHE (OSRM)…"*: the route is for a car.
   - **ORS · TRUCK badge**: an OpenRouteService truck route.
   - **INICIAR RUTA** starts guidance, **VER RUTA ENTERA** zooms out, **ITINERARIO** lists the upcoming turns, **ALTERNATIVAS** shows up to three other OSRM routes, **AÑADIR PARADA** adds an intermediate stop and **BORRAR RUTA** deletes the route.
   - Star a result, a place, or your current position (*GUARDAR AQUÍ*) to keep it in **Mis sitios**, stored only on this phone.

If you choose a destination before the GPS has a fix, the app waits and calculates the route as soon as the position arrives.

## 5. Navigating

- Tap **INICIAR RUTA** to start. The screen stays on while navigating.
- The map follows the vehicle with automatic zoom by speed: close in the city, wider on roads, widest on motorways. It zooms in a little before each turn. Use **+ / −** to zoom and **AUTO** to lock or unlock the zoom. If you drag the map, the **RE-CENTRAR** button appears.
- The banner shows the next manoeuvre and the distance to it. From about 4 km before an exit (configurable) a large sign with lane arrows and destinations appears, with the following manoeuvre on the right.
- **SERVICIOS** on the right rail lists truck fuel stations ahead on the route; **RUTA** shows the whole route (tap the GPS button to return).
- Voice prompts play at about **2 km**, **1 km**, **500 m**, **300 m**, **100 m** (depending on the road) and at the manoeuvre, in the interface language.
- **Speed limit:** after a turn the app waits until you are about 80 m into the new road before asking for its limit, and warns about speeding only after about 6 seconds above it.
- **Off-route:** if you are more than about 80 m (plus GPS accuracy) away from the route for three fixes in a row, the app recalculates. It does this at most once every 20 seconds.
- **GPS lost:** if no fix arrives for about 12 seconds, the status bar warns you and a voice says the signal is lost.
- **Arrival:** within 30 m of the destination the app says *"Has llegado a tu destino"* and stops navigation.

## 6. Settings panel

Open **MENÚ → AJUSTES Y VISTA**.

| Setting | Description |
|---|---|
| **Vista** (view) | Map style (neon / standard), 2D / 3D, windscreen HUD |
| **Zoom del mapa** | Zoom for city, road and motorway speeds, zoom in before turns, distance to show the next exit, factory values |
| **Idioma** (language) | Spanish, English, French, German or Italian |
| **Voz de navegación** | System voice or robot voice, test button, say street names |
| **Mapa y conducción** | Heading-up map, DGT data (official cameras and traffic in Spain, experimental, off by default), speeding warning, truck maximum speed, lock typing and settings above 10 km/h |
| **POI en el mapa** | Categories drawn on the map while you drive |
| **Motor de rutas** (routing engine) | *OSRM · CAR profile* (default, no key) or *OpenRouteService · TRUCK* (needs a key) |
| **Clave API de OpenRouteService** | Shown only when ORS is selected. Saved on this device only. |
| **Velocidad media del camión** (average truck speed) | Used to give a realistic ETA on OSRM routes. Default 75 km/h. |
| **Avisos de radares** (speed-camera alerts) | Turns camera alerts on or off |
| **Vehículo** (vehicle) | Height, weight, length, width and ADR. Used **only** by OpenRouteService. |
| **Asistente de tiempo de conducción** | Continuous driving counter and a reset button |
| **Radares cercanos** | The nearest known cameras with their distance |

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

## 8. Speed cameras, section control and traffic

**Cameras**
- Road speed limits come from OpenStreetMap (`maxspeed` / `maxspeed:hgv`), refreshed every few hundred metres.
- Data sources for cameras: OpenStreetMap nodes tagged `highway=speed_camera`, plus the official DGT camera list when you are in Spain and *DGT data* is on (downloaded by the Android host). A DGT camera within 80 m of an OSM one replaces it and keeps the OSM limit.
- The app loads cameras within **15 km** and refreshes them after you move about **7 km**. The DGT list is cached on the device.
- An alert card, three beeps and a voice message appear when a camera is less than **700 m ahead** in your direction of travel. Tap **SILENCIAR** to silence it for that camera.
- The number in the red circle is the camera's limit, or `?` if it is unknown.
- Turn alerts on or off in the settings.

**Section control (Spain)**
- When you pass the start of a monitored section, the **TRAMO VIGILADO** card shows your **average speed** and the limit until the section ends. It turns red when your average is above the limit.
- The average is computed from GPS distance and time, so it is an estimate.

**Traffic ahead (Spain)**
- While navigating, the app reads the DGT incident feed (refreshed every 5 minutes at most) and shows jams, closures, accidents and roadworks that lie ahead on your route within 40 km.
- The card shows the distance, queue length, estimated minutes and cause. A voice warning plays when the event is within 15 km, and again within 3 km.
- It needs *Datos de la DGT* (settings), which is off by default since 1.6.1 because the feeds were often unavailable on the road.

> Check local law. Speed-camera warnings are banned or restricted in some countries. The DGT feeds may be unavailable; the app then shows no DGT data.

## 9. Driving-time assistant

- It counts **continuous driving** while the GPS speed is above 5 km/h, and switches to *PARADO / PAUSA* at or below 3 km/h.
- A **45-minute** stop resets the continuous counter.
- Voice reminders play **30 minutes before 4h30** (at 4 hours) and again when 4h30 is reached.
- It is a memory aid only. It is **not** a tachograph, has no legal value, and resets when the app is closed.

## 10. Voice and sound

- **SONIDO** (in the menu or on the right-hand button rail): mutes or unmutes all voice prompts and tones. The rail icon shows 🔊 or 🔇.
- **Voz de navegación** (in the settings): the system voice, or a lower-pitched "robot" voice. Both use the Android text-to-speech engine, through the phone's MEDIA volume.
- **Decir nombres de calles**: adds the street name to the spoken prompt.
- Voice prompts are spoken in the interface language (Spanish, English, French, German or Italian). If you hear nothing, install a voice for that language under Android *Settings → System → Languages → Text-to-speech*. While a prompt is spoken, music and radio apps are turned down.
- Recorded voice clips are not included in this version.

## 11. Map, zoom, 3D and HUD mode

- **Map style:** neon look or standard map. Both show the same OpenStreetMap tiles; the neon look is a colour filter applied on the phone.
- **MARCHA / NORTE:** the map rotates with your direction of travel, or stays north-up.
- **2D / 3D:** switches the perspective tilt on or off. 3D is heavier on the phone.
- **HUD:** mirrors the screen horizontally with high contrast, so you can place the phone under the windscreen at night. Use it only if it is safe and legal where you drive.

## 12. Data usage and battery

- The app downloads map tiles, route requests, occasional street-name lookups (at most every 30 s), speed-camera and places queries (every few km) and, in Spain, the DGT files.
- GPS and a screen that stays on use battery, so keep the phone charging on long trips.

## 13. Privacy

- There are no accounts, analytics or ads.
- Your coordinates are sent only to the services needed for the feature you use: OSRM or ORS (routes), Nominatim (search and street name) and Overpass (cameras and places). The DGT files are downloaded whole, without your position. Map tiles reveal the area you are viewing to the OSM tile server.
- Android backups are disabled for the app, and settings never leave the device.

## 14. Troubleshooting

| Symptom | Fix |
|---|---|
| Stuck on `ESPERANDO SEÑAL…` | Go outdoors, enable Location and precise permission, and wait 30–60 s |
| `PERMISO DENEGADO` | Android Settings → Apps → CyberTruck GPS → Permissions → Location |
| Black or grey map | Check mobile data; the tile server may be rate-limiting |
| Route error | Retry; if you use ORS, check the key and quota, or switch to OSRM |
| No camera list | The Overpass server is busy; it retries later |
| No DGT cameras or traffic cards | Turn on *Datos de la DGT* in the settings. The feeds are used only in Spain and may be unavailable |
| Speed-limit sign shows ? | The road has no usable `maxspeed` tag in OpenStreetMap, or the Overpass server is busy |
| No voice | Install a TTS voice for your language; make sure the app is not muted (menu → SONIDO) |
| Wrong street name | Street names refresh at most every 30 s or 200 m (Nominatim policy) |

## 15. Uninstalling

Long-press the app icon, choose *Uninstall*, and confirm. This removes all settings, including any saved OpenRouteService key.
