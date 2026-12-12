---
title: iOS App Build & Distribution Guide (Expo EAS)
pillar: deployments
status: active
updated: 2026-12-12
sources:
  - apps/mobile/app.json
  - apps/mobile/eas.json
  - docs/PRD.md
related:
  - android-deployment.md
  - ../03-usage/employee-guide.md
---

# iOS App Build & Distribution (`Checklist Field`)

The same unified `apps/mobile` codebase targets iOS (`com.checklist.field`, native UIKit navigation, iOS Keychain via `expo-secure-store`, `NSCameraUsageDescription` configured in [app.json](../../apps/mobile/app.json)).

---

## 1. Building iOS from Fedora Linux (No Mac Required)
Because Apple requires macOS/Xcode for iOS compilation, use **Expo EAS Build** (configured in [eas.json](../../apps/mobile/eas.json)) to compile signed `.ipa` binaries in Expo's cloud directly from your Fedora workstation:

1. **Prerequisites:**
   - An **Apple Developer Program** membership (\$99/year).
   - An **Expo account** (`npx eas-cli login`).
2. **Pre-configured Production URL:** Both `preview` and `production` profiles in `eas.json` set `EXPO_PUBLIC_API_URL=https://sincera.casacam.net`.

---

## 2. Build & Distribution Workflows

```bash
cd apps/mobile

# 1. Internal Ad-Hoc / Simulator / TestFlight build
npx eas build --platform ios --profile production

# 2. Submit to App Store Connect / TestFlight
npx eas submit --platform ios --latest
```

### Recommended BYOD Rollout Path
1. **Internal Beta (TestFlight):** Invite employees, Operation Leads, and pilot customers via TestFlight links (zero App Store public listing required, supports up to 10,000 external testers).
2. **Production Distribution:** Publish publicly or as an **Unlisted App** on the Apple App Store (unlisted links work cleanly for BYOD cleaning staff without showing up in public search).
3. **Verification Checklist on iOS:** Confirm camera permission prompt (`NSCameraUsageDescription`), Keychain token persistence across app restarts, safe-area insets on notched iPhones, and private sandbox photo storage (`expo-file-system` `documentDirectory`, never `MediaLibrary`).
