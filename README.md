# Orava – a money coach for S-mobiili

Most banking apps show what you spent. They don't say whether that's okay, or what to do next.

**Orava** is a squirrel on the S-mobiili home screen. Its mood shows how your money is doing,
and it tells you the one thing to do next.

**[Try the demo](https://orava-theta.vercel.app)**: pick a profile, no password needed.

[![Watch the 90-second video about Orava](docs/video-cover.png)](https://youtu.be/l9dDT2z9lkM)

## Why this project is here

My team built the first version at the Junction 2026 hackathon, for S-Bank's "Personal Economic
Trainer" challenge. This is my own copy. I use it to learn what it takes to turn a weekend
prototype into an app that people can open and use.

Since the hackathon I have:

- **Built a server.** A NestJS API with a Postgres database and sign-in, in one repo with the web
  app and the code they share.
- **Moved the AI to the server.** The Gemini key never reaches the browser, and daily limits keep
  the cost under control.
- **Set up testing before release.** Every pull request runs automatic checks. Changes go to
  staging first, then to production.
- **Redesigned the app.** New sign-in, transactions and Money health screens, with charts in the
  chat.

## How it works

1. **A score from 0 to 100.** Fixed costs, money left over, extra spending, savings cushion and
   staying above zero, measured over the last 3 months.
2. **A mood you read at a glance.** Happy, okay, worried or alert.
3. **One next step.** What happened, why, and what to do about it.
4. **Ask Orava.** Chat about your own money and get answers with charts.

The score and charts are calculated from your transactions by plain code, so the AI (Google
Gemini) never makes up chart numbers. It explains them.

## Built with

Expo (React Native Web), NestJS, Supabase, Gemini, TypeScript. Hosted on Vercel and Google Cloud Run.
The video is made with Remotion.

More detail: [how it works inside](docs/development.md) and [how it is deployed](docs/deploy.md).

## Run it

You need Node.js (LTS) and git.

```bash
git clone https://github.com/mililika/Orava.git
cd Orava
npm install
npm run web
```

The app also needs the API and its keys: see [docs/development.md](docs/development.md).
