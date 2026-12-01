import { getMeeting } from "@/lib/db";
import { buildMeetingWorkbook } from "@/lib/excel-export";
import { isIsoDate, parseVenue } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const date = url.searchParams.get("date") || "";
  const venue = parseVenue(url.searchParams.get("venue") || "");
  if (!isIsoDate(date) || !venue) {
    return Response.json({ ok: false, message: "請指定日期和馬場。" }, { status: 400 });
  }
  const meeting = getMeeting(date, venue);
  if (!meeting) {
    return Response.json({ ok: false, message: "找不到這個賽日。" }, { status: 404 });
  }
  const body = await buildMeetingWorkbook(meeting);
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="hkjc-${date}-${venue}.xlsx"`,
    },
  });
}
