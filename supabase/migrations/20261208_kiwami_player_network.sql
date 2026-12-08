-- KIWAMI Player Network shared score history.
-- Reuses existing auth.users and public.player_profiles.
-- Run after the current DODGE CORE supabase-schema.sql.
create table if not exists public.game_scores (
 id uuid primary key default gen_random_uuid(),
 player_id uuid not null references public.player_profiles(id) on delete cascade,
 game_id text not null check(game_id in ('dodge-core','hand-ninja','spell-realm','hand-labs')),
 score integer not null check(score>=0),
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists game_scores_player_recent_idx on public.game_scores(player_id,created_at desc);
create index if not exists game_scores_game_score_idx on public.game_scores(game_id,score desc,created_at asc);
alter table public.game_scores enable row level security;
revoke all on public.game_scores from anon,authenticated;
grant select on public.game_scores to authenticated;
drop policy if exists "Players can read their own game score history" on public.game_scores;
create policy "Players can read their own game score history" on public.game_scores for select to authenticated using(auth.uid()=player_id);
create or replace function public.submit_kiwami_game_score(p_game_id text,p_score integer,p_details jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_player uuid:=auth.uid();v_id uuid;
begin
 if v_player is null then raise exception 'Sign in with your KIWAMI ID before saving scores.';end if;
 if p_game_id not in ('dodge-core','hand-ninja','spell-realm','hand-labs') then raise exception 'Unknown KIWAMI game.';end if;
 if p_score is null or p_score<0 then raise exception 'Score must be a non-negative integer.';end if;
 if pg_column_size(coalesce(p_details,'{}'::jsonb))>4096 then raise exception 'Score details are too large.';end if;
 insert into public.game_scores(player_id,game_id,score,details) values(v_player,p_game_id,p_score,coalesce(p_details,'{}'::jsonb)) returning id into v_id;
 return v_id;
end;$$;
revoke all on function public.submit_kiwami_game_score(text,integer,jsonb) from public,anon;
grant execute on function public.submit_kiwami_game_score(text,integer,jsonb) to authenticated;
-- This RPC prevents direct table writes but does not prove gameplay integrity.
-- Add game-specific server validation before using these scores for competitive prizes/rankings.
