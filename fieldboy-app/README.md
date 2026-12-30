# EagleView Field (mobile app)

The app of the field boys: sign in once, start the duty, and the office sees the location live on the web page
`/field-tracking`. Same setup and design as `helpdesk-app`: Expo + TypeScript, Expo Router, NativeWind, Zustand, axios.

```bash
npm install
# copy .env.example to .env.development.local (a build uses .env.production): the public and the office address
npm run typecheck
```

The location with the screen off needs an Android build (APK). Expo Go and the web show the pages only.

- `index.ts` - loads the location task before the app: Android may start the app without a screen
- `src/app` - screens (each file is a route)
- `src/services/duty.ts` - start, end and go on with a duty
- `src/services/locationUpdates.ts`, `locationTask.ts` - the location of Android, every 15 seconds
- `src/services/pingStore.ts`, `pingSender.ts` - each position is kept in SQLite first, then sent; what fails waits
- `src/services/officeSocket.ts` - tasks and the siren, live from the office
- `src/services/*.web.ts` - simple stand-ins, so the pages can be tried in a browser
- `src/store` - Zustand stores, kept in the phone's secure storage
- `src/global.css` and `src/lib/theme.ts` - theme colours, keep both the same
