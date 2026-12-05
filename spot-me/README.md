# Spot Me

A lifting-partner club. Members post when and where they're lifting and tag a level (bumper-plate colours:
Beginner green, Intermediate yellow, Advanced blue, Elite red). Others at a similar level tap **Spot me** to
join. Levels come from each member's own stats, scored against strength and running standards for their sex
and bodyweight. Members can connect, which lets them see each other's stats and contact line.

Static HTML, CSS and vanilla JavaScript modules on the Halftone Dark style kit, with no build step.
The backend is Supabase: Postgres, Auth magic links, and three Deno edge functions.

## What was reused

| From | What |
|---|---|
| Lumevina | Supabase Auth magic-link flow (`js/api.js`), edge-function skeleton, the rate-limit brake (`_shared/guard.ts`), the cron gate (`_shared/cron.ts`), Resend sender (`_shared/mail.ts`), the send-once `sent_messages` ledger and hourly reminders, RLS-on, service-role-only data access, timezone maths, and the Node test harness |
| Bite Club | RFC 5545 calendar output with feed tokens stored only as hashes (`_shared/calendar.ts`), the reports table shape, the "point at the exact phrase" content check (contact details are kept off the board), and the style kit |

## Layout

```
index.html, css/, js/              the site (js/config.js: blank = demo mode)
  js/levels.js                     shared rules: levels, sessions, timing, filters (copied to the server)
  js/standards.js                  shared stats standards by sex and bodyweight (copied to the server)
  js/api.js                        sign-in + data calls, live (Supabase) or demo (localStorage)
  js/board.js                      the UI
server/schema.sql                  the database (the one migration)
server/functions/spotme/           board, profile/stats, post/edit/delete, join/leave, report, connections, calendar link
server/functions/spotme-reminders/ hourly reminder emails (pg_cron)
server/functions/spotme-calendar/  private .ics feed per member
server/functions/_shared/          guard, mail, cron, calendar, and the two shared rule files
scripts/test-levels.mjs            rule tests;  server/scripts/test-spotme.mjs  function tests
```

## Run it locally

```sh
cd spot-me
npm start            # python3 -m http.server 8811, then open http://localhost:8811
npm test             # 25 tests: shared rules + all three functions against a fake database and email
```

With `js/config.js` blank, the site runs in **demo mode**: labelled sample sessions and members stored in your
browser, a sign-in that sends no email, and sample members who accept connection requests after a moment.

## Going live (Supabase)

1. **Create a Supabase project.** Under Authentication, turn on email sign-in and add your site URL to the redirect URLs.
2. **Run the migration.** Paste `server/schema.sql` into the SQL editor and run it. It's safe to re-run.
3. **Set the secrets.**
   `supabase secrets set RESEND_API_KEY=... FROM_EMAIL="Spot Me <hello@your-domain>" SITE_URL=https://your-domain MODERATOR_EMAIL=... CRON_KEY=<24+ random characters>`.
   `REMIND_HOURS` is optional and defaults to 3.
4. **Deploy the functions:**
   `supabase functions deploy spotme --no-verify-jwt`, then the same for `spotme-reminders` and `spotme-calendar`.
5. **Schedule reminders.** Store CRON_KEY in Vault, then run the commented `cron.schedule` block at the bottom of `schema.sql`.
6. **Point the site at the project.** Fill in `js/config.js` with the project URL and the publishable key.
7. **Host the site.** It's a static folder: `npx wrangler deploy` from `spot-me/` (Cloudflare), Netlify, or any static host.

## Moderation

- **Reports.** Each report emails `MODERATOR_EMAIL`. A session with 3 open reports is hidden automatically. To put it back, clear `lift_sessions.hidden_at`.
- **Outcomes.** Record them in `lift_reports.status` and `lift_reports.resolution`.
- **Bans.** To stop someone posting or joining, set `lifters.banned_at`. They can still read the board.

## Privacy notes

- **What other members see:** a short name ("Maya L.") and a level, never an email.
- **Sex:** used only for the standards and for women-only or men-only sessions. It's shown only to accepted connections.
- **Stats and contact line:** visible only to accepted connections.
- **Notes and gym names:** these can't contain phone numbers, emails, links or @handles.
