import ExcelJS from "exceljs";
import { formatMeetingDate } from "./format";
import { sortRunners } from "./sort-runners";
import type { MeetingView } from "./types";

const PLACE_FILLS: Record<number, string> = {
  1: "FFFF5A5A",
  2: "FFFFFF59",
  3: "FF7ED957",
  4: "FFBFBFBF",
};

export function placeFill(positionNum: number | null): string | null {
  if (positionNum == null) return null;
  return PLACE_FILLS[positionNum] ?? null;
}

const COLUMNS_PER_RACE = 4;

export async function buildMeetingWorkbook(meeting: MeetingView): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "賽事簿";
  const sheetName = `${meeting.date.slice(5).replace("-", "")}${meeting.venueName}`.slice(0, 31);
  const sheet = workbook.addWorksheet(sheetName);
  const races = meeting.races.filter((race) => race.status !== "cancelled");

  sheet.getCell(1, 1).value = `${formatMeetingDate(meeting.date)} ${meeting.venueName}`;
  sheet.getCell(1, 1).font = { bold: true, size: 14, name: "Calibri" };
  const upcomingOnly = races.length > 0 && races.every((race) => race.status === "upcoming");
  sheet.getCell(1, 3).value = upcomingOnly
    ? "每場按現時獨贏賠率由小至大。尚未開跑，未有名次。"
    : "每場按最終獨贏賠率由小至大。一名紅、二名黃、三名綠、四名灰。";
  sheet.getCell(1, 3).font = { size: 11, color: { argb: "FF595959" }, name: "Calibri" };

  races.forEach((race, index) => {
    const start = index * COLUMNS_PER_RACE + 1;
    sheet.mergeCells(2, start, 2, start + COLUMNS_PER_RACE - 1);
    const title = sheet.getCell(2, start);
    title.value = `第 ${race.raceNo} 場${race.raceIndex ? `（${race.raceIndex}）` : ""}`;
    title.font = { bold: true, size: 12, name: "Calibri" };
    title.alignment = { horizontal: "center" };

    sheet.mergeCells(3, start, 3, start + COLUMNS_PER_RACE - 1);
    const subtitle = sheet.getCell(3, start);
    const detail = [race.name, race.distanceM ? `${race.distanceM}米` : null].filter(Boolean).join(" ");
    subtitle.value = detail || "未有賽事名稱";
    subtitle.alignment = { horizontal: "center" };
    subtitle.font = { name: "Calibri" };

    const headers = ["排名", "號碼", "馬名", race.status === "upcoming" ? "現時獨贏賠率" : "最終獨贏賠率"];
    headers.forEach((header, offset) => {
      const cell = sheet.getCell(4, start + offset);
      cell.value = header;
      cell.font = { bold: true, name: "Calibri" };
      cell.alignment = { horizontal: "center" };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF2" } };
    });

    const ordered = sortRunners(race.runners, "odds", "asc");
    ordered.forEach((runner, rowIndex) => {
      const row = 5 + rowIndex;
      const values: Array<string | number | null> = [
        runner.positionText || null,
        Number.isFinite(Number(runner.horseNo)) ? Number(runner.horseNo) : runner.horseNo,
        runner.jockey ? `${runner.horseName}(${runner.jockey})` : runner.horseName,
        runner.winOdds,
      ];
      const fill = placeFill(runner.positionNum);
      values.forEach((value, offset) => {
        const cell = sheet.getCell(row, start + offset);
        cell.value = value;
        cell.font = { name: "Calibri", color: { argb: "FF1A1A1A" } };
        cell.alignment = { vertical: "middle", horizontal: offset === 2 ? "left" : "center" };
        if (fill) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
        }
        if (offset === 3 && typeof value === "number") {
          cell.numFmt = Number.isInteger(value) ? "0" : "0.0";
        }
      });
    });

    sheet.getColumn(start).width = 12;
    sheet.getColumn(start + 1).width = 10;
    sheet.getColumn(start + 2).width = 22;
    sheet.getColumn(start + 3).width = 16;
  });

  sheet.views = [{ state: "frozen", ySplit: 4, xSplit: 0 }];
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
