# Keep the JavaScript bridge methods called from the WebView.
-keepclassmembers class io.github.gh05tdr1v3r.cybertruckgps.GpsBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
