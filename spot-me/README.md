# Spot Me

A training app for lifters. Members **log workouts** (lifts as sets × reps × weight, cardio as distance and time),
and their connections see them in a **feed**, give them a **Spot** (a quick nod) and comment. New bests are spotted
automatically and raise the member's stats, so their level keeps up. **Progress** shows weekly totals, lift
progress, a training calendar, streaks and records. **Leaderboards** (scaled by bodyweight, split by sex) and
monthly **challenges** run on the same log.

The partner board is still the core of finding people: members post when and where they're lifting and tag a
level (bumper-plate colours: Beginner green, Intermediate yellow, Advanced blue, Elite red), and others at a
similar level tap **Spot me** to join. Levels come from each member's own stats, scored against strength and
running standards for their sex and bodyweight. Connected members can message each other and see each other's
stats and contact line.

Static HTML, CSS and vanilla JavaScript modules on the Halftone Dark style kit, with no build step.
The backend is Supabase: Postgres, Auth magic links, and four Deno edge functions.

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
  js/workouts.js                   shared training rules: checking a workout, est. max, records, stats, weeks, challenges, boards
  js/api.js                        sign-in + data calls, live (Supabase) or demo (localStorage)
  js/board.js                      the partner board, sheets, profile, people
  js/train.js                      feed, log a workout, progress charts, leaderboards, challenges, messages, moderation
server/schema.sql                  the database (the one migration)
server/functions/spotme/           board, profile/stats, post/edit/delete, join/leave, report, connections, calendar link
server/functions/spotme-train/     workouts, feed, spots, comments, leaderboards, messages, reports, moderation, settings, account deletion
server/functions/spotme-reminders/ hourly reminder emails (pg_cron)
server/functions/spotme-calendar/  private .ics feed per member
server/functions/_shared/          guard, mail, cron, calendar, and the three shared rule files
scripts/test-levels.mjs            rule tests;  server/scripts/test-spotme.mjs, test-train.mjs  function tests
```

## Run it locally

```sh
cd spot-me
npm start            # python3 -m http.server 8811, then open http://localhost:8811
npm test             # 35 tests: shared rules + the functions against a fake database and email
```

With `js/config.js` blank, the site runs in **demo mode**: labelled sample sessions and members stored in your
browser, a sign-in that sends no email, and sample members who accept connection requests and reply to messages
after a moment. Six weeks of sample workouts fill the feed and leaderboards. On Progress, a demo-only button
fills your own log with sample history so you can see the charts, and the profile sheet has a
"Moderator view (demo)" switch with sample reports.

## Going live (Supabase)

1. **Create a Supabase project.** Under Authentication, turn on email sign-in and add your site URL to the redirect URLs.
2. **Run the migration.** Paste `server/schema.sql` into the SQL editor and run it. It's safe to re-run, and it
   upgrades a database made from an earlier version (it adds the workout tables, `lifters.role`, `lift_sessions.lat/lng`
   and the wider report types).
3. **Set the secrets.**
   `supabase secrets set RESEND_API_KEY=... FROM_EMAIL="Spot Me <hello@your-domain>" SITE_URL=https://your-domain MODERATOR_EMAIL=... CRON_KEY=<24+ random characters>`.
   `REMIND_HOURS` is optional and defaults to 3.
4. **Deploy the functions:**
   `supabase functions deploy spotme --no-verify-jwt`, then the same for `spotme-train`, `spotme-reminders` and `spotme-calendar`.
5. **Schedule reminders.** Store CRON_KEY in Vault, then run the commented `cron.schedule` block at the bottom of `schema.sql`.
6. **Point the site at the project.** Fill in `js/config.js` with the project URL and the publishable key.
7. **Host the site.** It's a static folder: `npx wrangler deploy` from `spot-me/` (Cloudflare), Netlify, or any static host.

## Moderation

- **Moderators.** Make someone a moderator in the SQL editor: `update lifters set role = 'moderator' where email = '...';`. They get a **Moderate** tab.
- **Reports.** Members can report sessions, members, workouts, comments and messages sent to them. Each report emails `MODERATOR_EMAIL`. A session, workout or comment with 3 open reports is hidden automatically.
- **The queue.** The Moderate tab lists open reports, newest first, with the reported text. **Dismiss**, **Hide it** or **Ban** closes every open report on the same thing and keeps an outcome note.
- **Bans.** Banned members can still read, but can't post, join, log, comment or message, and they drop out of feeds and leaderboards. Undo with `update lifters set banned_at = null where ...`.

## Privacy notes

- **What other members see:** a short name ("Maya L.") and a level, never an email.
- **Sex:** used only for the standards and for women-only or men-only sessions. It's shown only to accepted connections.
- **Stats and contact line:** visible only to accepted connections.
- **Notes and gym names:** these can't contain phone numbers, emails, links or @handles. The same goes for public workouts.
- **Workouts:** each has its own audience: Everyone (feed and leaderboards), Connections, or Only me. Only workouts shared with Everyone count on leaderboards.
- **Messages:** only between accepted connections. The email nudge (at most once a day per person) never includes the message.
- **Emails:** members can turn them off in Settings. Sign-in links still arrive.
- **Deleting an account:** removes the member and, by cascade, their stats, workouts, spots, comments, messages, connections and reports. Sessions they were hosting are called off first and partners are emailed.
