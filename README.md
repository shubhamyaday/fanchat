# Fanchat

Fans join a host's line for free, then get a 60-second live video call. In the last five seconds both sides are told to smile, and a photo of the two of them is saved to the app.

- **App:** Expo (Android and iPhone, plus a web version for the legal pages)
- **Accounts, lines, photos:** Supabase
- **Video calls:** Agora

The first version, a website with its own server, is kept on the `web-version` branch.

## Set it up

1. **Supabase.** Create a project. Run the three files in `supabase/migrations` in order, then deploy the two functions in `supabase/functions` with JWT checking off (they check the caller themselves).
2. **Agora.** Create a project with an App Certificate. In Supabase, open **Edge Functions > Secrets** and add `AGORA_APP_ID` and `AGORA_APP_CERTIFICATE`. Never put the certificate in the app or in this repo.
3. **App settings.** Copy `.env.example` to `.env` and fill in the Supabase address and publishable key. For cloud builds, add the same two in Expo under **Environment variables**.
4. **Expo.** Run `npx eas-cli@latest init`, then build. See `PLAY_STORE.md`.
5. **Emails.** Supabase's built-in email is only for testing. Add your own SMTP sender in **Authentication > Emails** before launch. In the "Reset password" template, include `{{ .Token }}`, because the app asks for that code.
6. **Safety staff.** Create your own account in the app, then set `is_staff` to true on your row in the `profiles` table. A Safety tab appears for reports.

## Work on it

```
npm install
npm test          # the line, call and safety rules, in a real Postgres
npm run check     # type check
npx expo start --web
```

Calls and alerts need a build on a real phone. They don't run in Expo Go.

## How the line works

- Anyone signed in can join any host's line, with a question or just to say hi. They can wait in several lines at once.
- Fans are alerted at 3rd place, when they're next, and when it's their turn. They have 30 seconds to answer.
- The minute starts when both videos are connected.
- A missed turn moves the fan back 3 places. A second miss removes them.
- When the host stops, the line stays as it is. The next session starts with the next person.

The timings are at the top of `supabase/migrations/20261230000002_rules.sql`.

## Where things are

- `supabase/migrations`: tables, every rule, and who may do what
- `supabase/functions`: keys for video rooms, and account deletion
- `src/app`: screens. `src/call`: video calls. `src/lib`: state, alerts, legal text. `src/ui`: shared parts and colors
- `demo`: the sample version with drawn people (`npm run build:demo`)
- `test`: rule tests, and a stand-in for Supabase to run the app without an account

If what the app does with people's data changes (payments, for example), update `src/lib/legal.ts` and raise the date in `private.terms()` in a new migration. Everyone is then asked to accept again. The wording is a starting point, not legal advice.
