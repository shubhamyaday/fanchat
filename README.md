# Fanchat

Fans join a host's line for free, then get a 60-second live video call. In the last five seconds both sides are told to smile, and a photo of the two of them is saved to the app.

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer.

```
npm install
npm run build
npm start
```

Open http://localhost:8787. To try a call on one computer, create a host in one browser and a fan in a private window or a second browser.

While changing code, use `npm run dev` and open http://localhost:5173. `npm test` runs the line and call rules.

Browsers only allow the camera on `localhost` or an `https` address, so phones need a deployed copy.

## How the line works

- Anyone signed in can join any host's line, with a question or just to say hi. They can wait in several lines at once.
- Fans are alerted at 3rd place, when they're next, and when it's their turn. They have 30 seconds to answer.
- The minute starts when both videos are connected.
- A missed turn moves the fan back 3 places. A second miss removes them.
- When the host stops, the line stays as it is. The next session starts with the next person.
- The host can finish early with a photo, end a call at once, or block someone.

The timings are at the top of `shared/engine.js`.

## Put it online

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/shubhamyaday/fanchat)

1. Press the button and sign in to Render with GitHub. `render.yaml` sets everything up: a paid Starter server in Singapore and a 5 GB disk. Render shows the price before you confirm.
2. Fill in `OPERATOR_NAME` and `SUPPORT_EMAIL`. Leave the others empty for now.
3. When it's live, open the address and create your own account. Then set `SAFETY_HANDLES` to your username in Render's Environment tab. You'll see a **Safety** page where reports arrive.

Create your account *before* setting `SAFETY_HANDLES`, so nobody else can take that username first.

It also runs anywhere that takes a Dockerfile and has a disk, such as Railway or Fly.io. Netlify and Vercel don't keep a live connection open, so they won't work. Run one copy only: the line is held in that program's memory and saved to disk.

| Setting | What it does |
|---|---|
| `PORT` | Port to listen on. Default 8787. |
| `DATA_DIR` | Where accounts, lines and photos are kept. Default `./data`. Back this up. |
| `ICE_SERVERS` | Video relay details, as JSON. See below. |
| `OPERATOR_NAME` | Your name or company, shown on the legal pages. |
| `SUPPORT_EMAIL` | Contact address on the legal pages. Needed before launch. |
| `SAFETY_HANDLES` | Usernames, separated by commas, that can review reports and suspend accounts. |
| `PUSH_CONTACT` | `mailto:` address push services can reach you at. |
| `TRUST_PROXY` | Set to `1` behind a hosting provider's proxy. |
| `ANDROID_CERT_SHA256` | Connects the Play Store app to the site. See `PLAY_STORE.md`. |
| `NODE_ENV` | Set to `production` online. |

**Add a video relay (TURN) before real use.** Calls go directly between two devices. Many mobile networks block that, and those calls will not connect without a relay. Cloudflare, Twilio and Metered sell one. Example:

```
ICE_SERVERS=[{"urls":"stun:stun.l.google.com:19302"},{"urls":"turn:relay.example.com:3478","username":"...","credential":"..."}]
```

## Safety and privacy

- Nobody can sign up without saying they are 18 or over and accepting the terms and privacy policy. The server checks this too.
- Anyone can report or block anyone, from a call, a host's page or the host's line. Reports go to the Safety page.
- Deleting an account, in the app or at `/delete-account`, erases it at once.
- The pages are in `server/pages.js`. They describe what the app does today. If you change that, for example by adding a payment or video company, update them and raise `TERMS_VERSION` in `shared/engine.js`. Everyone is then asked to accept again.
- The wording is a starting point, not legal advice. Have a lawyer check it.

## Android app

The Play Store build is in `android/` and runs on GitHub. Steps are in `PLAY_STORE.md`.

## Where things are

- `shared/engine.js`: the line, turns, calls and alerts
- `server/`: accounts, live updates, photos, push alerts, SQLite storage
- `src/`: the app, built with [Astryx](https://github.com/meta/astryx). Colors and type are in `src/theme.ts`
- `src/demo.ts`, `src/sample-people.ts`: the demo build (`npm run build:demo`)
