package io.github.gh05tdr1v3r.cybertruckgps;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.location.LocationManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * JavaScript bridge exposed to the local page as {@code window.AndroidGps}.
 *
 * <p>Every method refuses to work unless the WebView is currently showing a page from
 * {@code file:///android_asset/}. Navigation to any other page is blocked by
 * {@link MainActivity}, so remote content never gets access to location or speech.</p>
 */
final class GpsBridge implements LocationListener, TextToSpeech.OnInitListener {

    private static final String TAG = "CyberTruckGps";
    private static final long MIN_TIME_MS = 1000L;
    /** A GPS fix younger than this wins over a network fix. */
    private static final long GPS_PREFERENCE_MS = 5000L;
    /** BCP 47 tags the page may pass for TTS / voice input, e.g. "es-ES", "de-DE". */
    private static final Pattern LANGUAGE_TAG = Pattern.compile("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}");

    private final Activity activity;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final LocationManager locationManager;
    private TextToSpeech tts;

    private volatile String currentUrl = "";
    private volatile boolean ttsReady = false;
    private volatile boolean robotVoice = false;
    private volatile boolean listening = false;
    private final AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private volatile Locale ttsLocale = new Locale("es", "ES");

    private volatile Location last;
    private volatile long lastGpsFixElapsed = 0L;

    GpsBridge(Activity activity) {
        this.activity = activity;
        this.audioManager = (AudioManager) activity.getSystemService(Context.AUDIO_SERVICE);
        this.locationManager = (LocationManager) activity.getSystemService(Activity.LOCATION_SERVICE);
        this.tts = new TextToSpeech(activity.getApplicationContext(), this);
    }

    // ------------------------------------------------------------------ lifecycle (UI thread)

    void setCurrentUrl(String url) {
        currentUrl = url == null ? "" : url;
    }

    boolean isLocalPage() {
        return WebPolicy.isLocal(currentUrl);
    }

    boolean hasLocationPermission() {
        return activity.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || activity.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    void startLocation() {
        if (listening || locationManager == null || !hasLocationPermission()) return;
        try {
            for (String provider : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
                if (!locationManager.getAllProviders().contains(provider)) continue;
                Location known = locationManager.getLastKnownLocation(provider);
                if (known != null) onLocationChanged(known);
                locationManager.requestLocationUpdates(provider, MIN_TIME_MS, 0f, this, Looper.getMainLooper());
            }
            listening = true;
        } catch (SecurityException | IllegalArgumentException e) {
            Log.w(TAG, "Location updates unavailable", e);
        }
    }

    void stopLocation() {
        if (!listening || locationManager == null) return;
        try {
            locationManager.removeUpdates(this);
        } catch (SecurityException ignored) {
            // permission revoked while running
        }
        listening = false;
    }

    void shutdown() {
        stopLocation();
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
    }

    // ------------------------------------------------------------------ LocationListener

    @Override
    public void onLocationChanged(Location location) {
        if (location == null) return;
        boolean isGps = LocationManager.GPS_PROVIDER.equals(location.getProvider());
        long now = SystemClock.elapsedRealtime();
        if (isGps) {
            lastGpsFixElapsed = now;
        } else if (now - lastGpsFixElapsed < GPS_PREFERENCE_MS) {
            return; // keep the fresher, more precise GPS fix
        }
        last = location;
        if (activity instanceof MainActivity && isLocalPage()) {
            ((MainActivity) activity).pushFix(getGpsJson());
        }
    }

    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) {
        // deprecated, required on API < 29
    }

    @Override
    public void onProviderEnabled(String provider) {
    }

    @Override
    public void onProviderDisabled(String provider) {
    }

    // ------------------------------------------------------------------ TextToSpeech

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS || tts == null) {
            Log.w(TAG, "TextToSpeech init failed: " + status);
            return;
        }
        applyLanguage();
        // Prompts use the navigation stream and duck music / radio apps while they speak.
        tts.setAudioAttributes(navigationAttributes());
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String utteranceId) {
                main.post(() -> requestDuck(true));
            }

            @Override
            public void onDone(String utteranceId) {
                main.post(() -> requestDuck(false));
            }

            @Override
            public void onError(String utteranceId) {
                main.post(() -> requestDuck(false));
            }

            @Override
            public void onStop(String utteranceId, boolean interrupted) {
                main.post(() -> requestDuck(false));
            }
        });
        applyVoice();
        ttsReady = true;
    }

    private void applyLanguage() {
        if (tts == null) return;
        int result = tts.setLanguage(ttsLocale);
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
            Log.w(TAG, "TTS voice for " + ttsLocale.toLanguageTag() + " not installed; using the engine default");
        }
    }

    private static AudioAttributes navigationAttributes() {
        return new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
    }

    private void applyVoice() {
        if (tts == null) return;
        tts.setPitch(robotVoice ? 0.7f : 1.0f);
        tts.setSpeechRate(robotVoice ? 1.05f : 1.0f);
    }

    // ------------------------------------------------------------------ JavaScript API

    @JavascriptInterface
    public boolean isAvailable() {
        return isLocalPage();
    }

    @JavascriptInterface
    public boolean hasPermission() {
        return isLocalPage() && hasLocationPermission();
    }

    /** Asks for runtime permission if needed and (re)starts location updates. */
    @JavascriptInterface
    public void requestGps() {
        if (!isLocalPage()) return;
        main.post(() -> {
            if (hasLocationPermission()) {
                startLocation();
            } else if (activity instanceof MainActivity) {
                ((MainActivity) activity).requestLocationPermission();
            }
        });
    }

    @JavascriptInterface
    public boolean hasLocation() {
        return isLocalPage() && last != null;
    }

    /** Latest fix as JSON: lat, lng, accuracy (m), speed (m/s or -1), bearing (deg or -1), time, provider. */
    @JavascriptInterface
    public String getGpsJson() {
        JSONObject json = new JSONObject();
        try {
            json.put("permission", hasLocationPermission());
            Location l = last;
            if (!isLocalPage() || l == null) {
                json.put("hasLocation", false);
                return json.toString();
            }
            json.put("hasLocation", true);
            json.put("lat", l.getLatitude());
            json.put("lng", l.getLongitude());
            json.put("accuracy", l.hasAccuracy() ? l.getAccuracy() : -1);
            json.put("speed", l.hasSpeed() ? l.getSpeed() : -1);
            json.put("bearing", l.hasBearing() ? l.getBearing() : -1);
            json.put("time", l.getTime());
            json.put("provider", l.getProvider());
        } catch (JSONException e) {
            return "{\"hasLocation\":false}";
        }
        return json.toString();
    }

    /** Real battery level from the system (no permission needed). */
    @JavascriptInterface
    public String getBatteryJson() {
        if (!isLocalPage()) return "{}";
        Intent battery = activity.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        JSONObject json = new JSONObject();
        try {
            if (battery == null) return "{}";
            int level = battery.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
            int scale = battery.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
            int status = battery.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
            if (level >= 0 && scale > 0) json.put("level", Math.round(level * 100f / scale));
            json.put("charging", status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL);
        } catch (JSONException e) {
            return "{}";
        }
        return json.toString();
    }

    @JavascriptInterface
    public boolean speak(String text) {
        if (!isLocalPage() || !ttsReady || tts == null || text == null) return false;
        String clean = text.length() > 400 ? text.substring(0, 400) : text;
        return tts.speak(clean, TextToSpeech.QUEUE_FLUSH, null, "cybertruck_tts") == TextToSpeech.SUCCESS;
    }

    @JavascriptInterface
    public void stopSpeech() {
        if (isLocalPage() && tts != null) tts.stop();
    }

    @JavascriptInterface
    public void setRobotVoice(boolean enabled) {
        if (!isLocalPage()) return;
        robotVoice = enabled;
        main.post(this::applyVoice);
    }

    /**
     * Request (on=true) or abandon (on=false) transient audio focus so prompts
     * can duck other apps. Returns true when focus was granted, or when there
     * is no AudioManager (so the page may still play). The mere presence of
     * this method also tells the page that the native DGT proxy is available.
     */
    @JavascriptInterface
    public boolean duckAudio(boolean on) {
        if (!isLocalPage()) return false;
        if (on && isInCall()) return false;
        return requestDuck(on);
    }

    private synchronized boolean requestDuck(boolean on) {
        if (audioManager == null) return true;
        if (!on) {
            if (Build.VERSION.SDK_INT >= 26 && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
                focusRequest = null;
            } else if (Build.VERSION.SDK_INT < 26) {
                audioManager.abandonAudioFocus(null);
            }
            return true;
        }
        if (Build.VERSION.SDK_INT >= 26) {
            if (focusRequest != null) return true; // already ducking
            focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                    .setAudioAttributes(navigationAttributes())
                    .setOnAudioFocusChangeListener(change -> { })
                    .build();
            return audioManager.requestAudioFocus(focusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        }
        int r = audioManager.requestAudioFocus(null, AudioManager.STREAM_MUSIC,
                AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
        return r == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    @JavascriptInterface
    public boolean isInCall() {
        if (!isLocalPage() || audioManager == null) return false;
        int mode = audioManager.getMode();
        return mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION;
    }

    /** Spoken prompts follow the UI language (es-ES, en-GB, fr-FR, de-DE, it-IT). */
    @JavascriptInterface
    public void setTtsLanguage(String tag) {
        if (!isLocalPage() || tag == null || !LANGUAGE_TAG.matcher(tag).matches()) return;
        ttsLocale = Locale.forLanguageTag(tag);
        main.post(this::applyLanguage);
    }

    /** True when a system voice-input screen (e.g. Google) is installed. */
    @JavascriptInterface
    public boolean hasVoiceInput() {
        if (!isLocalPage()) return false;
        Intent probe = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        return !activity.getPackageManager().queryIntentActivities(probe, 0).isEmpty();
    }

    /**
     * Opens the system voice-input screen. The app itself never records audio (no
     * RECORD_AUDIO permission); the text comes back in {@code window.ctOnVoiceResult}.
     */
    @JavascriptInterface
    public void startVoiceInput(String languageTag, String prompt) {
        if (!isLocalPage() || !(activity instanceof MainActivity)) return;
        String lang = languageTag != null && LANGUAGE_TAG.matcher(languageTag).matches() ? languageTag : "es-ES";
        String p = prompt == null ? "" : (prompt.length() > 80 ? prompt.substring(0, 80) : prompt);
        main.post(() -> ((MainActivity) activity).startVoiceRecognition(lang, p));
    }

    /** Opens this app's page in the system settings, e.g. to review permissions. */
    @JavascriptInterface
    public void openAppSettings() {
        if (!isLocalPage() || !(activity instanceof MainActivity)) return;
        main.post(() -> ((MainActivity) activity).openAppSettings());
    }

    /** Keeps the screen on while navigating (no WAKE_LOCK permission needed). */
    @JavascriptInterface
    public void setKeepScreenOn(boolean on) {
        if (!isLocalPage()) return;
        main.post(() -> {
            if (on) {
                activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
    }
}
