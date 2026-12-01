import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { parseRacecardHtml } from "./parse-racecard";

test("parses an upcoming racecard without inventing results", () => {
  const html = fs.readFileSync(path.join(process.cwd(), "fixtures", "2026-11-18-HV-R1-racecard.html"), "utf8");
  const page = parseRacecardHtml(html);
  assert.equal(page.date, "2026-11-18");
  assert.equal(page.venueCode, "HV");
  assert.equal(page.raceNo, 1);
  assert.equal(page.name, "長沙讓賽");
  assert.equal(page.distanceM, 2200);
  assert.equal(page.status, "upcoming");
  assert.deepEqual(page.discoveredRaceNos, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(page.runners.length, 12);
  const first = page.runners[0];
  assert.equal(first?.horseName, "禾道威");
  assert.equal(first?.jockey, "潘頓");
  assert.equal(first?.draw, "5");
  assert.equal(first?.trump, false);
  assert.equal(first?.positionNum, null);
  assert.equal(first?.winOdds, null);
  assert.equal(first?.won, false);
  const trump = page.runners.filter((runner) => runner.trump).map((runner) => runner.horseName);
  assert.deepEqual(trump, ["蜜蜜送", "一風雲", "幸運同行"]);
});
