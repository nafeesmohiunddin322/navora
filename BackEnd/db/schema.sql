-- Navora — database schema
-- Applied by `npm run db:migrate`. Safe to re-run (everything is IF NOT EXISTS).

-- ═══ Identity ════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL     PRIMARY KEY,
  full_name     VARCHAR(120)  NOT NULL,
  email         VARCHAR(255)  NOT NULL UNIQUE,
  password_hash TEXT          NOT NULL,
  phone         VARCHAR(20),
  role          VARCHAR(20)   NOT NULL DEFAULT 'user',
  is_active     BOOLEAN       NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT users_role_check  CHECK (role IN ('user', 'admin')),
  CONSTRAINT users_email_check CHECK (email = lower(email))
);

-- Added after the table already existed, so it needs its own statements. It is
-- created nullable and backfilled from created_at rather than defaulting to
-- now(): an account that has never changed its password last "changed" it at
-- signup, and stamping the migration time instead would sign every existing
-- traveller out for no reason.
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
UPDATE users SET password_changed_at = created_at WHERE password_changed_at IS NULL;
ALTER TABLE users ALTER COLUMN password_changed_at SET DEFAULT now();
ALTER TABLE users ALTER COLUMN password_changed_at SET NOT NULL;

-- Profile photo. Holds a path under /uploads (e.g. "/uploads/avatars/3-xxxx.jpg"),
-- never a filesystem path or a full URL — the frontend prefixes it with the
-- API's own base URL, so the same row works unchanged in every environment.
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- Social sign-in. A traveller who joins through Google has no password until
-- they choose to set one, so password_hash becomes optional; every place that
-- checks a password handles NULL rather than handing it to bcrypt.
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

-- Which outside account (a Google account today, Facebook later) belongs to
-- which traveller. Keyed on the provider's own stable user id, never on email:
-- people change the address on their Google account, and the link must
-- survive that. `email` is only a record of what the provider said at link time.
CREATE TABLE IF NOT EXISTS user_identities (
  id           BIGSERIAL    PRIMARY KEY,
  user_id      BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider     VARCHAR(20)  NOT NULL,
  provider_uid VARCHAR(128) NOT NULL,
  email        VARCHAR(255),
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT user_identities_provider_check CHECK (provider IN ('google', 'facebook')),
  CONSTRAINT user_identities_unique         UNIQUE (provider, provider_uid)
);

CREATE INDEX IF NOT EXISTS user_identities_user_idx ON user_identities (user_id);

COMMENT ON TABLE  users               IS 'Registered Navora travellers and staff';
COMMENT ON COLUMN users.password_changed_at IS
  'Any token issued before this moment is refused, so changing a password logs out every other session';
COMMENT ON COLUMN users.email         IS 'Login identifier — always stored lowercase';
COMMENT ON COLUMN users.password_hash IS 'bcrypt hash, cost 12 — never a plaintext password';
COMMENT ON COLUMN users.role          IS 'user = traveller, admin = staff/back-office';

-- One row per user, holding the Dashboard → Profile → Preferences toggles.
CREATE TABLE IF NOT EXISTS user_preferences (
  user_id       BIGINT       PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  notify_sms    BOOLEAN      NOT NULL DEFAULT TRUE,
  notify_email  BOOLEAN      NOT NULL DEFAULT TRUE,
  notify_offers BOOLEAN      NOT NULL DEFAULT FALSE,
  theme         VARCHAR(10)  NOT NULL DEFAULT 'light',
  language      VARCHAR(2)   NOT NULL DEFAULT 'en',
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT user_prefs_theme_check CHECK (theme IN ('light', 'dark')),
  CONSTRAINT user_prefs_lang_check  CHECK (language IN ('en', 'bn'))
);

-- ═══ Catalog ═════════════════════════════════════════════════════════════════

-- Every place a journey can start or end: bus cities, railway stations,
-- airports and river ghats all live here, separated by `kind`.
CREATE TABLE IF NOT EXISTS locations (
  id         BIGSERIAL    PRIMARY KEY,
  kind       VARCHAR(10)  NOT NULL,
  code       VARCHAR(10),
  name       VARCHAR(120) NOT NULL,
  city       VARCHAR(80),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT locations_kind_check CHECK (kind IN ('city', 'station', 'airport', 'ghat')),
  CONSTRAINT locations_unique     UNIQUE (kind, name)
);

COMMENT ON COLUMN locations.code IS 'IATA for airports (DAC, CGP); station code for rail; NULL otherwise';

