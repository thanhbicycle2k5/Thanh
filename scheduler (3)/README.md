<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Task2Goal — Professional Weekly Planner

This contains everything you need to run your app locally.

## Features
- Familiar Excel-like grid interface
- Cloud synchronization with Firebase
- Public weekly, monthly, and yearly leaderboards based on task completion rate
- Local-first storage with automatic migration
- Pomodoro timer and analog clock timer with time-of-day alarms, countdown, snooze, browser notifications, and account sync
- Offline world-knowledge quiz with timed questions, cat reactions, local scores, and shareable results
- Bundled Vietnamese starter pack and 1,000 bilingual Open Trivia Database questions for offline play
- Synthesized environmental sounds for notifications
- Personalized health tips
- Responsive design for mobile and desktop

### Weekly leaderboard

The public leaderboard has week, month, and year periods, each showing at most 5 entries in the popup opened from the floating trophy icon. It reads at most 5 rows each time a period is selected; a signed-in user reads their own three score documents once and writes only when a period's score or display name changes. Signed-in users are listed even when they have no plans in the selected period (0/0 score); each user must open the app and sign in to register. The public name is the chosen display name, falling back to the sign-in account name. Task titles and notes remain private.

Deploy its Firestore rules and composite index before enabling the feature:

```bash
npx firebase-tools deploy --only firestore:rules,firestore:indexes --project wadebicycle
```

### Private calendar and email recovery

The private calendar uses a separate Firestore document and encrypts its schedule in the browser. Recovery is handled by the existing Vercel API, so it does not require Firebase Cloud Functions or a Firebase Blaze upgrade.

Configure these Vercel environment variables and redeploy:

- `SECRET_CALENDAR_RECOVERY_KEY`: a private base64-encoded 32-byte key (generate locally with `openssl rand -base64 32`). Keep it stable and backed up; replacing it makes existing recovery envelopes unusable.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`: SMTP credentials used only by the server API. For Gmail, use `smtp.gmail.com`, port `465`, and a Google App Password (requires 2-Step Verification); never use the regular account password.
- `FIREBASE_SERVICE_ACCOUNT_JSON`: the existing server-only service account used by the Vercel API to verify Firebase ID tokens and access recovery records.

The API requires a signed-in account with a verified email. Codes expire after 10 minutes and allow up to five attempts. SMTP and Vercel have provider quotas; Gmail has daily sending limits. The secret calendar contents remain encrypted before being written to Firestore.

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Run the app:
   `npm run dev`

### Quiz question data

The offline quiz pack is derived from the [Open Trivia Database](https://opentdb.com/) under the [Creative Commons Attribution-ShareAlike 4.0 International License](https://creativecommons.org/licenses/by-sa/4.0/). The 1,000 bundled questions and their four answer choices are available in English and Vietnamese. The app credits OpenTDB in the quiz and links to the license. Translations and other adaptations must keep the attribution and be shared under CC BY-SA 4.0. The original Vietnamese starter pack is maintained separately and includes per-question references.

To refresh the pack from OpenTDB, run `node scripts/download-open-trivia-pack.mjs 1000` from this project directory. Existing Vietnamese translations are retained for matching questions and answer choices; newly downloaded content has no translation until one is added. The API rate limit means downloading a large pack takes a few minutes.

## Cat Guide

Double-click the cat mascot to open the Task2Goal guide. Select a numbered section to view its step-by-step instructions; the list scrolls when needed. Until acknowledged, the cat repeats a five-second reminder when the app is opened. Select “Mình biết rồi” to dismiss it permanently on the current browser.
