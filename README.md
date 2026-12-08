# Wavie — Creator Hoodie Studio & Marketplace (React Native / Expo)

**Wavie** is a mobile hoodie design studio and creator marketplace built with **Expo SDK 58**, **Expo Router**, **TypeScript**, **Nhost Auth**, and **TanStack Query**.

> The Expo / React Native project lives inside [`FinanceTracker/`](./FinanceTracker).

---

## Android APK Download & Cloud Deployment

- **Direct APK Download:** [Download Wavie Android APK (v1.0.0, version code 2)](https://expo.dev/artifacts/eas/7eqZotY7b2iYCERU9va8f5hDZM-ETV8J5cANiScjOJM.apk)
- **EAS Build Page:** [View EAS Build (`04b4cdb3-2eb5-46df-aa51-fc3797fdb161`)](https://expo.dev/accounts/egor08/projects/wavie/builds/04b4cdb3-2eb5-46df-aa51-fc3797fdb161)
- The APK link downloads an installer; download and install it on an Android device to open the app.
- **Live Cloud Web & API (EAS Hosting):** [https://wavie.expo.app](https://wavie.expo.app) (`GET /api/health` verified)
- **Package ID:** `com.egorgrebennykov.wavie` · **Build Profile:** `preview` (`internal`, `buildType: apk`, `EXPO_PUBLIC_WAVIE_API_URL=https://wavie.expo.app`)

---

## Installation & Running the Project

```bash
cd FinanceTracker
npm install
npm run web      # Starts Expo Web (8081) + Wavie API server (8082)
# or for mobile (Expo Go):
npx expo start
```

- Press `a` for Android Emulator, `i` for iOS Simulator, or scan the QR code with **Expo Go**.
- **Authentication:** All users sign in or register through **Nhost Auth** (email + password, RS256 JWTs verified against Nhost JWKS on the backend). Production builds do **not** include hardcoded test accounts or mock sessions. For local development only, you may optionally set `EXPO_PUBLIC_ENABLE_DEV_DEMO=true` with a real Nhost test account in `FinanceTracker/.env.local` (see [`FinanceTracker/.env.example`](./FinanceTracker/.env.example)).

---

## Production Deployment & Environment Configuration

### Required Backend Variables (Render / Node Host — never bundled in mobile app)
Configured via [`render.yaml`](./render.yaml) (secrets marked `sync: false`, never committed to Git):
- `NODE_ENV=production`
- `DATABASE_URL` — **Required in production.** PostgreSQL connection string (e.g., from **Nhost Dashboard → Settings → Database**). If missing or unreachable in production, `wavie-api-server.mjs` fails fast (`exit 1`) and never silently falls back to ephemeral JSON files. Schema initialization is non-destructive (`CREATE TABLE IF NOT EXISTS`).
- `EXPO_PUBLIC_NHOST_AUTH_URL` (or `EXPO_PUBLIC_NHOST_SUBDOMAIN` + `EXPO_PUBLIC_NHOST_REGION`) — Used by the backend to fetch Nhost's RS256 JWKS (`/.well-known/jwks.json`) for JWT verification.

### Required Client / EAS Build Variables (`FinanceTracker/eas.json` / `.env`)
- `EXPO_PUBLIC_WAVIE_API_URL` — Public HTTPS URL of the deployed Wavie API.
- `EXPO_PUBLIC_NHOST_SUBDOMAIN`, `EXPO_PUBLIC_NHOST_REGION`, `EXPO_PUBLIC_NHOST_AUTH_URL`, `EXPO_PUBLIC_NHOST_GRAPHQL_URL`, `EXPO_PUBLIC_NHOST_STORAGE_URL`.
- **Security Note:** No service-role keys, database passwords, or admin secrets are ever placed in the mobile/web bundle.

### Server-Side Security & Data Integrity
- **JWT & RBAC (`FinanceTracker/scripts/wavie-auth.mjs`):** Cryptographic RS256 JWKS verification on every protected route; rejects missing, malformed, unsigned, or expired tokens (`401`); enforces server-side Admin RBAC (`403`) on `/api/privileged/panel` and ownership checks on hoodie mutations.
- **Orders, Coupons & Royalties (`FinanceTracker/scripts/wavie-orders.mjs`, `wavie-db.mjs`):** Server-side catalog price & stock validation, coupon rule/expiry/limit verification, trusted creator royalty calculation (10%), atomic PostgreSQL transactions (`BEGIN`/`COMMIT`/`ROLLBACK` with `FOR UPDATE` row locks), and `Idempotency-Key` replay protection.

---

## Functional Guide

### 1. Project Overview
- **Application Name:** Wavie
- **Application Category / Topic:** E-Commerce / Custom Hoodie Design Studio & Creator Marketplace
- **Main Purpose:**
  Wavie lets users design custom hoodies on a 1200×1200 HD interactive canvas (freehand brushes, 16 streetwear/Google fonts, multi-photo layers, reorderable layer stack, Figma-style magnetic alignment guides, solid/gradient fabrics) and publish their designs to the community store to earn a **fixed 10% creator royalty** on every sale. All published hoodies automatically include all sizes (**XS – XXL**). Privileged accounts (`VIP`, `Admin`, `Developer`) also have access to a 6-tab **Privileged Control Panel** with user/role management, orders, flexible promo coupons, and an EUR unit/batch pricing economics calculator.

### 2. User Access & Permissions
- **Guest (Not Authenticated):**
  - Only the `(auth)` stack is accessible — **Login** (`/(auth)/login`) and **Register** (`/(auth)/register`). Strict `<Stack.Protected guard={isAuthenticated}>` guards block access to internal screens without an active session.
- **Authenticated User (`status: 'user'`):**
  - Main tabs (`/(tabs)`): **Hoodies** (2-column Marketplace), **Design** (Interactive Hoodie Studio), **Bag** (Shopping Bag + Promo Coupons + Order Submission), and **Wavie Club** (Profile, Biometric Action Lock, Creator Wallet & Royalties).
  - Details & CRUD screens: **Piece Details** (`/product/[id]`), **Collection Lookbook** (`/collection/[slug]` via the category pill on Piece Details), **New Hoodie** (`/product/manage`), and **Edit Piece** (`/product/edit/[id]`).
- **Privileged User (`status: 'privileged'`, roles: `VIP`, `Admin`, `Developer`):**
  - Full access to the **Privileged Control Panel** (`/privileged`) with 6 tabs: **Users**, **Privileged**, **Products**, **Orders**, **Coupons**, and **Pricing €**.

### 3. Authentication & Session Handling
- **Authentication Flow:**
  1. On startup, `AuthProvider` holds the splash screen (`isHydrated = false`) while checking `expo-secure-store` for a persisted session.
  2. Login and Registration validate input, send credentials to Nhost Auth over HTTPS, and persist the returned session securely.
  3. On logout, `SecureStore` clears the session and `<Stack.Protected>` immediately returns the user to `/(auth)/login`.
- **Session Persistence:**
  - Stored securely via **`expo-secure-store`** (`WHEN_UNLOCKED_THIS_DEVICE_ONLY` — never `AsyncStorage`), providing automatic login and token refresh on app restart.

### 4. Navigation Structure
- **Root Navigation (`FinanceTracker/src/app/_layout.tsx`):** Root `Stack` with `<Stack.Protected>` guards for `(auth)`, authenticated screens, and `/privileged`.
- **Auth Navigation (`FinanceTracker/src/app/(auth)/_layout.tsx`):** Dedicated `Stack` for Login and Register.
- **Main Navigation (`FinanceTracker/src/app/(tabs)/_layout.tsx`):** 4-tab bottom `Tabs` navigator (**Hoodies**, **Design**, **Bag** with live badge, **Wavie Club**).
- **Dynamic Routes (3):** `/product/[id]`, `/product/edit/[id]`, and `/collection/[slug]`.

### 5. List → Details Flow
- **List Screen (`FinanceTracker/src/app/(tabs)/index.tsx`):** 2-column `FlatList` of community-designed hoodies with live search, `RefreshControl` pull-to-refresh, and loading/error/empty states.
- **Details Screen (`FinanceTracker/src/app/product/[id].tsx`):** Reads `id` via `useLocalSearchParams`, loads hoodie details, lets users open the category collection (`/collection/[slug]`), pick a size (**XS – XXL**), add to bag, favorite, edit (`/product/edit/[id]`), or delete.

### 6. Data Source & Backend
- **Backend:** **Nhost Auth** + **Wavie REST API** (`FinanceTracker/scripts/wavie-api-server.mjs`, configured via `EXPO_PUBLIC_WAVIE_API_URL` in production) managed with `@tanstack/react-query`.
- **CRUD Operations:** Full `GET` (list & detail), `POST` (publish custom hoodies, orders, users, coupons), `PATCH/PUT` (edit hoodie details, update user roles & order statuses), and `DELETE` (remove hoodies, users, coupons), with explicit error reporting and retry states.

### 7. Forms & Validation
- **Forms:** Login, Registration, Product Create/Edit, Custom Hoodie Studio (Publish/Order), Shopping Bag (Promo Codes), and Privileged Panel forms.
- **Non-Text Inputs:** `@react-native-community/slider` (RGB, brush size/opacity, scale/rotation, price), `Switch` (Biometric Action Lock, Featured toggle, VAT toggles), custom segmented pickers, and interactive touch/mouse drawing canvas.
- **Validation (`FinanceTracker/src/utils/validation.ts`):** Email (required + regex), Password (required + min 9 chars + letters & numbers + confirmation match), Studio Hoodie Name (required + 3–60 chars + alphanumeric) & Retail Price (required + numeric + 15–500 €), and Product Form rules.
- **Keyboard & Safe Area:** `KeyboardAvoidingView`, `ScrollView` (`keyboardShouldPersistTaps="handled"`), `SafeAreaView`, and `StatusBar`.

### 8. Native Device Features
- **Camera & Photo Library (`expo-image-picker`):** Upload multiple custom photos onto hoodies in Studio, update profile avatar via camera/gallery, and attach garment images (configured with iOS `infoPlist` and Android `CAMERA` / `READ_MEDIA_IMAGES` permissions in `app.json`).
- **Biometrics (`expo-local-authentication`):** Face ID / Fingerprint **Biometric Action Lock** toggle in Profile (`Wavie Club`) to guard destructive actions such as deleting published hoodies.
- **Haptics (`expo-haptics`):** Tactile feedback on interactions and favorites.
