# DormMate · Sprint 5 release guide

Everything here is done in websites' dashboards (Netlify, Supabase, Google) or on your own computer.
Do the parts in order. Where it says `YOUR-SITE`, use the name you pick in part 1
(for example `dormmate-nsu`, which gives `https://dormmate-nsu.netlify.app`).

---

## 0. Update the database (1 min)

In Supabase → **SQL Editor → New**, paste everything from `supabase/06_sprint5.sql` → **Run**.
Then do the same with `supabase/07_roommates.sql` (roommate requests: send → accept → "My roommates").
Students then choose their university when they sign up (before, everyone got North South University).
Existing student accounts keep the university they have; they can change it on their dashboard
(the *change* link under the greeting).

---

## 1. Put the website online (Netlify, free)

1. **Sign up first** at netlify.com (Sign up with Email or GitHub/Google). Don't use the "drop without
   an account" option: sites dropped without an account are deleted after about an hour.
2. In Netlify: **Add new project** (older screens say *Add new site*) → **Deploy manually**.
3. Drag the whole **CSE327** folder onto the box. Wait until it says *Published*.
4. Rename it: **Project configuration** (or *Site configuration*) → **Change project name** → type
   e.g. `dormmate-nsu` → Save. Your link is now `https://dormmate-nsu.netlify.app`.
5. Open the link: the login page should appear.

**Updating later:** open the project → **Deploys** → drag the CSE327 folder again.
On the free plan every upload uses some of your monthly allowance, so collect several changes
and upload them together instead of after every small edit.

The `netlify.toml` file in the folder sets this up for you: the `supabase/` folder is not shown on
the website, and new uploads are picked up straight away.

---

## 2. Tell Supabase the new address

1. **Authentication → URL Configuration**
   - **Site URL:** `https://YOUR-SITE.netlify.app`
   - **Redirect URLs → Add URL:** `https://YOUR-SITE.netlify.app/**`
   - Keep `http://127.0.0.1:5500/**` and `http://localhost:5500/**` so Live Server still works.
2. **Edge Functions → Secrets → `SITE_URL`**: replace the value with both addresses, comma-separated:
   `http://127.0.0.1:5500,https://YOUR-SITE.netlify.app`
   (this is the list of sites allowed to take SSLCommerz payments).
3. **Google login (if you set it up):** in Google Cloud Console → **APIs & Services → Credentials** →
   your OAuth client → **Authorized JavaScript origins → Add URI** → `https://YOUR-SITE.netlify.app` → Save.
   The redirect URI stays the Supabase one (`https://ccrysznqyqttqdadegck.supabase.co/auth/v1/callback`).

**Check:** on the live link, log in as student, owner and admin; open Find a room (the map should show
real streets); pay an invoice through SSLCommerz (you should land back on the live site, not 127.0.0.1).

---

## 3. Real emails for everyone (Forgot password)

Supabase's built-in email only reaches your own team. To send to any student, connect a Gmail account.

