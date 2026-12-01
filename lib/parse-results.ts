import * as cheerio from "cheerio";
import type { Cheerio } from "cheerio";
import type { AnyNode } from "domhandler";
import type { ParsedRacePage, RaceDividend, RunnerDraft, VenueCode } from "./types";

function clean(value: string): string {
  return value.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function blankToNull(value: string): string | null {
  const text = clean(value);
  if (!text || text === "---" || text === "--" || text === "-" || text === "—" || text === "–") {
    return null;
  }
  return text;
}

function parseDate(text: string): string | null {
  const match = text.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!match) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function venueFromLine(text: string): { code: VenueCode; name: string } | null {
  if (text.includes("跑馬地")) return { code: "HV", name: "跑馬地" };
  if (text.includes("沙田")) return { code: "ST", name: "沙田" };
  return null;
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

function parseOdds(raw: string): { text: string | null; value: number | null } {
  const text = blankToNull(raw);
  if (!text) return { text: null, value: null };
  if (!/^\d+(\.\d+)?$/.test(text)) return { text, value: null };
  const value = Number(text);
  return Number.isFinite(value) ? { text, value } : { text, value: null };
}

function parsePosition(raw: string): Pick<
  RunnerDraft,
  "positionText" | "positionNum" | "won" | "scratched"
> {
  const positionText = clean(raw);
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

function cellText(cells: Cheerio<AnyNode>, index: number): string {
  if (index < 0) return "";
  return clean(cells.eq(index).text());
}

export function parseLocalResultsHtml(html: string): ParsedRacePage {
  const $ = cheerio.load(html);
  const dateLine = clean($(".raceMeeting_select .f_fl").first().text());
  const date = parseDate(dateLine);
  const venue = venueFromLine(dateLine);
  const local = $(".localResults");
  const localText = clean(local.text());
  const cancelled = localText.includes("此場賽事宣佈取消");

  const title = clean($(".race_tab thead").first().text());
  const titleMatch = title.match(/第\s*(\d+)\s*場(?:\s*[（(]\s*(\d+)\s*[）)])?/);
  let raceNo = titleMatch ? Number(titleMatch[1]) : null;
  const raceIndex = titleMatch?.[2] ?? null;

  const discovered = new Set<number>();
  if (raceNo) discovered.add(raceNo);

  $(".top_races table tr").each((_, tr) => {
    const label = clean($(tr).find("td").first().text());
    const rowVenue = venueFromLine(label);
    if (!venue || !rowVenue || rowVenue.code !== venue.code) return;
    $(tr)
      .find("a[href]")
      .each((__, anchor) => {
        const href = $(anchor).attr("href") || "";
        const no = queryParam(href, "RaceNo");
        const course = (queryParam(href, "Racecourse") || "").toUpperCase();
        if (no && course === venue.code) discovered.add(Number(no));
      });
    $(tr)
      .find("img")
      .each((__, img) => {
        const src = $(img).attr("src") || "";
        const selected = src.match(/racecard_rt_(\d+)_o\.gif/i);
        if (selected) discovered.add(Number(selected[1]));
        if (selected && raceNo == null) raceNo = Number(selected[1]);
      });
  });

  if (discovered.size === 0) {
    $("a[href*='localresults']").each((_, anchor) => {
      const href = $(anchor).attr("href") || "";
      const no = queryParam(href, "RaceNo");
      const course = (queryParam(href, "Racecourse") || "").toUpperCase();
      if (no && venue && course === venue.code) discovered.add(Number(no));
    });
  }

  let classLine = "";
  let going = "";
  let name = "";
  let track = "";
  let prize = "";
  let raceTime = "";

  $(".race_tab tbody tr").each((_, tr) => {
    const cells = $(tr)
      .find("td")
      .toArray()
      .map((td) => clean($(td).text()))
      .filter((cell) => cell.length > 0);
    const first = cells[0] || "";
    if (cells.some((cell) => cell.includes("場地狀況"))) {
      if (first && !first.includes("場地狀況")) classLine = first;
      const index = cells.findIndex((cell) => cell.includes("場地狀況"));
      going = cells[index + 1] || going;
    } else if (cells.some((cell) => cell.startsWith("賽道"))) {
      if (first && !first.startsWith("賽道")) name = first;
      const index = cells.findIndex((cell) => cell.startsWith("賽道"));
      track = cells[index + 1] || track;
    } else if (cells.some((cell) => cell === "時間 :" || cell.startsWith("時間"))) {
      const prizeCell = cells.find((cell) => cell.startsWith("HK$"));
      if (prizeCell) prize = prizeCell;
      const times = cells.filter((cell) => /^\(.*\)$/.test(cell));
      if (times.length > 0) raceTime = times[times.length - 1].replace(/[()]/g, "");
    }
  });

  const distanceMatch = classLine.match(/(\d{3,4})\s*米/);
  const distanceM = distanceMatch ? Number(distanceMatch[1]) : null;

  const table = $(".performance").first().find("table").first();
  const headers = table
    .find("thead td")
    .toArray()
    .map((td) => clean($(td).text()).replace(/\s+/g, ""));
  const col = (key: string) => headers.findIndex((header) => header.includes(key));
  const runners: RunnerDraft[] = [];

  table.find("tbody tr").each((_, tr) => {
    const cells = $(tr).children("td");
    if (cells.length === 0) return;
    const position = parsePosition(cellText(cells, col("名次")));
    const horseNo = blankToNull(cellText(cells, col("馬號")));
    const nameCell = cells.eq(col("馬名"));
    if (!horseNo || col("馬名") < 0) return;
    const anchor = nameCell.find("a").first();
    const href = anchor.attr("href") || "";
    const cellLabel = clean(nameCell.text());
    const codeMatch = cellLabel.match(/\(([A-Za-z]\d+)\)/);
    const horseName = clean(anchor.text()) || clean(cellLabel.replace(/\([A-Za-z]\d+\)/, ""));
    if (!horseName) return;

    const jockeyCell = cells.eq(col("騎師"));
    const trainerCell = cells.eq(col("練馬師"));
    const jockeyHref = col("騎師") >= 0 ? jockeyCell.find("a").attr("href") || "" : "";
    const trainerHref = col("練馬師") >= 0 ? trainerCell.find("a").attr("href") || "" : "";

    const runningBits: string[] = [];
    if (col("沿途走位") >= 0) {
      cells
        .eq(col("沿途走位"))
        .find("div")
        .each((__, div) => {
          const own = clean($(div).clone().children().remove().end().text());
          if (/^\d+$/.test(own)) runningBits.push(own);
        });
    }
    const runningPosition =
      runningBits.length > 0 ? runningBits.join(" ") : blankToNull(cellText(cells, col("沿途走位")));

    const odds = parseOdds(cellText(cells, col("獨贏")));

    runners.push({
      horseNo,
      horseName,
      horseCode: codeMatch ? codeMatch[1].toUpperCase() : null,
      horseId: queryParam(href, "horseid"),
      jockey: col("騎師") >= 0 ? blankToNull(jockeyCell.find("a").text() || jockeyCell.text()) : null,
      jockeyCode: queryParam(jockeyHref, "jockeyid"),
      trainer: col("練馬師") >= 0 ? blankToNull(trainerCell.find("a").text() || trainerCell.text()) : null,
      trainerCode: queryParam(trainerHref, "trainerid"),
      actualWeight: blankToNull(cellText(cells, col("實際負磅"))),
      horseWeight: blankToNull(cellText(cells, col("排位體重"))),
      draw: blankToNull(cellText(cells, col("檔位"))),
      margin: blankToNull(cellText(cells, col("頭馬距離"))),
      runningPosition,
      finishTime: blankToNull(cellText(cells, col("完成時間"))),
      winOddsText: odds.text,
      winOdds: odds.value,
      ...position,
      trump: null,
    });
  });

  let status: ParsedRacePage["status"] = "missing";
  if (cancelled) status = "cancelled";
  else if (date && runners.length > 0) status = "resulted";
  else if (date && headers.length > 0 && runners.length === 0) status = "missing";

  const dividends: RaceDividend[] = [];
  if (status === "resulted") {
    const table = local.find(".dividend_tab table").filter((_, element) =>
      $(element).find("thead").text().includes("勝出組合"),
    ).first();
    let pool = "";
    table.find("tbody tr").each((_, row) => {
      const cells = $(row).children("td");
      const payoutOnly = cells.last().attr("colspan") === "2";
      if (cells.length === 3 || (cells.length === 2 && payoutOnly)) pool = cellText(cells, 0);
      if (!pool || cells.length < 2 || cells.length > 3) return;
      const payout = cellText(cells, cells.length - 1);
      const combination = payoutOnly ? "" : cellText(cells, cells.length - 2);
      if (payout) dividends.push({ pool, combination, payout });
    });
  }

  return {
    date,
    dividends,
    venueCode: venue?.code ?? null,
    venueName: venue?.name ?? null,
    raceNo,
    raceIndex,
    name: name || null,
    classLine: classLine || null,
    distanceM,
    going: blankToNull(going),
    track: blankToNull(track),
    prize: prize || null,
    raceTime: raceTime || null,
    status,
    note: cancelled ? "此場賽事宣佈取消。" : null,
    runners: status === "cancelled" ? [] : runners,
    discoveredRaceNos: [...discovered].filter((no) => Number.isFinite(no) && no > 0).sort((a, b) => a - b),
  };
}
