import { getMeeting, saveMeeting } from "@/lib/db";
import { parseImportText } from "@/lib/import-file";
import type { MeetingDraft } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function summarize(meetings: MeetingDraft[]) {
  return meetings.map((meeting) => {
    const stored = getMeeting(meeting.date, meeting.venueCode);
    const races = stored?.races || meeting.races;
    return {
      date: meeting.date,
      venueCode: meeting.venueCode,
      venueName: meeting.venueName,
      raceCount: races.length,
      runnerCount: races.reduce((sum, race) => sum + race.runners.length, 0),
      cancelledCount: races.filter((race) => race.status === "cancelled").length,
      updatedRaces: meeting.races.length,
    };
  });
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return Response.json({ ok: false, message: "請選擇 CSV 或 JSON 檔。" }, { status: 400 });
    }
    if (file.size > 5_000_000) {
      return Response.json({ ok: false, message: "檔案超過 5 MB。" }, { status: 400 });
    }
    const meetings = parseImportText(file.name, await file.text());
    for (const meeting of meetings) saveMeeting(meeting, { replace: true });
    return Response.json({ ok: true, meetings: summarize(meetings) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "檔案匯入失敗";
    return Response.json({ ok: false, message }, { status: 400 });
  }
}
