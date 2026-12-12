---
title: Troubleshooting & Field Incident Runbook
pillar: operations
status: active
updated: 2026-12-12
sources:
  - apps/api/src/cli.integration.test.ts
  - apps/cli/src/http-client.ts
  - packages/shared/package.json
related:
  - ../04-deployments/linux-server-mini-pc.md
  - ../04-deployments/android-deployment.md
  - ../02-development/testing-and-quality.md
---

# Troubleshooting & Field Incident Runbook

Every entry below documents an actual issue encountered during build/deployment and its verified resolution.

| Symptom | Root Cause | Verified Fix |
|---|---|---|
| **`systemctl reload caddy` failed (`Site addresses cannot end with a curly brace`)** | Missing space before `{` and `/` instead of `.` in `/etc/caddy/Caddyfile` (`sincera/casacam.net{`). | Fix to `sincera.casacam.net {`, run `caddy fmt --overwrite /etc/caddy/Caddyfile`, `caddy validate`, then `systemctl reload caddy`. |
| **Caddy returns 502/403 on Fedora SELinux Enforcing** | SELinux blocks httpd network proxy & unlabeled `/opt/checklist/apps/web/dist`. | Run `setsebool -P httpd_can_network_connect 1`, `chmod o+x /opt/checklist /opt/checklist/apps /opt/checklist/apps/web`, `semanage fcontext -a -t httpd_sys_content_t "/opt/checklist/apps/web/dist(/.*)?"`, and `restorecon -Rv`. |
| **`expo export --platform android` fails on `node:crypto`** | Root `@checklist/shared` entry re-exported `otp.ts` (`node:crypto`). | Node-only OTP helpers live in subpath `@checklist/shared/otp` (`browser-safe.test.ts` guards against regressions). |
| **Cold `npm run build` fails in `apps/cli` (`Cannot find module '@checklist/llm'`)** | Workspace `--workspaces` alphabetical order built `cli` before `llm`/`template-import`. | Root `package.json` `build` script runs packages in explicit topological order first. |
| **Expo Go asks to type URL and opens web/error page** | Expo Go is a dev-only Metro client, not a production web browser or standalone app. | Use Chrome/Safari for `https://sincera.casacam.net`, or install the standalone APK (`com.checklist.field`) built via `build:android:apk`. |
| **Fedora `java -version` shows JRE 25, missing `javac` for Gradle** | Fedora installs OpenJDK 25 headless JRE without `javac`. | Use Temurin JDK 21 in `~/Android/jdk-21` (`JAVA_HOME` + `PATH` configured in `~/.bashrc`). |
| **`adb pair` fails with `protocol fault` or `Connection refused`** | (1) `/usr/bin/adb` daemon version conflicted with SDK `adb`; (2) Android closes the pairing port immediately if you dismiss/leave the pairing popup. | Run `adb kill-server && adb start-server` using `~/Android/Sdk/platform-tools/adb`; keep the pairing popup open while pairing, or use a USB cable (`adb install -r ...`). |
| **`checklist-admin activate` prints `HTTP 400: Validation failed`** | Password under 8 characters (`passwordSchema` requires `min(8)`). | Use an 8+ char password; `apps/cli/src/http-client.ts` now surfaces exact field-level validation details. |
| **PostgreSQL test error `duplicate key ... pg_namespace_nspname_index`** | Two integration test files called `resetTestSchema` concurrently on the same schema. | Each suite uses its own `*_test` schema (`checklist_test`, `checklist_enh_test`, `checklist_cli_test`) + `--no-file-parallelism`. |