CREATE TABLE IF NOT EXISTS operators (
  id         BIGSERIAL    PRIMARY KEY,
  name       VARCHAR(120) NOT NULL,
  mode       VARCHAR(10)  NOT NULL,
  rating     NUMERIC(2,1),
  is_active  BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT operators_mode_check CHECK (mode IN ('bus', 'train', 'air', 'launch')),
  CONSTRAINT operators_unique     UNIQUE (name, mode)
);

-- A recurring timetable entry, NOT a single departure. `operating_days` mirrors
-- the UI's "Daily" / "Not Fri" / "Wed, Sat".
CREATE TABLE IF NOT EXISTS routes (
  id                BIGSERIAL    PRIMARY KEY,
  operator_id       BIGINT       NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
  mode              VARCHAR(10)  NOT NULL,
  origin_id         BIGINT       NOT NULL REFERENCES locations(id),
  destination_id    BIGINT       NOT NULL REFERENCES locations(id),
  departure_time    TIME         NOT NULL,
  arrival_time      TIME         NOT NULL,
  arrival_day_offset SMALLINT    NOT NULL DEFAULT 0,
  operating_days    VARCHAR(40)  NOT NULL DEFAULT 'Daily',
  vehicle_name      VARCHAR(120),
  vehicle_number    VARCHAR(40),
  amenities         TEXT[]       NOT NULL DEFAULT '{}',
  is_active         BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT routes_mode_check   CHECK (mode IN ('bus', 'train', 'air', 'launch')),
  CONSTRAINT routes_endpoints_ck CHECK (origin_id <> destination_id)
);

COMMENT ON COLUMN routes.vehicle_name       IS 'Train or vessel name (Subarna Express, MV Kirtankhola-1). NULL for bus/air, where the operator name is what the traveller sees.';
COMMENT ON COLUMN routes.arrival_day_offset IS '1 when the journey lands the next calendar day, e.g. an overnight launch';

-- Pricing tiers on a route. Bus routes have exactly one; train has up to five;
-- air has economy/business; launch has deck/single/double/vip.
CREATE TABLE IF NOT EXISTS fare_classes (
  id          BIGSERIAL    PRIMARY KEY,
  route_id    BIGINT       NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  code        VARCHAR(30)  NOT NULL,
  label       VARCHAR(60)  NOT NULL,
  label_bn    VARCHAR(60),
  price       NUMERIC(10,2) NOT NULL,
  capacity    INTEGER      NOT NULL DEFAULT 0,
  unit_label  VARCHAR(20)  NOT NULL DEFAULT 'per person',
  baggage     VARCHAR(20),
  refundable  BOOLEAN      NOT NULL DEFAULT TRUE,
  description TEXT,
  amenities   TEXT[]       NOT NULL DEFAULT '{}',

  CONSTRAINT fare_classes_unique     UNIQUE (route_id, code),
  CONSTRAINT fare_classes_unit_check CHECK (unit_label IN ('per person', 'per cabin'))
);

COMMENT ON COLUMN fare_classes.unit_label IS
  'per cabin means the fare buys a whole cabin, so the dashboard renders "VIP Cabin × 1" instead of a seat list';

-- ═══ Scheduling ══════════════════════════════════════════════════════════════

-- One dated departure of a route. This is the thing a booking points at, and
-- it is what makes seat availability date-specific.
CREATE TABLE IF NOT EXISTS trips (
  id          BIGSERIAL   PRIMARY KEY,
  route_id    BIGINT      NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  travel_date DATE        NOT NULL,
  status      VARCHAR(12) NOT NULL DEFAULT 'scheduled',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT trips_status_check CHECK (status IN ('scheduled', 'departed', 'cancelled')),
  CONSTRAINT trips_unique       UNIQUE (route_id, travel_date)
);

-- ═══ Bookings ════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS bookings (
  id              BIGSERIAL     PRIMARY KEY,
  ref             VARCHAR(24)   NOT NULL UNIQUE,
  user_id         BIGINT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trip_id         BIGINT        NOT NULL REFERENCES trips(id) ON DELETE RESTRICT,
  status          VARCHAR(12)   NOT NULL DEFAULT 'confirmed',
  total_amount    NUMERIC(10,2) NOT NULL,
  refundable      BOOLEAN       NOT NULL DEFAULT TRUE,
  refund_amount   NUMERIC(10,2) NOT NULL DEFAULT 0,
  policy_hours    SMALLINT      NOT NULL DEFAULT 6,
  boarding_point  VARCHAR(120),
  dropping_point  VARCHAR(120),
  contact_name    VARCHAR(120),
  contact_phone   VARCHAR(20),
  contact_email   VARCHAR(255),
  cancelled_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT bookings_status_check CHECK (status IN ('confirmed', 'pending', 'cancelled', 'refunded'))
);

