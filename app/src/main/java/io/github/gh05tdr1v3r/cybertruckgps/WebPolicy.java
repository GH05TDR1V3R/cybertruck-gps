package io.github.gh05tdr1v3r.cybertruckgps;

import android.net.Uri;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Single source of truth for what the WebView may load.
 * Keep this list in sync with the Content-Security-Policy in assets/offline.html.
 */
final class WebPolicy {

    static final String LOCAL_PREFIX = "file:///android_asset/";
    static final String START_URL = LOCAL_PREFIX + "offline.html";

    /** HTTPS hosts the local page is allowed to contact (tiles, routing, geocoding, cameras, DGT traffic data). */
    static final Set<String> ALLOWED_HOSTS = Collections.unmodifiableSet(new HashSet<>(Arrays.asList(
            "tile.openstreetmap.org",       // OpenStreetMap standard tiles
            "router.project-osrm.org",      // OSRM demo server (car profile)
            "api.openrouteservice.org",     // optional OpenRouteService driving-hgv (user key)
            "nominatim.openstreetmap.org",  // search and reverse geocoding
            "overpass-api.de",              // OSM speed_camera nodes, points of interest
            "infocar.dgt.es"                // DGT DATEX II (Spain): speed cameras and live incidents
    )));

    private WebPolicy() {
    }

    static boolean isLocal(String url) {
        return url != null && url.startsWith(LOCAL_PREFIX);
    }

    /** Sub-resource / fetch requests: local assets, data/blob, or allowlisted HTTPS hosts only. */
    static boolean isAllowedRequest(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        switch (scheme) {
            case "file":
                return isLocal(uri.toString()) && !uri.toString().contains("..");
            case "data":
            case "blob":
                return true;
            case "https":
                String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
                return ALLOWED_HOSTS.contains(host);
            default:
                return false;
        }
    }

    /** Links that should leave the app and open in the system browser / handler. */
    static boolean isExternalLink(Uri uri) {
        if (uri == null || uri.getScheme() == null) return false;
        String scheme = uri.getScheme().toLowerCase(Locale.ROOT);
        return scheme.equals("https") || scheme.equals("http") || scheme.equals("geo") || scheme.equals("mailto");
    }
}
