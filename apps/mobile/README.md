# AutovikUA Mobile (Expo / React Native)

Повна мобільна версія AutovikUA на базі Expo SDK 53, яка використовує спільне ядро `@autovikua/core` (типи, розрахунки, `FUEL.UA`, Zustand-стор, синхронізація з Firestore).

## Що вже реалізовано

- **4 екрани:** Розрахунок (`CalculatorScreen`), Заправки (`RefuelsScreen`), Сервіс / ТО (`ServiceScreen`), Окупність ГБО з SVG-графіком (`PaybackScreen`).
- **4 модальні вікна:** Швидке додавання/редагування заправок і ТО (`QuickAddModal` з `FUEL.UA`), Гараж авто (`VehicleModal`), Пресети АЗС (`StationModal`, чернеткове редагування по «Оновити»), Профіль/хмарна синхронізація/тема (`SettingsModal`).
- **Світла й темна теми**, спільна палітра з веб-версією.
- **Локальна персистентність:** `AsyncStorage` із синхронним кешем (`hydrateMobileStorage`), що ініціалізується до підключення Firebase Auth.
- **Monorepo-конфігурація:** `metro.config.js` та `babel.config.js` налаштовані на імпорт `@autovikua/core`.

> Папка `apps/mobile` свідомо не додана до кореневого `"workspaces"`, щоб не встановлювати важкі залежності React Native у веб-контейнері та не сповільнювати деплой на Netlify.

## Запуск локально

1. Додайте `"apps/mobile"` у масив `"workspaces"` у кореневому `package.json`.
2. У корені проєкту виконайте:
   ```bash
   npm install
   ```
3. Скопіюйте `apps/mobile/.env.example` у `apps/mobile/.env` і вставте значення з вашого Firebase-проєкту (`EXPO_PUBLIC_FIREBASE_*`).
4. Перевірте типи та запустіть Expo:
   ```bash
   npm run typecheck --workspace=apps/mobile
   npm run start --workspace=apps/mobile
   ```

## Нативний Google Sign-In

У `src/bootstrap.mobile.ts` підготовано точку інтеграції `configurePlatform({ signInWithGoogle })`. Щоб увімкнути вхід Google на iOS/Android:

- Встановіть `@react-native-google-signin/google-signin` (або `expo-auth-session`), отримайте `idToken` та передайте його у `signInWithCredential(auth, GoogleAuthProvider.credential(idToken))`.
- Для EAS Build створіть dev-client (`npx expo run:android` / `npx expo run:ios`).
