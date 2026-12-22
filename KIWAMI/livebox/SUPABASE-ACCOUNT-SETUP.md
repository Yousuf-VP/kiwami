# LIVEBOX · KIWAMI ID and Supabase rankings

LIVEBOX uses the same Supabase project and `auth.users` / `player_profiles` identity as the KIWAMI website. A player signs in on LIVEBOX with the same email/password or Google account. Browser sessions are origin-scoped, so the player may need to sign in once on the LIVEBOX domain even if already signed in on the KIWAMI website.

## One-time Supabase setup

1. Open the KIWAMI Supabase project: `https://supabase.com/dashboard/project/ibtqyerlhplcrsbbsatx`.
2. Open **SQL Editor**.
3. Run the migration in `supabase/migrations/20261221_livebox_rankings.sql`.
4. Open **Authentication → URL Configuration**.
5. Keep the existing KIWAMI Site URL. Add this to **Additional Redirect URLs**:
   `https://kiwami-livebox.onrender.com/**`
6. Save the URL configuration.

The Google provider's OAuth callback remains the existing Supabase callback:
`https://ibtqyerlhplcrsbbsatx.supabase.co/auth/v1/callback`.
Do not replace it with the Render URL.

## What is saved

Each completed LIVEBOX session of at least four seconds is submitted through the authenticated `submit_kiwami_game_score` RPC. Supabase derives the player ID from `auth.uid()`; the browser cannot choose another player's ID. The record includes score, mode, difficulty, duration, rounds, accuracy, coordination, reaction time, input type, and challenge completion.

The public `get_livebox_leaderboard` RPC returns the best score per player for the selected mode. It exposes display names and ranking data only—not email addresses or auth IDs. Raw score rows are not publicly readable.

## Security note

The migration enforces authentication, server-side player identity, mode validation, non-negative scores, and narrow leaderboard output. It does not independently prove that the gameplay happened as reported: a modified browser can still submit an inflated score. Treat rankings as casual game records, not prize-eligible competition, until gameplay telemetry is validated server-side.
