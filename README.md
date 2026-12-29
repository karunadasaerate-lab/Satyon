# Satyon.

Satyon. is a small, human-only social writing space. Essays are composed in the app, with paste and dropped text blocked; active writing time, edits, and draft snapshots are saved alongside each post.

## Setup

1. **Install dependencies** from the project directory:
   ```sh
   npm install
   ```
2. **Create a free Supabase project** at [supabase.com](https://supabase.com/) and wait for its database to finish provisioning.
3. **Create the database tables and policies:** open the project's Supabase SQL Editor, paste in `supabase_schema.sql`, and run it.
4. **Add environment keys:** copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from Supabase Project Settings → API. Then start the app locally with `npm run dev`.
5. **Deploy to Vercel:** import this project into Vercel, add both environment variables to the project settings, and deploy. Vercel detects Vite automatically.

Email confirmation can be enabled in Supabase Authentication settings. On signup, the database trigger creates the user's profile from the chosen username.
