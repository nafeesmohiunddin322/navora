# Navora

Navora is a full-stack public transport booking platform for Bangladesh supporting **Bus**, **Train**, **Flight**, and **Launch** ticket booking alongside a dedicated **staff admin panel** for managing routes, operators, bookings, payments, users, promotional offers, announcements, and reports.

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** Node.js, Express
- **Database:** PostgreSQL
- **Authentication:** JWT (email/password & staff sessions) and Firebase Auth (optional Google/Facebook sign-in)

## Prerequisites

- **Node.js** 18 or newer (`node -v`)
- **PostgreSQL** 18 (or a compatible modern PostgreSQL installation) running locally with a `postgres` superuser account

## Quick Setup

For full step-by-step instructions, optional feature configuration (Google/Facebook sign-in and SMTP e-ticket emails), and troubleshooting, see [SETUP.md](./SETUP.md).

### 1. Clone the repository

```bash
git clone https://github.com/nafeesmohiunddin322/navora.git
cd navora
```

### 2. Install dependencies

```bash
cd BackEnd && npm install
cd ../FrontEnd && npm install
```

### 3. Configure environment variables

Copy each `.env.example` file to `.env`:

```bash
cp BackEnd/.env.example BackEnd/.env
cp FrontEnd/.env.example FrontEnd/.env
```

Open `BackEnd/.env` and set your own values for the variables defined in `BackEnd/.env.example`:

- `PG_SUPERUSER_PASSWORD` — your local PostgreSQL `postgres` superuser password (used only by `npm run db:setup`)
- `DB_PASSWORD` — password for the `navora_app` database role created during setup
- `JWT_SECRET` — a long random string (for example: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`)
- `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` — choose your own staff admin name, email, and password (used by `db:seed:admin`)

Optional integrations (can be left empty to run locally without them):

- **E-ticket email delivery (`BackEnd/.env`):** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`
- **Firebase social sign-in:** `FIREBASE_PROJECT_ID` in `BackEnd/.env`, plus `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID` in `FrontEnd/.env`

Keep `VITE_API_URL` in `FrontEnd/.env` pointed at the backend (`http://localhost:4000` by default).

### 4. Set up, migrate, and seed the database

From `BackEnd/`:

```bash
cd BackEnd
npm run db:setup
npm run db:migrate
npm run db:seed:all
```

`npm run db:seed:all` loads the bus, train, flight, and launch networks, sample promo offers, and the staff admin account configured in `BackEnd/.env`.

### 5. Run the backend and frontend

Start each app in its own terminal:

```bash
# Terminal 1 — API (http://localhost:4000)
cd BackEnd
npm run dev
```

```bash
# Terminal 2 — Web app (http://localhost:5173)
cd FrontEnd
npm run dev
```

Open <http://localhost:5173> in your browser.

## Reaching the Admin Panel

1. Open the sign-in screen in the web app.
2. Click the **"Staff Login"** link below the sign-in form.
3. Sign in with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` you chose in `BackEnd/.env` (seeded via `npm run db:seed:all` or `npm run db:seed:admin`).

## Folder Structure

```text
.
├── README.md                 # Project overview and quick start
├── SETUP.md                  # Detailed setup, optional features, and troubleshooting
├── navora-erd.pdf            # Database entity-relationship diagram
├── setup-navora.sh           # Helper script for local setup
├── start-navora.sh           # Helper script to start backend and frontend
├── cleanup-navora.sh         # Helper script to clean up local processes/logs
├── BackEnd/
│   ├── .env.example          # Backend environment variable template
│   ├── package.json
│   ├── db/                   # PostgreSQL schema, setup, migration, and seed scripts
│   └── src/
│       ├── server.js         # Express API entrypoint
│       ├── middleware/       # Auth and request middleware
│       ├── routes/           # Public transport, booking, profile, and admin API routes
│       └── ticket/           # E-ticket PDF generation and email delivery
└── FrontEnd/
    ├── .env.example          # Frontend environment variable template
    ├── package.json
    ├── vite.config.ts
    ├── public/               # Static images, logos, and background videos
    └── src/
        ├── main.tsx          # React entrypoint
        ├── app/              # Pages, booking flows, admin UI, API client, and components
        ├── assets_seats/     # Seat map imagery for bus, flight, and launch
        └── styles/           # Tailwind and theme stylesheets
```
