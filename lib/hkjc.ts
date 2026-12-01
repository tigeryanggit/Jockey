import fs from "node:fs";
import path from "node:path";
import { isIsoDate, racecardUrl, resultsUrl, todayHKT, venueName } from "./format";
import { cacheDir } from "./paths";
import { replaceDay } from "./db";
import { parseRacecardHtml } from "./parse-racecard";
import { parseLocalResultsHtml } from "./parse-results";
import type { MeetingDraft, MeetingView, ParsedRacePage, RaceDraft, VenueCode } from "./types";
import { applyWinOdds, parseWinOddsPayload, WIN_ODDS_QUERY } from "./win-odds";

const MIN_GAP_MS = 1000;
const USER_AGENT = "HKJCResultsArchive/1.0 (personal local archive of public HKJC results)";
const DATE_LIST_URL =
  "https://racing.hkjc.com/racing/information/json/DateList/LocalResults.aspx?lang=zh-hk";
const WIN_ODDS_URL = "https://info.cld.hkjc.com/graphql/base/";

let queue: Promise<void> = Promise.resolve();
let lastRequestAt = 0;
let importQueue: Promise<void> = Promise.resolve();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function polite<T>(task: () => Promise<T>): Promise<T> {
  const previous = queue;
  let release: () => void = () => undefined;
  queue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  const wait = Math.max(0, MIN_GAP_MS - (Date.now() - lastRequestAt));
  if (wait > 0) await sleep(wait);
  try {
    return await task();
  } finally {
    lastRequestAt = Date.now();
    release();
  }
}

async function requestText(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-HK,zh-Hant;q=0.9,zh;q=0.8",
        Referer: "https://racing.hkjc.com/zh-hk/local/information/localresults",
      },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`馬會回應 HTTP ${response.status}`);
    return await response.text();
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("讀取馬會網頁逾時");
    }
    if (error instanceof Error && /馬會回應/.test(error.message)) throw error;
    throw new Error("連不到馬會網頁。可以改用 CSV 或 JSON 檔案匯入。");
  } finally {
    clearTimeout(timer);
  }
}