COMMENT ON COLUMN bookings.status IS
  'The stored truth. The dashboard''s upcoming/completed split is derived from this plus the trip date, never stored.';
COMMENT ON COLUMN bookings.total_amount IS 'What the traveller actually paid, including fees — not necessarily the sum of seat prices';

CREATE INDEX IF NOT EXISTS bookings_user_idx ON bookings (user_id, created_at DESC);

-- E-ticket email delivery. The email goes out after the booking commits and
-- never blocks or undoes it, so these record what happened instead: when the
-- last successful send was, and why the last attempt failed (cleared on
-- success). Both NULL means no send has been attempted — mail disabled, or
-- the traveller turned "Email Updates" off.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ticket_emailed_at  TIMESTAMPTZ;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ticket_email_error TEXT;

-- One row per seat, berth or cabin unit on a booking.
CREATE TABLE IF NOT EXISTS booking_seats (
  id            BIGSERIAL     PRIMARY KEY,
  booking_id    BIGINT        NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  fare_class_id BIGINT        NOT NULL REFERENCES fare_classes(id) ON DELETE RESTRICT,
  seat_label    VARCHAR(30),
  coach         VARCHAR(10),
  unit_price    NUMERIC(10,2) NOT NULL,
  passenger_name     VARCHAR(120),
  passenger_phone    VARCHAR(20),
  passenger_gender   VARCHAR(10),
  passenger_dob      DATE,
  document_type      VARCHAR(10),
  document_number    VARCHAR(40),

  CONSTRAINT booking_seats_gender_check CHECK (passenger_gender IS NULL OR passenger_gender IN ('male','female','other')),
  CONSTRAINT booking_seats_doc_check    CHECK (document_type IS NULL OR document_type IN ('nid','passport'))
);

COMMENT ON COLUMN booking_seats.coach      IS 'Train coach (B2, S3). NULL for bus, air and launch.';
COMMENT ON COLUMN booking_seats.seat_label IS 'Seat or berth label (7A, 3U (Upper)). NULL for whole-cabin launch fares.';

CREATE INDEX IF NOT EXISTS booking_seats_booking_idx ON booking_seats (booking_id);

-- ═══ Bus booking additions ═══════════════════════════════════════════════════

ALTER TABLE operators ADD COLUMN IF NOT EXISTS brand_color VARCHAR(7);

ALTER TABLE routes ADD COLUMN IF NOT EXISTS express          BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE routes ADD COLUMN IF NOT EXISTS boarding_points  TEXT[]  NOT NULL DEFAULT '{}';
ALTER TABLE routes ADD COLUMN IF NOT EXISTS dropping_points  TEXT[]  NOT NULL DEFAULT '{}';
-- Seat maps are generated from this description rather than stored one row per
-- seat: {"rows":8,"cols":["A","B","C","D"],"aisleAfter":2} is a 32-seat coach
-- with the gangway between B and C.
ALTER TABLE routes ADD COLUMN IF NOT EXISTS seat_layout JSONB;

-- Denormalised from bookings so a database constraint can guarantee that one
-- seat on one departure is never sold twice. `released` is flipped by a trigger
-- when the parent booking is cancelled, freeing the seat for resale.
ALTER TABLE booking_seats ADD COLUMN IF NOT EXISTS trip_id  BIGINT REFERENCES trips(id) ON DELETE CASCADE;
ALTER TABLE booking_seats ADD COLUMN IF NOT EXISTS released BOOLEAN NOT NULL DEFAULT FALSE;

-- The whole "first to pay wins" rule, enforced by Postgres rather than by
-- application logic that two concurrent requests could both slip past.
CREATE UNIQUE INDEX IF NOT EXISTS booking_seats_one_per_trip
  ON booking_seats (trip_id, seat_label)
  WHERE seat_label IS NOT NULL AND released = FALSE;

CREATE TABLE IF NOT EXISTS payments (
  id           BIGSERIAL     PRIMARY KEY,
  booking_id   BIGINT        NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  txn_ref      VARCHAR(32)   NOT NULL UNIQUE,
  method       VARCHAR(20)   NOT NULL,
  amount       NUMERIC(10,2) NOT NULL,
  status       VARCHAR(12)   NOT NULL DEFAULT 'success',
  account_hint VARCHAR(30),
  paid_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT payments_method_check CHECK (method IN ('card','bkash','nagad','rocket')),
  CONSTRAINT payments_status_check CHECK (status IN ('success','pending','failed','refunded'))
);

