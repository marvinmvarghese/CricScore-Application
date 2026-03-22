create extension if not exists pgcrypto;

create table if not exists public.matches (
  id text primary key,
  title text null,
  team_a text not null check (char_length(team_a) between 1 and 40),
  team_b text not null check (char_length(team_b) between 1 and 40),
  tournament_name text null,
  scheduled_at timestamptz null,
  overs_limit integer not null check (overs_limit between 1 and 50),
  balls_per_over integer not null default 6 check (balls_per_over between 4 and 12),
  wickets_per_innings integer not null default 10 check (wickets_per_innings between 1 and 11),
  current_innings integer not null default 1 check (current_innings between 1 and 2),
  total_runs integer not null default 0 check (total_runs >= 0),
  wickets integer not null default 0 check (wickets >= 0),
  current_over integer not null default 0 check (current_over >= 0),
  current_ball integer not null default 0 check (current_ball >= 0),
  current_striker_name text null,
  current_non_striker_name text null,
  current_bowler_name text null,
  creator_token text not null default encode(gen_random_bytes(16), 'hex'),
  scorer_token text not null default encode(gen_random_bytes(16), 'hex'),
  status text not null default 'live' check (status in ('live', 'innings_break', 'completed')),
  result_summary text null,
  team_a_runs integer not null default 0,
  team_a_wickets integer not null default 0,
  team_a_balls integer not null default 0,
  team_b_runs integer not null default 0,
  team_b_wickets integer not null default 0,
  team_b_balls integer not null default 0,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.balls (
  id uuid primary key default gen_random_uuid(),
  match_id text not null references public.matches(id) on delete cascade,
  event_index bigint generated always as identity,
  innings_number integer not null default 1 check (innings_number between 1 and 2),
  over_number integer not null check (over_number >= 0),
  ball_number integer not null check (ball_number >= 1),
  runs_total integer not null default 0,
  runs_bat integer not null default 0,
  wides integer not null default 0,
  no_balls integer not null default 0,
  byes integer not null default 0,
  leg_byes integer not null default 0,
  is_wicket boolean not null default false,
  dismissal_type text null check (dismissal_type in ('bowled','caught','lbw','run_out','stumped','hit_wicket','retired_out','obstructing_field','timed_out')),
  batsman_out_name text null,
  fielder_name text null,
  extra_type text null check (extra_type in ('wide', 'no_ball', 'bye', 'leg_bye')),
  striker_name text not null check (char_length(striker_name) between 1 and 40),
  non_striker_name text not null check (char_length(non_striker_name) between 1 and 40),
  bowler_name text not null check (char_length(bowler_name) between 1 and 40),
  shot_zone text null,
  commentary text null,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.player_profiles (
  id uuid primary key default gen_random_uuid(),
  player_name text unique not null,
  bio text null,
  avatar_url text null,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.player_achievements (
  id uuid primary key default gen_random_uuid(),
  player_name text not null,
  badge text not null,
  reason text not null,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.tournament_fixtures (
  id uuid primary key default gen_random_uuid(),
  tournament_name text not null,
  match_id text not null references public.matches(id) on delete cascade,
  scheduled_at timestamptz null,
  created_at timestamptz not null default timezone('utc'::text, now())
);

alter table public.matches add column if not exists title text null;
alter table public.matches add column if not exists tournament_name text null;
alter table public.matches add column if not exists scheduled_at timestamptz null;
alter table public.matches add column if not exists balls_per_over integer not null default 6;
alter table public.matches add column if not exists wickets_per_innings integer not null default 10;
alter table public.matches add column if not exists current_innings integer not null default 1;
alter table public.matches add column if not exists creator_token text not null default encode(gen_random_bytes(16), 'hex');
alter table public.matches add column if not exists scorer_token text not null default encode(gen_random_bytes(16), 'hex');
alter table public.matches add column if not exists team_a_runs integer not null default 0;
alter table public.matches add column if not exists team_a_wickets integer not null default 0;
alter table public.matches add column if not exists team_a_balls integer not null default 0;
alter table public.matches add column if not exists team_b_runs integer not null default 0;
alter table public.matches add column if not exists team_b_wickets integer not null default 0;
alter table public.matches add column if not exists team_b_balls integer not null default 0;

alter table public.balls add column if not exists innings_number integer not null default 1;
alter table public.balls add column if not exists runs_total integer not null default 0;
alter table public.balls add column if not exists runs_bat integer not null default 0;
alter table public.balls add column if not exists wides integer not null default 0;
alter table public.balls add column if not exists no_balls integer not null default 0;
alter table public.balls add column if not exists byes integer not null default 0;
alter table public.balls add column if not exists leg_byes integer not null default 0;
alter table public.balls add column if not exists dismissal_type text null;
alter table public.balls add column if not exists batsman_out_name text null;
alter table public.balls add column if not exists fielder_name text null;
alter table public.balls add column if not exists shot_zone text null;
alter table public.balls add column if not exists commentary text null;

create index if not exists balls_match_event_idx on public.balls (match_id, event_index desc);
create index if not exists matches_created_idx on public.matches (created_at desc);
create index if not exists matches_tournament_idx on public.matches (tournament_name, created_at desc);
create index if not exists balls_batter_idx on public.balls (striker_name, created_at desc);
create index if not exists balls_bowler_idx on public.balls (bowler_name, created_at desc);

do $$
begin
  if not exists (
    select 1
    from pg_publication_rel pr
    join pg_class c on c.oid = pr.prrelid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_publication p on p.oid = pr.prpubid
    where p.pubname = 'supabase_realtime'
      and n.nspname = 'public'
      and c.relname = 'matches'
  ) then
    alter publication supabase_realtime add table public.matches;
  end if;

  if not exists (
    select 1
    from pg_publication_rel pr
    join pg_class c on c.oid = pr.prrelid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_publication p on p.oid = pr.prpubid
    where p.pubname = 'supabase_realtime'
      and n.nspname = 'public'
      and c.relname = 'balls'
  ) then
    alter publication supabase_realtime add table public.balls;
  end if;
end
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$;

drop trigger if exists matches_set_updated_at on public.matches;
create trigger matches_set_updated_at
before update on public.matches
for each row
execute function public.set_updated_at();

alter table public.matches enable row level security;
alter table public.balls enable row level security;
alter table public.player_profiles enable row level security;
alter table public.player_achievements enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_fixtures enable row level security;

drop policy if exists "public read matches" on public.matches;
create policy "public read matches" on public.matches for select using (true);

drop policy if exists "public insert matches" on public.matches;
create policy "public insert matches" on public.matches for insert with check (true);

drop policy if exists "public update matches" on public.matches;
create policy "public update matches" on public.matches for update using (true) with check (true);

drop policy if exists "public read balls" on public.balls;
create policy "public read balls" on public.balls for select using (true);

drop policy if exists "public insert balls" on public.balls;
create policy "public insert balls" on public.balls for insert with check (true);

drop policy if exists "public update balls" on public.balls;
create policy "public update balls" on public.balls for update using (true) with check (true);

drop policy if exists "public delete balls" on public.balls;
create policy "public delete balls" on public.balls for delete using (true);

drop policy if exists "public read player profiles" on public.player_profiles;
create policy "public read player profiles" on public.player_profiles for select using (true);

drop policy if exists "public write player profiles" on public.player_profiles;
create policy "public write player profiles" on public.player_profiles for all using (true) with check (true);

drop policy if exists "public read achievements" on public.player_achievements;
create policy "public read achievements" on public.player_achievements for select using (true);

drop policy if exists "public write achievements" on public.player_achievements;
create policy "public write achievements" on public.player_achievements for all using (true) with check (true);

drop policy if exists "public read tournaments" on public.tournaments;
create policy "public read tournaments" on public.tournaments for select using (true);

drop policy if exists "public write tournaments" on public.tournaments;
create policy "public write tournaments" on public.tournaments for all using (true) with check (true);

drop policy if exists "public read fixtures" on public.tournament_fixtures;
create policy "public read fixtures" on public.tournament_fixtures for select using (true);

drop policy if exists "public write fixtures" on public.tournament_fixtures;
create policy "public write fixtures" on public.tournament_fixtures for all using (true) with check (true);
