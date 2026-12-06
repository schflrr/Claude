# Spot Me

A training app for lifters. Members **log workouts** (lifts as sets × reps × weight, cardio as distance and time),
and their connections see them in a **feed**, give them a **Spot** (a quick nod) and comment. New bests are spotted
automatically and raise the member's stats, so their level keeps up. **Progress** shows weekly totals, lift
progress, a training calendar, streaks and records. **Leaderboards** (scaled by bodyweight, split by sex) and
monthly **challenges** run on the same log. Leaderboards only rank what someone else saw: see
[Keeping leaderboards honest](#keeping-leaderboards-honest).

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
  js/reviews.js                    partner reviews: the four-step sheet, profile summaries, the 3D wall on the signed-out Feed
  js/online.js                     who's online and "Show me as": Online, At the gym (which one, who's there), Need a spotter (45-minute ask)
  js/helix.js                      the "This week's PRs" glass helix on the Feed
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
npm test             # 40 tests: shared rules + the functions against a fake database and email
```

With `js/config.js` blank, the site runs in **demo mode**: labelled sample sessions and members stored in your
browser, a sign-in that sends no email, and sample members who accept connection requests and reply to messages
after a moment. Six weeks of sample workouts fill the feed and leaderboards. After you sign in, a sample partner
has tagged you in a workout to confirm (top of the feed), and My sessions has two past Test Days: one you hosted
(add results) and one you went to (confirm two results). On Progress, a demo-only button
fills your own log with sample history so you can see the charts, and the profile sheet has a
"Moderator view (demo)" switch with sample reports.

## Going live (Supabase)

1. **Create a Supabase project.** Under Authentication, turn on email sign-in and add your site URL to the redirect URLs.
2. **Run the migration.** Paste `server/schema.sql` into the SQL editor and run it. It's safe to re-run, and it
   upgrades a database made from an earlier version (it adds the workout tables, `lifters.role`, `lift_sessions.lat/lng`,
   the wider report types, the verification tables: `workout_confirms`, `test_results`, and `workouts.flags`, and `lift_reviews`).
3. **Set the secrets.**
   `supabase secrets set RESEND_API_KEY=... FROM_EMAIL="Spot Me <hello@your-domain>" SITE_URL=https://your-domain MODERATOR_EMAIL=... CRON_KEY=<24+ random characters>`.
   `REMIND_HOURS` is optional and defaults to 3.
4. **Deploy the functions:**
   `supabase functions deploy spotme --no-verify-jwt`, then the same for `spotme-train`, `spotme-reminders` and `spotme-calendar`.
5. **Schedule reminders.** Store CRON_KEY in Vault, then run the commented `cron.schedule` block at the bottom of `schema.sql`.
6. **Point the site at the project.** Fill in `js/config.js` with the project URL and the publishable key.
7. **Host the site.** It's a static folder: `npx wrangler deploy` from `spot-me/` (Cloudflare Workers with static assets), Netlify,
   or any static host. Where the asset upload can't be used, `python3 scripts/build-worker.py && (cd .worker && npx wrangler deploy)`
   bundles every file into a single Worker script instead. That's how https://spot-me.arzateruben22.workers.dev is deployed.

## The app

Spot Me installs from the website as an app (a PWA): its own icon, full screen with no browser bars, and it opens on a bad gym connection.
- **iPhone:** in Safari tap Share, then **Add to Home Screen**. The Home tab shows these steps once.
- **Android and desktop Chrome:** the Home tab shows an **Install** button.
- **Files:** `manifest.webmanifest`, `icons/`, `sw.js` (offline: pages network-first, own files and fonts cached; the database and sign-in are never cached), and `js/app.js` (install prompt, the "Log a workout" home-screen shortcut).
- **Bump the cache:** change `CACHE` in `sw.js` when a release must reach installed apps immediately. Otherwise they update on the next launch.
- **Preview:** `docs/app-preview.png`.

## Tabs

Four tabs (Feed · Partners · Sessions · You) in the header on desktop and in the bottom bar on phones, where only
the open tab shows its label. **Log workout** sits in the header everywhere. Old links (`#board`, `#people`, `#mine`,
`#progress`, `#home`) still work.

## Feed and partner lists

Both stay short: the Feed shows slim workout cards (who, title, one line of numbers, the top PR) five at a time, and
Partners shows compact rows six at a time, each with **Show more**. Above the feed, **This week's PRs** turns real
new bests on a glass helix (drag or swipe to turn, tap the front one to open it; still with reduced motion).
Level filters combine (pick several), and Women only / Men only stacks on top.

