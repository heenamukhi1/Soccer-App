# Soccer-App

the real one

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

The landing page also includes a guest preview at `/guest`. It shows a sample player plan
without requiring sign-in; sign in to analyze your own match feedback and save progress.

## Google sign-in with Supabase

After signing in with Google, new users choose a player or coach account before profile
setup. Existing accounts are kept as player accounts. Players can join multiple teams from
profile settings with a coach's join code. Coaches can create multiple teams and share each
team's generated code from `/coach`; rosters display player names only.

Apply the SQL migrations in timestamp order before using the features they add. The local
files are the migration source of truth for this repository:

| Migration | Purpose |
| --- | --- |
| `20261101000000_create_player_profiles.sql` | Player profiles and profile access policies. |
| `20261102000000_add_player_positions.sql` | Multiple player positions. |
| `20261106000000_add_latest_analysis.sql` | Stores the latest player analysis on the profile. |
| `20261106000001_create_player_analyses.sql` | Player analysis history. |
| `20261107000000_create_app_feedback.sql` | In-app feedback submissions. |
| `20261223000000_add_account_roles_and_teams.sql` | Player/coach roles, teams, memberships, and join/create RPCs. |
| `20261223150000_add_player_coach_access.sql` | Lets player accounts also enable coach access and create teams. |
| `20261223203200_fix_team_creation_join_code.sql` | Fixes team creation join-code generation. |
| `20261223210600_add_team_hub_and_shared_calendars.sql` | Team colors, events, and shared team calendars. |
| `20261223211500_add_team_name_management.sql` | Coach team renaming. |
| `20261223214200_add_event_rsvp_and_team_feedback.sql` | Event notes, RSVPs, and private event-linked player feedback. |
| `20261223221000_show_coach_event_rsvp_names.sql` | Shows RSVP names to the relevant coach. |
| `20261223223000_add_batch_event_feedback.sql` | Saves coach-reviewed event feedback in a batch. |
| `20261224165500_fix_team_join_ambiguous_team_id.sql` | Fixes ambiguous team IDs when players join a team. |
| `20261224170100_add_player_profile_photos.sql` | Private player profile-photo storage and access policies. |
| `20261224170600_add_other_team_event_type.sql` | Adds the “Other” team event type. |
| `20261224193000_add_game_footage_feedback.sql` | Private game footage, timestamped player notes, and feedback-timeline integration. |

The guest preview supports four written-feedback analyses per browser using a signed,
HTTP-only cookie. Clearing browser cookies resets that browser's count; this is a
low-friction trial limit, not an account-level identity or abuse-prevention system.
Set `GUEST_QUOTA_SECRET` to a stable, high-entropy server-only value in production; if it
is omitted, the server uses the Gemini API key to sign the quota cookie.

Coaches can share one MP4 or MOV (up to 250 MB) on a game event. The private video stays
available to team members until the coach removes it. Players can add timestamped notes
and explicitly opt individual notes into an analysis for 14 days. Video Q&A sends only
sampled frames from about ten seconds before and after the selected moment, along with
the question, to Google Gemini; it does not send the full video. The player can also
choose whether recent opted-in notes are included in an analysis.

For a linked Supabase project, use the Supabase CLI to compare local and remote migration
history: initialize/link the project if needed, then run `supabase migration list --linked`.
The CLI records migrations it applies in the remote migration history. You can also inspect
`supabase_migrations.schema_migrations` in the Supabase SQL Editor, where permissions allow.
Local migration files do not prove that they have been applied remotely. In particular,
running SQL by pasting it into the SQL Editor may change the schema without recording that
migration in the CLI history. Compare the actual schema and recorded history before applying
or repairing any migration; do not blindly rerun a migration on a live database.

Google sign-in itself is unchanged; role selection appears after OAuth for accounts without
a saved role. Players can switch to coach view from their dashboard. New coaches can skip
team creation; players can use the training planner without joining a team.

1. Create a Supabase project and copy its project URL and anonymous key.
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to `.env.local`.
3. In Supabase Auth providers, enable Google and add the Google OAuth client ID and secret.
4. In Google Cloud Console, add Supabase's callback URL as an authorized redirect URI:
   `https://sqpbzxetjjnrczibivrh.supabase.co/auth/v1/callback`
5. In Supabase, add both `http://localhost:3000/auth/callback` and
   `http://localhost:3001/auth/callback` to the allowed redirect URLs.
   When running locally, also set `NEXT_PUBLIC_APP_URL=http://localhost:3001`
   so Google sign-in always returns to the local app.
6. Keep `GOOGLE_API_KEY` set in `.env.local` if you want to use Gemini analysis,
   then restart the development server.

`GOOGLE_API_KEY` is only for Gemini analysis; it is not a Google sign-in credential.

Never commit `.env.local` or share its secrets. Player analysis requires a signed-in player
account. Sign-in uses a persistent, secure cookie that lasts for 30 days and refreshes as
you use the app. Signing out ends the session immediately; Supabase Auth project-level
session limits can also require sign-in sooner.

## Checks

Run the configured checks before submitting changes:

```bash
npm run lint
npm test
npm run build
```

Edit the landing page in `src/app/page.tsx` or the session builder in
`src/app/session-builder/SessionBuilder.tsx`. The page auto-updates as you edit.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
