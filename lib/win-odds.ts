import type { RaceDraft } from "./types";

export const WIN_ODDS_QUERY = `query sp4e_racing_pmPool($date: String, $venueCode: String, $oddsTypes: [OddsType], $raceNo: Int) {
          raceMeetings(date: $date, venueCode: $venueCode)
          {
            pmPools(oddsTypes: $oddsTypes, raceNo: $raceNo) {
              id
              status
              sellStatus
              oddsType
              lastUpdateTime
              oddsLastUpdateTime
              guarantee
              minTicketCost
              name_en
              name_ch
              leg {
                number
                races
              }
              cWinSelections {
                composite
                name_ch
                name_en
                starters
              }
              oddsNodes {
                combString
                oddsValue
                hotFavourite
                oddsDropValue
                bankerOdds {
                  combString
                  oddsValue
                }
              }
            }
          }
}`;

export type WinOddsSnapshot = {
  updatedAt: string | null;
  byRace: Map<number, Map<number, { text: string; value: number }>>;
};

type OddsNode = { combString?: unknown; oddsValue?: unknown };
type OddsPool = {
  oddsType?: unknown;
  oddsLastUpdateTime?: unknown;
  lastUpdateTime?: unknown;
  leg?: { races?: unknown };
  oddsNodes?: unknown;
};

export function parseWinOddsPayload(payload: unknown): WinOddsSnapshot | null {
  if (!payload || typeof payload !== "object") return null;
  const meetings = (payload as { data?: { raceMeetings?: unknown } }).data?.raceMeetings;
  if (!Array.isArray(meetings)) return null;

  const byRace = new Map<number, Map<number, { text: string; value: number }>>();
  let updatedAt: string | null = null;
  for (const meeting of meetings) {
    const pools = (meeting as { pmPools?: unknown }).pmPools;
    if (!Array.isArray(pools)) continue;
    for (const pool of pools as OddsPool[]) {
      if (pool.oddsType !== "WIN") continue;
      const raceNo = Array.isArray(pool.leg?.races) ? Number(pool.leg.races[0]) : NaN;
      if (!Number.isInteger(raceNo) || raceNo <= 0) continue;
      const horses = byRace.get(raceNo) ?? new Map<number, { text: string; value: number }>();
      const nodes = Array.isArray(pool.oddsNodes) ? (pool.oddsNodes as OddsNode[]) : [];
      let used = 0;
      for (const node of nodes) {
        const horseNo = Number(node.combString);
        const parsed = parsePublishedOdds(node.oddsValue);
        if (!Number.isInteger(horseNo) || horseNo <= 0 || !parsed) continue;
        horses.set(horseNo, parsed);
        used += 1;
      }
      if (horses.size > 0) byRace.set(raceNo, horses);
      if (used > 0) {
        const stamp = firstString(pool.oddsLastUpdateTime) || firstString(pool.lastUpdateTime);
        if (stamp && (!updatedAt || Date.parse(stamp) > Date.parse(updatedAt))) updatedAt = stamp;
      }
    }
  }
  return { updatedAt, byRace };
}

export function applyWinOdds(races: RaceDraft[], snapshot: WinOddsSnapshot): number {
  const when = snapshot.updatedAt ? formatOddsTime(snapshot.updatedAt) : null;
  let filled = 0;
  for (const race of races) {
    if (race.status !== "upcoming") continue;
    const odds = snapshot.byRace.get(race.raceNo);
    let raceFilled = 0;
    if (odds) {
      for (const runner of race.runners) {
        const horseNo = Number(runner.horseNo);
        const found = Number.isInteger(horseNo) ? odds.get(horseNo) : undefined;
        if (!found) continue;
        runner.winOddsText = found.text;
        runner.winOdds = found.value;
        raceFilled += 1;
      }
    }
    if (raceFilled > 0) {
      race.note = when
        ? `尚未開跑。未有名次。獨贏賠率截至 ${when}。`
        : "尚未開跑。未有名次。獨贏賠率是今次讀到的最新數字。";
    }
    filled += raceFilled;
  }
  return filled;
}

export function formatOddsTime(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  const year = value("year");
  const month = value("month");
  const day = value("day");
  const hour = value("hour");
  const minute = value("minute");
  if (!year || !month || !day || !hour || !minute) return null;
  return `${year}-${month}-${day} ${hour}:${minute}`;
}

function parsePublishedOdds(raw: unknown): { text: string; value: number } | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value <= 0) return null;
  return { text, value };
}

function firstString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}
