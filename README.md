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

Apply the Supabase migrations before using role selection and team management. The
`20261223000000_add_account_roles_and_teams.sql` migration marks existing accounts as
players and creates the role, team, and membership policies and RPC functions. Apply it
once through the Supabase SQL Editor. The later
`20261223150000_add_player_coach_access.sql` migration enables existing player accounts to
also use the coach dashboard; apply it after the first migration. Players can switch to the
coach dashboard from edit profile and back to player tools from the coach dashboard.
Google sign-in itself is unchanged; the role choice appears after OAuth returns to the app
for accounts that do not yet have a saved role.
The `20261223203200_fix_team_creation_join_code.sql` migration fixes team creation for
projects where the earlier migrations have already been applied. Apply it after them.
The `20261223210600_add_team_hub_and_shared_calendars.sql` migration adds team colors,
team-specific rosters and shared event calendars. Apply it after the other migrations.
New coaches can skip team creation and continue to the coach dashboard. Players see calendar
events only for teams they have joined.
The `20261223211500_add_team_name_management.sql` migration lets coaches rename their teams
from `/coach/manage`; apply it after the team hub migration. The dashboard's **Manage your
teams** button opens that page, where coaches can edit names, copy join codes, and add teams.
The `20261223214200_add_event_rsvp_and_team_feedback.sql` migration adds event notes, player
RSVPs, and private text or voice feedback linked to team events. Apply it after the team-name
migration.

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
account.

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
