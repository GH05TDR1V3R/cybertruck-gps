package io.github.gh05tdr1v3r.cybertruckgps;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.ConsoleMessage;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.Collections;

/** Single-activity host: a hardened WebView that renders the local navigation UI. */
public class MainActivity extends Activity {

    private static final String TAG = "CyberTruckGps";
    private static final int REQ_LOCATION = 1001;
    private static final int REQ_VOICE = 1002;
    private static final String BRIDGE_NAME = "AndroidGps";

    private FrameLayout root;
    private WebView webView;
    private GpsBridge bridge;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#05070C"));
        setContentView(root);
        applySystemBarInsets(root);

        bridge = new GpsBridge(this);
        createWebView();

        if (savedInstanceState == null || webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl(WebPolicy.START_URL);
        }
        if (!bridge.hasLocationPermission()) requestLocationPermission();
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void createWebView() {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#05070C"));
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // settings + optional ORS key live in localStorage
        s.setGeolocationEnabled(true);         // fallback only; granted to the local page only
        // file:///android_asset stays readable even with file access disabled.
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) s.setSafeBrowsingEnabled(true);
        // OSM tile usage policy: identify the application in the User-Agent.
        s.setUserAgentString(s.getUserAgentString() + " CyberTruckGPS/" + BuildConfig.VERSION_NAME
                + " (+https://github.com/GH05TDR1V3R/cybertruck-gps)");

        webView.setWebViewClient(new LocalOnlyClient());
        webView.setWebChromeClient(new LocalChromeClient());
        webView.addJavascriptInterface(bridge, BRIDGE_NAME);
    }

    private void applySystemBarInsets(View view) {
        view.setOnApplyWindowInsetsListener((v, insets) -> {
            int l, t, r, b;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                l = bars.left; t = bars.top; r = bars.right; b = bars.bottom;
            } else {
                l = insets.getSystemWindowInsetLeft(); t = insets.getSystemWindowInsetTop();
                r = insets.getSystemWindowInsetRight(); b = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(l, t, r, b);
            return insets;
        });
    }

    void requestLocationPermission() {
        requestPermissions(new String[]{
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOCATION);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_LOCATION) return;
        boolean granted = bridge.hasLocationPermission();
        if (granted) bridge.startLocation();
        if (webView != null) {
            webView.evaluateJavascript("window.ctOnNativePermission && window.ctOnNativePermission(" + granted + ");", null);
        }
    }

    // ------------------------------------------------------------------ voice input

    void startVoiceRecognition(String languageTag, String prompt) {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageTag);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        if (prompt != null && !prompt.isEmpty()) intent.putExtra(RecognizerIntent.EXTRA_PROMPT, prompt);
        try {
            startActivityForResult(intent, REQ_VOICE);
        } catch (ActivityNotFoundException e) {
            sendVoiceResult(null);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_VOICE) return;
        String error = voiceErrorCode(resultCode);
        if (error != null) {
            sendVoiceError(error);
            return;
        }
        String text = null;
        if (resultCode == RESULT_OK && data != null) {
            ArrayList<String> results = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (results != null && !results.isEmpty()) text = results.get(0);
        }
        sendVoiceResult(text);
    }

    /** Error codes the voice-input screen may return, mapped to the page's names (null = no error). */
    private static String voiceErrorCode(int resultCode) {
        switch (resultCode) {
            case RecognizerIntent.RESULT_NO_MATCH:
                return "no_match";
            case RecognizerIntent.RESULT_NETWORK_ERROR:
            case RecognizerIntent.RESULT_SERVER_ERROR:
                return "network";
            case RecognizerIntent.RESULT_AUDIO_ERROR:
            case RecognizerIntent.RESULT_CLIENT_ERROR:
                return "failed";
            default:
                return null;
        }
    }

    private void sendVoiceError(String code) {
        if (webView == null) return;
        webView.evaluateJavascript("window.ctOnVoiceError && window.ctOnVoiceError(" + JSONObject.quote(code) + ");", null);
    }

    /** Opens this app's page in the system settings (permissions). */
    void openAppSettings() {
        try {
            Intent intent = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", getPackageName(), null));
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Log.w(TAG, "App settings screen not available");
        }
    }

    /** Hands a new GPS fix to the page right away (called on the main thread). */
    void pushFix(String json) {
        if (webView == null || json == null) return;
        webView.evaluateJavascript("window.ctOnNativeFix && window.ctOnNativeFix(" + JSONObject.quote(json) + ");", null);
    }

    private void sendVoiceResult(String text) {
        if (webView == null) return;
        String arg = text == null ? "null" : JSONObject.quote(text);
        webView.evaluateJavascript("window.ctOnVoiceResult && window.ctOnVoiceResult(" + arg + ");", null);
    }

    private void openExternal(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_SHORT).show();
        }
    }

    // ------------------------------------------------------------------ lifecycle

    @Override
    protected void onStart() {
        super.onStart();
        if (bridge != null) bridge.startLocation();
    }

    @Override
    protected void onStop() {
        super.onStop();
        // Foreground-only app: no background location.
        if (bridge != null) bridge.stopLocation();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (bridge != null) bridge.shutdown();
        destroyWebView();
        super.onDestroy();
    }

    private void destroyWebView() {
        if (webView == null) return;
        webView.removeJavascriptInterface(BRIDGE_NAME);
        root.removeView(webView);
        webView.destroy();
        webView = null;
    }

    // ------------------------------------------------------------------ WebView clients

    private final class LocalOnlyClient extends WebViewClient {

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (WebPolicy.isLocal(uri.toString())) return false;
            if (request.isForMainFrame() && WebPolicy.isExternalLink(uri)) openExternal(uri);
            return true; // never navigate the app WebView away from local assets
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (WebPolicy.shouldProxy(uri)) return NativeHttp.fetch(uri);
            if (WebPolicy.isAllowedRequest(uri)) return null;
            if (BuildConfig.DEBUG) Log.d(TAG, "Blocked request to " + (uri == null ? "" : uri.getHost()));
            return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
            bridge.setCurrentUrl(url);
            super.onPageStarted(view, url, favicon);
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            boolean crashed = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && detail.didCrash();
            Log.e(TAG, "WebView renderer gone (crash=" + crashed + "), recreating");
            destroyWebView();
            recreate();
            return true;
        }
    }

    private final class LocalChromeClient extends WebChromeClient {

        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
            boolean localOrigin = origin == null || origin.isEmpty() || origin.startsWith("file://") || "null".equals(origin);
            boolean allow = localOrigin && bridge.isLocalPage() && bridge.hasLocationPermission();
            callback.invoke(origin, allow, false);
        }

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            request.deny(); // camera / microphone / MIDI are never needed
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage message) {
            if (BuildConfig.DEBUG) {
                Log.d(TAG, "JS " + message.messageLevel() + ": " + message.message()
                        + " (" + message.sourceId() + ":" + message.lineNumber() + ")");
            }
            return true;
        }
    }
}
