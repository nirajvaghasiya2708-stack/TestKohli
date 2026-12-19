# French with Kohli: website (React + Supabase + Stripe)

This is the real version of the website: the public pages, student sign-up and login, enrolment with
live seat counts, a 1:1 consultation booking with no account needed, and three portals (student, tutor, main admin).

- **Front end:** React (Vite). It's a static site you can host on Netlify, Vercel or Cloudflare Pages.
- **Back end:** Supabase. It provides the database, logins, PDF storage and three small server functions.
- **Payments:** Stripe Checkout, in CAD. Stripe sends a message back to the site to confirm each payment.

---

## What the website does

| Who | What they can do |
|---|---|
| **Visitor** | Reads the homepage. Books a **1:1 consultation** with name, email, phone and WhatsApp only, then pays $20. They then land on a **booking page** with a countdown and a **Join Zoom** button that switches on 10 minutes before the call. They also get the link by email. Visitors can also send the contact form or a Phase 3 request. |
| **Student** | Signs up, picks a **batch** (sees "x of 10 seats left"; a full batch can't be chosen) and pays with Stripe. In the portal: the Zoom class of their batch, **daily tasks of their batch only** (PDFs and YouTube videos) with tick-to-complete, the course library (only lessons opened for their batch), "request a batch change", and their account and password. |
| **Tutor** | Sees **only the batches a main admin assigned**. Posts daily PDFs and YouTube videos **for their batch**, locks and unlocks lessons for their batch, uploads lesson and exercise PDFs, edits their batch's Zoom link, and sees each student's daily progress. Each of these 5 permissions can be switched off by a main admin (all are **on** by default). |
| **Main admin (max 3)** | Everything. Students and payments (including "mark as paid" for e-Transfer), batches (seats, 2-hour class times, days), **assigning tutors to batches**, daily tasks for any batch (or **several batches at once**), the course library, 1:1 consultation slots **date by date** (a different number of slots each day), team accounts and permissions, inbox (contact form, Phase 3 requests, batch-change requests), prices and settings. |

Security is enforced **in the database** (row-level security), not just by hiding buttons:
- A student can only read their own batch's tasks, PDFs and Zoom link.
- A tutor can't read another batch.
- Nobody can make themselves an admin.
- Only the Stripe confirmation can mark something as paid.

---

## Setup (about 30–45 minutes, once)

You need free accounts on **Supabase**, **Stripe** and **Netlify** (or Vercel). You also need **Node.js 18+**
on your computer to build the site.

### 1. Create the Supabase project
1. Go to https://supabase.com, click **New project** and pick a region close to Canada (e.g. *Canada Central*).
2. Open **SQL Editor** and click **New query**. Run the files in `supabase/migrations/` **one by one, in this order** (paste the whole file, click **Run**, then the next one):
   1. `20261218000000_init.sql` (tables and security rules)
   2. `20261218000001_task_tags.sql` (tags on daily tasks)
   3. `20261218000002_admin_tools.sql` (suspend accounts, spam limits, `updated_at`)
   4. `20261219000000_homework.sql` (homework on the course-library exercises)

   Each file is safe to run again. When you get a new version of the site, run any new file in this folder.
3. Open a new query, paste `supabase/seed.sql` and click **Run**. This adds the prices, the Morning and Evening batches, and the A1–B2 and Phase 2 lesson outline.
4. Go to **Project Settings → API**. Copy the **Project URL** and the **anon public** key. You'll need both in step 4.

### 2. Logins and e-mails (Supabase → Authentication)
1. **URL Configuration → Site URL:** `https://frenchwithkohli.com`. For local testing, use `http://localhost:5173`.
2. **Redirect URLs:** add `https://frenchwithkohli.com/**` and `http://localhost:5173/**`.
3. **Providers → Email:** keep *Confirm email* ON. Students must confirm their email before logging in.
4. *(Recommended before launch)* Go to **Project Settings → Authentication → SMTP** and add your own email sender (e.g. Resend), so confirmation and reset emails come from your domain.

### 3. Server functions and Stripe
Install the Supabase command-line tool (https://supabase.com/docs/guides/cli). Then, in this folder:

```bash
supabase login
supabase link --project-ref YOUR-PROJECT-ID

# Your Stripe secret key (Stripe → Developers → API keys). Use the TEST key (sk_test_…) first.
supabase secrets set STRIPE_SECRET_KEY=sk_test_xxx SITE_URL=https://frenchwithkohli.com

supabase functions deploy create-checkout --no-verify-jwt
supabase functions deploy stripe-webhook --no-verify-jwt
supabase functions deploy admin-users
```

Then connect Stripe to the site:
1. Go to **Stripe → Developers → Webhooks → Add endpoint**.
2. Set the URL to `https://YOUR-PROJECT-ID.supabase.co/functions/v1/stripe-webhook`.
3. Select these events:
   - `checkout.session.completed`
   - `checkout.session.expired`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
4. Copy the **Signing secret** (`whsec_…`) and run:
   `supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_xxx`

**Optional e-mails** (booking confirmation with the booking-page link, and a "new booking" note to you):
1. Create a free account at https://resend.com and verify your domain.
2. Run:
```bash
supabase secrets set RESEND_API_KEY=re_xxx EMAIL_FROM="French with Kohli <hello@frenchwithkohli.com>" ADMIN_NOTIFY_EMAIL=you@example.com
```

**Testing without Stripe:** to try the whole flow without card payments, run
`supabase secrets set DEMO_PAYMENTS=true` and leave `STRIPE_SECRET_KEY` unset. Every checkout is then marked
paid instantly. **Remove this before going live.**

### Server functions without the terminal (copy and paste)
The folder `supabase/paste-into-dashboard/` has each server function as one file. For each of the 3 files:
1. Supabase → **Edge Functions → Deploy a new function → Via Editor**.
2. Name it exactly like the file without `.ts`: `create-checkout`, `stripe-webhook`, `admin-users`.
3. Delete the sample code, paste the whole file, click **Deploy function**.
4. Open the function → **Details** (settings) → turn **off** "Enforce JWT verification" (also called "Verify JWT") → **Save**. This is needed for `create-checkout` and `stripe-webhook`: visitors book without an account, and Stripe can't log in. `admin-users` checks that the caller is an admin itself.
Then add the secrets under **Edge Functions → Secrets**: `SITE_URL`, and either `DEMO_PAYMENTS = true` (testing) or the Stripe keys.

### Demo test data (optional)
To try everything with sample people, run `supabase/seed-demo.sql` in the SQL Editor. It adds a tutor, 5 students (paying, unpaid and one suspended), daily tasks, consultation slots with a booking, and inbox messages. All demo logins use the password `DemoPass123!`. The emails are listed at the top of the file and all end in `@example.com`.
Run the file again at any time to reset the demo data. **Before launch**, remove it by running only part 1 of that file ("Remove old demo data").

### 4. Run the website on your computer
```bash
npm install
cp .env.example .env      # then paste your Project URL and anon key into .env
npm run dev               # opens http://localhost:5173
npm run lint              # code checks (ESLint)
npm run format            # tidy the code (Prettier)
```

### 5. Make yourself the first main admin
1. On the website, click **Student login → Create a student account** and sign up with your own email. Confirm it.
2. In Supabase **SQL Editor**, run:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
3. Log out and back in. You'll now see the admin portal.

Add tutors and up to 2 more main admins from **Team & access**. Each new person gets a temporary password, and you choose their batches.

### 6. Put it online (Netlify)
1. Push this folder to GitHub, then in Netlify choose **Add new site → Import from Git**.
2. Set the build command to `npm run build` and the publish directory to `dist`. These are already in `netlify.toml`.
3. Under **Environment variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Under **Domain management**, add `frenchwithkohli.com`.
   *(Vercel works the same way; `vercel.json` is included.)*

### 7. Before you launch: checklist
- [ ] Portal → **Settings**: check the prices, your **consultation Zoom link**, and your WhatsApp and email.
- [ ] Portal → **Batches & tutors**: set the class times, seats and start dates, and add each batch's Zoom link.
- [ ] Portal → **Course library**: upload the lesson and exercise PDFs.
- [ ] Portal → **1:1 consultations**: open your first slots.
- [ ] Do one real test payment with Stripe **test mode** (card `4242 4242 4242 4242`), then switch `STRIPE_SECRET_KEY` to your live key (`sk_live_…`) and add the live webhook.
- [ ] Remove `DEMO_PAYMENTS` if you set it.

---

## Day-to-day: where things are
- **Post a daily task:** Portal → Daily tasks → choose the batch → tap a date → **+ Add task**. Choose a PDF or paste a YouTube link. Admins can tick several batches to post to all of them at once.
- **Homework:** every exercise you open in the Course library can take homework. Students open the module, and under **Exercise PDFs** there is a **Submit your homework** section with one row per open exercise. They can send PDFs, photos, a voice recording (recorded in the browser) and a typed answer, up to 10 files of 20 MB each.
- **Review homework:** Portal → Homework → choose the batch. *To review* lists new hand-ins; pick an exercise to see who hasn't handed it in. Open one, write a comment, attach a corrected file if you like, then click **Mark reviewed** or **Ask to redo**. The student sees your comment and file in their portal right away. No email is sent. Tutors see this tab if they have the *Course library* or *Daily tasks* permission.
- **Open a lesson for a batch:** Portal → Course library → choose the batch at the top → switch the lesson on.
- **Assign a tutor:** Portal → Batches & tutors → choose the batch → tick the tutor. You can also do this from Team & access.
- **Consultation slots:** Portal → 1:1 consultations → tap a date → set the first time and the number of slots → **Open**. Every date can be different. Booked slots can't be removed; cancel the booking first, and refund it in Stripe if needed.
- **Student paid by e-Transfer:** Portal → Students → **+ Add enrolment** (it's added as paid).
- **Suspend a student:** Portal → Students → **Suspend**. They can't log in, and the database hides all course content from them. **Reactivate** undoes it. Use the *Show* filter to list suspended accounts.
- **Spam limits:** the contact form accepts 5 messages per email per hour (60 per hour in total). An email address can have at most 3 unfinished consultation checkouts in 30 minutes. Login and sign-up limits come from Supabase Auth.
- **Refunds:** do them in the Stripe dashboard, then cancel the enrolment or booking in the portal so the seat or slot opens again.

## Project structure
```
src/                  React app (pages/, components/, lib/)
supabase/migrations/  database tables, security rules, file storage
supabase/seed.sql     starting data (prices, 2 batches, course outline)
supabase/seed-demo.sql  optional demo people and data for testing (re-runnable)
supabase/functions/   create-checkout, stripe-webhook, admin-users (server code)
public/               images and icon
```

## Good to know
- All class and consultation times are shown in **Toronto time (ET)**. Visitors in another time zone also see their own local time on the booking page.
- YouTube videos play inside the page on your real domain. If you open the HTML file straight from your computer, videos open on YouTube instead.
- **Phase 3** (1:1 at $45/session) works as a request: the student sends it, you plan the sessions on WhatsApp, and you take the payment (e.g. a Stripe payment link). Automatic per-session booking can be added later.
