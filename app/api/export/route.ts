import { toCsv } from "@/lib/csv";
import { searchRunners } from "@/lib/db";
import { isIsoDate, parseVenue } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const date = url.searchParams.get("date") || "";
  const from = url.searchParams.get("from") || (isIsoDate(date) ? date : "");
  const to = url.searchParams.get("to") || (isIsoDate(date) ? date : "");
  const venue = parseVenue(url.searchParams.get("venue") || "") || "";
  const horse = (url.searchParams.get("horse") || "").trim();
  const race = (url.searchParams.get("race") || "").trim();
  const { hits } = searchRunners({ from, to, venue, horse, race, limit: 50000 });
  const csv = toCsv(
    hits.map((hit) => ({
      date: hit.date,
      venue: hit.venueName,
      race: hit.raceNo,
      horseNo: hit.horseNo,
      name: hit.horseName,
      finalWinOdds: hit.winOddsText || "",
      position: hit.positionText || "",
      won: hit.won,
    })),
  );
  const filename = isIsoDate(date) && venue ? `hkjc-${date}-${venue}.csv` : "hkjc-results.csv";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
