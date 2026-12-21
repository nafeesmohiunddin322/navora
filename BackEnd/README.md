# Navora API

Node.js + Express + PostgreSQL backend. Currently covers authentication.

## Setup

1. **Put your PostgreSQL superuser password in `.env`**

   Open `BackEnd/.env` and fill in the one blank line:

   ```
   PG_SUPERUSER_PASSWORD=your-postgres-password-here
   ```

   This is the password you chose in the PostgreSQL 18 installer for the
   `postgres` user. It is used *once*, to create the database and the
   application role — the API itself connects as `navora_app`.

2. **Create the database and the app role**

   ```bash
   npm run db:setup
   ```

3. **Create the tables**

   ```bash
   npm run db:migrate
   ```

4. **Run the API**

   ```bash
   npm run dev
   ```

   It listens on <http://localhost:4000> and accepts requests from the Vite dev
   server on port 5173.

## Admin account

The admin panel signs in with a real account in the `users` table whose `role`
is `admin`. Its credentials live in `BackEnd/.env`:

```
ADMIN_NAME=Super Admin
ADMIN_EMAIL=admin@navora.bd
ADMIN_PASSWORD=...
```

Create or update that account with:

```bash
npm run db:seed:admin
```

The password is stored only as a bcrypt hash. To change it, edit
`ADMIN_PASSWORD` and re-run the script — that also signs out any existing admin
session. Admin accounts can't use the traveller login, and traveller accounts
can't use Staff Login.

## Seeing the table in pgAdmin

1. Open pgAdmin and connect to **PostgreSQL 18** (it will ask for the `postgres`
   password).
2. In the left tree: `Servers → PostgreSQL 18 → Databases → navora → Schemas →
   public → Tables → users`.
3. Right-click `users` → **View/Edit Data → All Rows**.

If `navora` isn't in the tree, right-click **Databases** and hit *Refresh*.

To watch rows appear as you sign up, keep that data tab open and press the
refresh button after registering through the app.

## Endpoints

| Method | Path                | Auth   | Purpose                                  |
|--------|---------------------|--------|------------------------------------------|
| GET    | `/api/health`       | —      | Liveness check                           |
| POST   | `/api/auth/signup`  | —      | Register; returns a JWT and the user      |
| POST   | `/api/auth/login`   | —      | Log in; returns a JWT and the user        |
| GET    | `/api/auth/me`      | Bearer | The current user, for restoring a session |
| POST   | `/api/admin/login`  | —      | Staff sign-in; only succeeds for `role = 'admin'` |
| GET    | `/api/admin/me`     | Bearer (admin) | The signed-in admin, for restoring the panel |
| GET    | `/api/admin/bus/options` | Bearer (admin) | Operators, cities and known stops for the route form |
| GET    | `/api/admin/bus/routes`  | Bearer (admin) | Every bus route with live booking counts |
| POST   | `/api/admin/bus/routes`  | Bearer (admin) | Add a route — live in passenger search immediately if active |
| PATCH  | `/api/admin/bus/routes/:id` | Bearer (admin) | Edit a route, or send `{ "active": false }` to hide it |
| DELETE | `/api/admin/bus/routes/:id` | Bearer (admin) | Delete a route with no bookings (409 otherwise) |

Validation failures return `400` with a `fields` object (`{ email: "..." }`)
that the login form renders directly under the matching input.

## Notes on the schema

`users.password_hash` holds a bcrypt hash at cost 12 — plaintext passwords are
never stored or logged. Emails are normalised to lowercase before insert, and a
`CHECK` constraint enforces that, so `A@x.com` and `a@x.com` can't both exist.

Login deliberately answers "Incorrect email or password" for both an unknown
email and a wrong password, and runs a bcrypt comparison even when no user was
found, so response timing doesn't reveal which emails are registered.
