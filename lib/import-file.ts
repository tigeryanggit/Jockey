import { parseCsv } from "./csv";
import { isIsoDate, parseVenue, venueName } from "./format";
import type { MeetingDraft, RaceDraft, RunnerDraft, VenueCode } from "./types";

const HEADER_ALIASES: Record<string, string> = {
  date: "date",
  日期: "date",
  venue: "venue",
  venue_code: "venue",
  馬場: "venue",
  race: "race_no",
  race_no: "race_no",
  raceno: "race_no",
  場次: "race_no",
  race_name: "race_name",
  name_zh: "race_name",
  賽事名稱: "race_name",
  賽事: "race_name",
  class_line: "class_line",
  class: "class_line",
  班次: "class_line",
  distance_m: "distance_m",
  distance: "distance_m",
  途程: "distance_m",
  going: "going",
  場地狀況: "going",
  track: "track",
  賽道: "track",
  prize: "prize",
  獎金: "prize",
  race_time: "race_time",
  時間: "race_time",
  race_index: "race_index",
  場次編號: "race_index",
  status: "status",
  狀態: "status",
  horse_no: "horse_no",
  horseno: "horse_no",
  馬號: "horse_no",
  horse_name: "horse_name",
  name: "horse_name",
  馬名: "horse_name",
  horse_code: "horse_code",
  馬匹編號: "horse_code",
  horse_id: "horse_id",
  jockey: "jockey",
  騎師: "jockey",
  trainer: "trainer",
  練馬師: "trainer",
  actual_weight: "actual_weight",
  實際負磅: "actual_weight",
  負磅: "actual_weight",
  draw: "draw",
  檔位: "draw",
  finish_time: "finish_time",
  完成時間: "finish_time",
  final_win_odds: "win_odds",
  win_odds: "win_odds",
  winodds: "win_odds",
  獨贏賠率: "win_odds",
  獨贏: "win_odds",
  position: "position",
  名次: "position",
  note: "note",
  備註: "note",
};

function canonicalHeader(header: string): string {
  const trimmed = header.trim();
  return HEADER_ALIASES[trimmed] || HEADER_ALIASES[trimmed.toLowerCase()] || trimmed.toLowerCase();
}

function cell(row: Record<string, string>, key: string): string {
  return (row[key] || "").trim();
}

function optional(value: string): string | null {
  if (!value || value === "---" || value === "-" || value === "—") return null;
  return value;
}

function parseOdds(raw: string, where: string): { text: string | null; value: number | null } {
  const text = optional(raw);
  if (!text) return { text: null, value: null };
  if (!/^\d+(\.\d+)?$/.test(text)) {
    throw new Error(`${where} 的獨贏賠率「${text}」不是數字。沒有賠率請留空，不要填 0 或估計。`);
  }
  return { text, value: Number(text) };
}

function parsePosition(raw: string): Pick<RunnerDraft, "positionText" | "positionNum" | "won" | "scratched"> {
  const positionText = raw.trim();
  const scratched = /^(WV|WX)(?:-|$)/i.test(positionText);
  const match = positionText.match(/^(\d+)/);
  const positionNum = match ? Number(match[1]) : null;
  return {
    positionText,
    positionNum,
    scratched,
    won: positionNum === 1 && !scratched,
  };
}

function runnerFromRow(row: Record<string, string>, where: string): RunnerDraft {
  const horseNo = cell(row, "horse_no");
  const horseName = cell(row, "horse_name");
  const position = cell(row, "position");
  if (!horseNo || !horseName) {
    throw new Error(`${where} 缺少馬號或馬名。`);
  }
  if (!position) {
    throw new Error(`${where} ${horseName} 缺少名次。退出請填 WV 或 WX；沒有公布就不要匯入這匹馬。`);
  }
  const odds = parseOdds(cell(row, "win_odds"), `${where} ${horseName}`);
  return {
    horseNo,
    horseName,
    horseCode: optional(cell(row, "horse_code")),
    horseId: optional(cell(row, "horse_id")),
    jockey: optional(cell(row, "jockey")),
    jockeyCode: null,
    trainer: optional(cell(row, "trainer")),
    trainerCode: null,
    actualWeight: optional(cell(row, "actual_weight")),
    horseWeight: null,
    draw: optional(cell(row, "draw")),
    margin: null,
    runningPosition: null,
    finishTime: optional(cell(row, "finish_time")),
    winOddsText: odds.text,
    winOdds: odds.value,
    ...parsePosition(position),
    trump: null,
  };
}

