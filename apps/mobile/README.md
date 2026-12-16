# `@bell2bite/mobile` — Expo React Native (Android & iOS)

Single mobile codebase sharing `@bell2bite/contracts`, `@bell2bite/api-client`, `@bell2bite/domain`, `@bell2bite/design-tokens`, and `@bell2bite/mobile-ui` with the rest of the Bell2Bite monorepo.

## Local Development (Low-Disk-Usage Workflow)

1. Start the shared Mock Core API (no DB required) or live Core API from the repository root:
   ```bash
   npm run mock:api       # http://localhost:4010
   # or
   npm run dev:core-api   # http://localhost:4000
   ```
2. Copy `apps/mobile/.env.example` to `apps/mobile/.env.local`.
   - When testing on a **physical Android or iOS device** on the same Wi-Fi, set `EXPO_PUBLIC_CORE_API_URL=http://<YOUR_PC_LAN_IP>:4000` (or `:4010`), or switch it inside the Sign-In screen's **Developer API Target** panel.
3. Install dependencies when sufficient disk space (~1.5 GB free) is available, or run via GitHub Actions / Expo EAS cloud:
   ```bash
   npm install
   npm --workspace=@bell2bite/mobile run start
   ```

## EAS Cloud Builds (Recommended — Zero Android Studio / Xcode Required Locally)

Linked Expo Project ID: `e7a6aa95-b76d-4e8f-a5b8-a9f82b74305c` (configured as the default in [app.config.ts](./app.config.ts)).

Configure `EXPO_PUBLIC_CORE_API_URL` for `preview` and `production` (never `localhost`):

### Option 1 — Trigger via GitHub Actions (Zero Local Disk Usage)
1. Add `EXPO_TOKEN` (from Expo Account Settings → Access Tokens) under GitHub **Settings → Secrets and variables → Actions**.
2. Add `EXPO_PUBLIC_CORE_API_URL` (HTTPS staging/tunnel URL) under GitHub Variables/Secrets or pass it when running **BELL2BITE EAS Cloud Build** (`.github/workflows/eas-build.yml`).
3. Note: on Expo's build VMs, `eas-build-post-install` automatically builds shared workspace packages via `npm --prefix ../.. run build:shared`.

### Option 2 — Trigger from Local CLI (Requires Monorepo `node_modules` Installed)
```bash
npm install --global eas-cli
eas login

cd apps/mobile
eas build --platform android --profile preview
eas build --platform ios --profile preview
```

## Architecture & Safety Guarantees

- **Zero duplicated business rules**: Meal windows, Open Table seat locking, and CRAVEGRAPH cohort suppression (`>= 10`) are enforced exclusively by `services/core-api`.
- **Secure token storage**: Bearer JWTs are stored in `expo-secure-store` (native Keychain / EncryptedSharedPreferences), never plaintext `AsyncStorage`.
- **Offline honesty**: Non-sensitive query snapshots are cached locally per user and clearly badged when offline or stale—never presenting cached prices, availability, or ETAs as live.
- **No localhost in release**: `app.config.ts` throws at build time if `staging` or `production` points to `localhost`, `127.0.0.1`, or `10.0.2.2`.
