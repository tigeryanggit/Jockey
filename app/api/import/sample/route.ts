import { getMeeting, loadBundledSamples } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const loaded = loadBundledSamples();
    if (loaded.length === 0) {
      return Response.json({ ok: false, message: "找不到 data/samples 裡的範例檔。" }, { status: 400 });
    }
    const meetings = loaded.map((item) => {
      const meeting = getMeeting(item.date, item.venueCode);
      return {
        date: item.date,
        venueCode: item.venueCode,
        venueName: item.venueName,
        raceCount: meeting?.races.length || 0,
        runnerCount: meeting?.races.reduce((sum, race) => sum + race.runners.length, 0) || 0,
        cancelledCount: meeting?.races.filter((race) => race.status === "cancelled").length || 0,
      };
    });
    return Response.json({ ok: true, meetings });
  } catch (error) {
    const message = error instanceof Error ? error.message : "未能載入範例";
    return Response.json({ ok: false, message }, { status: 400 });
  }
}
