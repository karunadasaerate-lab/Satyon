# Project rules

- Use Supabase JavaScript client v2 APIs and promise-based `.from()`/`.auth` methods.
- Keep React components focused, modular, and accessible; use the existing Tailwind/CSS setup.
- Preserve the human-effort writing rules: block manual paste and dropped text inside the editor, measure active typing, count edits, and save process snapshots.
- Allow verified Google Docs imports ONLY when fetching genuine multi-revision edit history via the Google Drive Revisions API, clearly labeling those essays with an "Imported from Google Docs" badge. Never add a plain-text paste/import shortcut.
- Keep the interface lightweight. Do not add large external UI/component libraries.
- Keep Supabase secrets out of source control; only use the public anon key in the browser.
