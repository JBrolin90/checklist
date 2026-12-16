---
title: Employee User Guide (Field & Cleaning Staff)
pillar: usage
status: active
updated: 2026-12-16
sources:
  - docs/PRD.md
  - apps/mobile/src/screens/EmployeeHomeScreen.tsx
  - apps/mobile/src/screens/EmployeeJobScreen.tsx
  - apps/mobile/src/services/photo-sandbox.ts
related:
  - customer-guide.md
  - ops-lead-guide.md
  - ../05-operations/security-and-privacy.md
---

# Employee User Guide (Field & Cleaning Staff)

Employees use the standalone **Checklist Field** app (Android/iOS) on personal devices (BYOD), or the Web portal at `https://sincera.casacam.net`.

---

## 1. First-Time Activation (Oral OTP)
1. Your Operation Lead gives you your **username** and a single-use **8-character OTP** verbally (e.g., `2S2RRQDE` — no `0/O/1/I`).
2. Open **Checklist Field** (server URL defaults to `https://sincera.casacam.net` — no typing needed).
3. Switch to the **Activate with OTP** tab, enter your `username`, `OTP`, and choose a password (**minimum 8 characters**).
4. Your credentials/tokens are saved automatically in OS secure storage (Android Keystore / iOS Keychain), so you stay signed in across shifts.

---

## 2. Language & Daily Shift Pre-Fetch
- **Language:** Defaults to your phone's display language and can be switched anytime between **English (`en`)**, **Swedish (`sv`)**, and **Spanish (`es`)**. Both the UI and every checklist item/job type appear in your chosen language.
- **Today's Jobs:** Opening the app calls `GET /api/v1/my-jobs/today`, pre-generating and loading **all jobs assigned to you today**. You only see jobs assigned to you (least privilege).

---

## 3. Executing a Job On-Site
- **Collapsible Room Cards & Guidance:** Checklist items are grouped into collapsible room/section cards showing per-room progress (`4/7`) and estimated minutes, with subtle frequency badges (`Vid behov` / `Tillägg` / cadence) and translated operational instructions and customer prerequisites.
- **Start / Stop Time Tracking & Estimated Duration:** View total `estimatedMinutes` alongside your Start/Stop timer (pricing details are never exposed in employee views). Tap **Start** when you begin cleaning and **Stop** when finished.
- **Real-Time Peer Sync:** Multiple crew members can work the same checklist simultaneously. Whenever a peer checks/unchecks an item, adds a note, or uploads a photo, your screen updates immediately via SSE.
- **Checkboxes:** Tap any checklist row (large `>= 56px` touch target) to complete or uncomplete it in V1. Every toggle is audited with actor and timestamp. If the translation server is unreachable for an uncached item, the original text displays with a subtle untranslated indicator so work never stops.
- **Notes (Append-Only):** Add notes to report special conditions (automatically translated for Operation Leads and Customers).
- **Exception Photos (BYOD Sandboxed & Immutable):**
  - Photos are only needed when something unexpected happens.
  - Captured images are compressed to JPEG (`maxWidth: 1600`, quality `0.72`) inside the app's **private sandboxed directory**—they **never appear in your personal camera roll**.
  - Once uploaded, photos **cannot be deleted/withdrawn** by employees.
  - Local copies are auto-purged after **48 hours ONLY if server-confirmed synced**. If any unsynced photos remain, a warning banner alerts you.
