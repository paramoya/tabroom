# Tab Room

A tool for typing bass tab against your band's recordings, together. **Open it:** https://paramoya.github.io/tabroom/

This project is already connected to its Firebase project (`tab-room`), so steps 1 and 2 below are done. They're kept here in case you ever set it up again.

The site is a copy of Tab Room that keeps your band's songs and recordings in your own free Firebase database instead of in Claude. Nobody signs in. Each band space is a private link, and anyone holding that link can open it and edit.

## 1. Create the database (about 10 minutes, free, no credit card)

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. Click **Create a project** and name it, for example `tabroom-band`. Google Analytics isn't needed, so you can turn it off.
3. **Turn on anonymous sign-in.** This is what lets bandmates in without accounts.
   1. In the left menu, open **Build → Authentication** and click **Get started**.
   2. On the **Sign-in method** tab, choose **Anonymous**, switch it on and save.
4. **Create the database.**
   1. Open **Build → Firestore Database** and click **Create database**.
   2. Pick the location nearest you and start in **production mode**.
5. **Paste the security rules.**
   1. In Firestore, open the **Rules** tab.
   2. Replace everything there with the contents of `firestore.rules`, then click **Publish**.
6. **Get the site settings.**
   1. Open **Project settings** (the gear icon at the top left).
   2. Under **Your apps**, click the **</>** (web) icon, give it a name such as `tabroom` and register it.    3. Firebase shows a block of settings beginning `const firebaseConfig = {`. Copy that block and send it to Claude.

   These settings are not secret: they only say which project to talk to. What visitors are allowed to do is controlled by the security rules.

## 2. Put the site online

Choose one host:

- **GitHub Pages (this repository):** the site is served from the `main` branch at https://paramoya.github.io/tabroom/.
- **Firebase Hosting:** on a computer with Node installed, run the commands in [Firebase Hosting commands](#firebase-hosting-commands) below from this folder.

## 3. Use it

1. Open the site and click **Start a band space**.
2. In Tab Room, open **Share → Copy link** and send that link to your band. It's the only key to the space, so keep it within the band.
3. Load each song's recording once. It's converted to a small copy and stored for everyone.

## Limits of the free plan

Firebase's free plan includes 1 GB of storage and 50,000 reads a day. A 4-minute song's recording is about 4 MB, so roughly 200 songs fit. Opening a song costs about 6 reads, which a band won't come close to using up.

## Firebase Hosting commands

Run these one at a time. Replace `<project-id>` with your Firebase project's id.

```bash
npm install -g firebase-tools
```

```bash
firebase login
```

```bash
firebase deploy --project <project-id>
```

## Updating the site

After `src/tabroom.html` changes, rebuild `index.html` and commit it:

```bash
python3 build.py
```
