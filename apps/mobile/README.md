# AutovikUA Mobile (Expo / React Native)

Цей додаток використовує спільне ядро `@autovikua/core` (типи, розрахунки, `FUEL.UA`, Zustand-стор, синхронізація з Firestore).

> Папка `apps/mobile` тимчасово не додана до кореневого `workspaces`, щоб не встановлювати великі залежності React Native у веб-контейнері та не уповільнювати деплой на Netlify.

## Запуск локально

1. Додайте `"apps/mobile"` у масив `"workspaces"` у кореневому `package.json`.
2. У корені проєкту виконайте:
   ```bash
   npm install
   ```
3. Створіть `apps/mobile/.env` зі змінними Firebase (`EXPO_PUBLIC_FIREBASE_*` за аналогією з кореневим `.env.example`).
4. Запустіть Expo:
   ```bash
   npm run start --workspace=apps/mobile
   ```

## Що підключити для повної мобільної версії

- **Сховище:** у `src/bootstrap.mobile.ts` замініть `createMemoryStorage()` на `react-native-mmkv` (синхронне сховище).
- **Google-вхід:** підключіть `@react-native-google-signin/google-signin` (або `expo-auth-session`) + `signInWithCredential` у `configurePlatform({ signInWithGoogle })`.
- **Екрани:** додайте UI на React Native + NativeWind (або StyleSheet), використовуючи той самий `useAppStore` і `computeFuelComparison` з `@autovikua/core`.
