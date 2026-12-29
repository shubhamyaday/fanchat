# Putting Fanchat on Google Play

The Android app opens your live Fanchat site full screen, with camera, microphone and alerts. When you change the site, the app changes too, with no new upload.

## 1. Put Fanchat online

Follow "Put it online" in `README.md`. The app needs an `https` address that stays the same.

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

## Before Google will approve it

These are not in Fanchat yet and Google Play asks for them:

- Terms of use that people accept before they can post or call, including a ban on child sexual abuse and exploitation
- A way to report people, and for fans as well as hosts to block people
- Account deletion in the app, and a web page where people can ask for it
- A privacy policy

New personal developer accounts also need a closed test with at least 12 people for 14 days in a row before going public.
