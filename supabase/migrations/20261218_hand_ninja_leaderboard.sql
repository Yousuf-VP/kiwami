-- HAND NINJA public leaderboard.
-- Scores remain private in the table; this narrowly-scoped RPC exposes only
-- player display names, best scores, ranks, timestamps, and the caller's own-row flag.
create or replace function public.get_hand_ninja_leaderboard(p_limit integer default 50)
returns table (
  rank bigint,
  player_name text,
  score integer,
  achieved_at timestamptz,
  is_current_player boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with best_per_player as (
    select distinct on (gs.player_id)
      gs.player_id,
      gs.score,
      gs.created_at
    from public.game_scores as gs
    where gs.game_id = 'hand-ninja'
    order by gs.player_id, gs.score desc, gs.created_at asc
  ),
  ranked_players as (
    select
      row_number() over (order by best.score desc, best.created_at asc)::bigint as player_rank,
      coalesce(nullif(btrim(profile.username), ''), 'NINJA')::text as display_name,
      best.score::integer as best_score,
      best.created_at as score_date,
      (best.player_id = auth.uid()) as is_you
    from best_per_player as best
    join public.player_profiles as profile on profile.id = best.player_id
  )
  select
    ranked.player_rank,
    ranked.display_name,
    ranked.best_score,
    ranked.score_date,
    ranked.is_you
  from ranked_players as ranked
  where ranked.player_rank <= greatest(1, least(coalesce(p_limit, 50), 100))
     or ranked.is_you
  order by ranked.player_rank;
$$;

revoke all on function public.get_hand_ninja_leaderboard(integer) from public;
grant execute on function public.get_hand_ninja_leaderboard(integer) to anon, authenticated;
