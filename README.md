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

It is one Node program that needs a disk that survives restarts. The `Dockerfile` works on Render, Railway, Fly.io or your own server. It will not run on Netlify or Vercel, which don't keep a live connection open. Run one copy only: the line is held in that program's memory and saved to disk.

| Setting | What it does |
|---|---|
| `PORT` | Port to listen on. Default 8787. |
| `DATA_DIR` | Where accounts, lines and photos are kept. Default `./data`. Back this up. |
| `ICE_SERVERS` | Video relay details, as JSON. See below. |
| `PUSH_CONTACT` | `mailto:` address push services can reach you at. |
| `TRUST_PROXY` | Set to `1` behind a hosting provider's proxy. |
| `ANDROID_CERT_SHA256` | Connects the Play Store app to the site. See `PLAY_STORE.md`. |
| `NODE_ENV` | Set to `production` online. |

**Add a video relay (TURN) before real use.** Calls go directly between two devices. Many mobile networks block that, and those calls will not connect without a relay. Cloudflare, Twilio and Metered sell one. Example:

```
ICE_SERVERS=[{"urls":"stun:stun.l.google.com:19302"},{"urls":"turn:relay.example.com:3478","username":"...","credential":"..."}]
```

## Android app

The Play Store build is in `android/` and runs on GitHub. Steps are in `PLAY_STORE.md`.

## Where things are

- `shared/engine.js`: the line, turns, calls and alerts
- `server/`: accounts, live updates, photos, push alerts, SQLite storage
- `src/`: the app, built with [Astryx](https://github.com/meta/astryx). Colors and type are in `src/theme.ts`
- `src/demo.ts`, `src/sample-people.ts`: the demo build (`npm run build:demo`)
