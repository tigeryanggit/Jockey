import { listOfficialDates } from "@/lib/hkjc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const dates = await listOfficialDates();
    return Response.json({ ok: true, dates });
  } catch (error) {
    const message = error instanceof Error ? error.message : "讀不到馬會賽日清單。";
    return Response.json({ ok: false, dates: [], message });
  }
}
