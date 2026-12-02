package io.github.gh05tdr1v3r.cybertruckgps;

import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Fetches allowlisted hosts that do not send CORS headers (today: the DGT)
 * so the local file:// page can read the response. Called from
 * {@code shouldInterceptRequest}, which already runs off the UI thread.
 */
final class NativeHttp {

    private static final int CONNECT_MS = 15000;
    private static final int READ_MS = 40000;
    private static final int MAX_BYTES = 12 * 1024 * 1024;
    private static final int MAX_REDIRECTS = 3;

    private NativeHttp() {
    }

    static WebResourceResponse fetch(Uri uri) {
        if (!WebPolicy.shouldProxy(uri)) {
            return error(403, "Blocked");
        }
        try {
            HttpURLConnection conn = open(uri, 0);
            try {
                int code = conn.getResponseCode();
                String mime = conn.getContentType();
                if (mime == null || mime.isEmpty()) mime = "application/xml";
                // strip charset, which WebResourceResponse takes separately
                String encoding = "utf-8";
                int semi = mime.indexOf(';');
                if (semi > 0) {
                    String extra = mime.substring(semi + 1);
                    mime = mime.substring(0, semi).trim();
                    int cs = extra.toLowerCase(Locale.ROOT).indexOf("charset=");
                    if (cs >= 0) encoding = extra.substring(cs + 8).trim().replace("\"", "");
                }
                InputStream src = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
                byte[] body = readLimited(src == null ? new ByteArrayInputStream(new byte[0]) : src);
                Map<String, String> headers = new HashMap<>();
                headers.put("Access-Control-Allow-Origin", "*");
                return new WebResourceResponse(mime, encoding, code, reason(code), headers,
                        new ByteArrayInputStream(body));
            } finally {
                conn.disconnect();
            }
        } catch (IOException e) {
            return error(502, "Upstream error");
        }
    }

    private static HttpURLConnection open(Uri uri, int hops) throws IOException {
        if (hops > MAX_REDIRECTS) throw new IOException("too many redirects");
        if (!WebPolicy.shouldProxy(uri)) throw new IOException("redirect left allowlist");
        HttpURLConnection conn = (HttpURLConnection) new URL(uri.toString()).openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(CONNECT_MS);
        conn.setReadTimeout(READ_MS);
        conn.setRequestProperty("User-Agent",
                "CyberTruckGPS/" + BuildConfig.VERSION_NAME + " (+https://github.com/GH05TDR1V3R/cybertruck-gps)");
        conn.setRequestProperty("Accept", "application/xml, text/xml, */*");
        int code = conn.getResponseCode();
        if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
            String loc = conn.getHeaderField("Location");
            conn.disconnect();
            if (loc == null || loc.isEmpty()) throw new IOException("redirect without location");
            return open(Uri.parse(loc), hops + 1);
        }
        return conn;
    }

    private static byte[] readLimited(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n, total = 0;
        while ((n = in.read(buf)) != -1) {
            total += n;
            if (total > MAX_BYTES) throw new IOException("response too large");
            out.write(buf, 0, n);
        }
        return out.toByteArray();
    }

    private static String reason(int code) {
        if (code >= 200 && code < 300) return "OK";
        if (code == 404) return "Not Found";
        if (code >= 500) return "Upstream error";
        return "Error";
    }

    private static WebResourceResponse error(int code, String reason) {
        return new WebResourceResponse("text/plain", "utf-8", code, reason,
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
}
