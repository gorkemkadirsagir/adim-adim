plugins { id("com.android.application") }

android {
    namespace = "com.adimadim.yasam"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.adimadim.yasam"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "2.0"
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            // Kolay kurulum için release APK da debug anahtarıyla imzalanır.
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
