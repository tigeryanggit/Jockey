import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { parseLocalResultsHtml } from "./parse-results";

const fixture = (name: string) =>
  fs.readFileSync(path.join(process.cwd(), "fixtures", name), "utf8");

test("parses Sha Tin race 1 runners, winner and final win odds", () => {
  const page = parseLocalResultsHtml(fixture("2026-11-14-ST-R1.html"));
  assert.equal(page.date, "2026-11-14");
  assert.equal(page.venueCode, "ST");
  assert.equal(page.venueName, "沙田");
  assert.equal(page.raceNo, 1);
  assert.equal(page.raceIndex, "187");
  assert.equal(page.status, "resulted");
  assert.equal(page.name, "PANASONIC水機讓賽");
  assert.equal(page.distanceM, 1200);
  assert.match(page.classLine || "", /第四班/);
  assert.equal(page.going, "好地至黏地");
  assert.match(page.track || "", /草地/);
  assert.equal(page.raceTime, "1:09.18");
  assert.deepEqual(page.discoveredRaceNos, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.equal(page.runners.length, 14);
  assert.deepEqual(page.dividends?.slice(0, 4), [
    { pool: "獨贏", combination: "12", payout: "347.00" },
    { pool: "位置", combination: "12", payout: "73.50" },
    { pool: "位置", combination: "2", payout: "13.50" },
    { pool: "位置", combination: "8", payout: "23.00" },
  ]);
  assert.deepEqual(page.dividends?.at(-1), {
    pool: "四重彩", combination: "12,2,8,4", payout: "46,504.00",
  });

  const winner = page.runners.find((runner) => runner.won);
  assert.ok(winner);
  assert.equal(winner.horseNo, "12");
  assert.equal(winner.horseName, "精算無雙");
  assert.equal(winner.horseCode, "L438");
  assert.equal(winner.horseId, "HK_2025_L438");
  assert.equal(winner.jockey, "蔡明紹");
  assert.equal(winner.trainer, "蔡約翰");
  assert.equal(winner.winOddsText, "34");
  assert.equal(winner.winOdds, 34);
  assert.equal(winner.positionText, "1");
  assert.equal(winner.runningPosition, "8 7 1");
  assert.equal(page.runners.filter((runner) => runner.won).length, 1);
  assert.ok(page.runners.every((runner) => runner.horseName && runner.horseNo));
});

test("keeps scratched horses and leaves their win odds empty", () => {
  const page = parseLocalResultsHtml(fixture("2026-11-14-ST-R3.html"));
  const scratched = page.runners.find((runner) => runner.horseName === "觀萬象");
  assert.ok(scratched);
  assert.equal(scratched.horseNo, "3");
  assert.equal(scratched.positionText, "WV-A");
  assert.equal(scratched.scratched, true);
  assert.equal(scratched.won, false);
  assert.equal(scratched.winOddsText, null);
  assert.equal(scratched.winOdds, null);
  assert.equal(scratched.draw, null);
  const winner = page.runners.find((runner) => runner.won);
  assert.ok(winner);
  assert.ok(winner.winOddsText);
});

test("records a cancelled race without inventing runners", () => {
  const page = parseLocalResultsHtml(fixture("2026-11-14-ST-R6.html"));
  assert.equal(page.date, "2026-11-14");
  assert.equal(page.venueCode, "ST");
  assert.equal(page.raceNo, 6);
  assert.equal(page.status, "cancelled");
  assert.equal(page.runners.length, 0);
  assert.match(page.note || "", /取消/);
  assert.ok(page.discoveredRaceNos.includes(6));
  assert.ok(page.discoveredRaceNos.includes(1));
  assert.ok(!page.discoveredRaceNos.some((no) => no > 11));
});

test("marks a dead-heat placing without treating it as the winner", () => {
  const page = parseLocalResultsHtml(fixture("2026-11-11-HV-R6.html"));
  assert.equal(page.venueCode, "HV");
  assert.equal(page.raceNo, 6);
  const deadHeat = page.runners.filter((runner) => runner.positionText.includes("平頭"));
  assert.equal(deadHeat.length, 2);
  assert.ok(deadHeat.every((runner) => runner.positionNum === 7 && !runner.won));
  assert.equal(page.runners.filter((runner) => runner.won).length, 1);
  assert.equal(page.runners.find((runner) => runner.won)?.winOddsText, "5.8");
});
