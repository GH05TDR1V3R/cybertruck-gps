# Third-party notices and attributions

CyberTruck GPS is MIT-licensed (see [LICENSE](LICENSE)). It bundles or uses the following third-party software, data and services.

## Bundled in the app

| Component | Version | License | Location |
|---|---|---|---|
| [Leaflet](https://leafletjs.com) | 1.9.4 | BSD 2-Clause, © 2010-2023 Vladimir Agafonkin, © 2010-2011 CloudMade | `app/src/main/assets/vendor/leaflet/` (license file included) |
| [Orbitron](https://github.com/theleagueof/orbitron) font | Google Fonts, latin subset | SIL Open Font License 1.1 | `app/src/main/assets/fonts/OFL-orbitron.txt` |
| [Rajdhani](https://fonts.google.com/specimen/Rajdhani) font | Google Fonts, latin subset | SIL Open Font License 1.1 | `app/src/main/assets/fonts/OFL-rajdhani.txt` |
| [Share Tech Mono](https://fonts.google.com/specimen/Share+Tech+Mono) font | Google Fonts, latin subset | SIL Open Font License 1.1 | `app/src/main/assets/fonts/OFL-sharetechmono.txt` |

The fonts are self-hosted so the app never contacts a font CDN.

## Data and online services (used at runtime, not bundled)

| Service | What it is used for | Terms |
|---|---|---|
| [OpenStreetMap](https://www.openstreetmap.org) | Map data, speed-camera nodes (`highway=speed_camera`) | Data © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). Attribution is shown on the map at all times. |
| OSM standard tile server (`tile.openstreetmap.org`) | Map tiles | [OSMF Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/). The app identifies itself in the User-Agent. Heavy or commercial use needs your own tile server or a commercial provider. |
| [OSRM](https://project-osrm.org) public demo server (`router.project-osrm.org`) | Default routing (car profile) | BSD 2-Clause software; the demo server is for light, non-commercial use and has no SLA. See the [API usage policy](https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy). |
| [openrouteservice](https://openrouteservice.org) (`api.openrouteservice.org`) | Optional truck routing (`driving-hgv`) with the user's own API key | [openrouteservice terms](https://openrouteservice.org/terms-of-service/). Routes are © openrouteservice.org by HeiGIT, data © OpenStreetMap contributors. |
| [Nominatim](https://nominatim.org) (`nominatim.openstreetmap.org`) | Destination search and current street name | [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/): max. 1 request/second, no autocomplete. The app throttles its requests. |
| [Overpass API](https://overpass-api.de) (`overpass-api.de`) | Fetching speed cameras and places (fuel, parking, logistics) near the vehicle | Public instance with fair-use limits. Requests are queued and back off when the server is busy. |
| DGT, Dirección General de Tráfico (`infocar.dgt.es`) | Spanish speed cameras and live incidents (DATEX II XML feeds), used only in Spain | Public traffic data published by the DGT. Check the DGT's current reuse conditions before redistributing the data. The app shows the DGT as the source. |
