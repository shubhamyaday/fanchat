# Putting Fanchat on Google Play

The Android app opens your live Fanchat site full screen, with camera, microphone and alerts. When you change the site, the app changes too, with no new upload.

## 1. Put Fanchat online

Press **Deploy to Render** in `README.md` and follow the three steps there. The app needs an `https` address that stays the same.

## 2. Tell GitHub the address

On GitHub: **Settings > Secrets and variables > Actions > Variables > New variable**.
Name `FANCHAT_HOST`, value like `fanchat.example.com` (no `https://`).

## 3. Make your upload key (once)

On your computer, in the project folder:

```
npm install
npm run android:key
```

Then add the two secrets it names, on the **Secrets** tab of the same GitHub page. Keep a safe copy of `android/secret`. Never commit or share it. If you lose it, Play support has to reset it.

## 4. Build

On GitHub: **Actions > Build for Play Store > Run workflow**. When it finishes, download `fanchat-play-store`. The `.aab` file is the one Google Play wants. The `-test.apk` can be installed on your own phone.

Each run gets a higher build number, which Play requires.

## 5. Upload

In [Play Console](https://play.google.com/console), create the app, then upload the `.aab` under **Testing**. The app's permanent ID is `com.shubhamyaday.fanchat`. To use another one, change `fanchatPackage` in `android/gradle.properties` **before** the first upload.

## 6. Connect the app to the site

In Play Console, find **App integrity > App signing** and copy the SHA-256 fingerprint of the **app signing key**. Set it on your server as `ANDROID_CERT_SHA256` and restart. To use the test APK too, add the fingerprint in `android/secret/fingerprint.txt` after a comma.

Until this is done, the app works but shows a browser address bar.

## 7. Fill in the store forms

Replace `HOST` with your address.

| Play Console asks for | Answer |
|---|---|
| Privacy policy | `https://HOST/privacy` |
| Account deletion web link | `https://HOST/delete-account` |
| Child safety standards link | `https://HOST/child-safety` |
| Child safety contact | A named person at your `SUPPORT_EMAIL` |
| Category | Social |
| Target age | 18 and over only |
| Ads | No |
| App access | Restricted. Give Google a username and password made just for reviewers, for one fan and one host. |

**Data safety form**

| Data | Collected | Shared | Why |
|---|---|---|---|
| Name | Yes | No | Account, app features |
| User IDs (username) | Yes | No | Account, app features, safety |
| Photos | Yes | No | App features |
| Other content people write (questions, reports) | Yes | No | App features, safety |
| Device or other IDs (alert address), if alerts are on | Yes, optional | No | App features |
| Video and sound from calls | Not stored. Sent only between the two people. | No | |

Data is encrypted in transit, and people can ask for it to be deleted. These answers match the app today. Check them again after adding a payment or video company.

**Content rating:** say that people can talk to each other and share what they make, and that there is reporting, blocking and moderation.

## Things only you can do

- Read the terms and privacy pages and have a lawyer check them, especially for Indian law.
- Check the Safety page every day. Google expects reports to be acted on.
- New personal developer accounts need a closed test with at least 12 people for 14 days in a row before going public.
