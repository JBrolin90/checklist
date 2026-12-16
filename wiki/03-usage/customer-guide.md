---
title: Customer User Guide (Live Tracking & Sign-Off)
pillar: usage
status: active
updated: 2026-12-16
sources:
  - docs/PRD.md
  - apps/web/src/views/CustomerView.tsx
  - apps/mobile/src/screens/CustomerJobsScreen.tsx
related:
  - employee-guide.md
  - ops-lead-guide.md
---

# Customer User Guide (Live Tracking & Sign-Off)

Customers can follow cleaning progress at their site(s) from either the **Web portal** (`https://sincera.casacam.net`) or the **Checklist Field** mobile app.

---

## 1. Account Activation & Scope
- Your Operation Lead invites your account linked to your **Customer record** and gives you your `username` + single-use **8-character oral OTP**.
- Activate once (setting a password of at least 8 characters) and select your preferred language (`en`, `sv`, or `es`).
- You only ever see jobs belonging to your own customer account and sites.

---

## 2. Live Progress Tracking
- **Collapsible Rooms & Price Summary:** Checklist items are grouped into collapsible room cards with live completion counters, translated instructions/prerequisites, estimated duration, and your job's RUT/VAT price breakdown (`priceSnapshot`) when configured.
- **Auto-Refresh + Timestamp:** Your active job view automatically refreshes every **20 seconds** (within the 15–30s NFR) and displays a visible **`Last refreshed: HH:MM:SS`** timestamp plus a manual **Refresh** button.
- **Translated Notes with "Show Original":** Any note written by cleaning staff (e.g., in Spanish or Swedish) is automatically translated into your language, with a **Show original** toggle on each note.
- **Exception Photos:** View any JPEG exception photos attached by staff during the visit.

---

## 3. Optional Customer Sign-Off
- Whether a customer/site/job requires sign-off is configured by the Operation Lead.
- **Conditional Visibility:** If sign-off is **disabled**, no sign-off button is rendered at all.
- **Signing Off:** When sign-off is **enabled** (and the job is in `in_progress` or `awaiting_signoff`), a **Sign Off Job** button appears on **your own device** (Web or Mobile). Tapping it marks the job `completed` with your user ID and timestamp.
