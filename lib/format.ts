import type { DataSource, VenueCode } from "./types";

export function todayHKT(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function formatMeetingDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  const weekday = ["日", "一", "二", "三", "四", "五", "六"][utc.getUTCDay()];
  return `${year}年${month}月${day}日（星期${weekday}）`;
}

export function venueName(code: string): string {
  if (code === "HV") return "跑馬地";
  if (code === "ST") return "沙田";
  return code;
}

export function parseVenue(input: string): VenueCode | null {
  const text = input.trim().toUpperCase();
  if (text === "ST" || input.trim() === "沙田") return "ST";
  if (text === "HV" || input.trim() === "跑馬地") return "HV";
  return null;
}

export function sourceLabel(source: DataSource | string): string {
  if (source === "official") return "官方賽果";
  if (source === "sample") return "內置範例";
  if (source === "file") return "檔案匯入";
  return source;
}

export function formatOdds(text: string | null): string {
  if (!text) return "—";
  return text;
}

export function isoDateToHkjc(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${year}/${month}/${day}`;
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export function resultsUrl(date: string, venue: VenueCode, raceNo = 1): string {
  const params = new URLSearchParams({
    racedate: isoDateToHkjc(date),
    Racecourse: venue,
    RaceNo: String(raceNo),
  });
  return `https://racing.hkjc.com/zh-hk/local/information/localresults?${params.toString()}`;
}

export function racecardUrl(date: string, venue: VenueCode, raceNo = 1): string {
  const params = new URLSearchParams({
    racedate: isoDateToHkjc(date),
    Racecourse: venue,
    RaceNo: String(raceNo),
  });
  return `https://racing.hkjc.com/zh-hk/local/information/racecard?${params.toString()}`;
}

export function horseUrl(horseId: string): string {
  return `https://racing.hkjc.com/zh-hk/local/information/horse?horseid=${encodeURIComponent(horseId)}`;
}

export function compareRunners(
  a: { positionNum: number | null; scratched: boolean; horseNo: string },
  b: { positionNum: number | null; scratched: boolean; horseNo: string },
): number {
  const rank = (runner: typeof a) => {
    if (runner.scratched) return 2;
    if (runner.positionNum == null) return 1;
    return 0;
  };
  const byGroup = rank(a) - rank(b);
  if (byGroup !== 0) return byGroup;
  if (a.positionNum != null && b.positionNum != null && a.positionNum !== b.positionNum) {
    return a.positionNum - b.positionNum;
  }
  const an = Number(a.horseNo);
  const bn = Number(b.horseNo);
  if (Number.isFinite(an) && Number.isFinite(bn) && an !== bn) return an - bn;
  return a.horseNo.localeCompare(b.horseNo, "zh-Hant");
}
