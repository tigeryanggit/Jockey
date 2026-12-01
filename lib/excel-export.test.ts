import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import test from "node:test";
import { buildMeetingWorkbook, placeFill } from "./excel-export";
import { sortRunners } from "./sort-runners";
import type { MeetingView } from "./types";

test("sorts win odds ascending and keeps missing odds last", () => {
  const sorted = sortRunners(
    [
      { horseNo: "2", positionNum: 1, winOdds: 8, draw: "4" },
      { horseNo: "5", positionNum: null, winOdds: null, draw: null },
      { horseNo: "1", positionNum: 3, winOdds: 2.1, draw: "1" },
      { horseNo: "3", positionNum: 2, winOdds: 2.1, draw: "8" },
    ],
    "odds",
    "asc",
  );
  assert.deepEqual(
    sorted.map((runner) => runner.horseNo),
    ["1", "3", "2", "5"],
  );
});

test("place colours cover first through fourth", () => {
  assert.equal(placeFill(1), "FFFF5A5A");
  assert.equal(placeFill(2), "FFFFFF59");
  assert.equal(placeFill(3), "FF7ED957");
  assert.equal(placeFill(4), "FFBFBFBF");
  assert.equal(placeFill(5), null);
  assert.equal(placeFill(null), null);
});

test("meeting workbook sorts each race by final win odds and colours the first four", async () => {
  const meeting: MeetingView = {
    id: 1,
    date: "2026-11-11",
    venueCode: "HV",
    venueName: "跑馬地",
    source: "sample",
    sourceUrl: null,
    fetchedAt: "2026-11-11T00:00:00.000Z",
    races: [
      {
        id: 1,
        raceNo: 1,
        raceIndex: "178",
        name: "爵祿讓賽",
        classLine: null,
        distanceM: 1650,
        going: null,
        track: null,
        prize: null,
        raceTime: null,
        status: "resulted",
        note: null,
        runners: [
          runner("5", "愛心萬里", 1, 10, "6"),
          runner("6", "發財金戈", 2, 3.6, "12"),
          runner("1", "退出馬", null, null, null, "WV-A", true),
        ],
      },
      {
        id: 2,
        raceNo: 6,
        raceIndex: null,
        name: null,
        classLine: null,
        distanceM: null,
        going: null,
        track: null,
        prize: null,
        raceTime: null,
        status: "cancelled",
        note: "此場賽事宣佈取消。",
        runners: [],
      },
    ],
  };

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load((await buildMeetingWorkbook(meeting)) as unknown as ExcelJS.Buffer);
  const sheet = workbook.worksheets[0];
  const fillOf = (address: string) => {
    const fill = sheet.getCell(address).fill;
    return fill && fill.type === "pattern" ? fill.fgColor?.argb : undefined;
  };
  assert.equal(sheet.getCell("A2").value, "第 1 場（178）");
  assert.equal(sheet.getCell("A4").value, "排名");
  assert.equal(sheet.getCell("C4").value, "馬名");
  assert.equal(sheet.getCell("D4").value, "最終獨贏賠率");
  assert.equal(sheet.getCell("C5").value, "發財金戈(潘頓)");
  assert.equal(sheet.getCell("D5").value, 3.6);
  assert.equal(sheet.getCell("C6").value, "愛心萬里(巴度)");
  assert.equal(sheet.getCell("A6").value, "1");
  assert.equal(sheet.getCell("C7").value, "退出馬");
  assert.equal(sheet.getCell("D7").value, null);
  assert.equal(fillOf("A5"), "FFFFFF59");
  assert.equal(fillOf("C6"), "FFFF5A5A");
  assert.equal(sheet.getCell("E2").value, null);
});

function runner(
  horseNo: string,
  horseName: string,
  positionNum: number | null,
  winOdds: number | null,
  draw: string | null,
  positionText = positionNum == null ? "WV-A" : String(positionNum),
  scratched = false,
) {
  return {
    id: Number(horseNo),
    horseNo,
    horseName,
    horseCode: null,
    horseId: null,
    jockey: horseName === "發財金戈" ? "潘頓" : horseName === "愛心萬里" ? "巴度" : null,
    jockeyCode: null,
    trainer: null,
    trainerCode: null,
    actualWeight: null,
    horseWeight: null,
    draw,
    margin: null,
    runningPosition: null,
    finishTime: null,
    winOddsText: winOdds == null ? null : String(winOdds),
    winOdds,
    positionText,
    positionNum,
    won: positionNum === 1,
    scratched,
    trump: null,
  };
}
