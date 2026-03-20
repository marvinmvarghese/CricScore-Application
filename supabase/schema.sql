create extension if not exists pgcrypto;

create table if not exists public.matches (
  id text primary key,
  team_a text not null check (char_length(team_a) between 1 and 40),
  team_b text not null check (char_length(team_b) between 1 and 40),
  overs_limit integer not null check (overs_limit between 1 and 50),
  total_runs integer not null default 0 check (total_runs >= 0),
  wickets integer not null default 0 check (wickets between 0 and 10),
  current_over integer not null default 0 check (current_over >= 0),
  current_ball integer not null default 0 check (current_ball between 0 and 5),
  current_striker_name text null,
  current_non_striker_name text null,
  current_bowler_name text null,
  status text not null default 'live' check (status in ('live', 'completed')),
  result_summary text null,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.balls (
  id uuid primary key default gen_random_uuid(),
  match_id text not null references public.matches(id) on delete cascade,
  event_index bigint generated always as identity,
  over_number integer not null check (over_number >= 0),
  ball_number integer not null check (ball_number between 1 and 6),
  runs integer not null check (runs >= 0),
  is_wicket boolean not null default false,
  extra_type text null check (extra_type in ('wide', 'no_ball')),
  striker_name text not null check (char_length(striker_name) between 1 and 40),
  non_striker_name text not null check (char_length(non_striker_name) between 1 and 40),
  bowler_name text not null check (char_length(bowler_name) between 1 and 40),
  created_at timestamptz not null default timezone('utc'::text, now())
);

alter table public.matches add column if not exists current_striker_name text null;
alter table public.matches add column if not exists current_non_striker_name text null;
alter table public.matches add column if not exists current_bowler_name text null;
alter table public.matches add column if not exists status text not null default 'live';
alter table public.matches add column if not exists result_summary text null;
alter table public.balls add column if not exists striker_name text null;
alter table public.balls add column if not exists non_striker_name text null;
alter table public.balls add column if not exists bowler_name text null;

create index if not exists balls_match_event_idx
  on public.balls (match_id, event_index desc);

create index if not exists matches_created_idx
  on public.matches (created_at desc);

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

alter table public.matches enable row level security;
alter table public.balls enable row level security;

drop policy if exists "public read matches" on public.matches;
create policy "public read matches"
  on public.matches
  for select
  using (true);

drop policy if exists "public insert matches" on public.matches;
create policy "public insert matches"
  on public.matches
  for insert
  with check (true);

drop policy if exists "public update matches" on public.matches;
create policy "public update matches"
  on public.matches
  for update
  using (true)
  with check (true);

drop policy if exists "public read balls" on public.balls;
create policy "public read balls"
  on public.balls
  for select
  using (true);

drop policy if exists "public insert balls" on public.balls;
create policy "public insert balls"
  on public.balls
  for insert
  with check (true);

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

create or replace function public.recompute_match_state(
  p_match_id text
)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches;
  v_ball public.balls;
  v_total_runs integer := 0;
  v_wickets integer := 0;
  v_over integer := 0;
  v_ball_in_over integer := 0;
  v_striker text := null;
  v_non_striker text := null;
  v_bowler text := null;
  v_status text := 'live';
begin
  select *
  into v_match
  from public.matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'Match not found.';
  end if;

  for v_ball in
    select *
    from public.balls
    where match_id = p_match_id
    order by event_index asc
  loop
    update public.balls
    set over_number = v_over,
        ball_number = v_ball_in_over + 1
    where id = v_ball.id;

    if v_striker is null then
      v_striker := v_ball.striker_name;
    end if;
    if v_non_striker is null then
      v_non_striker := v_ball.non_striker_name;
    end if;
    if v_bowler is null then
      v_bowler := v_ball.bowler_name;
    end if;

    v_total_runs := v_total_runs + v_ball.runs;
    if v_ball.is_wicket then
      v_wickets := least(10, v_wickets + 1);
      v_striker := null;
    end if;

    if (case when v_ball.extra_type = 'wide' then 0 when v_ball.extra_type = 'no_ball' then greatest(v_ball.runs - 1, 0) else v_ball.runs end) % 2 = 1
       and not v_ball.is_wicket then
      v_striker := v_ball.non_striker_name;
      v_non_striker := v_ball.striker_name;
    else
      if v_striker is null then
        v_non_striker := v_ball.non_striker_name;
      else
        v_non_striker := case when v_striker = v_ball.striker_name then v_ball.non_striker_name else v_ball.striker_name end;
      end if;
    end if;

    v_bowler := v_ball.bowler_name;

    if v_ball.extra_type is null then
      v_ball_in_over := v_ball_in_over + 1;

      if v_ball_in_over = 6 then
        v_over := v_over + 1;
        v_ball_in_over := 0;

        if v_striker is not null and v_non_striker is not null then
          v_striker := v_non_striker;
          v_non_striker := v_ball.striker_name;
        end if;

        v_bowler := null;
      end if;
    end if;
  end loop;

  if v_over >= v_match.overs_limit or v_wickets >= 10 then
    v_status := 'completed';
  end if;

  update public.matches
  set total_runs = v_total_runs,
      wickets = v_wickets,
      current_over = v_over,
      current_ball = v_ball_in_over,
      current_striker_name = v_striker,
      current_non_striker_name = v_non_striker,
      current_bowler_name = v_bowler,
      status = v_status,
      result_summary = case
        when v_status = 'completed' then team_a || ' finished on ' || v_total_runs || '/' || v_wickets || ' in ' || v_over || '.' || v_ball_in_over || ' overs'
        else null
      end
  where id = p_match_id
  returning *
  into v_match;

  return v_match;
end;
$$;

create or replace function public.apply_ball_event(
  p_match_id text,
  p_runs integer,
  p_is_wicket boolean,
  p_extra_type text default null,
  p_striker_name text default null,
  p_non_striker_name text default null,
  p_bowler_name text default null
)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches;
  v_total_runs integer;
begin
  if p_runs not in (0, 1, 2, 3, 4, 6) then
    raise exception 'Runs must be 0, 1, 2, 3, 4, or 6.';
  end if;

  if p_extra_type is not null and p_extra_type not in ('wide', 'no_ball') then
    raise exception 'Invalid extra type.';
  end if;

  if p_striker_name is null or p_non_striker_name is null or p_bowler_name is null then
    raise exception 'Striker, non-striker, and bowler are required.';
  end if;

  if lower(trim(p_striker_name)) = lower(trim(p_non_striker_name)) then
    raise exception 'Striker and non-striker cannot be same.';
  end if;

  select *
  into v_match
  from public.matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'Match not found.';
  end if;

  if v_match.status = 'completed' then
    raise exception 'Match already completed.';
  end if;

  v_total_runs := p_runs + case when p_extra_type is null then 0 else 1 end;

  insert into public.balls (
    match_id,
    over_number,
    ball_number,
    runs,
    is_wicket,
    extra_type,
    striker_name,
    non_striker_name,
    bowler_name
  )
  values (
    p_match_id,
    0,
    1,
    v_total_runs,
    p_is_wicket,
    p_extra_type,
    trim(p_striker_name),
    trim(p_non_striker_name),
    trim(p_bowler_name)
  );

  return public.recompute_match_state(p_match_id);
end;
$$;

create or replace function public.undo_last_ball(
  p_match_id text
)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_last_ball uuid;
begin
  select id
  into v_last_ball
  from public.balls
  where match_id = p_match_id
  order by event_index desc
  limit 1;

  if v_last_ball is null then
    return public.recompute_match_state(p_match_id);
  end if;

  delete from public.balls where id = v_last_ball;
  return public.recompute_match_state(p_match_id);
end;
$$;

create or replace function public.edit_ball_event(
  p_match_id text,
  p_ball_id uuid,
  p_runs integer,
  p_is_wicket boolean,
  p_extra_type text default null,
  p_striker_name text default null,
  p_non_striker_name text default null,
  p_bowler_name text default null
)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total_runs integer;
begin
  if p_runs not in (0, 1, 2, 3, 4, 6) then
    raise exception 'Runs must be 0, 1, 2, 3, 4, or 6.';
  end if;

  if p_extra_type is not null and p_extra_type not in ('wide', 'no_ball') then
    raise exception 'Invalid extra type.';
  end if;

  if p_striker_name is null or p_non_striker_name is null or p_bowler_name is null then
    raise exception 'Striker, non-striker, and bowler are required.';
  end if;

  if lower(trim(p_striker_name)) = lower(trim(p_non_striker_name)) then
    raise exception 'Striker and non-striker cannot be same.';
  end if;

  v_total_runs := p_runs + case when p_extra_type is null then 0 else 1 end;

  update public.balls
  set runs = v_total_runs,
      is_wicket = p_is_wicket,
      extra_type = p_extra_type,
      striker_name = trim(p_striker_name),
      non_striker_name = trim(p_non_striker_name),
      bowler_name = trim(p_bowler_name)
  where id = p_ball_id
    and match_id = p_match_id;

  if not found then
    raise exception 'Ball not found.';
  end if;

  return public.recompute_match_state(p_match_id);
end;
$$;

create or replace function public.delete_ball_event(
  p_match_id text,
  p_ball_id uuid
)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.balls
  where id = p_ball_id
    and match_id = p_match_id;

  if not found then
    raise exception 'Ball not found.';
  end if;

  return public.recompute_match_state(p_match_id);
end;
$$;

grant execute on function public.recompute_match_state(text) to anon, authenticated;
grant execute on function public.apply_ball_event(text, integer, boolean, text, text, text, text) to anon, authenticated;
grant execute on function public.undo_last_ball(text) to anon, authenticated;
grant execute on function public.edit_ball_event(text, uuid, integer, boolean, text, text, text, text) to anon, authenticated;
grant execute on function public.delete_ball_event(text, uuid) to anon, authenticated;
