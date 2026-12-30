# PixelDrive R8 / ProGuard keep rules (Capacitor + WebView JS bridge)
-keepattributes *Annotation*,Signature,SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

-keep class com.getcapacitor.** { *; }
-keep class pixeldrive.anantachitta.com.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod <methods>;
}