COMMENT ON COLUMN payments.account_hint IS 'Last digits of the card or wallet number — never the full value';

CREATE INDEX IF NOT EXISTS payments_booking_idx ON payments (booking_id);

-- ═══ Offers ══════════════════════════════════════════════════════════════════

-- A promo code the homepage advertises and the payment page redeems. `mode`
-- and `payment_method` NULL mean "any" — MONSOON200 might be bus-only while
-- BKASH500 is every mode but bKash-only.
CREATE TABLE IF NOT EXISTS offers (
  id              BIGSERIAL     PRIMARY KEY,
  code            VARCHAR(30)   NOT NULL UNIQUE,
  badge_label     VARCHAR(30)   NOT NULL,
  title           VARCHAR(160)  NOT NULL,
  mode            VARCHAR(10),
  payment_method  VARCHAR(20),
  discount_type   VARCHAR(10)   NOT NULL,
  discount_value  NUMERIC(10,2) NOT NULL,
  max_discount    NUMERIC(10,2),
  min_amount      NUMERIC(10,2) NOT NULL DEFAULT 0,
  valid_from      DATE,
  valid_until     DATE,
  is_active       BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT offers_mode_check    CHECK (mode IS NULL OR mode IN ('bus', 'train', 'air', 'launch')),
  CONSTRAINT offers_pay_check     CHECK (payment_method IS NULL OR payment_method IN ('card', 'bkash', 'nagad', 'rocket')),
  CONSTRAINT offers_type_check    CHECK (discount_type IN ('flat', 'percent')),
  CONSTRAINT offers_value_check   CHECK (discount_value > 0),
  CONSTRAINT offers_dates_check   CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until >= valid_from),
  CONSTRAINT offers_code_upper_ck CHECK (code = upper(code))
);

COMMENT ON COLUMN offers.discount_value IS 'A flat Taka amount, or a percentage (0-100) when discount_type is percent';
COMMENT ON COLUMN offers.max_discount   IS 'Caps a percent discount in Taka — meaningless (and ignored) for flat discounts';
COMMENT ON COLUMN offers.min_amount     IS 'The fare subtotal must reach this before the code is accepted';

-- What a booking actually redeemed, snapshotted rather than a foreign key —
-- an offer can be edited or deleted later without rewriting history.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS offer_code      VARCHAR(30);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0;

-- ═══ Triggers ════════════════════════════════════════════════════════════════

-- Keeps updated_at honest without the application having to remember.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_set_updated_at ON users;
CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS bookings_set_updated_at ON bookings;
CREATE TRIGGER bookings_set_updated_at
  BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Cancelling a booking has to put its seats back on sale. Doing it here rather
-- than in the cancel route means it holds for every future code path that
-- cancels a booking, including the admin panel.
CREATE OR REPLACE FUNCTION release_seats_on_cancel() RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status IN ('cancelled', 'refunded') AND OLD.status NOT IN ('cancelled', 'refunded') THEN
    UPDATE booking_seats SET released = TRUE WHERE booking_id = NEW.id;
  ELSIF NEW.status NOT IN ('cancelled', 'refunded') AND OLD.status IN ('cancelled', 'refunded') THEN
    UPDATE booking_seats SET released = FALSE WHERE booking_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS bookings_release_seats ON bookings;
CREATE TRIGGER bookings_release_seats
  AFTER UPDATE OF status ON bookings
  FOR EACH ROW EXECUTE FUNCTION release_seats_on_cancel();

-- ═══ Admin settings ══════════════════════════════════════════════════════════

