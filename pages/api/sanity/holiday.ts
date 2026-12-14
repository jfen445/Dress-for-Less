import { NextApiRequest, NextApiResponse } from "next";
import { getHolidayEnabled } from "../../../sanity/sanity.query";

// Whether the holiday page is live, for the nav link and the dress-page note.
// Fails to "off": a missing link is harmless, a link to a 404 is not.
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ message: "Method not allowed" });
  }

  try {
    const enabled = await getHolidayEnabled();
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=60, stale-while-revalidate=60",
    );
    return res.status(200).json({ enabled });
  } catch (error) {
    console.error("Failed to load holiday flag", error);
    return res.status(200).json({ enabled: false });
  }
}
