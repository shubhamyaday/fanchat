# Putting Fanchat on Google Play

## 1. Build

```
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build --platform android --profile preview      # an .apk to try on your phone
npx eas-cli@latest build --platform android --profile production   # the .aab for Google Play
```

Expo makes and keeps the signing key for you. The app's permanent ID is `com.shubhamyaday.fanchat`. To use another, change it in `app.json` **before** the first upload.

**Alerts on Android** need a free Firebase project: add an Android app with the same ID, save `google-services.json` in this folder, add `"googleServicesFile": "./google-services.json"` under `android` in `app.json`, and upload the Firebase service account key with `npx eas-cli@latest credentials`.

## 2. Put the legal pages online

```
npm run build:web
npx eas-cli@latest deploy --prod
```

## 3. Fill in the store forms

Replace `HOST` with the web address from step 2.

| Play Console asks for | Answer |
|---|---|
| Privacy policy | `https://HOST/privacy` |
| Account deletion web link | `https://HOST/delete-account` |
| Child safety standards link | `https://HOST/child-safety` |
| Category | Social |
| Target age | 18 and over only |
| Ads | No |
| App access | Restricted. Give Google one fan and one host account made just for reviewers. |

**Data safety form**

| Data | Collected | Why |
|---|---|---|
| Name, email, user IDs | Yes | Account, app features |
| Photos | Yes | App features |
| Other content people write (questions, reports) | Yes | App features, safety |
| Device or other IDs (alert address), if alerts are on | Yes, optional | App features |
| Video and sound from calls | Passed live through Agora, not recorded or stored | App features |

Data is encrypted in transit, and people can ask for it to be deleted.

## Things only you can do

- Have a lawyer check the terms and privacy pages, especially for Indian law.
- Check the Safety tab every day. Google expects reports to be acted on.
- New personal developer accounts need a closed test with at least 12 people for 14 days in a row before going public.
