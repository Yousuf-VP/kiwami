-- LIVEBOX global rankings on the existing KIWAMI Player Network.
-- Apply in Supabase Dashboard > SQL Editor after the shared player-network migration.
-- Uses existing auth.users, player_profiles and game_scores; no service-role key is exposed.

create table if not exists public.game_scores (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.player_profiles(id) on delete cascade,
  game_id text not null,
  score integer not null check (score >= 0),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.game_scores
  drop constraint if exists game_scores_game_id_check;

alter table public.game_scores
  add constraint game_scores_game_id_check
  check (game_id in ('dodge-core','hand-ninja','spell-realm','hand-labs','livebox'));

create index if not exists game_scores_livebox_rank_idx
  on public.game_scores (game_id, score desc, created_at asc)
  where game_id = 'livebox';

alter table public.game_scores enable row level security;
revoke all on public.game_scores from anon, authenticated;
grant select on public.game_scores to authenticated;

-- All score writes go through this authenticated RPC. The player ID comes from auth.uid(),
-- never from a browser-supplied player identifier.
create or replace function public.submit_kiwami_game_score(
  p_game_id text,
  p_score integer,
  p_details jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player uuid := auth.uid();
  v_id uuid;
  v_details jsonb := coalesce(p_details, '{}'::jsonb);
begin
  if v_player is null then
    raise exception 'Sign in with your KIWAMI ID before saving scores.';
  end if;
  if p_game_id not in ('dodge-core','hand-ninja','spell-realm','hand-labs','livebox') then
    raise exception 'Unknown KIWAMI game.';
  end if;
  if p_score is null or p_score < 0 then
    raise exception 'Score must be a non-negative integer.';
  end if;
  if jsonb_typeof(v_details) <> 'object' or pg_column_size(v_details) > 4096 then
    raise exception 'Invalid or oversized score details.';
  end if;
  if p_game_id = 'livebox' and coalesce(v_details->>'mode','') not in
    ('play','free','circuit','reaction','coordination','endurance') then
    raise exception 'Invalid LIVEBOX mode.';
  end if;

  insert into public.game_scores (player_id, game_id, score, details)
  values (v_player, p_game_id, p_score, v_details)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_kiwami_game_score(text,integer,jsonb) from public, anon;
grant execute on function public.submit_kiwami_game_score(text,integer,jsonb) to authenticated;

-- Public ranking RPC exposes only display names and match statistics, never email or auth IDs.
create or replace function public.get_livebox_leaderboard(
  p_mode text default 'play',
  p_limit integer default 50
)
returns table (
  rank bigint,
  player_name text,
  score integer,
  difficulty text,
  achieved_at timestamptz,
  is_current_player boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_mode text := lower(coalesce(p_mode, 'play'));
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_player uuid := auth.uid();
begin
  if v_mode not in ('play','free','circuit','reaction','coordination','endurance') then
    raise exception 'Unsupported LIVEBOX leaderboard category.';
  end if;

  return query
  with best_per_player as (
    select distinct on (gs.player_id)
      gs.player_id,
      gs.score,
      coalesce(nullif(btrim(gs.details->>'difficulty'), ''), '—') as difficulty,
      gs.created_at
    from public.game_scores as gs
    where gs.game_id = 'livebox'
      and gs.details->>'mode' = v_mode
    order by gs.player_id, gs.score desc, gs.created_at asc
  ),
  ranked as (
    select
      row_number() over (order by best.score desc, best.created_at asc, profile.created_at asc)::bigint as player_rank,
      coalesce(nullif(btrim(profile.username), ''), 'PLAYER')::text as display_name,
      best.score::integer as best_score,
      best.difficulty::text as best_difficulty,
      best.created_at as score_date,
      (best.player_id = v_player) as is_you
    from best_per_player as best
    join public.player_profiles as profile on profile.id = best.player_id
  )
  select
    r.player_rank,
    r.display_name,
    r.best_score,
    r.best_difficulty,
    r.score_date,
    r.is_you
  from ranked as r
  where r.player_rank <= v_limit or r.is_you
  order by r.player_rank;
end;
$$;

revoke all on function public.get_livebox_leaderboard(text,integer) from public;
grant execute on function public.get_livebox_leaderboard(text,integer) to anon, authenticated;
