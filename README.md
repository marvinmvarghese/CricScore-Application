# CricScore

Minimal, production-oriented realtime cricket scoring with public match URLs and zero authentication.

## Stack

- Next.js App Router
- React + TypeScript
- Tailwind CSS
- Supabase Postgres + Realtime
- Vercel-ready frontend deployment

## What it does

- Starts a match instantly from `/start`
- Generates a short public match URL
- Records every delivery as a ball event
- Applies cricket scoring rules for legal balls, wides, and no-balls
- Pushes live score updates to all connected viewers through Supabase Realtime
- Offers both a scorer view and a read-only scoreboard view

## Routes

- `/` marketing-style landing page
- `/start` public match setup form
- `/match/[matchId]` live scoring interface
- `/match/[matchId]/scoreboard` read-only public scoreboard

## Environment

Create `.env.local` from `.env.example`:

```bash
cp .env.example .env.local
```

Required values:

```bash
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

## Supabase setup

1. Create a new Supabase project.
2. Open the SQL editor.
3. Run [`supabase/schema.sql`](/Users/marvinmvarghese/Downloads/CricScore/supabase/schema.sql).
4. Confirm Realtime is enabled for `matches` and `balls`.

The schema intentionally uses public policies because the product requirement is zero-auth public access.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deployment

1. Push the project to GitHub.
2. Import it into Vercel.
3. Add the same two public Supabase environment variables in Vercel.
4. Deploy.

## Data model

### `matches`

- `id`
- `team_a`
- `team_b`
- `overs_limit`
- `total_runs`
- `wickets`
- `current_over`
- `current_ball`
- `created_at`
- `updated_at`

### `balls`

- `id`
- `match_id`
- `event_index`
- `over_number`
- `ball_number`
- `runs`
- `is_wicket`
- `extra_type`
- `created_at`

## Notes

- Wides and no-balls add one extra run and do not increment the legal ball count.
- The scoring RPC in Supabase updates the match row and inserts the ball event in one transaction.
- Match completion locks scoring when the overs limit is reached or 10 wickets have fallen.
# CricScore-Application
