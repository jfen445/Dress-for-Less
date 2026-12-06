// Seeds paid bookings into a TEST database so the admin dashboard has something
// to work against: Pickup and Delivery bookings with event dates spread across
// this week (Mon–Sun, Auckland) and the next two. Past dates come out shipped,
// returned or mid-turnaround; future ones are still waiting to go out.
//
// Rows are written exactly as the admin "create booking" route writes them
// (paymentIntent "ADMIN_MANUAL", paymentSuccess true, a real DFL- order number,
// a stored returnDate/blockedFrom/blockedUntil), so every admin view treats
// them as genuine. Each row also carries `seededTestData: true`, which is what
// --clean deletes by. No emails are sent.
//
// Usage:
//   node --env-file=.env.local scripts/seed-test-bookings.js --dry-run
//   node --env-file=.env.local scripts/seed-test-bookings.js
//   node --env-file=.env.local scripts/seed-test-bookings.js --clean
//
// Options:
//   --per-day <n>        bookings per event date (default 2)
//   --weeks <n>          weeks from this Monday (default 3)
//   --email <template>   customer email, {n} = 1..5 (default seed-customer-{n}@example.com).
//                        Use a plus-address you own, e.g. you+seed{n}@gmail.com, if
//                        you'll be sending instruction/reminder emails from /admin.
//   --clean              delete everything a previous run seeded, then stop
//
// Refuses to run unless MONGODB_URI points at the /test database.

const { MongoClient } = require("mongodb");
const {
  calculateReturnDate,
  calculateWindowForEvent,
} = require("./migrate-return-dates");
const dayjs = require("dayjs");
const utc = require("dayjs/plugin/utc");
const timezone = require("dayjs/plugin/timezone");

dayjs.extend(utc);
dayjs.extend(timezone);

const TZ = "Pacific/Auckland";
const SIZES = ["xs", "s", "m", "l", "xl"];
const CUSTOMER_COUNT = 5;
const SANITY_API_VERSION = "2024-03-16";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const DRY_RUN = flag("dry-run");
const PER_DAY = Number(option("per-day", 2));
const WEEKS = Number(option("weeks", 3));
const EMAIL_TEMPLATE = option("email", "seed-customer-{n}@example.com");

const FIRST_NAMES = ["Aroha", "Mia", "Charlotte", "Isla", "Olivia"];
const LAST_NAMES = ["Test-Ngata", "Test-Smith", "Test-Wilson", "Test-Brown", "Test-Taylor"];

const ADDRESSES = [
  { address: "12 Queen Street", suburb: "Auckland Central", city: "Auckland", postCode: "1010", isRuralDelivery: false },
  { address: "48 Ponsonby Road", suburb: "Ponsonby", city: "Auckland", postCode: "1011", isRuralDelivery: false },
  { address: "7 Cuba Street", suburb: "Te Aro", city: "Wellington", postCode: "6011", isRuralDelivery: false },
  { address: "221 Riccarton Road", suburb: "Riccarton", city: "Christchurch", postCode: "8041", isRuralDelivery: false },
  { address: "1450 State Highway 2", suburb: "Maramarua", city: "Pokeno", postCode: "2474", isRuralDelivery: true, ruralDeliveryNumber: "RD 1" },
];

// Deterministic, so a dry run previews exactly what a real run writes.
let seed = 20261205;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (list) => list[Math.floor(rand() * list.length)];

// Only ever the test database: the URI must name /test explicitly rather than
// fall back to a default, and the connected database must agree.
const TEST_DB_URI = /^mongodb(\+srv)?:\/\/[^/]+\/test(\?|$)/;

async function fetchDresses() {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET;
  if (!projectId || !dataset) throw new Error("Missing NEXT_PUBLIC_SANITY_PROJECT_ID / _DATASET");

  const query = `*[_type == "dress" && defined(images) && defined(price)]{_id, name, price, xs, s, m, l, xl}`;
  const url = `https://${projectId}.apicdn.sanity.io/v${SANITY_API_VERSION}/data/query/${dataset}?query=${encodeURIComponent(query)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Sanity query failed: ${res.status} ${await res.text()}`);
  const { result } = await res.json();
  return result.filter((d) => SIZES.some((s) => Number(d[s]) > 0) && Number.isFinite(parseInt(d.price)));
}