function raceFromRows(rows: Record<string, string>[], where: string): RaceDraft {
  const first = rows[0];
  const raceNo = Number(cell(first, "race_no"));
  if (!Number.isInteger(raceNo) || raceNo <= 0) {
    throw new Error(`${where} 的場次不正確。`);
  }
  const statusCell = cell(first, "status");
  const cancelled = /取消|cancelled/i.test(statusCell) || rows.every((row) => !cell(row, "horse_no") && !cell(row, "horse_name"));
  const distanceRaw = cell(first, "distance_m").replace(/米/g, "");
  const distanceM = distanceRaw ? Number(distanceRaw) : null;
  return {
    raceNo,
    raceIndex: optional(cell(first, "race_index")),
    name: optional(cell(first, "race_name")),
    classLine: optional(cell(first, "class_line")),
    distanceM: distanceM != null && Number.isFinite(distanceM) ? distanceM : null,
    going: optional(cell(first, "going")),
    track: optional(cell(first, "track")),
    prize: optional(cell(first, "prize")),
    raceTime: optional(cell(first, "race_time")),
    status: cancelled ? "cancelled" : "resulted",
    note: optional(cell(first, "note")) || (cancelled ? "此場賽事宣佈取消。" : null),
    runners: cancelled ? [] : rows.map((row, index) => runnerFromRow(row, `${where}第 ${index + 1} 行`)),
  };
}

function meetingFromGroups(
  date: string,
  venue: VenueCode,
  races: Map<number, Record<string, string>[]>,
): MeetingDraft {
  if (!isIsoDate(date)) throw new Error(`日期「${date}」須為 YYYY-MM-DD。`);
  const raceDrafts = [...races.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, rows]) => raceFromRows(rows, `${date} ${venueName(venue)}`));
  return {
    date,
    venueCode: venue,
    venueName: venueName(venue),
    source: "file",
    sourceUrl: null,
    races: raceDrafts,
  };
}

function rowsToMeetings(rows: Record<string, string>[]): MeetingDraft[] {
  if (rows.length === 0) throw new Error("檔案沒有資料列。");
  const grouped = new Map<string, Map<number, Record<string, string>[]>>();
  rows.forEach((row, index) => {
    const date = cell(row, "date");
    const venue = parseVenue(cell(row, "venue"));
    const raceNo = Number(cell(row, "race_no"));
    if (!date || !venue || !Number.isInteger(raceNo)) {
      throw new Error(`第 ${index + 2} 行缺少日期、馬場或場次。馬場請填沙田、跑馬地、ST 或 HV。`);
    }
    const key = `${date}|${venue}`;
    const races = grouped.get(key) || new Map<number, Record<string, string>[]>();
    const bucket = races.get(raceNo) || [];
    bucket.push(row);
    races.set(raceNo, bucket);
    grouped.set(key, races);
  });
  return [...grouped.entries()].map(([key, races]) => {
    const [date, venue] = key.split("|");
    return meetingFromGroups(date, venue as VenueCode, races);
  });
}

function normalizeRow(row: Record<string, string>): Record<string, string> {
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    normalized[canonicalHeader(key)] = value ?? "";
  }
  return normalized;
}

function stringField(value: unknown): string {
  if (value == null) return "";
  return String(value).trim();
}

