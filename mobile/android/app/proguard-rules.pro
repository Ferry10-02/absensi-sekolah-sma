# Keep Google ML Kit & Face Detection classes (used via JNI/reflection in release APK)
-keep class com.google.mlkit.** { *; }
-dontwarn com.google.mlkit.**
-keep class com.google.android.gms.vision.** { *; }
-keep class com.google.android.gms.internal.mlkit_vision_face.** { *; }
-dontwarn com.google.android.gms.internal.mlkit_vision_face.**
-keep class com.google.android.odml.** { *; }
-dontwarn com.google.android.odml.**

# Keep TensorFlow Lite native & Java classes
-keep class org.tensorflow.lite.** { *; }
-keepnames class org.tensorflow.lite.** { *; }
-dontwarn org.tensorflow.lite.**

# Keep Flutter MethodChannel & SIPSI native ML embedder
-keep class id.sch.sipsi.sipsi_student.** { *; }
-keepattributes *Annotation*
-keepattributes Signature
