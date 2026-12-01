import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { toCsv } from "./csv";
import { closeDb, deleteMeeting, getMeeting, saveMeeting, searchRunners } from "./db";
import { parseImportText } from "./import-file";
import { parseLocalResultsHtml } from "./parse-results";
import type { MeetingDraft, RaceDraft } from "./types";

const dbFile = path.join(os.tmpdir(), `hkjc-ledger-test-${process.pid}.sqlite`);
for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(dbFile + suffix, { force: true });
process.env.HKJC_DB_PATH = dbFile;
process.env.HKJC_SKIP_SEED = "1";

function raceFromFixture(name: string): RaceDraft {
  const html = fs.readFileSync(path.join(process.cwd(), "fixtures", name), "utf8");
  const page = parseLocalResultsHtml(html);
  assert.equal(page.status === "missing", false);
  assert.ok(page.raceNo);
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
    status: page.status === "cancelled" ? "cancelled" : "resulted",
    note: page.note,
    dividends: page.dividends,
    runners: page.runners,
  };
}

test("stores an official meeting, searches the winner, and exports odds", () => {
  const draft: MeetingDraft = {
    date: "2026-11-14",
    venueCode: "ST",
    venueName: "沙田",
    source: "official",
    sourceUrl: "https://racing.hkjc.com/zh-hk/local/information/localresults?racedate=2026/11/14&Racecourse=ST&RaceNo=1",
    races: [
      raceFromFixture("2026-11-14-ST-R1.html"),
      raceFromFixture("2026-11-14-ST-R3.html"),
      raceFromFixture("2026-11-14-ST-R6.html"),
    ],
  };
  saveMeeting(draft, { replace: true });
  const meeting = getMeeting("2026-11-14", "ST");
  assert.ok(meeting);
  assert.equal(meeting.races.length, 3);
  assert.deepEqual(meeting.races[0]?.dividends, draft.races[0]?.dividends);
  assert.deepEqual(meeting.races.find((race) => race.raceNo === 6)?.dividends, []);
  assert.equal(meeting.races.find((race) => race.raceNo === 6)?.status, "cancelled");
  assert.equal(meeting.races.find((race) => race.raceNo === 6)?.runners.length, 0);

  const found = searchRunners({ horse: "精算無雙", from: "2026-11-14", to: "2026-11-14", venue: "ST" });
  assert.equal(found.hits.length, 1);
  assert.equal(found.hits[0]?.won, true);
  assert.equal(found.hits[0]?.winOddsText, "34");
  assert.equal(found.hits[0]?.positionText, "1");

  const scratched = searchRunners({ horse: "觀萬象" });
  assert.equal(scratched.hits.length, 1);
  assert.equal(scratched.hits[0]?.scratched, true);
  assert.equal(scratched.hits[0]?.winOddsText, null);
  assert.equal(scratched.hits[0]?.won, false);

  const csv = toCsv(
    found.hits.map((hit) => ({
      date: hit.date,
      venue: hit.venueName,
      race: hit.raceNo,
      horseNo: hit.horseNo,
      name: hit.horseName,
      finalWinOdds: hit.winOddsText || "",
      position: hit.positionText || "",
      won: hit.won,
    })),
  );
  assert.match(csv, /date,venue,race,horse_no,name,final_win_odds,position,won/);
  assert.match(csv, /2026-11-14,沙田,1,12,精算無雙,34,1,Y/);

  assert.equal(deleteMeeting("2026-11-14", "ST"), true);
  assert.equal(getMeeting("2026-11-14", "ST"), null);
  closeDb();
});

test("file import keeps blank odds empty and does not treat a scratch as a winner", () => {
  const meetings = parseImportText(
    "meeting.csv",
    [
      "date,venue,race_no,horse_no,horse_name,final_win_odds,position",
      "2024-12-01,跑馬地,2,4,測試勝出,8.2,1",
      "2024-12-01,HV,2,5,測試退出,,WV-A",
    ].join("\n"),
  );
  assert.equal(meetings.length, 1);
  assert.equal(meetings[0]?.venueCode, "HV");
  const runners = meetings[0]?.races[0]?.runners || [];
  assert.equal(runners[0]?.won, true);
  assert.equal(runners[0]?.winOdds, 8.2);
  assert.equal(runners[1]?.scratched, true);
  assert.equal(runners[1]?.won, false);
  assert.equal(runners[1]?.winOddsText, null);
});

test("rejects a non-numeric odds cell instead of storing a guess", () => {
  assert.throws(
    () =>
      parseImportText(
        "bad.csv",
        ["date,venue,race,horse_no,name,final_win_odds,position", "2024-12-01,沙田,1,1,測試馬,熱門,1"].join("\n"),
      ),
    /不是數字/,
  );
});
