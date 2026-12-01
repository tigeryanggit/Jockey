import assert from "node:assert/strict";
import test from "node:test";
import type { RaceDraft } from "./types";
import { applyWinOdds, formatOddsTime, parseWinOddsPayload } from "./win-odds";

const payload = {
  data: {
    raceMeetings: [
      {
        pmPools: [
          {
            oddsType: "WIN",
            oddsLastUpdateTime: "2026-11-17T18:15:42.677+08:00",
            leg: { races: [1] },
            oddsNodes: [
              { combString: "01", oddsValue: "3.3" },
              { combString: "05", oddsValue: "SCR" },
              { combString: "12", oddsValue: "3.2" },
              { combString: "02", oddsValue: "0" },
            ],
          },
          {
            oddsType: "PLA",
            leg: { races: [1] },
            oddsNodes: [{ combString: "01", oddsValue: "1.4" }],
          },
        ],
      },
    ],
  },
};

test("reads published win odds and skips scratches, place odds and zero", () => {
  const snapshot = parseWinOddsPayload(payload);
  assert.ok(snapshot);
  assert.equal(snapshot.updatedAt, "2026-11-17T18:15:42.677+08:00");
  assert.equal(formatOddsTime(snapshot.updatedAt), "2026-11-17 18:15");
  assert.deepEqual(snapshot.byRace.get(1)?.get(1), { text: "3.3", value: 3.3 });
  assert.deepEqual(snapshot.byRace.get(1)?.get(12), { text: "3.2", value: 3.2 });
  assert.equal(snapshot.byRace.get(1)?.has(5), false);
  assert.equal(snapshot.byRace.get(1)?.has(2), false);
});

test("fills upcoming runners and leaves a resulted race untouched", () => {
  const upcoming = race("upcoming");
  const resulted = race("resulted");
  resulted.runners[0].winOddsText = "8.5";
  resulted.runners[0].winOdds = 8.5;
  const snapshot = parseWinOddsPayload(payload);
  assert.ok(snapshot);
  const filled = applyWinOdds([upcoming, resulted], snapshot);
  assert.equal(filled, 1);
  assert.equal(upcoming.runners[0].winOddsText, "3.3");
  assert.equal(upcoming.runners[0].positionNum, null);
  assert.equal(upcoming.runners[0].won, false);
  assert.equal(upcoming.runners[1].winOddsText, null);
  assert.equal(upcoming.note, "尚未開跑。未有名次。獨贏賠率截至 2026-11-17 18:15。");
  assert.equal(resulted.runners[0].winOddsText, "8.5");
  assert.equal(resulted.note, "賽果");
});

test("treats a payload without a meeting as unreadable", () => {
  assert.equal(parseWinOddsPayload({ errors: [{ message: "nope" }], data: { raceMeetings: null } }), null);
  assert.deepEqual(parseWinOddsPayload({ data: { raceMeetings: [] } }), { updatedAt: null, byRace: new Map() });
});

function race(status: RaceDraft["status"]): RaceDraft {
  return {
    raceNo: 1,
    raceIndex: null,
    name: "長沙讓賽",
    classLine: null,
    distanceM: 2200,
    going: null,
    track: null,
    prize: null,
    raceTime: null,
    status,
    note: status === "upcoming" ? "尚未開跑。未有名次及獨贏賠率。" : "賽果",
    runners: [
      {
        horseNo: "1",
        horseName: "禾道威",
        horseCode: null,
        horseId: null,
        jockey: "潘頓",
        jockeyCode: null,
        trainer: null,
        trainerCode: null,
        actualWeight: null,
        horseWeight: null,
        draw: "5",
        margin: null,
        runningPosition: null,
        finishTime: null,
        winOddsText: null,
        winOdds: null,
        positionText: "",
        positionNum: null,
        won: false,
        scratched: false,
        trump: false,
      },
      {
        horseNo: "5",
        horseName: "蜜蜜送",
        horseCode: null,
        horseId: null,
        jockey: null,
        jockeyCode: null,
        trainer: null,
        trainerCode: null,
        actualWeight: null,
        horseWeight: null,
        draw: null,
        margin: null,
        runningPosition: null,
        finishTime: null,
        winOddsText: null,
        winOdds: null,
        positionText: "",
        positionNum: null,
        won: false,
        scratched: false,
        trump: true,
      },
    ],
  };
}
