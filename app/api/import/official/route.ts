import { importOfficial } from "@/lib/hkjc";
import { isIsoDate, parseVenue } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { date?: string; venue?: string; refresh?: boolean };
    const date = body.date || "";
    if (!isIsoDate(date)) {
      return Response.json({ ok: false, message: "日期須為 YYYY-MM-DD。" }, { status: 400 });
    }
    const venue = body.venue === "AUTO" ? "AUTO" : parseVenue(body.venue || "");
    if (!venue) {
      return Response.json({ ok: false, message: "馬場請選沙田、跑馬地，或自動判斷。" }, { status: 400 });
    }
    const result = await importOfficial({ date, venue, refresh: Boolean(body.refresh) });
    return Response.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "匯入失敗";
    return Response.json({ ok: false, message }, { status: 400 });
  }
}
