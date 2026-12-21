/**
 * Seeds the four promo codes the homepage's "Offers for you" section used to
 * have hardcoded in its JSX (Home.tsx) into the real `offers` table.
 *
 *   npm run db:seed:offers
 *
 * Validity windows are expressed as days from today rather than fixed dates,
 * so re-running this script (or running it on any date) always leaves the
 * offers currently live instead of pre-expired.
 *
 * Safe to re-run: codes are matched on their natural key (code).
 */
import "dotenv/config";
import { pool, logDbTarget } from "../src/db.js";

const OFFERS = [
  {
    code: "FIRST", badgeLabel: "Bus",
    title: "Save up to ৳150 on bus tickets",
    mode: "bus", paymentMethod: null,
    discountType: "flat", discountValue: 150, maxDiscount: null, minAmount: 0,
    validDays: 21,
  },
  {
    code: "MONSOON200", badgeLabel: "Bus",
    title: "Save up to ৳200 on AC coach tickets",
    mode: "bus", paymentMethod: null,
    discountType: "flat", discountValue: 200, maxDiscount: null, minAmount: 400,
    validDays: 35,
  },
  {
    code: "TRAIN300", badgeLabel: "Train",
    title: "Save up to ৳300 on train tickets",
    mode: "train", paymentMethod: null,
    discountType: "flat", discountValue: 300, maxDiscount: null, minAmount: 500,
    validDays: 50,
  },
  {
    code: "BKASH500", badgeLabel: "bKash",
    title: "Save up to ৳500 paying with bKash",
    mode: null, paymentMethod: "bkash",
    discountType: "flat", discountValue: 500, maxDiscount: null, minAmount: 1000,
    validDays: 75,
  },
];

logDbTarget("db:seed:offers");
const client = await pool.connect();

try {
  await client.query("BEGIN");

  let created = 0, updated = 0;
  for (const o of OFFERS) {
    const found = await client.query("SELECT id FROM offers WHERE code = $1", [o.code]);

    if (found.rowCount === 0) {
      await client.query(
        `INSERT INTO offers
           (code, badge_label, title, mode, payment_method, discount_type,
            discount_value, max_discount, min_amount, valid_from, valid_until, is_active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, CURRENT_DATE, CURRENT_DATE + $10::int, TRUE)`,
        [o.code, o.badgeLabel, o.title, o.mode, o.paymentMethod,
         o.discountType, o.discountValue, o.maxDiscount, o.minAmount, o.validDays]
      );
      created++;
    } else {
      await client.query(
        `UPDATE offers SET badge_label=$2, title=$3, mode=$4, payment_method=$5,
                discount_type=$6, discount_value=$7, max_discount=$8, min_amount=$9,
                valid_until = CURRENT_DATE + $10::int, is_active = TRUE
          WHERE code = $1`,
        [o.code, o.badgeLabel, o.title, o.mode, o.paymentMethod,
         o.discountType, o.discountValue, o.maxDiscount, o.minAmount, o.validDays]
      );
      updated++;
    }
  }

  await client.query("COMMIT");
  console.log(`\n  ✓ offers seeded — ${created} created, ${updated} updated\n`);
} catch (err) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(`\n  ✗ ${err.code ?? "error"}: ${err.message}\n`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
