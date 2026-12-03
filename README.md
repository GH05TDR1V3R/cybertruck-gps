<p align="center">
  <img src="docs/images/logo-512.png" alt="CyberTruck GPS logo" width="160">
</p>

<h1 align="center">CyberTruck GPS</h1>

<p align="center">
  A neon, cyberpunk-styled navigation HUD for truck drivers on Android, built on OpenStreetMap.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-00f5ff.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/platform-Android%207.0%2B-3ddc84.svg?logo=android&logoColor=white" alt="Android 7.0+">
  <img src="https://img.shields.io/badge/target%20SDK-35-blueviolet.svg" alt="Target SDK 35">
  <img src="https://img.shields.io/badge/Java-17-orange.svg" alt="Java 17">
  <img src="https://img.shields.io/badge/map-OpenStreetMap-7ebc6f.svg?logo=openstreetmap&logoColor=white" alt="OpenStreetMap">
  <img src="https://img.shields.io/badge/Leaflet-1.9.4-199900.svg?logo=leaflet&logoColor=white" alt="Leaflet 1.9.4">
  <img src="https://img.shields.io/badge/status-experimental-ff1e56.svg" alt="Status: experimental">
</p>

> **Safety first.** CyberTruck GPS is a hobby project. With the default router it calculates **car** routes and does **not** know truck height, weight, length, hazmat or HGV bans. Always follow road signs and local regulations. See [Limitations](#limitations).

---

## Table of contents

- [Download](#download)
- [Screenshots](#screenshots)
- [Features](#features)
- [How it works](#how-it-works)
- [Requirements](#requirements)
- [Installation](#installation)
  - [Build from source](#build-from-source)
  - [Release signing](#release-signing)
- [Configuration](#configuration)
  - [Routing engine: OSRM or OpenRouteService](#routing-engine-osrm-or-openrouteservice)
  - [Vehicle profile](#vehicle-profile)
  - [Speed-camera alerts](#speed-camera-alerts)
- [Usage](#usage)
- [Privacy and security](#privacy-and-security)
- [Limitations](#limitations)
- [Troubleshooting](#troubleshooting)
- [FAQ](#faq)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [Attributions](#attributions)
- [License](#license)

---

## Download

Get the latest APK from the **[Releases page → Latest](https://github.com/GH05TDR1V3R/cybertruck-gps/releases/latest)** (`cybertruck-gps-1.6.4.apk`).

1. Download the APK on your Android phone.
2. Allow *Install unknown apps* for the app you used to download it (browser or file manager).
3. Open the file, tap **Install** and grant the location permission on first start.
4. Optional: check the file with `sha256sum cybertruck-gps-1.6.4.apk` against the checksum in the release notes.

Release APKs are signed with the certificate `CN=CyberTruck GPS, O=GH05TDR1V3R` (SHA-256 fingerprint `18:28:71:2F:B6:C3:A0:AA:D3:A3:E9:A7:99:22:C6:CC:1F:A3:A7:6B:D7:D4:52:A8:93:2E:F1:44:78:F9:79:F9`). Check it with `apksigner verify --print-certs`. The release notes of every version say how its APK was signed. Builds called **debug** use the application ID `io.github.gh05tdr1v3r.cybertruckgps.debug` and are test builds. Older versions (1.1.0 to 1.6.3) stay on the [Releases page](https://github.com/GH05TDR1V3R/cybertruck-gps/releases) for reference. To build the app yourself, see [Build from source](#build-from-source).

> The app has been compiled and its UI tested in headless Chrome, but **not yet on physical Android devices**. Treat it as experimental.

## Screenshots

The UI is in Spanish. These screenshots come from the same web UI running in headless Chrome with a **simulated GPS** that drives along a public motorway in Spain. Some cards (speed limit, cameras, itinerary) use **illustrative mocked data** (Overpass and DGT responses were injected), because those live services are not reachable from the test machine. In the app that data comes from OpenStreetMap and the DGT.

| Menu | Route panel (OSRM, car) | Speed limit and button rail* |
|---|---|---|
| ![Menu](docs/images/releases/v1.6.4/v1.6.4-menu.png) | ![Route](docs/images/releases/v1.6.4/v1.6.4-route-panel.png) | ![Limit](docs/images/releases/v1.6.4/v1.6.4-speed-limit.png) |

| Section control* | Whole route (RUTA button) | Itinerary |
|---|---|---|
| ![Section control](docs/images/releases/v1.6.4/v1.6.4-section-control.png) | ![Overview](docs/images/releases/v1.6.4/v1.6.4-route-overview.png) | ![Itinerary](docs/images/releases/v1.6.4/v1.6.4-itinerary.png) |

| Landscape phone |
|---|
| ![Landscape](docs/images/releases/v1.6.4/v1.6.4-drive-landscape.png) |

\*The speed-limit and section-control screenshots use illustrative mocked data. Version infographics: [1.6.4](docs/images/releases/v1.6.4/v1.6.4-infographic.png) · [1.6.3](docs/images/releases/v1.6.3/v1.6.3-infographic.png) · [1.6.2](docs/images/releases/v1.6.2/v1.6.2-infographic.png) · [1.6.1](docs/images/releases/v1.6.1/v1.6.1-infographic.png) · [1.6.0](docs/images/releases/v1.6.0/v1.6.0-infographic.png) · [1.5.0](docs/images/releases/v1.5.0/v1.5.0-infographic.png) · [1.4.0](docs/images/releases/v1.4.0/v1.4.0-infographic.png) · [1.3.1](docs/images/releases/v1.3.1/v1.3.1-infographic.png).

## Features

- **Live GPS navigation** from the phone's real location. There is no simulated driving and no fake data.
- **Itinerary** of upcoming turns, opened from the manoeuvre sign.
- **Button rail on the right**, always visible: sound, compass, zoom with AUTO lock, **RUTA** (whole route) and **SERVICIOS** (truck fuel ahead on the route).
- **Road name inside the manoeuvre sign**, taken from the route itself while navigating (no delay at junctions).
- **Optional lock** of typing and settings above 10 km/h.
- **On-map POI** while driving, for the categories you choose.
- **Driving view for big thumbs**: a menu with large tiles, a clean map above 8 km/h, a big speed bubble, a bottom card with speed, distance and arrival, and automatic zoom by speed (city, road, motorway) with a manual lock.
- **OpenStreetMap map** with a client-side *neon* filter or the standard OSM look, heading-up or north-up, an optional 3D tilted view and a mirrored *windscreen HUD* mode.
- **Destination search** with Nominatim (type, or tap 🎤 for the phone's voice-input screen; the app itself has no microphone permission), recent destinations and **My places** stored only on this phone.
- **Turn-by-turn guidance** on screen and spoken in the interface language (Spanish, English, French, German or Italian) with Android text-to-speech and an optional low-pitch "robot" voice. Prompts duck music and radio apps while they speak.
- **Lane and signpost panel**: a big exit/roundabout sign with lane arrows and destinations, shown from a configurable distance before the manoeuvre.
- **Two routing engines**:
  - **OSRM**, the default. Car profile, no key needed, with a visible *"not a truck route"* warning, up to 3 alternatives and intermediate stops.
  - **OpenRouteService `driving-hgv`**. Uses your vehicle's height, weight, length, width and hazmat flag, and needs your own free API key.
- **Off-route detection** with automatic rerouting.
- **My places**, saved only on the device, plus **places for truck drivers** (OpenStreetMap through Overpass): truck fuel, service areas, rest areas, truck parking, secured parking, showers, truck wash, repair, tyres, weighbridges, vehicle inspection, motels, wineries, bottling plants, wholesale markets, distribution centres, logistics, transport companies, freight forwarders, ports, customs and intermodal terminals. With an active route they are sorted by distance still to drive, and *next services* shows what is coming up.
- **Speed-camera alerts** from OpenStreetMap `highway=speed_camera`, plus the official **DGT** camera list in Spain (optional, off by default), with sound and voice warnings.
- **Section control** (Spain, DGT data on): live average speed between the start and end camera of a monitored section.
- **Traffic ahead on your route** (Spain, DGT DATEX II, DGT data on): jams, closures, accidents and roadworks with distance, queue length, estimated minutes and cause, also spoken.
- **Road speed limits from OpenStreetMap** (`maxspeed`, and `maxspeed:hgv` when mapped). The sign shows "?" when unknown. The speeding warning uses the lower of the road limit and your truck maximum (default 90 km/h), waits about 6 s above the limit, and ignores the old road's limit right after a turn.
- **Driving-time assistant** that counts continuous driving from real speed and reminds you of the 4h30 guideline. It is not a tachograph.
- **Real status values**: GPS accuracy, battery level from Android, and a clock. Anything unknown shows `--` or is hidden.
- **Small and private**: under 1 MB, three permissions, no analytics and no ads.

## How it works

```mermaid
flowchart LR
  subgraph Android app
    A[MainActivity<br/>hardened WebView] -- "window.AndroidGps" --> B[GpsBridge<br/>GPS · TTS · battery · audio focus]
    A --> C["Local web UI<br/>file:///android_asset/offline.html"]
  end
  C -- tiles --> D[(tile.openstreetmap.org)]
  C -- car route --> E[(router.project-osrm.org)]
  C -- truck route + user key --> F[(api.openrouteservice.org)]
  C -- search / street name --> G[(nominatim.openstreetmap.org)]
  C -- speed cameras, places, limits --> H[(overpass-api.de<br/>mirror: overpass.private.coffee)]
  C -- cameras, incidents - Spain --> I[(infocar.dgt.es)]
```

The Android app is a thin, hardened host: one Activity, one WebView and one Java bridge. The navigation logic lives in plain JavaScript under `app/src/main/assets/`, so it can also be opened in a desktop browser for development. The WebView can only contact the seven HTTPS hosts above, and any other link opens in your browser. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for details.

## Requirements

| To use | To build |
|---|---|
| Android 7.0 (API 24) or newer | JDK 17 or newer (tested with OpenJDK 21) |
| Android System WebView / Chrome kept up to date | Android SDK with platform 35 and build-tools |
| GPS and a mobile data connection | Internet access for the first Gradle run |
| A text-to-speech voice for your language (optional, for spoken prompts) | |

## Installation

### Install a prebuilt APK

See [Download](#download): the latest APK is on the Releases page, and the steps are the same for every version.

### Build from source

```bash
git clone https://github.com/GH05TDR1V3R/cybertruck-gps.git
cd cybertruck-gps

# Point Gradle to your Android SDK (or set ANDROID_HOME)
echo "sdk.dir=(path to your Android SDK)" > local.properties

./gradlew assembleDebug
# -> app/build/outputs/apk/debug/app-debug.apk

# Install on a connected device
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

The debug build uses the application ID `io.github.gh05tdr1v3r.cybertruckgps.debug`, so it can sit next to a release build.

To work on the UI without Android, open `app/src/main/assets/offline.html` in Chrome. The browser's geolocation and speech APIs stand in for the native bridge.

### Release signing

Release signing reads its configuration from a local, git-ignored file. Keys are never committed.

```bash
cp keystore.properties.example keystore.properties
# edit keystore.properties with your own values, then:
./gradlew assembleRelease
```

`keystore.properties.example`:

```properties
storeFile=(path to your release keystore, e.g. ../keys/release.jks)
storePassword=(your keystore password)
keyAlias=(your key alias)
keyPassword=(your key password)
```

Without `keystore.properties`, `assembleRelease` produces an unsigned APK (`app-release-unsigned.apk`).

## Configuration

Everything is configured in the app, under **AJUSTES** (or **MENÚ**). Settings are stored only on the device, in the WebView's local storage.

### Routing engine: OSRM or OpenRouteService

| Engine | Profile | Key | Truck restrictions |
|---|---|---|---|
| **OSRM** (default) | car | none | **No.** A yellow warning is shown on every OSRM route. |
| **OpenRouteService** | `driving-hgv` | your own | Yes, using the vehicle profile below. |

To use OpenRouteService:

1. Create a free account at [openrouteservice.org](https://openrouteservice.org/dev/#/signup) and copy your API key.
2. In the app, open **AJUSTES**, then **MOTOR DE RUTAS**, and choose *OpenRouteService · CAMIÓN*.
3. Paste the key into *Clave API de OpenRouteService* and press **GUARDAR**.

The key stays on your phone. It is never written to the repository, the APK or any example file.

For OSRM routes, the ETA uses the slower of OSRM's car estimate and *distance ÷ average truck speed*. You can set the average speed in the settings (75 km/h by default).

### Vehicle profile

Height, weight, length, width and ADR/hazmat are sent to OpenRouteService only. OSRM ignores them.

### Speed-camera alerts

When enabled (**RADARES** button or the settings checkbox), the app downloads `highway=speed_camera` nodes from OpenStreetMap within 15 km of you. It refreshes them after you move about 7 km. You get a sound and a voice alert when a camera is less than 700 m ahead. Coverage depends entirely on OSM contributors.

> Speed-camera warnings are legal in some countries and restricted or illegal in others (France and Germany, for example). Check the law where you drive and turn the feature off if needed.

## Usage

1. **Start the app** and grant location. The status bar shows `GPS ACTIVO · PRECISIÓN ±X m` once there is a fix.
2. **Open the MENÚ** (bottom left) and tap **BUSCAR DIRECCIÓN**. Type a city, industrial estate or address, press **BUSCAR** and tap a result. **RECIENTES** repeats an earlier destination, and **LUGARES** finds truck fuel, parking, services and logistics places.
3. **Check the route panel.** It shows distance, time and arrival, the engine badge (`OSRM · CAR` or `ORS · TRUCK`) and, for OSRM, the truck warning. You can see the whole route, pick an alternative or add a stop.
4. **Press INICIAR RUTA.** The map follows you, the banner shows the next manoeuvre, and prompts are spoken before each one. The screen stays on while navigating, and above 8 km/h the interface goes clean (tap the map to reveal the buttons for a few seconds).
5. **BORRAR RUTA** (in the menu's **RUTA** tile) stops navigation. It also stops by itself when you arrive.

| Control | Action |
|---|---|
| MENÚ | Open the menu: search, places, recents, route, where am I, sound, settings, back to map |
| ¿DÓNDE ESTOY? | Shows coordinates and address, with shortcuts to help nearby (repair, fuel, police, hospital) |
| SONIDO (menu or right rail) | Mute or unmute voice and tones |
| RUTA (right rail) | Show the whole route; the GPS button returns to driving view |
| SERVICIOS (right rail) | Truck fuel stations ahead on the route |
| AJUSTES Y VISTA | Truck profile, routing engine, language, voice, map and driving options, zoom, 2D/3D, HUD |
| + / − / AUTO | Zoom, with a lock for the automatic zoom |
| MARCHA / NORTE | Heading-up or north-up map |
| GPS | Re-centre on your position |

The full manual is in [docs/USER_GUIDE.md](docs/USER_GUIDE.md).

## Privacy and security

- **Permissions:** `INTERNET`, `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` only. There is no background location and no foreground service; GPS stops when the app is not visible.
- **No accounts, no analytics, no ads.** Your position goes only to the services you use: route requests (OSRM or ORS), reverse geocoding and search (Nominatim), speed-camera, speed-limit and places lookups (Overpass: `overpass-api.de`, or the public mirror `overpass.private.coffee` when the first is busy) and, in Spain, the DGT traffic feeds (the DGT files are downloaded as a whole, so your position is not sent to the DGT).
- **WebView hardening:**
  - It loads only `file:///android_asset/` and refuses every request to hosts outside a short allowlist.
  - Links to other sites open in your browser.
  - The JS bridge works only while the local page is shown.
  - Geolocation is granted only to the local origin.
  - File access, content access and file-URL universal access are disabled.
  - A Content-Security-Policy restricts scripts, styles and network targets.
- **Network:** HTTPS only (`cleartextTrafficPermitted="false"`), and backups are disabled.

## Limitations

Please read this before using the app on the road.

- **OSRM routes are car routes.** They can send a truck under low bridges, over weight-limited bridges, through HGV bans or into streets that are too narrow.
- **OpenRouteService truck routing** is only as good as the OSM tags (`maxheight`, `maxweight`, `hgv=no` and so on), which are incomplete in many places.
- **OpenStreetMap speed limits** are only as good as the tags. Many roads have no `maxspeed` (the sign then shows "?"), and `maxspeed:hgv` is often missing. Camera alerts still show the camera's own limit when it has one.
- **DGT data (Spain)** is off by default since 1.6.1 (setting *DGT data … (experimental)*). It comes from public DATEX II feeds that may be slow, unavailable or change format. The Android host now downloads those files itself (no CORS). The feeds could not be reached from the test machine, so the proxy is untested against a live DGT response. If they fail, the app shows no DGT cameras or incidents.
- **Speed-camera data** is community-made (OSM) or official (DGT) but may be missing, outdated or wrong, and mobile cameras are not included.
- **Public servers:** the OSRM demo server, the OSM tile server, Nominatim and Overpass are free community services with usage limits and no uptime guarantee. For heavy use, run your own or use a commercial provider.
- **No offline maps.** Tiles and routes need a data connection; the WebView only caches what you have already seen.
- **Voice** is the Android text-to-speech engine. Audio focus (ducking other apps) and silence during a call are implemented in the Java bridge. Recorded voice clips are not included until their licence is confirmed. Voice search opens the phone's own voice-input screen (usually Google); if none is installed, the keyboard's dictation key is used.
- **The driving-time assistant** has no legal value, does not replace the tachograph, and resets when the app is closed.
- **Turn instructions** for OSRM are generated from OSRM maneuver types in the interface language, so wording may sometimes be generic.
- **Device testing:** this build has been compiled and its UI tested in headless Chrome with a simulated GPS. It has **not** been verified on physical devices.

## Troubleshooting

| Problem | What to try |
|---|---|
| `GPS: ESPERANDO SEÑAL…` stays forever | Go outdoors, enable *Location* in Android settings, and make sure the app has *precise* location permission. |
| `GPS: PERMISO DENEGADO` | Android Settings → Apps → CyberTruck GPS → Permissions → Location → *Allow while using the app*. |
| Map stays black or grey | Check your data connection. The OSM tile server may also be temporarily rate-limiting. |
| "No se pudo calcular la ruta" | The OSRM demo server or ORS may be busy. Try again; with ORS, check your key and daily quota. |
| "Clave de OpenRouteService no válida" | Paste the key again in AJUSTES and press GUARDAR. |
| No spoken instructions | Install a voice for your language in Android *Text-to-speech* settings, and check the app is not on **MUDO** (menu → SONIDO). |
| "No se pudieron cargar los radares" | The public Overpass server is busy (HTTP 429/502/504). The app retries automatically later. |
| No DGT cameras or traffic cards | DGT data is off by default. Turn on *Datos de la DGT* in the settings; the feeds are only used in Spain and may be unavailable. |
| Build fails with "SDK location not found" | Create `local.properties` with `sdk.dir=(path to your Android SDK)` or set `ANDROID_HOME`. |

## FAQ

**Is this a replacement for a professional truck GPS?** No. It is an open-source experiment with a fun UI. Use a certified truck navigation product for professional work.

**Why is the default router a car router?** OSRM's public server is free and needs no key, but it only offers car, bike and foot profiles. Real truck routing needs OpenRouteService (or your own Valhalla/GraphHopper server), which requires an API key.

**Where is my OpenRouteService key stored?** Only in the app's WebView local storage on your phone. Android backups are disabled for the app.

**Can I use my own tile or routing server?** Yes. Change the URLs in `app/src/main/assets/js/config.js`, the CSP in `offline.html` and `WebPolicy.ALLOWED_HOSTS` in the Java code (all three must match).

**Why is the UI mostly Spanish?** It was designed for drivers in Spain. Voice prompts follow the interface language, which can be switched to English, French, German or Italian in the settings. More translations are welcome.

**Why is there no recorded voice?** Earlier test builds used pre-recorded voice clips. They are not included here until their licence for redistribution is confirmed, so the app uses the Android text-to-speech voice.

## Project structure

```text
cybertruck-gps/
├── app/
│   ├── build.gradle.kts            # Android config, release signing from keystore.properties
│   ├── proguard-rules.pro
│   └── src/main/
│       ├── AndroidManifest.xml     # 3 permissions, no services
│       ├── java/io/github/gh05tdr1v3r/cybertruckgps/
│       │   ├── MainActivity.java   # hardened WebView host
│       │   ├── GpsBridge.java      # window.AndroidGps: GPS, TTS, battery, screen-on
│       │   └── WebPolicy.java      # URL / host allowlist
│       ├── assets/
│       │   ├── offline.html        # UI entry point (with CSP)
│       │   ├── css/                # neon theme + app styles
│       │   ├── fonts/              # self-hosted fonts + OFL licenses
│       │   ├── vendor/leaflet/     # Leaflet 1.9.4 + license
│       │   └── js/                 # config, i18n, native, audio, routing, signs, camera, cameras, dgt, speedlimit, pois, geocode, driving-timer, app
│       └── res/                    # adaptive icon (all densities), theme, network security config
├── docs/                           # user guide, architecture, images, screenshots
├── keystore.properties.example
├── THIRD_PARTY_NOTICES.md
├── CHANGELOG.md
└── LICENSE
```

## Documentation

- [User guide](docs/USER_GUIDE.md): the full manual.
- [Architecture](docs/ARCHITECTURE.md): components, data flow and security model.
- [Third-party notices](THIRD_PARTY_NOTICES.md)
- [Changelog](CHANGELOG.md)

## Contributing

Issues and pull requests are welcome, especially for truck-routing improvements, translations and device testing.

1. Fork the repository and create a branch.
2. Keep the security model intact. If you add a network host, update `config.js`, the CSP in `offline.html` and `WebPolicy.java` together.
3. Never commit keys, keystores, `local.properties` or `.env` files.
4. Run `./gradlew assembleDebug lint` before opening a PR.

## Attributions

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL).
- Map display with [Leaflet](https://leafletjs.com) (BSD 2-Clause).
- Routing by [OSRM](https://project-osrm.org) and optionally [openrouteservice](https://openrouteservice.org) (© HeiGIT).
- Search by [Nominatim](https://nominatim.org); speed cameras and places via the [Overpass API](https://overpass-api.de).
- Spanish traffic data (cameras and incidents): DGT, Dirección General de Tráfico, public DATEX II feeds (`infocar.dgt.es`).
- Fonts: Orbitron, Rajdhani and Share Tech Mono (SIL OFL 1.1).

Full details: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

[MIT](LICENSE) © 2026 GH05TDR1V3R