-- One row per admin, the same shape as user_preferences but for the ops-desk
-- notification toggles shown on the admin Settings page. Nothing in the app
-- actually sends these alerts yet — the point is that "Save" genuinely
-- persists the choice instead of only living in component state.
CREATE TABLE IF NOT EXISTS admin_preferences (
  admin_id             BIGINT      PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  notify_new_booking   BOOLEAN     NOT NULL DEFAULT TRUE,
  notify_payment       BOOLEAN     NOT NULL DEFAULT TRUE,
  notify_refund        BOOLEAN     NOT NULL DEFAULT TRUE,
  notify_system        BOOLEAN     NOT NULL DEFAULT TRUE,
  notify_daily_report  BOOLEAN     NOT NULL DEFAULT FALSE,
  notify_weekly_digest BOOLEAN     NOT NULL DEFAULT FALSE,
  notify_sms           BOOLEAN     NOT NULL DEFAULT FALSE,
  notify_app_push      BOOLEAN     NOT NULL DEFAULT TRUE,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A single row (id is always 1) holding the platform-wide values the admin
-- Settings page edits. Reading it is real; nothing in the booking flow
-- consumes these values yet (fees, seat limits and the cancellation policy
-- text shown at checkout are still the values bookings.js and the flow pages
-- hardcode) — that wiring is a separate piece of work from making this page
-- itself save and reload real data.
CREATE TABLE IF NOT EXISTS platform_settings (
  id                    SMALLINT      PRIMARY KEY DEFAULT 1,
  commission_pct        NUMERIC(5,2)  NOT NULL DEFAULT 3.5,
  currency              VARCHAR(40)   NOT NULL DEFAULT 'BDT (Bangladeshi Taka)',
  timezone              VARCHAR(40)   NOT NULL DEFAULT 'Asia/Dhaka (UTC+6)',
  max_seats_per_booking SMALLINT      NOT NULL DEFAULT 4,
  booking_window_days   SMALLINT      NOT NULL DEFAULT 90,
  cancellation_policy   TEXT          NOT NULL DEFAULT 'Passengers may cancel up to 4 hours before departure for a full refund. Cancellations within 4 hours are eligible for a 50% refund. No-shows are non-refundable. Refunds are processed within 3-5 business days to the original payment method.',
  updated_at            TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT platform_settings_singleton_ck CHECK (id = 1)
);

-- ═══ Admin notifications ═════════════════════════════════════════════════════

-- The activity feed behind the admin panel's notification bell — one row per
-- real platform event (a booking confirmed, a payment taken, a refund paid
-- out). There's exactly one staff account by design (see db/seed-admin.js),
-- so "unread" is tracked as a single "read everything up to here" timestamp
-- on admin_preferences rather than a per-row read flag per admin.
CREATE TABLE IF NOT EXISTS admin_notifications (
  id          BIGSERIAL    PRIMARY KEY,
  type        VARCHAR(20)  NOT NULL,
  message     TEXT         NOT NULL,
  booking_ref VARCHAR(40),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT admin_notifications_type_check CHECK (type IN ('new_booking', 'payment', 'refund', 'system'))
);

CREATE INDEX IF NOT EXISTS admin_notifications_created_at_idx ON admin_notifications (created_at DESC);

ALTER TABLE admin_preferences
  ADD COLUMN IF NOT EXISTS notifications_read_at TIMESTAMPTZ NOT NULL DEFAULT '-infinity';

-- ═══ Today's Offer ═══════════════════════════════════════════════════════════

-- Announcements staff write in the admin panel and switch on. Whatever is on
-- (and inside its date window) pops up for visitors the first time they land
-- on the home page in a browser session, and stays reachable from the navbar.
--
-- Deliberately separate from `offers`: that table is redeemable promo codes
-- with discount maths attached, while this is presentational — a picture, a
-- headline and some words. `code` here is a plain string shown to the reader,
-- not a foreign key, for the same reason bookings.offer_code is a snapshot:
-- editing or deleting a promo code must never break an old announcement.
CREATE TABLE IF NOT EXISTS todays_offers (
  id          BIGSERIAL    PRIMARY KEY,
  title       VARCHAR(120) NOT NULL,
  subtitle    VARCHAR(400),
  image_url   TEXT,
  code        VARCHAR(30),
  is_active   BOOLEAN      NOT NULL DEFAULT FALSE,
  starts_at   TIMESTAMPTZ,
  ends_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT todays_offers_dates_check    CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at),
  CONSTRAINT todays_offers_code_upper_ck  CHECK (code IS NULL OR code = upper(code))
);

COMMENT ON COLUMN todays_offers.image_url IS 'A path under /uploads (e.g. /uploads/todays-offer/1-ab12.jpg), never a filesystem path';
COMMENT ON COLUMN todays_offers.code      IS 'Shown to the reader to note down — display only, not checked against offers.code';

-- Several announcements can be switched on at once; the popup cycles through
-- them newest first. This index keeps that lookup cheap as the table fills up
-- with old, switched-off announcements.
CREATE INDEX IF NOT EXISTS todays_offers_active_idx
  ON todays_offers (created_at DESC) WHERE is_active;
