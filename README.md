# LedgerFlow — Free Go-Live Guide ($0/month)

This folder contains everything needed to deploy **LedgerFlow** on a free cloud stack:

1. **Hosting (Free):** [Vercel](https://vercel.com) or [Netlify](https://netlify.com) or GitHub Pages
2. **Database & Auth (Free):** [Supabase](https://supabase.com) (PostgreSQL + built-in login)

## Files
- `index.html` — The LedgerFlow accounting web app (including Almanara Co. invoice split & 3-Way JV expense split).
- `supabase_schema.sql` — Ready-to-run PostgreSQL schema for Supabase.

## Go-Live Steps
1. **Create a free Supabase project** at https://supabase.com.
2. Open **SQL Editor** in Supabase, paste the contents of `supabase_schema.sql`, and click **Run**.
3. **Push this folder to GitHub** (create a new repository and upload `index.html`, `supabase_schema.sql`, and `README.md`).
4. **Deploy on Vercel / Netlify** for free:
   - Connect your GitHub repository.
   - Leave build command empty (static site).
   - Click **Deploy** — you'll get a live `https://...` URL immediately.
5. **Connect Supabase Auth & API** (next step): Replace `localStorage` calls in `index.html` with your Supabase Project URL and `anon` key so all users share the same database with real logins.
