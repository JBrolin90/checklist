# Checklist Field — Native iOS 27 App (SwiftUI & Liquid Glass)

Native **iOS 27 (SDK 27)** SwiftUI client (`com.checklist.field`) built with zero third-party dependencies, strict Swift 6 concurrency, and native **Liquid Glass** chrome (`GlassEffectContainer`, `.glassEffect`, `.buttonStyle(.glass)`, `.buttonStyle(.glassProminent)`, and `.tabBarMinimizeBehavior(.onScrollDown)`).

## Prerequisites (macOS Build Host)
- **Xcode 27** with the **iOS 27 SDK**
- Optional: [XcodeGen](https://github.com/yonaskolb/XcodeGen) if regenerating from `project.yml`

## Syncing Design Tokens & Localization
Design tokens and static `en` / `sv` / `es` translations are generated from the monorepo Single Sources of Truth (`@checklist/ui-design` and `@checklist/shared`):

```bash
# From the repository root
npm run build && npm run ios:sync
```

This updates:
- `ChecklistField/DesignSystem/GeneratedDesignTokens.swift`
- `ChecklistField/Resources/Translations.json`

Do **not** edit those generated files manually.

## Opening, Testing & Archiving in Xcode 27
1. Open `apps/ios/ChecklistField.xcodeproj` in Xcode 27.
2. Select your Apple Developer Team under **Signing & Capabilities** for `ChecklistField`.
3. Select an iOS 27 Simulator or physical iPhone and run (`⌘R`).
4. Run unit tests (`⌘U`) targeting `ChecklistFieldTests` (`SSEFrameParserTests`, `PhotoPurgePlannerTests`, `ChecklistDomainTests`).
5. For TestFlight / App Store Connect distribution: **Product → Archive** → **Distribute App**.

### Optional XcodeGen Regeneration
```bash
cd apps/ios && xcodegen generate
```

## Architecture & Privacy Guarantees
- **iOS 27 Liquid Glass Baseline:** No `UIDesignRequiresCompatibility` key is used; Liquid Glass renders natively across navigation bars, tab bars, sheets, toolbars, badges, and action docks.
- **Token Hygiene:** All hand-written SwiftUI views consume `DesignTokens` (zero hardcoded `#hex` or `Color(red:` literals outside `GeneratedDesignTokens.swift`).
- **Keychain Auth:** Access and refresh tokens live strictly in iOS Keychain (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`). Only non-secret server URL and locale preference use `UserDefaults`.
- **Sandboxed BYOD Photos:** Exception photos are captured via `AVFoundation` directly into private `Application Support/checklist_photos/` (excluded from iCloud backup). `Photos`/`PHPhotoLibrary` is never imported or accessed. Confirmed-synced photos older than 48 hours are automatically purged; unsynced photos are never deleted.
- **Employee Price Privacy:** Employee views never render pricing fields (additionally enforced server-side).
