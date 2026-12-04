# Wavie — Creator Hoodie Studio & Marketplace (React Native / Expo)

**Wavie** is a mobile hoodie design studio and creator marketplace built with **Expo SDK 58**, **Expo Router**, **TypeScript**, **Nhost**, and **TanStack Query**. Users can design custom hoodies from scratch (solid/gradient fabrics, freehand drawing, 16 fonts, multi-photo layers, Photoshop-style layer ordering, direct hand move/rotate/resize) and either order them or publish them to the marketplace to earn creator royalties on every sale.

---

## Android APK Download

- **Direct APK Download:** [Download Wavie Android APK (v1.0.0)](https://expo.dev/artifacts/eas/B1a5ZCq0h05XrwitkHhOLGiKi5VDK8BoG6t9uIMHP80.apk)
- **EAS Build Page:** [View EAS Build (`ef301f4c-e661-4d47-b138-206da5a3b00f`)](https://expo.dev/accounts/egor08/projects/wavie/builds/ef301f4c-e661-4d47-b138-206da5a3b00f)
- **Package ID:** `com.egorgrebennykov.wavie` · **Profile:** `preview` (`internal`, `buildType: apk`)

---

## Installation & Running the Project

```bash
cd FinanceTracker
npm install
npm run web      # Starts Expo Web (8081) + local Wavie API server (8082)
# or for mobile:
npx expo start
```

- Press `a` for Android Emulator, `i` for iOS Simulator, or scan the QR code with **Expo Go**.
- **Test Privileged Account:** Username `test_vip_1` / Password `test_vip_1` (or tap **★ Dev: fill test_vip_1** on the Login screen, or register a new account).

---

## Functional Guide

### 1. Project Overview
- **Application Name:** Wavie
- **Application Category / Topic:** E-Commerce / Custom Hoodie Design Studio & Creator Marketplace
- **Main Purpose:**
  Wavie lets users design custom hoodies with an interactive mobile/web canvas (freehand brushes, 16 Google/streetwear fonts, multi-photo layers, reorderable layer stack, solid/gradient fabrics) and publish their designs to the community store to earn 10–25% creator royalties on every sale. Privileged accounts (`VIP`, `Admin`, `Developer`) also have access to a 6-tab **Privileged Control Panel** with user/role management, orders, flexible promo coupons, and an EUR unit/batch pricing economics calculator.

### 2. User Access & Permissions
- **Guest (Not Authenticated):**
  - Only the `(auth)` stack is accessible — **Login** (`/(auth)/login`) and **Register** (`/(auth)/register`). Strict `<Stack.Protected guard={isAuthenticated}>` guards prevent manual navigation to internal screens without an active session.
- **Authenticated User (`status: 'user'`):**
  - Main tabs (`/(tabs)`): **Hoodies** (Marketplace), **Design** (Interactive Hoodie Studio), **Bag** (Shopping Bag + Promo Coupons), and **Wavie Club** (Profile + Creator Wallet & Royalties).
  - Details & CRUD screens: **Piece Details** (`/product/[id]`), **Collection Lookbook** (`/collection/[slug]`), **New Hoodie** (`/product/manage`), and **Edit Piece** (`/product/edit/[id]`).
- **Privileged User (`status: 'privileged'`, roles: `VIP`, `Admin`, `Developer`):**
  - Full access to the **Privileged Control Panel** (`/privileged`) with 6 tabs: **Users**, **Privileged**, **Products**, **Orders**, **Coupons**, and **Pricing €**.

### 3. Authentication & Session Handling
- **Authentication Flow:**
  1. On startup, `AuthProvider` keeps the splash screen visible (`isHydrated = false`) while checking `expo-secure-store` for a persisted session.
  2. Login and Registration validate input, hash passwords client-side with SHA-256 (`expo-crypto`), authenticate via Nhost Auth, and persist the session securely.
  3. On logout, `SecureStore` clears the session and `<Stack.Protected>` immediately returns the user to `/(auth)/login`.
- **Session Persistence:**
  - Stored securely via **`expo-secure-store`** (Keychain on iOS / EncryptedSharedPreferences on Android — never `AsyncStorage`), providing automatic login on app restart.

### 4. Navigation Structure
- **Root Navigation (`src/app/_layout.tsx`):** Root `Stack` with `<Stack.Protected>` guards for `(auth)`, authenticated app screens, and `/privileged`.
- **Main Navigation (`src/app/(tabs)/_layout.tsx`):** 4-tab bottom `Tabs` navigator (**Hoodies**, **Design**, **Bag** with live count badge, **Wavie Club**).
- **Dynamic Routes:** `/product/[id]`, `/product/edit/[id]`, and `/collection/[slug]`.

### 5. List → Details Flow
- **List Screen (`src/app/(tabs)/index.tsx`):** 2-column `FlatList` of community-designed hoodies with search, category filter chips, and `RefreshControl` pull-to-refresh.
- **Details Screen (`src/app/product/[id].tsx`):** Reads `id` via `useLocalSearchParams`, loads hoodie details, lets users pick a size (`XS`–`XL`), add to bag, favorite, edit, or delete.

### 6. Data Source & Backend
- **Backend:** **Nhost Cloud** (Auth + GraphQL Postgres) + local project storage API (`scripts/wavie-api-server.mjs`) managed with `@tanstack/react-query`.
- **CRUD Operations:** Full `GET` (list & detail), `POST` (create/publish custom hoodies, orders, users, coupons), `PATCH/PUT` (edit hoodie, update user roles & order statuses), and `DELETE` (remove hoodies, users, coupons), with loading, error, and empty UI states.

### 7. Forms & Validation
- **Forms:** Login (`/(auth)/login`), Registration (`/(auth)/register`), Product Create/Edit (`src/components/product-form.tsx`), Custom Hoodie Studio (`/(tabs)/studio`), Privileged Panel forms (Users, Flexible Coupons, EUR Pricing Calculator).
- **Non-Text Inputs:** `@react-native-community/slider` (RGB, brush size/opacity, scale/rotation, price), `Switch` (VAT/Input VAT toggles, featured toggle), custom segmented pickers, and interactive touch/mouse drawing canvas.
- **Validation (`src/utils/validation.ts`):** Email (required + regex), Password (required + min length + letters & numbers + confirmation match), Product title/price/stock rules.
- **Keyboard & Safe Area:** `KeyboardAvoidingView`, `ScrollView` (`keyboardShouldPersistTaps="handled"`), `SafeAreaView`, and `StatusBar`.

### 8. Native Device Features
- **Camera & Photo Library (`expo-image-picker`):** Upload multiple custom photos onto the hoodie in Studio, update profile avatar, and attach garment images.
- **Biometrics (`expo-local-authentication`):** Face ID / Fingerprint verification support.
- **Haptics (`expo-haptics`):** Tactile feedback on buttons and favorites.
