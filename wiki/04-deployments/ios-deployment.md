---
title: iOS App Build & Distribution Guide (Native SwiftUI & Liquid Glass, iOS 27)
pillar: deployments
status: active
updated: 2026-12-21
sources:
  - apps/ios/project.yml
  - apps/ios/ChecklistField/Info.plist
  - apps/ios/README.md
  - scripts/sync-ios-assets.mjs
  - docs/PRD.md
related:
  - android-deployment.md
  - ../03-usage/employee-guide.md
  - ../01-overview/decisions-adr.md
---

# iOS App Build & Distribution (`Checklist Field` — iOS 27 SDK)

The primary iOS client is now a native **SwiftUI + Liquid Glass** application targeting **iOS 27.0 (SDK 27)** and **Swift 6.0** (`apps/ios/`, bundle ID `com.checklist.field`), with zero third-party dependencies.

> **Legacy Expo Fallback:** `apps/mobile` (Expo SDK 58) remains in the monorepo for Android (`arm64-v8a` APK) and can still produce legacy iOS builds via EAS (`apps/mobile/eas.json`) if needed.

---

## 1. Syncing Design Tokens & Localization (Linux or macOS)

Before opening Xcode or archiving, regenerate Swift design tokens and bundled `en`/`sv`/`es` translations from `@checklist/ui-design` and `@checklist/shared`:

```bash
npm run build && npm run ios:sync
```

This updates:
- [GeneratedDesignTokens.swift](../../apps/ios/ChecklistField/DesignSystem/GeneratedDesignTokens.swift)
- [Translations.json](../../apps/ios/ChecklistField/Resources/Translations.json)

---

## 2. Building, Testing & Archiving on macOS (Xcode 27)

1. **Open the Project:**
   Open [ChecklistField.xcodeproj](../../apps/ios/ChecklistField.xcodeproj) in **Xcode 27** (uses `objectVersion = 77` and `PBXFileSystemSynchronizedRootGroup`).
   If regenerating the project file, run `cd apps/ios && xcodegen generate` using [project.yml](../../apps/ios/project.yml).
2. **Signing & Capabilities:**
   Select your Apple Developer Team (\$99/year program) under **ChecklistField → Signing & Capabilities**.
3. **Run & Verify on Simulator / Device (`⌘R`):**
   Default API URL is `https://sincera.casacam.net` (editable on the sign-in screen under *Server URL*).
4. **Unit Tests (`⌘U`):**
   Runs `ChecklistFieldTests` (`SSEFrameParserTests`, `PhotoPurgePlannerTests`, `ChecklistDomainTests`).
5. **TestFlight & App Store Connect:**
   Choose **Product → Archive** → **Distribute App** → **App Store Connect** (TestFlight internal/external beta or Unlisted App Store link for BYOD cleaning staff).

---

## 3. iOS 27 Liquid Glass & Privacy Checklist
- **No Compatibility Opt-Out:** `UIDesignRequiresCompatibility` is intentionally omitted (ignored by SDK 27). Verify readability across iOS 27 user transparency slider settings.
- **Keychain Storage:** Verify access/refresh tokens persist across restarts inside iOS Keychain (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`).
- **Camera & Sandbox Hygiene:** Confirm localized `NSCameraUsageDescription` prompt (`en`/`sv`/`es`), JPEG compression (`1600px`, `0.72`), private `Application Support/checklist_photos/` storage (excluded from backup), zero Photos app/camera roll entries, and 48-hour purge of server-confirmed synced files only.