**Show me as:** *Online* just shows you. *At the gym* asks which gym, shows who else is there and today's sessions there.
*Need a spotter* is a 45-minute ask everyone online sees, with who's at your gym, one tap to post it to the board
(gym, today, next slot, prefilled), and **Got my spot** to end it.

## Partner reviews

After a session has started, everyone in it can review the others once, for 14 days (Sessions → **Review your partners**).
- **Four steps:** How'd it go (Great, Good, Didn't show) → Shout-outs (On time, Solid spotter, Pushed me, Knows form,
  Easy to train with) → an optional note of up to 200 characters → Done. Contact details are refused, as on the board.
- **Didn't show** goes to the moderators only. It never appears on a profile, and it emails `MODERATOR_EMAIL`.
- **Profiles** show the count, the shout-out tally and recent notes. The person reviewed can hide any review of themselves.
- **The wall:** signed-out visitors see a slow 3D wall of recent reviews with notes on the Feed. Hidden reviews, no-shows
  and banned members never appear there. Demo mode shows sample reviews, labelled as samples.
- **Upgrading:** re-run `server/schema.sql` (it adds `lift_reviews`) and redeploy `spotme`.

## Keeping leaderboards honest

Anyone can type in a big number, so nothing self-reported reaches a public ranking without a second person.

- **Partner confirmation.** Tag the partner you trained with when you log a workout. When they tap
  **Confirm I was there**, the workout shows as Verified. Only a connection can confirm, and one partner can
  confirm at most 4 of the same person's workouts a month, so two friends can't vouch for each other endlessly.
- **Test Day.** A monthly meetup posted on the partner board (focus "Test day", up to 12 people). On the day, the
  host records each person's best single (bench, squat, deadlift) or mile time, plus a weigh-in. Another
  attendee, not the lifter and not whoever typed it in, taps **I saw it** to confirm it. Confirmed results feed
  the **Verified maxes** board, which is split by sex, filterable by gym, and scaled by bodyweight (the total
  needs all three lifts).
- **The boards.**
  - **Verified maxes:** Test Day results only.
  - **This week:** partner-confirmed public workouts.
  - **Consistency:** training days in the last 4 weeks, which is hard to fake for long.
  - **Connections:** self-reported, but only you and your connections, people who know each other.
- **Automatic flags.** If a lift estimate comes out above 1.2× the Elite standard for the lifter's bodyweight,
  or more than 10% over their previous best, the workout stays off the boards until a partner confirms it or a
  moderator clears it. A run pace faster than that margin is flagged the same way. A witnessed Test Day result
  above the elite margin goes to a moderator too. The owner sees a note explaining why. Nobody else does.

## Moderation

- **Moderators.** Make someone a moderator in the SQL editor: `update lifters set role = 'moderator' where email = '...';`. They get a **Moderate** tab.
- **Reports.** Members can report sessions, members, workouts, comments and messages sent to them. Each report emails `MODERATOR_EMAIL`. A session, workout or comment with 3 open reports is hidden automatically.
- **Flags.** The Moderate tab lists flagged workouts and Test Day results first. **Looks real: count it** puts it on the boards. **Keep it off the boards** (or **Don't count it** for a result) keeps it off.
- **The queue.** The Moderate tab lists open reports, newest first, with the reported text. **Dismiss**, **Hide it** or **Ban** closes every open report on the same thing and keeps an outcome note.
- **Bans.** Banned members can still read, but can't post, join, log, comment or message, and they drop out of feeds and leaderboards. Undo with `update lifters set banned_at = null where ...`.

## Privacy notes

- **What other members see:** a short name ("Maya L.") and a level, never an email.
- **Sex:** used only for the standards and for women-only or men-only sessions. It's shown only to accepted connections.
- **Stats and contact line:** visible only to accepted connections.
- **Notes and gym names:** these can't contain phone numbers, emails, links or @handles. The same goes for public workouts.
- **Workouts:** each has its own audience: Everyone (feed and leaderboards), Connections, or Only me. Public boards count only workouts shared with Everyone. The Connections board also counts Connections workouts, and Only me never counts anywhere. Test Day results are visible to Test Day attendees, and on the Verified board once confirmed.
- **Messages:** only between accepted connections. The email nudge (at most once a day per person) never includes the message.
- **Emails:** members can turn them off in Settings. Sign-in links still arrive.
- **Deleting an account:** removes the member and, by cascade, their stats, workouts, spots, comments, confirmations, Test Day results, messages, connections and reports. Sessions they were hosting are called off first and partners are emailed.
