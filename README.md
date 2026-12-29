# Satyon.

Satyon. is a small social writing space. Essays can be composed in the app, with paste and dropped text blocked while active writing time, edits, and draft snapshots are saved, or imported from Google Docs after verifying its multi-revision history.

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

To enable verified Google Docs imports, enable Google as an OAuth provider in Supabase Authentication, configure its Google client credentials and redirect URLs, and enable the Google Drive API for that Google Cloud project. Apply the updated `supabase_schema.sql` to add import metadata and allow imported posts to store zero manual typing seconds. Imports require the Google Drive read-only scope and at least two distinct saved document revisions; the editor fetches and samples genuine revision text before enabling publication.
