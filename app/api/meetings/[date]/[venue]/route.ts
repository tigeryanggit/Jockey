import { deleteMeeting } from "@/lib/db";
import { isIsoDate, parseVenue } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ date: string; venue: string }> },
) {
  const { date, venue } = await context.params;
  const code = parseVenue(venue);
  if (!code || !isIsoDate(date)) {
    return Response.json({ ok: false, message: "賽事日不正確。" }, { status: 400 });
  }
  const removed = deleteMeeting(date, code);
  if (!removed) return Response.json({ ok: false, message: "找不到這個賽日。" }, { status: 404 });
  return Response.json({ ok: true });
}
