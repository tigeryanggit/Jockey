import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";
import type { ParsedRacePage, RunnerDraft, VenueCode } from "./types";

function clean(value: string): string {
  return value
    .replace(/\u00a0/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function blankToNull(value: string): string | null {
  const text = clean(value);
  if (!text || text === "---" || text === "--" || text === "-" || text === "—" || text === "–") return null;
  return text;
}

function queryParam(href: string, key: string): string | null {
  const match = href.match(new RegExp(`[?&]${key}=([^&]+)`, "i"));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function cellText(cell: cheerio.Cheerio<AnyNode>): string {
  return clean(cell.text());
}

export function parseRacecardHtml(html: string): ParsedRacePage {
  const $ = cheerio.load(html);
  const empty: ParsedRacePage = {
    date: null,
    venueCode: null,
    venueName: null,
    raceNo: null,
    raceIndex: null,
    name: null,
    classLine: null,
    distanceM: null,
    going: null,
    track: null,
    prize: null,
    raceTime: null,
    status: "missing",
    note: null,
    runners: [],
    discoveredRaceNos: [],
  };
  if (html.includes("沒有相關資料") && !html.includes("優先參賽次序")) return empty;

  let heading = "";
  $("div, span").each((_, element) => {
    const text = clean($(element).text());
    if (/^第\s*\d+\s*場\s*-/.test(text) && text.includes("年") && text.length < 500) heading = text;
  });
  const raceNoMatch = heading.match(/第\s*(\d+)\s*場/);
  const nameMatch = heading.match(/場\s*-\s*(.+?)\s*\d{4}年/);
  const dateMatch = heading.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  const venueName = heading.includes("跑馬地") ? "跑馬地" : heading.includes("沙田") ? "沙田" : null;
  const venueCode: VenueCode | null = venueName === "跑馬地" ? "HV" : venueName === "沙田" ? "ST" : null;
  const date = dateMatch
    ? `${dateMatch[1]}-${dateMatch[2].padStart(2, "0")}-${dateMatch[3].padStart(2, "0")}`
    : null;
  const distanceMatch = heading.match(/(\d{3,4})\s*米/);
  const classMatch = heading.match(/(第[一二三四五六]班|國際一級賽|一級賽|二級賽|三級賽|新馬賽)/);
  const ratingMatch = heading.match(/評分:\s*([0-9]+(?:-[0-9]+)?)/);
  const trackMatch = heading.match(/(草地|全天候跑道|泥地)[^0-9]{0,24}?賽道/);
  const prizeMatch = heading.match(/獎金:\s*\$?\s*([\d,]+)/);
  const distanceM = distanceMatch ? Number(distanceMatch[1]) : null;
  const classLine = [classMatch?.[1], distanceM ? `${distanceM}米` : null, ratingMatch ? `(${ratingMatch[1]})` : null]
    .filter(Boolean)
    .join(" - ");

  const discovered = new Set<number>();
  if (raceNoMatch) discovered.add(Number(raceNoMatch[1]));
  $("a[href*='RaceNo='], a[href*='raceno=']").each((_, anchor) => {
    const href = $(anchor).attr("href") || "";
    const raceNo = queryParam(href, "RaceNo");
    const course = (queryParam(href, "Racecourse") || "").toUpperCase();
    if (raceNo && (!venueCode || !course || course === venueCode)) discovered.add(Number(raceNo));
  });
  $("img").each((_, image) => {
    const src = $(image).attr("src") || "";
    const selected = src.match(/racecard_rt_(\d+)(?:_o)?\.gif/i);
    if (selected) discovered.add(Number(selected[1]));
  });

  const headerCell = $("td")
    .filter((_, element) => clean($(element).text()) === "優先參賽次序" && /width:\s*50px/.test($(element).attr("style") || ""))
    .first();
  const table = headerCell.closest("table");
  const headers = table
    .find("thead tr")
    .first()
    .find("td")
    .toArray()
    .map((cell) => clean($(cell).text()));
  const column = (label: string) => headers.findIndex((header) => header === label);
  const runners: RunnerDraft[] = [];

  table.find("tbody tr").each((_, row) => {
    const cells = $(row).children("td");
    if (cells.length < 8) return;
    const at = (label: string) => {
      const index = column(label);
      return index >= 0 ? cells.eq(index) : cells.eq(-1).filter(() => false);
    };
    const horseNo = blankToNull(cellText(at("馬匹編號")));
    const nameCell = at("馬名");
    const horseName = clean(nameCell.find("a").first().text()) || cellText(nameCell);
    if (!horseNo || !horseName) return;
    const jockeyCell = at("騎師");
    const trainerCell = at("練馬師");
    const priority = cellText(at("優先參賽次序"));
    const jockeyHref = jockeyCell.find("a").attr("href") || "";
    const trainerHref = trainerCell.find("a").attr("href") || "";
    const horseHref = nameCell.find("a").attr("href") || "";
    const code = blankToNull(cellText(at("烙號")));
    runners.push({
      horseNo,
      horseName,
      horseCode: code ? code.toUpperCase() : null,
      horseId: queryParam(horseHref, "horseid"),
      jockey: blankToNull(jockeyCell.find("a").first().text() || cellText(jockeyCell).replace(/\s*\([^)]*\)\s*$/, "")),
      jockeyCode: queryParam(jockeyHref, "jockeyid"),
      trainer: blankToNull(trainerCell.find("a").first().text() || cellText(trainerCell)),
      trainerCode: queryParam(trainerHref, "trainerid"),
      actualWeight: blankToNull(cellText(at("負磅"))),
      horseWeight: blankToNull(cellText(at("排位體重"))),
      draw: blankToNull(cellText(at("檔位"))),
      margin: null,
      runningPosition: null,
      finishTime: null,
      winOddsText: null,
      winOdds: null,
      positionText: "",
      positionNum: null,
      won: false,
      scratched: false,
      trump: priority.includes("+"),
    });
  });

  if (!date || !venueCode || runners.length === 0) {
    return { ...empty, date, venueCode, venueName, discoveredRaceNos: [...discovered].sort((a, b) => a - b) };
  }

  return {
    date,
    venueCode,
    venueName,
    raceNo: raceNoMatch ? Number(raceNoMatch[1]) : null,
    raceIndex: null,
    name: nameMatch?.[1]?.trim() || null,
    classLine: classLine || null,
    distanceM,
    going: null,
    track: trackMatch ? trackMatch[0] : null,
    prize: prizeMatch ? `HK$ ${prizeMatch[1]}` : null,
    raceTime: null,
    status: "upcoming",
    note: "尚未開跑。未有名次及獨贏賠率。",
    runners,
    discoveredRaceNos: [...discovered].filter((no) => no > 0).sort((a, b) => a - b),
  };
}