function jsonRunnerRow(race: Record<string, unknown>, runner: Record<string, unknown>): Record<string, string> {
  return normalizeRow({
    race_no: stringField(race.raceNo ?? race.race_no),
    race_name: stringField(race.name ?? race.raceName ?? race.race_name),
    class_line: stringField(race.classLine ?? race.class_line),
    distance_m: stringField(race.distanceM ?? race.distance_m),
    going: stringField(race.going),
    track: stringField(race.track),
    prize: stringField(race.prize),
    race_time: stringField(race.raceTime ?? race.race_time),
    race_index: stringField(race.raceIndex ?? race.race_index),
    status: stringField(race.status),
    note: stringField(race.note),
    horse_no: stringField(runner.horseNo ?? runner.horse_no),
    horse_name: stringField(runner.horseName ?? runner.horse_name ?? runner.name),
    horse_code: stringField(runner.horseCode ?? runner.horse_code),
    horse_id: stringField(runner.horseId ?? runner.horse_id),
    jockey: stringField(runner.jockey),
    trainer: stringField(runner.trainer),
    actual_weight: stringField(runner.actualWeight ?? runner.actual_weight),
    draw: stringField(runner.draw),
    finish_time: stringField(runner.finishTime ?? runner.finish_time),
    win_odds: stringField(runner.winOddsText ?? runner.winOdds ?? runner.win_odds ?? runner.final_win_odds ?? runner.finalWinOdds),
    position: stringField(runner.positionText ?? runner.position),
  });
}

function meetingObjectToDraft(value: Record<string, unknown>): MeetingDraft {
  const date = stringField(value.date ?? value.raceDate);
  const venue = parseVenue(stringField(value.venueCode ?? value.venue ?? value.venue_code));
  if (!venue) throw new Error("JSON 缺少馬場（venueCode：ST 或 HV）。");
  const races = value.races;
  if (!Array.isArray(races) || races.length === 0) {
    throw new Error(`${date || "賽事"} 沒有場次。`);
  }
  const rows: Record<string, string>[] = [];
  for (const raceValue of races) {
    if (!raceValue || typeof raceValue !== "object") throw new Error("場次格式不正確。");
    const race = raceValue as Record<string, unknown>;
    const runners = Array.isArray(race.runners) ? race.runners : [];
    const cancelled = race.status === "cancelled" || /取消/.test(stringField(race.status));
    if (cancelled || runners.length === 0) {
      rows.push(jsonRunnerRow({ ...race, status: cancelled ? "cancelled" : race.status }, {}));
      continue;
    }
    for (const runnerValue of runners) {
      if (!runnerValue || typeof runnerValue !== "object") throw new Error("馬匹格式不正確。");
      rows.push(jsonRunnerRow(race, runnerValue as Record<string, unknown>));
    }
  }
  const withMeeting = rows.map((row) => ({ ...row, date, venue }));
  return rowsToMeetings(withMeeting)[0];
}

function parseJsonMeetings(text: string): MeetingDraft[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("JSON 格式不正確。");
  }
  const objects: Record<string, unknown>[] = [];
  if (Array.isArray(data)) {
    for (const item of data) {
      if (!item || typeof item !== "object") throw new Error("JSON 陣列裡有不正確的賽事。");
      objects.push(item as Record<string, unknown>);
    }
  } else if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (Array.isArray(record.meetings)) {
      for (const item of record.meetings) {
        if (!item || typeof item !== "object") throw new Error("meetings 裡有不正確的賽事。");
        objects.push(item as Record<string, unknown>);
      }
    } else if (record.meeting && typeof record.meeting === "object") {
      objects.push(record.meeting as Record<string, unknown>);
    } else {
      objects.push(record);
    }
  }
  if (objects.length === 0) throw new Error("JSON 裡沒有賽事。");
  return objects.map(meetingObjectToDraft);
}

export function parseImportText(filename: string, text: string): MeetingDraft[] {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("檔案是空的。");
  const looksJson = trimmed.startsWith("{") || trimmed.startsWith("[") || filename.toLowerCase().endsWith(".json");
  if (looksJson) return parseJsonMeetings(trimmed);
  const rows = parseCsv(trimmed).map(normalizeRow);
  return rowsToMeetings(rows);
}
