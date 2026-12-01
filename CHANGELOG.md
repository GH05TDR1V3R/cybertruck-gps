# Changelog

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
