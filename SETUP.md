# Running Navora on your computer

Navora is two apps that run side by side:

| Folder     | What it is                                   | Runs on                 |
|------------|----------------------------------------------|-------------------------|
| `BackEnd`  | The API — Node.js + Express + PostgreSQL     | <http://localhost:4000> |
| `FrontEnd` | The website — React + Vite                   | <http://localhost:5173> |

Setup takes about 15 minutes the first time. After that, starting Navora is
just two commands (see [Every time after that](#every-time-after-that)).

---

## Moving the project to another computer

Skip this if the project is already on the machine you're setting up.

Send the whole project folder **minus** the parts that are built locally or
belong to one particular machine:

| Delete before zipping   | Why                                                   |
|-------------------------|-------------------------------------------------------|
| `BackEnd/node_modules`  | Rebuilt by `npm install` in step 2 — large, and built for the sender's computer |
| `FrontEnd/node_modules` | Same                                                  |
| `FrontEnd/dist`         | Build output, regenerated whenever it's needed        |
| `BackEnd/.env`          | Holds the sender's passwords — step 3 makes a fresh one |
| `FrontEnd/.env`         | Same; step 3 recreates it from the template           |
| `BackEnd/uploads`       | Profile photos and offer banners from the sender's database |

Keep everything else, including both `.env.example` files — step 3 needs them.

Two things **don't** travel with the folder, and that's expected:

- **The database.** PostgreSQL keeps it outside the project folder, so the new
  computer starts empty. Steps 4 and 5 rebuild the tables and load the routes,
  timetables and promo codes. Accounts and bookings made on the old machine
  won't be there — sign up again on the new one.
- **Uploaded images.** Profile photos and Today's Offer banners live in
  `BackEnd/uploads`, which the API recreates on startup. Since the database
  starts empty, nothing is left pointing at the old files anyway.

---

## 1. Install the tools

- **Node.js 18 or newer** — <https://nodejs.org> (the LTS version is fine).
  Check with `node -v`.
- **PostgreSQL** — <https://www.postgresql.org/download/>. Navora was built on
  PostgreSQL 18. During installation you choose a password for the `postgres`
  user — **write it down**, step 3 needs it.
- *(Optional)* **pgAdmin**, to look at the database. It comes with the
  PostgreSQL installer on Windows.

Make sure PostgreSQL is running (on Windows it installs as a service and starts
by itself).

## 2. Install the project's packages

Open a terminal in the project folder and run:

```bash
cd BackEnd
npm install
cd ../FrontEnd
npm install
```

> If you received the project as a zip and it contains `node_modules` folders,
> delete them first — they're built for the sender's computer.

## 3. Create the settings files

Each app reads its settings from a `.env` file. Templates are included:
copy `.env.example` to `.env` in **both** folders.

> Always start from `.env.example`, even if the folder you received still has a
> `.env` in it. That file holds the sender's database password, admin password
> and `JWT_SECRET` — reusing it means sharing their credentials, and the
> database password won't match the account step 4 creates on this computer.

**Windows (PowerShell):**

```powershell
Copy-Item BackEnd\.env.example BackEnd\.env
Copy-Item FrontEnd\.env.example FrontEnd\.env
```

**macOS / Linux:**

```bash
cp BackEnd/.env.example BackEnd/.env
cp FrontEnd/.env.example FrontEnd/.env
```

Then open **`BackEnd/.env`** and fill in these lines:

| Setting                  | What to put there                                                                 |
|--------------------------|-----------------------------------------------------------------------------------|
| `PG_SUPERUSER_PASSWORD`  | The `postgres` password from step 1.                                              |
| `DB_PASSWORD`            | Any password you like. It's for the app's own database account, created in step 4. |
| `JWT_SECRET`             | A long random string. Generate one with the command below.                        |
| `ADMIN_EMAIL`            | The email for the staff (admin panel) login.                                      |
| `ADMIN_PASSWORD`         | A password for that staff login.                                                  |

Generate `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Everything else can stay as it is. `FrontEnd/.env` needs no changes.

## 4. Create the database

From the `BackEnd` folder:

```bash
npm run db:setup      # creates the "navora" database and its app account
npm run db:migrate    # creates the tables
```

Both are safe to run again if something goes wrong halfway.

## 5. Add the routes and timetables

Still in `BackEnd`, load the bus, train, flight and launch networks, the promo
codes, and the staff account:

```bash
npm run db:seed:bus
npm run db:seed:train
npm run db:seed:air
npm run db:seed:launch
npm run db:seed:offers
npm run db:seed:admin
```

Individual departures aren't stored in advance — they're created
automatically for whatever date someone searches.

## 6. Start Navora

You need **two terminals**, one for each app.

**Terminal 1 — the API:**

```bash
cd BackEnd
npm run dev
```

Wait for:

```
✓ database: navora (as navora_app)
✓ Navora API on http://localhost:4000
```

**Terminal 2 — the website:**

```bash
cd FrontEnd
npm run dev
```

Then open **<http://localhost:5173>** in your browser.

## 7. Try it

- **Sign up** with any email and password, then search a route — e.g. bus,
  Dhaka → Chittagong, any upcoming date.
- *(Optional)* To see a dashboard full of sample trips, sign up first, then run
  this in `BackEnd` (use the email you signed up with):

  ```bash
  npm run db:seed you@example.com
  ```

- **Staff login:** the "Staff Login" link under the sign-in form, with the
  `ADMIN_EMAIL` / `ADMIN_PASSWORD` from step 3.
- **Today's Offer:** in the admin panel, open **Today's Offer** → *New
  Announcement*, give it a headline and switch it on. Open the home page in a
  fresh browser tab and it pops up; the "Today's Offer" link in the navbar
  reopens it afterwards. Switch several on and visitors page through them.

  > The promo code on an announcement is **display text only** — it's what the
  > reader copies down. To make that code actually reduce the fare at checkout,
  > create it under **Offers** as well, with the same spelling. Without that,
  > the payment page answers "That promo code doesn't exist".

---

## Optional features

These are off or limited by default. Navora works fully without them.

### Google and Facebook sign-in

Already configured — the Firebase values in `FrontEnd/.env` and
`FIREBASE_PROJECT_ID` in `BackEnd/.env` come pre-filled.

- **Google** works for any Google account.
- **Facebook** is in *development mode*: it only works for people the app's
  owner has added as testers. Ask the project owner to add your Facebook
  account under **App roles → Roles → Testers**, then accept the invite on
  Facebook.
- Only works on `http://localhost:5173`. Opening the site any other way (a
  network IP, another port) needs that address added in Firebase under
  **Authentication → Settings → Authorized domains**.

Accounts are linked by email: if you sign in with Google using the same email
as an existing Navora account, you land in that account. Facebook deliberately
won't do this, because Facebook doesn't confirm email addresses — sign in the
way you originally registered instead.

### Emailing tickets after booking

Off until you add a mailbox. The API prints `• email: disabled` at startup,
and bookings work normally — tickets can still be downloaded as a PDF.

To turn it on with a Gmail account:

1. Turn on 2-Step Verification: <https://myaccount.google.com/security>
2. Create an App Password: <https://myaccount.google.com/apppasswords>
3. In `BackEnd/.env`, set `SMTP_USER` to your Gmail address and `SMTP_PASS` to
   the 16-character App Password (**not** your Gmail password).
4. Restart the API. It should print `✓ email: sending as you@gmail.com`.

Tickets are then emailed to travellers after booking, unless they switch off
**Profile → Preferences → Email Updates**.

---

## Every time after that

```bash
cd BackEnd && npm run dev       # terminal 1
cd FrontEnd && npm run dev      # terminal 2
```

After changing a `.env` file, restart that app — neither reloads settings by
itself.

## Troubleshooting

| You see                                                   | Fix                                                                                                                                                                      |
|-----------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `Password authentication failed` during `db:setup`         | `PG_SUPERUSER_PASSWORD` in `BackEnd/.env` doesn't match your `postgres` password.                                                                                          |
| `Could not reach PostgreSQL` or `cannot reach database`    | PostgreSQL isn't running, or `npm run db:setup` hasn't been run yet.                                                                                                       |
| `EADDRINUSE … 4000` (or `5173`)                           | Something is already using that port — often an API you started earlier in another terminal. Close it, or on Windows find it with `Get-NetTCPConnection -LocalPort 4000` and stop that process. |
| The site says **"Can't reach the server"**                 | The API (terminal 1) isn't running.                                                                                                                                        |
| Searches return **no results**                             | The seed scripts in step 5 haven't been run.                                                                                                                               |
| **"Google sign-in isn't available yet"**                   | `FrontEnd/.env` is missing or empty — copy it from `.env.example` and restart the website.                                                                                  |
| Google/Facebook: **"isn't allowed on this address"**       | You're not on `http://localhost:5173`. See [Google and Facebook sign-in](#google-and-facebook-sign-in).                                                                  |
| Facebook login shows an app-not-available error            | Your Facebook account isn't a tester of the app yet — ask the project owner to add you.                                                                                    |

---

## Before you zip this project to send it on

- **Leave out `node_modules`** in both folders — it's huge and the receiver
  reinstalls it in step 2.
- **Leave out both `.env` files.** `BackEnd/.env` contains your database
  password, JWT secret, admin password and (if set) your Gmail App Password.
  The receiver creates their own from `.env.example` in step 3.
- The `.env.example` files, `SETUP.md` and everything else should be included.
