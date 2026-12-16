# MacroTracker

An AI-powered food intelligence and Indian nutrition companion built for web and Android (Capacitor), by **DV STUDIOS**.

## Features

- **AI Food Analysis & Voice Parsing:** Serverless API routes (`api/analyze.js`, `api/chat.js`, `api/parse-voice.js`) for meal logging, macro breakdown, and nutrition guidance.
- **Indian Food Intelligence:** Tailored macro and calorie tracking designed around regional Indian meals.
- **Cross-Platform Build:** Web deployment via Vercel (`vercel.json`) and Android app wrapper via Capacitor (`capacitor.config.json`, `android/`).

## Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Mobile Wrapper:** Capacitor 6 (`@capacitor/android`, Google Auth, Pedometer, AdMob, Foreground Service)
- **Backend / Hosting:** Vercel Serverless Functions (`api/`)

## Local Setup

```bash
npm install
npm run build
```

For Android builds with Capacitor:

```bash
npm run cap-sync
npm run cap-open
```
