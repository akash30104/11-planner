# 11 Planner

A monochrome weekly planner, habit tracker, and analytics web app built with React, Vite, TypeScript, and Supabase.

## Features

- **Brand & Typography:** Built around the **11 Planner** brand mark (`public/brand/`) and **MyHandwriting** font (`public/fonts/MyHandwriting.ttf`), with Light Paper and Dark Ink themes plus quick switching to normal fonts (**Inter**, **Outfit**, and **Lora**).
- **Weekly Overview & Metadata:** Custom start-of-week selector, Weekly Focus, Reward, Affirmation, and Weekly Reflection with SVG daily stacked progress bars and completion donuts.
- **Habit Tracker:** Weekly matrix with configurable targets (`1–7/wk`), tags, reordering, non-destructive archiving (preserving historical streaks and analytics), and optional **Strict Mode** (permanent ticks & today/past-only lock).
- **Daily Task Cards:** Add/edit/prioritize tasks, carry over unfinished tasks to the next day or next week, and populate recurring weekday routines.
- **Analytics Suite:** Habit streaks (`Now` / `Best`), strongest/weakest day & most skipped habit, week-over-week comparison, multi-week trend line chart, and interactive month heatmap calendar.
- **Supabase Cloud Sync + Local Mode:** Works offline/locally out of the box and syncs seamlessly across devices with Supabase Auth (Email/Password & Magic Link) and strict Postgres Row-Level Security.
- **Portability:** JSON/CSV export, JSON import (including legacy `planner-bw-v3` HTML prototype data), sample data loader, and print-friendly weekly layout.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Supabase URL and Publishable Key:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
3. Apply the SQL migrations in `supabase/migrations/` in your Supabase project.
4. Run locally or test:
   ```bash
   npm run dev
   npm test
   npm run build
   ```

## Deploying to Render

Includes [`render.yaml`](./render.yaml) and [`public/_redirects`](./public/_redirects) for Render Static Site deployment (`npm ci && npm run build`, publish `./dist`, SPA rewrite `/* -> /index.html`). Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the Render service environment variables.
