# CricScore Pro

Production-grade cricket scoring ecosystem built with Next.js + Supabase.

## Highlights

- Two-innings real match flow with strict cricket logic
- Ball-by-ball scoring with wides, no-balls, byes, leg byes, wickets, dismissal details
- Intelligent prompts:
  - wides/no-balls force `Enter total runs taken on this delivery`
  - wicket flow captures dismissal type, batter out, fielder (for caught)
  - end-over prompt forces next bowler
  - wicket on over-ending ball prompts next batter first, then bowler
- Strike and over rules:
  - odd runs rotate strike
  - even runs keep strike
  - over completion rotates strike
  - wides/no-balls are not legal deliveries
- Full recomputation after undo/edit/delete from ball history
- Role-based editing:
  - public link is view-only
  - creator link and scorer link can edit
- Professional scorecard and live commentary
- Analytics:
  - worm graph
  - Manhattan graph
  - run-rate trend
  - wagon-wheel shot-zone summary
- Match awards:
  - Player of the Match
  - Best batsman
  - Best bowler
  - MVP
- Match history and dedicated match pages
- Tournament/community-ready schema (fixtures, player profiles, achievements)

## Tech Stack

- Next.js App Router + React + TypeScript
- Tailwind CSS
- Supabase Postgres + Realtime

## Routes

- `/` Home
- `/start` Create match
- `/matches` Match history
- `/match/[matchId]` Match page (view-only unless `?editor=<token>`)
- `/match/[matchId]/scoreboard` Professional read-only scoreboard

## Environment

Create `.env.local`:

```bash
cp .env.example .env.local
```

Required values:

```bash
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

## Supabase setup

1. Create a Supabase project.
2. Open SQL editor.
3. Run [supabase/schema.sql](/Users/marvinmvarghese/Downloads/My Projects/CricScore Codex/supabase/schema.sql).
4. Confirm Realtime is enabled for `matches` and `balls`.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Notes

- The app now uses server-side TypeScript recomputation for match state instead of SQL RPC scoring functions.
- Editing endpoints require an editor token in query string.
- Public viewers can watch live without refresh using Supabase Realtime.
