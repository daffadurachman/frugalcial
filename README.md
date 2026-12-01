# Frugalcial

Open-source, zero-telemetry personal finance and daily spending quota app for Indonesia (`PRD.md` v1.1).

## Architecture

- **Mobile (Primary):** React Native / Expo (TypeScript, Hermes) with local-first `expo-sqlite` (WAL mode) and native Kotlin `NotificationListenerService` + notification-shade `BroadcastReceiver` (no HeadlessJS).
- **Web / PWA (Secondary, Option A):** `expo-sqlite` Web WASM (OPFS) hosted on Cloudflare Pages (`public/_headers`) or Vercel (`vercel.json`) with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. GitHub Pages is unsupported.
- **Privacy & Sync:** Zero telemetry, `expo-updates` disabled, `AD_ID` stripped. Optional `.frugalcial` local encrypted export (JSON v1 + PBKDF2-HMAC-SHA256 >= 210,000 iterations + AES-256-GCM) and optional client-side Google Drive `appDataFolder` sync via OAuth redirect flow.

## Local Development

```bash
npm install
npm test
npm run typecheck
npm run export:web
```

### Android Development Build

Custom `NotificationListenerService` requires an Expo Development Build (cannot run in Expo Go):

```bash
npx expo prebuild --platform android
npx expo run:android
```

On Android 13+ sideloaded APKs, follow the in-app 2-step guide: `App Info -> ⋮ -> Allow restricted settings -> Notification Access`.

### Fork / F-Droid Google OAuth Setup

Android OAuth Client IDs bind to the signing certificate SHA-1. Fork or F-Droid builds must supply their own Google Cloud OAuth Client ID configured solely for `https://www.googleapis.com/auth/drive.appdata`.
