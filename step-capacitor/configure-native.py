from pathlib import Path
from glob import glob
from shutil import copyfile
import sys
import plistlib


def replace(path, old, new):
    file = Path(path)
    text = file.read_text(encoding="utf-8")
    if old not in text:
        raise ValueError(f"Unexpected Capacitor template: {file}")
    file.write_text(text.replace(old, new), encoding="utf-8")


if sys.argv[1] == "android":
    source, = glob("android/app/src/main/java/**/MainActivity.java", recursive=True)
    java = Path(source)
    package = ".".join(java.parent.parts[5:])
    kotlin = Path("native/MainActivity.kt").read_text(encoding="utf-8")
    java.with_suffix(".kt").write_text(kotlin.replace("jp.takkeelab.healthlog.preview", package), encoding="utf-8")
    java.unlink()
    replace("android/build.gradle", "classpath 'com.android.tools.build:gradle:8.7.2'",
            "classpath 'com.android.tools.build:gradle:8.10.1'\n        classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:2.1.21'")
    replace("android/variables.gradle", "minSdkVersion = 23", "minSdkVersion = 28")
    replace("android/variables.gradle", "compileSdkVersion = 35", "compileSdkVersion = 36")
    replace("android/app/build.gradle", "apply plugin: 'com.android.application'",
            "apply plugin: 'com.android.application'\napply plugin: 'org.jetbrains.kotlin.android'\nkotlin { jvmToolchain(21) }")
    replace("android/app/build.gradle", "dependencies {", """dependencies {
    implementation "androidx.health.connect:connect-client:1.1.0"
    implementation "androidx.lifecycle:lifecycle-runtime-ktx:2.8.7" """)
    manifest = "android/app/src/main/AndroidManifest.xml"
    replace(manifest, "android:allowBackup=\"true\"", "android:allowBackup=\"false\"")
    replace(manifest, "    <application", """    <uses-permission android:name="android.permission.health.READ_STEPS" />
    <queries>
        <package android:name="com.google.android.apps.healthdata" />
    </queries>
    <application""")
    replace(manifest, "        <provider", """        <activity android:name=".StepsPermissionRationale" android:exported="true">
            <intent-filter>
                <action android:name="androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE" />
            </intent-filter>
        </activity>
        <activity-alias android:name=".ViewPermissionUsageActivity"
            android:targetActivity=".StepsPermissionRationale" android:exported="true"
            android:permission="android.permission.START_VIEW_PERMISSION_USAGE">
            <intent-filter>
                <action android:name="android.intent.action.VIEW_PERMISSION_USAGE" />
                <category android:name="android.intent.category.HEALTH_PERMISSIONS" />
            </intent-filter>
        </activity-alias>
        <provider""")
elif sys.argv[1] == "ios":
    # Reuse the existing Swift compilation unit and avoid brittle PBX file IDs.
    app = Path("ios/App/App")
    delegate = app / "AppDelegate.swift"
    with delegate.open("a", encoding="utf-8") as f:
        f.write("\n" + Path("native/DailySteps.swift").read_text(encoding="utf-8"))
    copyfile("native/Steps.entitlements", app / "Steps.entitlements")
    info = app / "Info.plist"
    props = plistlib.loads(info.read_bytes())
    props["NSHealthShareUsageDescription"] = "今日の歩数を表示するため、ヘルスケアの歩数だけを読み取ります。"
    info.write_bytes(plistlib.dumps(props))
    replace(app / "Base.lproj/Main.storyboard", 'customClass="CAPBridgeViewController" customModule="Capacitor"',
            'customClass="StepsViewController" customModuleProvider="target" customModule="App"')
    pbx = "ios/App/App.xcodeproj/project.pbxproj"
    replace(pbx, "IPHONEOS_DEPLOYMENT_TARGET = 14.0;", "IPHONEOS_DEPLOYMENT_TARGET = 17.0;")
    replace(pbx, "CODE_SIGN_STYLE = Automatic;", "CODE_SIGN_STYLE = Automatic;\n\t\t\t\tCODE_SIGN_ENTITLEMENTS = App/Steps.entitlements;")
else:
    raise ValueError("Expected android or ios")
