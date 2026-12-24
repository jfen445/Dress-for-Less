import { GetStaticProps } from "next";
import Link from "next/link";
import Seo from "@/components/Seo";
import { getHolidayEnabled } from "../../sanity/sanity.query";

type Row = { label: string; christmas: string; newYears: string };

const PICKUP_ROWS: Row[] = [
  { label: "Pickup from", christmas: "23 Dec", newYears: "30 Dec" },
  { label: "Return date", christmas: "27 Dec", newYears: "4 Jan" },
  { label: "Return deadline", christmas: "8pm", newYears: "8pm" },
];

const POSTAL_ROWS: Row[] = [
  {
    label: "Booking cut-off",
    christmas: "21 Dec, 8pm",
    newYears: "28 Dec, 8pm",
  },
  { label: "Dispatch date", christmas: "22 Dec", newYears: "29 Dec" },
  {
    label: "Return date",
    christmas: "29 Dec, by 1pm",
    newYears: "5 Jan, by 1pm",
  },
];

const DatesTable = ({ caption, rows }: { caption: string; rows: Row[] }) => (
  <div className="mt-10">
    <h2 className="text-xl font-semibold text-secondary-pink sm:text-2xl">
      {caption}
    </h2>
    <div className="mt-4 overflow-hidden rounded-lg border border-rose-100">
      <table className="w-full text-left text-sm sm:text-base">
        <thead className="bg-rose-50 text-secondary-pink">
          <tr>
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">Detail</span>
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Christmas
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              New Year&apos;s
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rose-100 bg-white">
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="px-4 py-3 font-medium text-gray-900">
                {row.label}
              </th>
              <td className="px-4 py-3 text-gray-700">{row.christmas}</td>
              <td className="px-4 py-3 text-gray-700">{row.newYears}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const HolidayPage = () => (
  <main className="bg-[#fffaf7]">
    <Seo
      title="Holiday Rentals | Dress for Less"
      description="Complimentary extended dress rentals over Christmas and New Year's, with updated pickup, postage and return dates."
      path="/holiday"
    />
    <div className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-center text-3xl font-semibold uppercase tracking-wide text-secondary-pink sm:text-4xl">
        Christmas &amp; New Year&apos;s Rentals 🎄
      </h1>

      <div className="mt-6 space-y-3 text-center text-base text-gray-700 sm:text-lg">
        <p>
          This year, Christmas and New Year&apos;s will run as two separate
          extended rental periods, both at no additional cost!
        </p>
        <p>
          Simply book for your event date and your rental will automatically be
          extended in accordance with the dates below.
        </p>
      </div>

      <DatesTable caption="Pickup & Drop-off Rentals" rows={PICKUP_ROWS} />
      <p className="mt-3 text-sm text-gray-600">
        Last-minute pickups will be available throughout the holiday season,
        subject to availability.
      </p>

      <DatesTable caption="Postal Rentals" rows={POSTAL_ROWS} />
      <p className="mt-3 text-sm text-gray-600">
        All postal returns must be handed over at an NZ Post counter, not placed
        in a postbox.
      </p>

      <div className="mt-10">
        <h2 className="text-xl font-semibold text-secondary-pink sm:text-2xl">
          Renting Across Both Periods?
        </h2>
        <p className="mt-3 text-base text-gray-700">
          If you&apos;d like to keep your dress for both Christmas and New
          Year&apos;s, please{" "}
          <a
            href="mailto:dressforlessnz@gmail.com"
            className="font-medium text-secondary-pink underline underline-offset-2"
          >
            contact us
          </a>{" "}
          before booking to arrange an extended rental at an additional cost.
        </p>
      </div>

      <p className="mt-10 rounded-md bg-rose-50 px-4 py-3 text-center text-sm text-gray-700">
        Please be mindful of the updated return deadlines, as another customer
        may be waiting for your dress. All usual{" "}
        <Link href="/policies" className="underline underline-offset-2">
          T&amp;Cs
        </Link>{" "}
        and late fees apply.
      </p>

      <div className="mt-12 text-center text-secondary-pink">
        <p className="text-xl italic">Happy Holidays ♡</p>
        <p className="mt-1">DFL Team x</p>
      </div>
    </div>
  </main>
);

export default HolidayPage;

// Gated on the Sanity popup toggle: off means 404. Short revalidate so
// switching it reaches customers within a minute.
export const getStaticProps: GetStaticProps = async () => {
  const enabled = await getHolidayEnabled();
  if (!enabled) return { notFound: true, revalidate: 60 };
  return { props: {}, revalidate: 60 };
};