// Status of a booking relative to today, so the admin's buckets (to send, out,
// due back, in turnaround) each get some rows.
function lifecycleFor(item, today) {
  // blockedFrom is the dispatch/collection date, so a Post order for next week
  // can already be out.
  if (item.blockedFrom > today) return { isShipped: false, isReturned: false, status: "N/A" };
  if (item.returnDate > today) return { isShipped: true, isReturned: false, status: "N/A" };
  if (item.blockedUntil > today)
    return { isShipped: true, isReturned: true, status: pick(["Being Returned", "Washing", "Drying"]) };
  return { isShipped: true, isReturned: true, status: pick(["Packed", "Returned by customer"]) };
}

async function clean(db) {
  const bookings = await db.collection("bookings").countDocuments({ seededTestData: true });
  const users = await db.collection("allusers").countDocuments({ seededTestData: true });
  console.log(`Seeded rows found: ${bookings} booking(s), ${users} customer(s).`);
  if (DRY_RUN) return;
  await db.collection("bookings").deleteMany({ seededTestData: true });
  await db.collection("allusers").deleteMany({ seededTestData: true });
  console.log("Deleted.");
}

async function ensureCustomers(db) {
  const users = db.collection("allusers");
  const customers = [];
  for (let n = 1; n <= CUSTOMER_COUNT; n++) {
    const email = EMAIL_TEMPLATE.replace("{n}", n);
    const existing = await users.findOne({ email });
    if (existing) {
      customers.push(existing);
      continue;
    }
    const doc = {
      email,
      name: `${FIRST_NAMES[n - 1]} ${LAST_NAMES[n - 1]}`,
      mobileNumber: `02100000${n}`,
      instagramHandle: "",
      role: "user",
      seededTestData: true,
    };
    if (!DRY_RUN) doc._id = (await users.insertOne(doc)).insertedId;
    customers.push(doc);
  }
  return customers;
}

