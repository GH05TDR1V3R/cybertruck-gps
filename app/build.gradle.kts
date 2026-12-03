import java.util.Properties

plugins {
    id("com.android.application")
}

// Release signing: environment variables (CI) take precedence over a local,
// git-ignored keystore.properties (see keystore.properties.example).
val envStoreFile = System.getenv("CT_KEYSTORE_FILE")
val envStorePassword = System.getenv("CT_KEYSTORE_PASSWORD")
val envKeyAlias = System.getenv("CT_KEY_ALIAS")
val envKeyPassword = System.getenv("CT_KEY_PASSWORD") ?: envStorePassword
val hasEnvSigning = !envStoreFile.isNullOrBlank()
        && !envStorePassword.isNullOrBlank()
        && !envKeyAlias.isNullOrBlank()
        && !envKeyPassword.isNullOrBlank()

val keystorePropsFile = rootProject.file("keystore.properties")
val keystoreProps = Properties().apply {
    if (keystorePropsFile.exists()) keystorePropsFile.inputStream().use { load(it) }
}
val hasFileSigning = !hasEnvSigning && keystorePropsFile.exists() &&
    listOf("storeFile", "storePassword", "keyAlias", "keyPassword").all { !keystoreProps.getProperty(it).isNullOrBlank() }
val hasReleaseKeystore = hasEnvSigning || hasFileSigning

android {
    namespace = "io.github.gh05tdr1v3r.cybertruckgps"
    compileSdk = 35

    defaultConfig {
        applicationId = "io.github.gh05tdr1v3r.cybertruckgps"
        minSdk = 24
        targetSdk = 35
        versionCode = 11
        versionName = "1.6.4"
    }

    signingConfigs {
        if (hasReleaseKeystore) {
            create("release") {
                if (hasEnvSigning) {
                    storeFile = file(envStoreFile!!)
                    storePassword = envStorePassword
                    keyAlias = envKeyAlias
                    keyPassword = envKeyPassword
                } else {
                    storeFile = file(keystoreProps.getProperty("storeFile"))
                    storePassword = keystoreProps.getProperty("storePassword")
                    keyAlias = keystoreProps.getProperty("keyAlias")
                    keyPassword = keystoreProps.getProperty("keyPassword")
                }
            }
        }
    }

    buildTypes {
        getByName("debug") {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
        getByName("release") {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (hasReleaseKeystore) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = false
    }
}
