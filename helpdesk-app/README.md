# EagleView Help Desk (mobile app)

Expo + TypeScript, Expo Router, NativeWind 4 (Tailwind 3), React Native Reusables, Zustand, axios.

```bash
npm install
# copy .env.example to .env.development.local (a build uses .env.production): the public and the office address
npm start          # scan the QR code with Expo Go, or press "a" / "w"
npm run typecheck
```

- `src/app` - screens (each file is a route)
- `src/components/ui` - React Native Reusables components, in the compact blue theme (`add --overwrite` would undo that)
- `src/components/common` - fields, header, messages built from them
- `src/services/axiosInstance.ts` - the only place HTTP calls go through, except the download of a ticket file (`ticketFiles.ts`)
- `src/store` - Zustand stores; the login is kept in the phone's secure storage
- `assets/images/login-bg.webp` - login picture: 4:3, 1280 px wide, WebP; the bottom 20% is cut off. Compress a new picture the same way before replacing it
- `src/global.css` and `src/lib/theme.ts` - theme colours, keep both the same

Add a UI component: `npx @react-native-reusables/cli@latest add <name>`
Add a package: `npx expo install <package>`, so the version fits the Expo SDK.
