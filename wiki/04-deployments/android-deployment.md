---
title: Android App Build & Sideloading Guide
pillar: deployments
status: active
updated: 2026-12-21
sources:
  - apps/mobile/package.json
  - apps/mobile/app.json
  - apps/mobile/eas.json
  - apps/mobile/src/services/api-client.ts
related:
  - ios-deployment.md
  - web-deployment.md
  - ../05-operations/troubleshooting-runbook.md
---

# Android App Build & Distribution (`Checklist Field`)

`apps/mobile` compiles into a **standalone native Android APK/AAB** (`com.checklist.field`) targeting `https://sincera.casacam.net`—no Expo Go app or manual server URL typing required.

---

## 1. Local Fedora Build Toolchain (`~/Android/`)
Configured in `~/.bashrc`:
- **JDK:** Eclipse Temurin **JDK 21** at `~/Android/jdk-21` (`JAVA_HOME`)
- **Android SDK:** Command-Line Tools `12.0` at `~/Android/Sdk` (`ANDROID_HOME`, `ANDROID_SDK_ROOT`) with `platform-tools`, `platforms;android-36`, `build-tools;36.0.0`, `cmake;3.22.1`.
- **Expo CNG (`apps/mobile/android/`):** Generated on demand via `expo prebuild` and gitignored so the repo stays clean.

---

## 2. Building a Standalone Release APK
```bash
npm run build:android:apk --workspace=@checklist/mobile
```
This bakes `EXPO_PUBLIC_API_URL=https://sincera.casacam.net`, runs `expo prebuild --platform android --no-install`, and executes `./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a` → outputting `apps/mobile/android/app/build/outputs/apk/release/app-release.apk` (~28 MB).

*(Verified sideloaded and launched via wireless ADB on Pixel 7 Pro `2B211FDH3009TG`. Updated on branch `feat/android-updates` (`T7.27`) with full 4-role parity including dedicated `SysAdminScreen` switching, 7-tab Ops Lead layout matching Web (`Jobs`, `Customers`, `Premises`, `Employees`, `Library`, `Users`, `Inactivity Warnings`), self-service profile, overdue badges, authenticated photo gallery strip, sign-off comments, and `uploadJobPhoto` 401 refresh retry.)*

---

## 3. Sideloading via ADB (USB or Wireless)

```bash
export PATH="$HOME/Android/Sdk/platform-tools:$PATH"

# Option A: USB (fastest, zero pairing timeout)
adb devices -l
adb install -r apps/mobile/android/app/build/outputs/apk/release/app-release.apk
adb shell monkey -p com.checklist.field -c android.intent.category.LAUNCHER 1

# Option B: Wireless Debugging (keep "Pair with device" popup OPEN on phone while running pair!)
adb pair <PHONE_IP>:<PAIR_PORT> <6_DIGIT_CODE>
adb connect <PHONE_IP>:<CONNECT_PORT>
adb install -r apps/mobile/android/app/build/outputs/apk/release/app-release.apk
```

---

## 4. Play Store / EAS Distribution (`apps/mobile/eas.json`)
- **Internal APK (`preview`):** `npx eas build --platform android --profile preview`
- **Google Play Store `.aab` (`production`):** `npx eas build --platform android --profile production`
- Note: Before Play Store upload, generate and securely store a dedicated production upload keystore (rather than the local debug signing config).