async function nextOrderNumber(db) {
  const counter = await db
    .collection("counters")
    .findOneAndUpdate(
      { _id: "bookingOrderNumber" },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: "after" },
    );
  // Driver v6 returns the document; v5 wraps it in { value }.
  const seq = (counter && counter.value ? counter.value : counter).seq;
  return `DFL-${String(seq).padStart(4, "0")}`;
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("Missing MONGODB_URI environment variable");
  if (!TEST_DB_URI.test(uri)) {
    console.error("Refusing to run: MONGODB_URI must point at the /test database.");
    process.exitCode = 1;
    return;
  }

  const client = new MongoClient(uri);
  await client.connect();

  try {
    const db = client.db();
    console.log(`Database: ${db.databaseName}${DRY_RUN ? " (dry run — no writes)" : ""}`);

    if (db.databaseName !== "test") {
      console.error(`Refusing to run: connected to "${db.databaseName}", not "test".`);
      process.exitCode = 1;
      return;
    }

    if (flag("clean")) return await clean(db);

    const now = dayjs().tz(TZ);
    const today = now.format("YYYY-MM-DD");
    // dayjs weeks start on Sunday; step back to Monday.
    const monday = now.subtract((now.day() + 6) % 7, "day").startOf("day");
    const dates = Array.from({ length: WEEKS * 7 }, (_, i) => monday.add(i, "day").format("YYYY-MM-DD"));
    console.log(`Event dates ${dates[0]} → ${dates[dates.length - 1]}, ${PER_DAY} booking(s) per day.`);

    const dresses = await fetchDresses();
    if (dresses.length === 0) throw new Error("No bookable dresses found in Sanity");
    console.log(`${dresses.length} dress(es) with stock in Sanity.`);

    // Everything already holding stock, so seeded rows never overbook a size.
    const holds = (await db.collection("bookings").find({}, { projection: { items: 1 } }).toArray())
      .flatMap((b) => b.items || [])
      .filter((i) => i.blockedFrom && i.blockedUntil);
    const blockOuts = await db.collection("blockouts").find({}).toArray();

    const overlaps = (a, b) => a.blockedFrom < b.blockedUntil && b.blockedFrom < a.blockedUntil;
    const isFree = (dress, size, candidate) => {
      const stock = Number(dress[size]) || 0;
      const used = holds.filter((h) => h.dressId === dress._id && h.size === size && overlaps(h, candidate)).length;
      const blocked = blockOuts.some(
        (b) => b.dressId === dress._id && b.size === size && b.startDate <= candidate.returnDate && candidate.dateBooked <= b.endDate,
      );
      return used < stock && !blocked;
    };

    const customers = await ensureCustomers(db);
    const planned = [];
    let skipped = 0;

    for (const dateBooked of dates) {
      for (let k = 0; k < PER_DAY; k++) {
        // Alternate methods so every day has both; every 4th booking has two dresses.
        const deliveryType = k % 2 === 0 ? "Pickup" : "Delivery";
        const lineCount = planned.length % 4 === 3 ? 2 : 1;
        const returnDate = calculateReturnDate(dateBooked, deliveryType);
        const window = calculateWindowForEvent(dateBooked, deliveryType);
        const candidate = { dateBooked, returnDate, ...window };
        const address = deliveryType === "Delivery" ? { ...pick(ADDRESSES), country: "New Zealand" } : {};

        const items = [];
        for (let attempt = 0; attempt < 50 && items.length < lineCount; attempt++) {
          const dress = pick(dresses);
          const size = pick(SIZES);
          if (items.some((i) => i.dressId === dress._id) || !isFree(dress, size, candidate)) continue;
          const item = {
            dressId: dress._id,
            dateBooked,
            returnDate,
            ...window,
            deliveryType,
            address,
            size,
            price: parseInt(dress.price),
            instructions: "",
            notes: "Seeded test data",
            _name: dress.name,
          };
          items.push(item);
          holds.push(item);
        }
        if (items.length === 0) {
          skipped++;
          continue;
        }

        const customer = pick(customers);
        const life = lifecycleFor(items[0], today);
        planned.push({
          userId: customer._id,
          _customer: customer.email,
          items,
          totalPrice: items.reduce((sum, i) => sum + i.price, 0),
          billingAddress: deliveryType === "Delivery" ? { ...address } : {},
          tracking: deliveryType === "Delivery" && life.isShipped ? `TEST${String(planned.length).padStart(8, "0")}NZ` : "",
          ...life,
          paymentIntent: "ADMIN_MANUAL",
          paymentSuccess: true,
          couponIds: [],
          discountAmount: 0,
          instructionsEmailIds: [],
          returnReminderEmailIds: [],
          seededTestData: true,
        });
      }
    }

    for (const b of planned) {
      for (const i of b.items) {
        console.log(
          `  ${i.dateBooked} ${i.deliveryType.padEnd(8)} ${i.size.padEnd(2)} ${String(i._name).slice(0, 28).padEnd(28)} due ${i.returnDate}  ${b.status}${b.isShipped ? ", shipped" : ""}  ${b._customer}`,
        );
      }
    }
    if (skipped) console.log(`\nSkipped ${skipped} booking(s): no free dress/size found for that date.`);

    if (DRY_RUN) {
      console.log(`\nWould create ${planned.length} booking(s).`);
      return;
    }

    const stamp = new Date();
    for (const b of planned) {
      const { _customer, ...doc } = b;
      doc.items = doc.items.map(({ _name, ...item }) => item);
      doc.orderNumber = await nextOrderNumber(db);
      doc.createdAt = stamp;
      doc.updatedAt = stamp;
      await db.collection("bookings").insertOne(doc);
    }
    console.log(`\nCreated ${planned.length} booking(s). Remove them with --clean.`);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error("Seeding failed:", err);
  process.exit(1);
});
