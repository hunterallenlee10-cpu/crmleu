# LEU CRM

Internal CRM for **Lee Enterprises Unlimited**. Reps track cold outreach to local businesses, and the admin sees the whole pipeline.

Stack: Next.js (App Router, TypeScript) + Tailwind, with Supabase for Postgres, auth and row-level security, deployed on Vercel.

**Contents:** [1. Supabase project](#1-create-the-supabase-project) · [2. Environment variables](#2-environment-variables) · [3. First admin](#3-create-your-first-admin-account) · [4. Run locally](#4-run-it-locally) · [5. Demo data](#5-demo-data-seed-script) · [6. Deploy to Vercel](#6-deploy-to-vercel) · [7. n8n API and webhook](#7-n8n-api-and-webhook) · [8. Admin guide](#8-admin-guide) · [9. Tests](#9-tests)

## How permissions work

Permissions are enforced by Postgres row-level security (RLS) and triggers, not only by the UI. Everything is in `supabase/migrations/`.

- **Reps** can see every lead on the team, with its full history and notes, but can only edit leads where they are the owner.
  - On someone else's lead they can't change details, the stage or the follow-up date, log activity or add notes.
  - They can't reassign or delete leads.
  - They can't edit or delete activity entries.
  - They can't change their own role or commission rate.
- **Tasks** are visible to the whole team. Only admins create, edit, assign or delete them.
  - A rep can tick off (or un-tick) tasks assigned to them, and tasks for the whole team.
  - They can see, but not tick off, tasks assigned to someone else.
  - On an "everyone has to check this off" task, each rep can only tick (or un-tick) their own box.
- **Ventures** (the branches on the Ventures map) are visible to the whole team. Only admins add, edit, reorder or remove them. Removing a venture keeps its tasks; they just lose their venture.
  - Each venture has one **lead** and up to two **co-leads**. Everyone can see them; only admins change them. The lead can't also be a co-lead.
- **Admins** can see and do everything.
- **No public sign-up.** The admin invites people with a one-time link (or by email once custom SMTP is set up), and every new user starts as a rep.
- **The service role key** is only used in server code (`src/lib/supabase/admin.ts`, marked `server-only`).

---

## 1. Create the Supabase project

1. Go to [supabase.com](https://supabase.com) and create a new project. Save the database password somewhere safe.
2. Push the database schema from your computer:
   ```bash
   npm install
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF   # the ref is in the project URL
   npx supabase db push
   ```
3. In the Supabase dashboard, go to **Authentication** and set the following:
   - **Sign In / Providers:**
     - Turn **off** "Allow new users to sign up".
     - Leave the **Email** provider **on**. Invited reps log in with email and password.
   - **URL Configuration:**
     - Set **Site URL** to your app's address, e.g. `https://crm.yourdomain.com`.
     - Under **Redirect URLs**, add `https://crm.yourdomain.com/**`. Invite and reset links return to `/auth/callback`, so the `/**` matters. Add `http://localhost:3000/**` too if you run the app locally.
   - **Email: off until you add your own email provider.**
     - Supabase's built-in email only delivers to members of your Supabase team. Emails to reps bounce, and too many bounces get the project's email blocked.
     - So the app sends no email unless `AUTH_EMAIL_ENABLED=true` (see section 2). Until then:
       - **Inviting:** on the Team page, **Create invite link** makes a one-time link that you text to the rep. It sends nothing.
       - **Someone who already has an account** (say they accepted a link but never set a password, or forgot it): use **Create invite link** with their name and email. You get a link for them to sign in and choose a new password. If they're deactivated, reactivate them first.
       - **Forgot password** tells reps to ask you for a link.
   - **To turn email on:**
     1. Add an SMTP provider under **Authentication → Emails → SMTP Settings**, e.g. Resend (free for 3,000 emails a month). Verify your domain with the provider first.
     2. Raise the email limit under **Authentication → Rate Limits** if you need more than the default.
     3. Optional: replace two templates under **Emails → Templates**: **Invite user** with `supabase/templates/invite.html`, and **Reset password** with `supabase/templates/recovery.html`. The app handles both kinds of links.
     4. Set `AUTH_EMAIL_ENABLED=true` in Vercel and redeploy. **Send invite email** then appears on the Team page, and Forgot password sends reset emails.

## 2. Environment variables

Copy `.env.example` to `.env.local` and fill it in. The keys are under **Project Settings → API Keys** in Supabase.

| Variable | What it is |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Your project URL, e.g. `https://abcd.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The **publishable** (or legacy "anon") key. Safe in the browser. |
| `SUPABASE_SERVICE_ROLE_KEY` | The **secret** (or legacy "service_role") key. **Server only.** Never add a `NEXT_PUBLIC_` prefix. |
| `NEXT_PUBLIC_SITE_URL` | Where the app lives, e.g. `https://crm.yourdomain.com` (no trailing slash) |
| `LEADS_API_KEY` | A long random secret that n8n sends to create leads. Generate one with `openssl rand -hex 32`. If it's empty, the API is turned off. |
| `WEBHOOK_URL` | *Optional.* If set, every stage change is POSTed here, e.g. an n8n webhook. |
| `AUTH_EMAIL_ENABLED` | *Optional.* Set to `true` only after custom SMTP is set up (section 1.3). Turns on invite and password-reset emails. |

## 3. Create your first admin account

Public sign-up is off, so the first account is created by hand:

1. In Supabase, go to **Authentication → Users → Add user → Create new user**.
2. Enter your email and a password, and tick **Auto Confirm User**.
3. Open **SQL Editor** and run:
   ```sql
   update public.profiles
   set role = 'admin', full_name = 'Hunter Lee'
   where email = 'you@yourdomain.com';
   ```
4. Sign in to the app. **Admin → Team** is where you invite reps.

The database never lets a new user make themselves an admin. Admins can only be promoted with SQL like the above.

## 4. Run it locally

```bash
npm install
npm run dev        # http://localhost:3000
```

Or run a fully local Supabase in Docker instead of a hosted project:

```bash
npx supabase start   # prints a local URL plus publishable and secret keys for .env.local
npm run dev
```

Locally, emails (invites, password resets) don't actually send. Set `AUTH_EMAIL_ENABLED=true` in `.env.local` and they show up in Mailpit at http://127.0.0.1:54324. The local auth settings, including sign-up being off and the email templates, come from `supabase/config.toml`.

## 5. Demo data (seed script)

```bash
npm run seed              # adds 1 admin, 5 reps, 150 fake Maryland leads, and their activity history
npm run seed -- --reset   # removes all of it again
```

- **Logins:** every demo user's email ends in `@seed.leu.test`, and the password is `leu-demo-1234` (change it with `SEED_PASSWORD`). The script prints all six logins when it finishes.
- **Fake data:** phone numbers use the fictional 555-0100 to 555-0199 range, so nobody real gets called. About half the Won deals land in the current month, so the dashboard has numbers to show.
- **Safety:** the script reads `.env.local` and refuses to run against anything except a local Supabase unless you add `--remote`. Never seed your real production project.
- **Re-runs:** running it again doesn't duplicate anything.

## 6. Deploy to Vercel

1. Push this repo to GitHub, then in Vercel choose **Add New → Project** and import it. The framework is detected as Next.js.
2. Under **Environment Variables**, add everything from step 2:
   - Set `NEXT_PUBLIC_SITE_URL` to the production URL.
   - Use a fresh `LEADS_API_KEY`.
3. Deploy.
4. In Supabase, set **Site URL** and **Redirect URLs** (step 1.3) to that production URL. Invite links won't work until they match.
5. When a future change adds files to `supabase/migrations/`, run `npx supabase db push` to update the database before (or right after) deploying.

## 7. n8n API and webhook

### Create a lead: `POST /api/leads`

Send leads in from n8n (website forms, scrapers, etc.) with an **HTTP Request** node:

- **Method:** `POST`
- **URL:** `https://YOUR-APP/api/leads`
- **Headers:** `x-api-key: <LEADS_API_KEY>` and `Content-Type: application/json`
- **Body:** JSON with `business_name` (required) plus any of `contact_name`, `phone`, `email`, `website`, `city`, `state`, `niche`, `service_interest` (`website` / `automation` / `ai_call_answering` / `multiple`), `spec_site_url`, `next_follow_up` (`YYYY-MM-DD`), and `notes`.

```bash
curl -X POST https://YOUR-APP/api/leads \
  -H "x-api-key: $LEADS_API_KEY" -H "Content-Type: application/json" \
  -d '{"business_name":"Harbor Plumbing","contact_name":"Dana","phone":"(410) 555-0123","city":"Annapolis","state":"MD","niche":"Plumbing","notes":"Filled out the website form"}'
```

| Response | When |
|---|---|
| `201 {"result":"created","id":"…","owner":{"id","name","email"}}` | Saved. The lead is assigned round robin to the active rep who has waited longest. `owner` is `null` if there are no active reps; the lead then shows as Unassigned for the admin. |
| `409 {"result":"duplicate","reason":"phone" or "name_city"}` | The phone, or the business name + city, is already in the CRM. Nothing is saved, and the response doesn't say who owns it. |
| `400 {"result":"error","error":"…"}` | Missing `business_name`, a bad phone or email, or a body that isn't JSON. |
| `401` / `503` | Wrong or missing `x-api-key`, or `LEADS_API_KEY` isn't set on the server. |

Each new lead gets a "Created via API." note in its history, followed by your `notes` if you sent any. The `owner` email in the response is handy if you want n8n to tell the rep they have a new lead.

### Stage changes: `WEBHOOK_URL`

If `WEBHOOK_URL` is set, every stage change (from a lead's page or by dragging on the Pipeline) sends a POST like this:

```json
{
  "event": "stage_changed",
  "from_stage": "quote_given",
  "to_stage": "won",
  "changed_at": "2026-10-10T15:04:05.000Z",
  "lead": { "id": "…", "business_name": "Harbor Plumbing", "phone": "4105550123", "deal_value": 3000, "won_date": "2026-10-10", "…": "every lead field" },
  "owner": { "id": "…", "name": "Ava Brooks", "email": "ava@yourdomain.com" }
}
```

Stages are `new`, `contacted`, `call_booked`, `quote_given`, `won` and `lost`. (`warm_up_program` was retired: no lead can be set to it, and CSV imports that say Warm Up Program come in as Contacted.)

To kick off onboarding when a deal is won:
1. In n8n, add a **Webhook** node (POST) and put its **production** URL in `WEBHOOK_URL`.
2. Follow it with an **IF** node checking that `to_stage` equals `won`.

The CRM sends the POST after the rep's change has saved, waits at most 5 seconds, and ignores failures. If n8n is down, nothing breaks for the rep. A warning is written to the Vercel logs and that event is not re-sent.


## 8. Admin guide

Admins get an **Admin** tab with four pages:

- **Dashboard:** revenue and deals won this month (per rep too), leads by stage per rep, and activities per rep this week (Monday to today). Every number uses New York time.
- **Team:**
  - Invite reps.
  - Give each person a **Title** and who they **Report to**. This draws the org chart on **Ventures → Team**. Leave "Reports to" empty for whoever is at the top. A chain can't loop back around (if A manages B, B can't manage A).
  - Deactivating someone blocks their login, and a banner then asks you to move their open leads to someone else. Their Won and Lost leads stay with them, so their wins stay credited to them.
- **Import:**
  1. Upload a CSV (in Google Sheets: **File → Download → .csv**).
  2. Match the columns to fields (most are guessed from the headers) and preview.
  3. **Check for duplicates.**
  4. Choose one owner or round robin, then import.

  Rows are skipped, with the reason shown, when:
  - the business name is missing,
  - the phone isn't a 10-digit US number,
  - the row is a duplicate of a lead already in the CRM, or of an earlier row in the same file,
  - or it's marked Won with no deal value.

  A Notes column becomes a note in each lead's history. Won rows without a won date count as won on the day you import. Up to 5,000 rows per file.
- **Export CSV:** downloads every lead with its owner. Only admins can download it.

**Tasks** (in the main nav, for everyone):
- Admins add a task with **+ New task**: a title, optional details, an optional due date, and who it's for (one person, or **Whole team**).
- **Everyone has to check this off:** a switch that appears when a task is for the **Whole team**.
  - **Off:** the task is done as soon as anyone ticks it.
  - **On:** each rep ticks it off for themselves, and the task is only done once every rep has. The task lists each rep with ✓ or ○ and shows "3 of 5 done".
  - "Every rep" means the active reps who were on the team when the task was added. People who join later aren't asked to do it, and deactivating someone stops a task from waiting on them. Admins don't tick these; they just watch the progress.
  - You can flip the switch when editing a task too.
- Everyone sees every task, grouped by person, with **Everyone / Mine** filters. Overdue tasks show in red.
- Ticking a task off records who did it and when. Done tasks stay listed under each person for 30 days.
- Admins can edit, reassign or delete any task, and tick off anyone's.
- Each person's open tasks (theirs plus whole-team ones) also show at the top of **Today**.

**Ventures** (in the main nav, for everyone):
- One page, no tabs: the **map** on top and the **Team** org chart right under it. (Old `?view=list` and `?view=team` links still work; the second jumps to the Team chart.)
- On the **map**, LEU sits in the middle and each venture (Websites, SEO / Google Rank, Ads, Crypto, Clothes...) is a branch around it. A busy branch is thicker and brighter, and a venture with no tasks is a faint dashed line.
- **Dots are tasks** on that venture, coloured by who they're assigned to (grey for the whole team). The rings show when they're due: **Due now** (overdue or today) right by LEU, then **This week**, **This month**, **Later**, and **No date** out at the tip. Overdue dots get a red ring, and finished tasks join the core.
- **Hover a venture's name** for its bubble: what the venture is, its lead and co-leads, its timeline (start → target date, how far along, days left), its status (Idea, Building, Live, Paused), and its tasks (progress, overdue count, what's next). **Open** shows it in the side panel; admins press **Edit** (or **Fill in details**) to change any of it.
- The side panel shows the overview (open, overdue and done counts, what's due this week, every venture's progress), one venture (details, its tasks with checkboxes, and for admins **Add a task**), or one task (admins get **Edit** and **Delete** there: title, details, venture, who it's for and due date). Hover a dot for its title and due date, click it to tick it off. On wide screens the panel is as tall as the map and scrolls inside.
- Admins press **+** on a branch to add a task there, or pick a **Venture** when adding a task on the **Tasks** page. Venture tasks are ordinary tasks: they show on the Tasks page and on each person's **Today** page too.
- **Manage ventures** (admins) renames, reorders, adds or removes branches. Everything else about a venture and its tasks is edited right on the map.
- Pick a person above the map to fade everyone else's dots. Phones get the same map (with bigger labels); tap a branch or dot and its details open below the map.
- **Team** (under the map) is the org chart: who reports to whom, each person's title, the ventures they lead (with their status colour) and how many open tasks they have. Everyone can see it; admins set titles and managers on **Admin → Team**. People with no manager and nobody under them are listed under "Not placed under anyone yet". On phones it's an indented list.
- **Leads and co-leads:** in a venture's **Edit details**, pick its **Lead** and tick off up to two **Co-leads**. Co-leads show when you open a venture (its bubble, side panel and the list view); they aren't on the Team chart.
- **Promotions up for grabs** (on the Team chart) lists what's still open: title promotions (**President**, **CFO**, **Sales Manager** and any an admin adds) until someone has that title, then a **"<venture> Lead"** for each venture with no lead. It reads the same data as the map, so the two always match.
  - Admins press **+ New promotion** at the end of the list, type it (e.g. "Head of Marketing") and press **Add**. It goes straight onto the board for everyone. The **×** next to a title promotion takes it off the board (anyone who already has that title keeps it). Venture lead seats come and go with their venture, so they have no ×.
  - Admins **drag a promotion onto someone's card** to give it to them (on phones, press and hold, then drag). Or tap it, then press **Give** on their card. A venture lead shows up on the map straight away; a title promotion becomes their title. **Undo** appears after each change.
  - The **×** next to someone's title or a venture lead badge takes it back, and it goes back on the list.
  - When the `venture_co_leads` migration runs, anyone whose title is already "<venture> Lead" (or "<venture> Co-Lead") is put on that venture as its lead (or a co-lead), if the seat is free.
- Ventures replaced the old Projects page. When the `ventures` migration runs, each project is copied into a task on its venture (its checklist goes into the task's details, and a fully ticked project becomes a done task). The old `projects` tables are kept, unused, as an archive. Old `/projects` links redirect to `/ventures`.

### Rep view (admins)

The **Rep view** switch in the header (an eye icon on phones) shows the whole app the way a sales rep sees it: no Admin pages or admin-only buttons, the rep versions of Leads, Tasks, Ventures and lead pages, and a banner saying you're in Rep view with **Back to admin view**. It uses your own leads and tasks as the rep's. It's a cookie that only ever takes permissions away (the database still knows you're an admin), and it turns off when you sign out or close the browser. Switching it on from an Admin page takes you to Today.

### The Today page (everyone)

Besides each person's own overdue, due and new leads, **Today** shows the whole team:

- **Leaderboard** for All time (where it opens), Today, This week (from Monday) or This month, New York time. It ranks by points, which come only from closed sales: 100 per deal won, plus 1 point for every dollar of the sale over $499, rounded up (a $750.40 sale is 100 + 252 = 352 points; $499 or less is just the 100). Above it: the **Top closer** for the period (click it to rank by revenue) and the **3 reps holding the most leads** right now, counting every lead they own whatever its stage (admins are left out, since they hold the unassigned pool). Click a column to rank by outreach, bookings, wins or revenue instead. Moving the same lead back and forth only counts once, moving a lead back to Call Booked from Quote Given or Won isn't a new booking, and wins use the won date, same as the dashboard. If a lead leaves Won and comes back within 7 days (say, a mis-click), it keeps its original won date, so an old sale doesn't show up as a new one.
- **Weekly outreach** under those tiles: every active rep's touches this week (Monday to Sunday, New York time) against a goal of 100, with the signed-in rep's own counter on top and how many a day they need to hit it. The lead tiles show each holder's count too. A touch is anything a rep does on a lead (logging a call, text, email, meeting or note, moving its stage, setting a follow-up date, editing or adding it), counted once per lead per day, so the same lead worked again tomorrow counts again. Database triggers record touches (`lead_touches`), so they can't be added by hand, and an admin assigning or editing a rep's lead doesn't count for the rep. Deleting a lead keeps the touches. The goal is `WEEKLY_TOUCH_GOAL` in `src/lib/leaderboard.ts`. The leaderboard's Outreach column counts the same touches, for whichever period it's showing.
- **Team feed** (sidebar tab): the team's latest 100 actions, newest first, however old they are, so it's never blank on a slow day. It scrolls in its own box (with a scroll bar), so a long feed doesn't stretch the page. A dropdown above it (**Everyone** or one rep) narrows it to that person's activity; the database does the filtering, so a quiet rep's older entries still show.
- **Announcements** (sidebar tab): posts everyone on the team can read. Admins write and delete them right there; reps can only read. The tab gets a dot for 3 days after a new post.
  - **New announcements pop up** the next time someone opens the app, signs in or refreshes, on whatever page they land on. They show one at a time, oldest first ("1 of 3"), and can't be closed or clicked past: the only way on is **Got it** on each one. Once someone has pressed Got it, that announcement never pops up for them again. Admins don't get a pop-up for their own posts (other admins' posts do pop up for them).
  - Under each announcement, everyone sees **Seen by 4 of 6**: how many people have pressed Got it, out of everyone active on the team except whoever posted it. It's a count only; no names are shown.
  - Up to the 20 most recent unacknowledged announcements pop up, so someone new to the team sees recent ones too. Acknowledgments are stored in `announcement_acks` (who and when); admins can read everyone's, reps only their own.

Everyone sees which lead each feed entry was on and can click through to it (read-only unless it's their own). Reassignments aren't shown. Admins are ranked on the leaderboard like everyone else, but their work stays out of the feed.

On **Leads**, reps open on **My leads**. The owner dropdown switches to **Everyone**, **Unassigned** or one person's leads; other people's leads show the owner's name and open read-only, with a note at the top saying whose lead it is. The full history, notes included, is visible, but the follow-up, log, stage, add-note and edit controls are hidden, and so are the Call/Text buttons. The database refuses those changes anyway. **Pipeline** and **Today** still show only your own leads.

Admins see every lead, can filter by owner, and can tick leads to reassign or delete them in bulk (Delete asks to confirm first). On a lead's page, admins can also change the owner, delete the lead, or delete history entries.

## 9. Tests

```bash
npm test                    # unit tests (normalization, New York dates, CSV parsing, leaderboard, ventures, ventures map, promotions)
npm run test:db             # database tests, against a local Supabase (needs Docker + `npx supabase start`)
npm run test:db:no-docker   # the same database tests on a plain local Postgres + pgTAP (see scripts/db-test/run.sh)
```

The database tests (`supabase/tests/*.test.sql`) prove that:

- a rep can read every lead and its history (notes included), but cannot edit or delete another rep's lead, or add or rewrite activities on it;
- a rep cannot reassign leads, delete leads, or delete activity entries;
- a rep can fix the text of calls, texts and notes they logged on leads they own, an admin can fix anyone's, and nobody can rewrite stage changes or reassignments or change an entry's author, time or lead;
- a rep cannot change their own role or commission rate;
- a deactivated rep sees nothing, and logged-out visitors are refused;
- an admin can see, reassign and delete anything;
- duplicates are blocked: the same phone in any format, or the same business name and city;
- Lost requires a reason, Won requires a deal value and sets the won date (going back to Won within 7 days of leaving it keeps the old date), and stage changes are logged;
- every active member sees every task, only an admin can create, edit or delete one, and a rep can tick off only their own or whole-team tasks;
- an "everyone" task is only done once every rep has ticked it, and each rep can only tick their own box;
- a rep only sees projects assigned to them, can tick their checklist items but not add, rename or delete them, and can't create, edit or delete projects (the archived Projects tables);
- everyone on the team can read the ventures and their tasks, only an admin can change a venture or move a task between ventures, names are unique and can't be blank, timelines can't end before they start, and removing a venture keeps its tasks;
- everyone can see a venture's co-leads, only an admin can add or remove them, a venture has two at most, its lead can't also be a co-lead, and a co-lead who becomes the lead comes off the co-lead list;
- everyone can read the promotions up for grabs, only an admin can add or remove one, and they're trimmed, unique (ignoring case) and 60 characters at most.

## Project layout

```
supabase/migrations/    schema, triggers, RLS policies
supabase/tests/         pgTAP tests for permissions and lead rules
supabase/templates/     invite and password-reset emails
src/proxy.ts            sends logged-out visitors to /login and refreshes sessions
src/lib/supabase/       Supabase clients (server, browser, admin/service-role)
src/lib/auth.ts         getProfile() / requireAdmin() for pages and actions
src/lib/normalize.ts    phone / business-name normalization (mirrors the SQL)
src/lib/leads.ts        lead validation, duplicate check, and changeLeadStage() (every stage change goes through it)
src/lib/dates.ts        "today" and follow-up dates in America/New_York
src/app/(app)/today     overdue + due-today follow-ups, newly assigned leads
src/app/(app)/leads     leads list (mine or the team's), new lead, lead detail (edit, call/text, log, follow-up, stage, history)
src/app/(app)/pipeline  kanban board (press-and-hold to drag on phones)
src/app/(app)/tasks     team task list (admins assign; everyone ticks off their own)
src/app/(app)/ventures  ventures map (hover bubble, side panel), list, team chart (add promotions, drag them onto people), edit ventures (admins)
src/lib/ventures.ts     venture validation, statuses, timeline maths
src/lib/venture-map.ts  where each branch, label, ring and task dot goes on the map
src/lib/promotions.ts   which promotions are up for grabs (title promotions and venture lead seats)
src/app/(app)/admin     dashboard, team, CSV import (admins only)
src/app/api/export      CSV export (admins only)
src/app/api/leads       POST endpoint for n8n (API key)
src/lib/webhook.ts      stage-change webhook (WEBHOOK_URL)
scripts/seed.mjs        demo data
src/lib/import-fields.ts  column matching and parsing for CSV import
src/app/login, auth/, set-password, forgot-password   sign-in flows
src/app/auth/callback   finishes sign-in from invite/reset emails
src/app/auth/accept     invite links an admin copies and texts (signs in on tap)
```