async function requestJson(url: string, body: unknown): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
        "Content-Type": "application/json",
        Origin: "https://bet.hkjc.com",
        Referer: "https://bet.hkjc.com/",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`馬會賠率回應 HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("讀取最新獨贏賠率逾時。原有資料沒有刪除。");
    }
    if (error instanceof Error && /馬會賠率回應|原有資料沒有刪除/.test(error.message)) throw error;
    throw new Error("讀不到最新獨贏賠率。原有資料沒有刪除。");
  } finally {
    clearTimeout(timer);
  }
}

async function fetchMeetingWinOdds(date: string, venue: VenueCode) {
  const payload = await polite(() =>
    requestJson(WIN_ODDS_URL, {
      operationName: "sp4e_racing_pmPool",
      query: WIN_ODDS_QUERY,
      variables: { date, venueCode: venue, oddsTypes: ["WIN"] },
    }),
  );
  const snapshot = parseWinOddsPayload(payload);
  if (!snapshot) throw new Error("讀不到最新獨贏賠率。原有資料沒有刪除。");
  return snapshot;
}

function cacheFile(date: string, venue: VenueCode, raceNo: number, kind: "results" | "card"): string {
  const suffix = kind === "card" ? "_card" : "";
  return path.join(cacheDir(), `${date}_${venue}${suffix}_R${raceNo}.html`);
}

function matches(page: ParsedRacePage, date: string, venue: VenueCode, raceNo: number): boolean {
  return (
    page.date === date &&
    page.venueCode === venue &&
    page.raceNo === raceNo &&
    (page.status === "resulted" || page.status === "cancelled")
  );
}

async function loadRacePage(
  date: string,
  venue: VenueCode,
  raceNo: number,
  refresh: boolean,
  kind: "results" | "card",
) {
  const file = cacheFile(date, venue, raceNo, kind);
  const parse = kind === "card" ? parseRacecardHtml : parseLocalResultsHtml;
  const acceptable = (page: ParsedRacePage) =>
    kind === "card"
      ? page.date === date && page.venueCode === venue && page.raceNo === raceNo && page.status === "upcoming"
      : matches(page, date, venue, raceNo);
  if (!refresh && fs.existsSync(file)) {
    const age = Date.now() - fs.statSync(file).mtimeMs;
    const html = fs.readFileSync(file, "utf8");
    const cached = parse(html);
    const fresh = date < todayHKT() || age < 10 * 60 * 1000;
    if (fresh && acceptable(cached)) return { page: cached, fromCache: true };
  }

  const url = kind === "card" ? racecardUrl(date, venue, raceNo) : resultsUrl(date, venue, raceNo);
  const html = await polite(() => requestText(url));
  const page = parse(html);
  if (acceptable(page)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, html);
  }
  return { page, fromCache: false };
}

export function fillCachedDividends(meeting: MeetingView): void {
  if (meeting.source !== "official") return;
  for (const race of meeting.races) {
    if (race.status !== "resulted" || race.dividends?.length) continue;
    const file = cacheFile(meeting.date, meeting.venueCode, race.raceNo, "results");
    let html: string;
    try {
      html = fs.readFileSync(file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    const page = parseLocalResultsHtml(html);
    if (matches(page, meeting.date, meeting.venueCode, race.raceNo)) {
      race.dividends = page.dividends;
    }
  }
}

function toRace(page: ParsedRacePage): RaceDraft {
  if (page.raceNo == null || page.status === "missing") {
    throw new Error("賽果頁未有可儲存的場次。");
  }
  return {
    raceNo: page.raceNo,
    raceIndex: page.raceIndex,
    name: page.name,
    classLine: page.classLine,
    distanceM: page.distanceM,
    going: page.going,
    track: page.track,
    prize: page.prize,
    raceTime: page.raceTime,
    status: page.status,
    note: page.note,
    dividends: page.dividends,
    runners: page.status === "cancelled" ? [] : page.runners,
  };
}

function pageMatchesDate(page: ParsedRacePage, date: string, venue: VenueCode, raceNo: number): boolean {
  return page.date === date && page.venueCode === venue && page.raceNo === raceNo && page.status !== "missing";
}

export type OfficialImportResult = {
  meetings: {
    date: string;
    venueCode: VenueCode;
    venueName: string;
    raceCount: number;
    runnerCount: number;
    cancelledCount: number;
  }[];
  warnings: string[];
  fetched: number;
  fromCache: number;
};

async function importOneVenue(
  date: string,
  venue: VenueCode,
  refresh: boolean,
  stats: { fetched: number; fromCache: number },
): Promise<{ draft: MeetingDraft; warnings: string[] } | null> {
  const resultsFirst = await loadRacePage(date, venue, 1, refresh, "results");
  if (resultsFirst.fromCache) stats.fromCache += 1;
  else stats.fetched += 1;
  const useCard = !matches(resultsFirst.page, date, venue, 1);
  const first = useCard ? await loadRacePage(date, venue, 1, refresh, "card") : resultsFirst;
  if (useCard) {
    if (first.fromCache) stats.fromCache += 1;
    else stats.fetched += 1;
  }
  const kind = useCard ? "card" : "results";
  const firstPage = first.page;
  if (firstPage.date && firstPage.date !== date) {
    throw new Error(`馬會頁面顯示的是 ${firstPage.date}，不是 ${date}。已中止，沒有寫入。`);
  }
  if (firstPage.venueCode && firstPage.venueCode !== venue) {
    throw new Error(`頁面是${firstPage.venueName || firstPage.venueCode}，不是${venueName(venue)}。已中止，沒有寫入。`);
  }
  if (!pageMatchesDate(firstPage, date, venue, 1)) return null;

  const raceNos = firstPage.discoveredRaceNos.length > 0 ? firstPage.discoveredRaceNos : [1];
  const races: RaceDraft[] = [];
  const warnings: string[] = [];
  for (const raceNo of raceNos) {
    const loaded = raceNo === 1 ? first : await loadRacePage(date, venue, raceNo, refresh, kind);
    if (raceNo !== 1) {
      if (loaded.fromCache) stats.fromCache += 1;
      else stats.fetched += 1;
    }
    const page = loaded.page;
    if (page.date && page.date !== date) {
      throw new Error(`第 ${raceNo} 場頁面顯示 ${page.date}，不是 ${date}。已中止，沒有寫入。`);
    }
    if (!pageMatchesDate(page, date, venue, raceNo)) {
      warnings.push(`第 ${raceNo} 場未有可儲存的資料。`);
      continue;
    }
    races.push(toRace(page));
  }
  if (races.length === 0) return null;
  if (kind === "card") {
    const snapshot = await fetchMeetingWinOdds(date, venue);
    const filled = applyWinOdds(races, snapshot);
    if (filled === 0) warnings.push("馬會未有公布獨贏賠率，賠率欄留空。");
  }
  return {
    warnings,
    draft: {
      date,
      venueCode: venue,
      venueName: venueName(venue),
      source: "official",
      sourceUrl: kind === "card" ? racecardUrl(date, venue, 1) : resultsUrl(date, venue, 1),
      races,
    },
  };
}

async function importOfficialInner(options: {
  date: string;
  venue: VenueCode | "AUTO";
  refresh?: boolean;
}): Promise<OfficialImportResult> {
  if (!isIsoDate(options.date)) throw new Error("日期須為 YYYY-MM-DD。");
  const venues: VenueCode[] = options.venue === "AUTO" ? ["ST", "HV"] : [options.venue];
  const stats = { fetched: 0, fromCache: 0 };
  const meetings: OfficialImportResult["meetings"] = [];
  const warnings: string[] = [];
  const drafts: MeetingDraft[] = [];

  for (const venue of venues) {
    const imported = await importOneVenue(options.date, venue, true, stats);
    if (!imported) continue;
    drafts.push(imported.draft);
    warnings.push(...imported.warnings.map((warning) => `${venueName(venue)}：${warning}`));
    meetings.push({
      date: imported.draft.date,
      venueCode: imported.draft.venueCode,
      venueName: imported.draft.venueName,
      raceCount: imported.draft.races.length,
      runnerCount: imported.draft.races.reduce((sum, race) => sum + race.runners.length, 0),
      cancelledCount: imported.draft.races.filter((race) => race.status === "cancelled").length,
    });
  }

  if (drafts.length === 0) {
    const where = options.venue === "AUTO" ? "沙田或跑馬地" : venueName(options.venue);
    throw new Error(`${options.date} 未找到${where}的賽果或排位表。原有資料沒有刪除。`);
  }
  replaceDay(options.date, drafts, options.venue === "AUTO" ? null : [options.venue]);
  return { meetings, warnings, fetched: stats.fetched, fromCache: stats.fromCache };
}

export function importOfficial(options: {
  date: string;
  venue: VenueCode | "AUTO";
  refresh?: boolean;
}): Promise<OfficialImportResult> {
  const job = importQueue.then(() => importOfficialInner(options));
  importQueue = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}

const YEAR_DIGITS: Record<string, string> = {
  零: "0",
  〇: "0",
  一: "1",
  二: "2",
  三: "3",
  四: "4",
  五: "5",
  六: "6",
  七: "7",
  八: "8",
  九: "9",
  "0": "0",
  "1": "1",
  "2": "2",
  "3": "3",
  "4": "4",
  "5": "5",
  "6": "6",
  "7": "7",
  "8": "8",
  "9": "9",
};

const MONTHS = ["十二月", "十一月", "十月", "九月", "八月", "七月", "六月", "五月", "四月", "三月", "二月", "一月"];

export function datesFromFixture(html: string): string[] {
  const title = html.match(/>([零〇一二三四五六七八九0-9]{4})年([^<]{1,8})</);
  if (!title) return [];
  const year = Number(title[1].split("").map((digit) => YEAR_DIGITS[digit] ?? "").join(""));
  const month = MONTHS.findIndex((name) => title[2].includes(name));
  const monthNumber = month === -1 ? 0 : 12 - month;
  if (!year || !monthNumber) return [];
  const dates: string[] = [];
  for (const cell of html.matchAll(/<td class="calendar">([\s\S]*?)<\/td>/g)) {
    const day = cell[1].match(/f_fs14">(\d+)</);
    const venue = cell[1].includes('alt="HV"') ? "HV" : cell[1].includes('alt="ST"') ? "ST" : "";
    if (!day || !venue) continue;
    dates.push(`${year}-${String(monthNumber).padStart(2, "0")}-${day[1].padStart(2, "0")}`);
  }
  return dates;
}

export async function listOfficialDates(): Promise<string[]> {
  const file = path.join(cacheDir(), "date-list.json");
  let dates: string[] = [];
  if (fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < 6 * 60 * 60 * 1000) {
    const cached = JSON.parse(fs.readFileSync(file, "utf8")) as string[];
    if (Array.isArray(cached)) dates = cached.filter((date) => isIsoDate(date));
  }
  if (dates.length === 0) {
    const text = await polite(() => requestText(DATE_LIST_URL));
    let data: { MeetingDateList?: { Key?: string }[] };
    try {
      data = JSON.parse(text) as { MeetingDateList?: { Key?: string }[] };
    } catch {
      throw new Error("馬會賽日清單不是有效的 JSON。");
    }
    dates = (data.MeetingDateList || []).map((item) => (item.Key || "").slice(0, 10)).filter((date) => isIsoDate(date));
    if (dates.length === 0) throw new Error("馬會賽日清單是空的。");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(dates));
  }
  try {
    const fixture = await polite(() => requestText("https://racing.hkjc.com/zh-hk/local/information/fixture"));
    dates = [...dates, ...datesFromFixture(fixture)];
  } catch {
    // The results list is still usable when the fixture page cannot be read.
  }
  return [...new Set(dates)].sort().reverse();
}