1. Use a Gmail just for the project (e.g. `dormmate.team@gmail.com`).
2. In that Google account: **Security → 2-Step Verification → turn on**.
3. Then search **App passwords** in the Google account settings → create one named `Supabase`.
   Google shows a 16-letter password once. Copy it (it's not your normal Gmail password).
4. Supabase → **Authentication → Emails → SMTP Settings** → **Enable custom SMTP**:
   | Field | Value |
   |---|---|
   | Sender email | `dormmate.team@gmail.com` |
   | Sender name | `DormMate` |
   | Host | `smtp.gmail.com` |
   | Port | `465` |
   | Username | `dormmate.team@gmail.com` |
   | Password | the 16-letter app password (no spaces) |
   Save. Supabase checks the connection when you save.
5. **Nicer emails (optional):** Supabase → **Authentication → Emails → Templates**:
   - *Reset password*: subject `Reset your DormMate password`, body = everything in
     `supabase/email-templates/reset-password.html`
   - *Confirm signup*: subject `Confirm your DormMate account`, body = `supabase/email-templates/confirm-signup.html`
6. **Test:** log out → *Forgot password?* → enter a student's Gmail → the email arrives (check spam) →
   the link opens `reset-password.html` on the live site → set a new password → log in.

Gmail limits how many emails one account sends per day; that is plenty for a class project.
**Confirm email** can stay off for the demo (students can log in straight after signing up).

---

## 4. The phone app

The app is in the separate **dormmate-app** folder (keep it outside CSE327, so it isn't uploaded to
Netlify). It opens your live website inside a real Android / iPhone app, so:
- every time you upload a new version to Netlify, the app shows it too (no new APK needed);
- it needs internet (without it, a "No internet connection" screen with *Try again* shows);
- Google login is hidden inside the app (Google doesn't allow its sign-in inside apps): use email and password.

Build steps are in `dormmate-app/README.md`. Short version for Android:
`node set-url.js https://YOUR-SITE.netlify.app` → `npm install` → `npx cap add android` →
`npm run icons` → `npx cap sync` → `npx cap open android` → Android Studio → **Build → Build APK(s)**.

Students can also use the website like an app without installing anything: open the link on the phone
→ browser menu → **Add to Home screen** (it gets the DormMate icon).

### Desktop app (Mac and Windows)

The **dormmate-desktop** folder (also next to CSE327, not inside it) makes a real DormMate application:
a `.dmg` for Mac and an `.exe` installer for Windows. Like the phone app, it opens your live website in
its own window. Steps are in `dormmate-desktop/README.md`. Short version on your Mac:
`node set-url.js https://YOUR-SITE.netlify.app` → `npm install` → `npm start` (try it) → `npm run dist:mac`.
The Windows installer is easiest to build on a Windows laptop with the same steps and `npm run dist:win`.

Without building anything, Chrome or Edge can also install the website as an app:
Chrome menu → **Cast, save, and share → Install page as app** (Edge: **Apps → Install this site as an app**).

---

## 5. Optional extras

- **AI ChatBot:** follow `supabase/functions/README.md` (Gemini key → secret → deploy `dormmate-chat`),
  then `aiChat: true` in `js/config.js`, and upload to Netlify again.
- **Sample listings:** `supabase/02_sample_listings.sql` (after an owner account exists).

---

## 6. Demo-day checklist

**One or two days before**
- [ ] Open the Supabase dashboard. Free projects **pause after a week without use**; if it says
      *Paused*, click **Resume** (your data is kept). Then open the live site once.
- [ ] Log in once with each account: **student**, **second student**, **owner**, **admin**. Write the
      emails and passwords down privately (not in the slides).
- [ ] At least 3 approved listings near a university, with photos.
- [ ] The student has an accepted booking, so there is a **due invoice** for the SSLCommerz demo.
- [ ] The phone app is installed on a phone, and the desktop app on the presenting laptop; both open the live site.
- [ ] Record a short screen video of the main flows, as a backup if the internet fails.

**Suggested demo order (about 8 minutes)**
1. Student: sign up → dashboard → Find a room (change university and area, map) → open a listing
   (true cost, distance) → request a visit and book.
2. Owner: add a listing (pin on the map, photos) → accept the booking → see requests and money.
3. Admin: verification queue (automatic checks) → approve the new listing → reports.
4. Student: notification → Rent & Payments → **Pay with SSLCommerz** (sandbox card
   `4111 1111 1111 1111`, CVV `111`) → receipt → owner sees "Rent received".
5. Roommate matching (compatibility %) → message a match → mess expenses → raise a complaint →
   owner updates it.
6. Show the same thing in the phone app and the desktop app.

**Sandbox payment details:** card `4111 1111 1111 1111`, CVV `111`, a future expiry date;
mobile wallets OTP `111111` or `123456`.

---

## If something goes wrong

| Problem | Fix |
|---|---|
| Live site: login works but Google/reset links go to 127.0.0.1 | Part 2, step 1: Site URL must be the Netlify address |
| "This website address isn't allowed to take payments" | Part 2, step 2: add the Netlify address to `SITE_URL` |
| After paying, you land on the wrong site | Same as above; also make sure you started the payment on the live site |
| Map is grey | The phone/computer is offline, or OpenStreetMap is blocked on that network |
| "Email address not authorized" / no reset email | Part 3 (custom SMTP) isn't set up yet |
| Everything fails with network errors | Supabase project is paused: Resume it |
| App shows "No internet connection" with internet on | The address in `capacitor.config.json` is wrong: run `node set-url.js ...` again, then `npx cap sync` and rebuild |
