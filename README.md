# DormMate

Student housing and roommate platform. CSE327 · Section 3 · Group 5.

Plain HTML, CSS and JavaScript, with Supabase for accounts, the database and photo storage.

## What works after Sprint 4

| Part | Status |
|---|---|
| Sign up (student or owner), log in, log out | Real (Supabase Auth) |
| Admin login (`index.html?as=admin`) | Real. Admins are made by the team, never through sign-up |
| Forgot password → email link → `reset-password.html` | Real |
| Google sign-in | Real once Google is turned on in Supabase (step 6) |
| Pages only open for the right role | Real |
| Owner: add listing with photos + ownership proof, drafts, edit, "Still available" | Real |
| Admin: approve / reject listings with a reason, handle reports | Real |
| Student: find a room, listing page with photos, report a listing | Real |
| Student: save listings, request a visit, book a seat, cancel requests | Real (Sprint 3) |
| Owner: accept or decline visits and bookings (accepting takes a seat) | Real (Sprint 3) |
| Student dashboard: saved, upcoming visits, "My home" (tenancy), roommate matches | Real (Sprint 3) |
| Roommate matching: area, gender and budget filter; lifestyle sets the % | Real (Sprint 3) |
| "Current flatmates" on a listing | Real (Sprint 3) |
| Search around 30 universities or inside an area, on a real map (OpenStreetMap) | Real (Sprint 4) |
| Owners place their building on the real map | Real (Sprint 4) |
| Rent invoices: move-in invoice on acceptance, then monthly | Real (Sprint 4) |
| Paying rent (bKash / Nagad / Rocket / card) | Real SSLCommerz sandbox checkout once set up (`supabase/functions/README.md`); test payment otherwise |
| Mess expenses split between flatmates, settle up | Real (Sprint 4) |
| Complaints with photo, owner updates, reopen | Real (Sprint 4) |
| Messages: student ↔ owner, roommate matches, live updates | Real (Sprint 4) |
| Notifications (requests, answers, invoices, payments, complaints, messages, approvals) | Real (Sprint 4) |
| ChatBot answers from Gemini AI | Optional server function (Sprint 4). Without it: built-in answers |

## Sprint 5: going live

Put the site online, set up real emails and build the phone app: follow **RELEASE.md** (step by step,
plus a demo-day checklist). The phone app project is the separate `dormmate-app` folder, and the Mac/Windows app is `dormmate-desktop`.

## Setup (once per Supabase project)

1. **Create the project.** On supabase.com, make a new project called `dormmate`. Save the database password.
2. **Create the tables.** In the project, open **SQL Editor → New query**, paste everything from `supabase/01_sprint2_schema.sql` and click **Run**. It should say "Success". Then do the same with `supabase/03_sprint3_schema.sql`, `supabase/04_sprint4_schema.sql`, `supabase/05_sslcommerz.sql`, `supabase/06_sprint5.sql` and `supabase/07_roommates.sql`, in that order. Running them again later is safe.
3. **Connect the website.** Open **Project Settings → API** (or **API Keys**). Copy the **Project URL** and the **anon / publishable key** into `js/config.js`. Never put the `service_role` / secret key in the website.
4. **Allow the site's address.** Open **Authentication → URL Configuration**:
   - **Site URL:** `http://127.0.0.1:5500` while developing (the deployed link later).
   - **Redirect URLs:** add `http://127.0.0.1:5500/**` and `http://localhost:5500/**` (and the deployed link + `/**` later).
5. **While testing (optional):** under **Authentication → Sign In / Providers → Email**, turn off **Confirm email** so new accounts can log in straight away. Turn it back on before the final demo.
6. **Google sign-in (optional):** turn on **Google** in the same providers list. It needs a Client ID and Secret from Google Cloud Console (APIs & Services → Credentials → OAuth client ID → Web application). In Google, set the redirect URI to `https://YOUR-PROJECT.supabase.co/auth/v1/callback`.
7. **Make an admin.** Under **Authentication → Users → Add user**, create the admin's email + password (tick auto-confirm). Then in the SQL Editor run:
   ```sql
   update public.profiles set role = 'admin', role_chosen = true
   where email = 'dormmate.admin@gmail.com';
   ```
8. **AI ChatBot (optional).** Follow `supabase/functions/README.md`, then set `aiChat: true` in `js/config.js`.
8b. **SSLCommerz payments.** Follow the SSLCommerz part of `supabase/functions/README.md`, then set `sslcommerz: true` in `js/config.js`.
9. **Sample listings (optional).** After someone signs up as an owner, run `supabase/02_sample_listings.sql` in the SQL Editor. It adds 5 approved listings and 1 waiting for review.

## Running it

Open the folder in VS Code and use **Live Server** (right-click `index.html` → Open with Live Server). Opening the HTML file directly works for most things, but Google sign-in and email links need Live Server or the deployed link.

## Files

- `js/config.js`: Supabase URL and key
- `js/api.js`: every database call, plus the check that sends people to the right page
- `js/layout.js`: sidebar, shared helpers
- `js/pages/*.js`: one script per page
- `js/map.js`: the real map (Leaflet + OpenStreetMap) and distances
- `js/data.js`: universities and areas (with map positions), area rent averages, sample data the ChatBot uses
- `supabase/functions/`: server functions: `dormmate-chat` (Gemini ChatBot) and `sslcommerz` (payments)
- `supabase/`: database scripts to run in the SQL Editor
- `supabase/email-templates/`: DormMate-styled emails for Supabase (reset password, confirm signup)
- `manifest.webmanifest`, `assets/icons/`: app icon for "Add to Home screen"
- `netlify.toml`, `404.html`: settings for the Netlify website
- `RELEASE.md`: how to put DormMate online, emails, phone app, demo day
