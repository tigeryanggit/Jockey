import fs from "node:fs";
import path from "node:path";
import { resultsUrl } from "../lib/format";
import { parseLocalResultsHtml } from "../lib/parse-results";
import type { MeetingDraft, VenueCode } from "../lib/types";

const sourceDir = process.argv[2];
if (!sourceDir) {
  console.error("Usage: tsx scripts/build-samples.ts <html-directory>");
  process.exit(1);
}

function build(date: string, venue: VenueCode): MeetingDraft {
  const prefix = `${date}_${venue}_R`;
  const files = fs
    .readdirSync(sourceDir)
    .filter((file) => file.startsWith(prefix) && file.endsWith(".html"))
    .sort((a, b) => {
      const na = Number(a.slice(prefix.length, -".html".length));
      const nb = Number(b.slice(prefix.length, -".html".length));
      return na - nb;
    });
  if (files.length === 0) throw new Error(`No HTML for ${date} ${venue}`);
  const races = files.map((file) => {
    const page = parseLocalResultsHtml(fs.readFileSync(path.join(sourceDir, file), "utf8"));
    if (page.date !== date || page.venueCode !== venue || page.status === "missing" || page.raceNo == null) {
      throw new Error(`Unexpected page ${file}: ${page.date} ${page.venueCode} ${page.status} R${page.raceNo}`);
    }
    return page;
  });
  races.sort((a, b) => (a.raceNo || 0) - (b.raceNo || 0));
  const discovered = races[0]?.discoveredRaceNos || [];
  const numbers = races.map((race) => race.raceNo);
  if (discovered.join(",") !== numbers.join(",")) {
    throw new Error(`Race list mismatch ${date} ${venue}: files ${numbers} page ${discovered}`);
  }
  for (const race of races) {
    if (race.status === "resulted" && !race.runners.some((runner) => runner.won)) {
      throw new Error(`${date} ${venue} R${race.raceNo} has no winner`);
    }
    if (race.status === "cancelled" && race.runners.length > 0) {
      throw new Error(`${date} ${venue} R${race.raceNo} cancelled but has runners`);
    }
  }
  return {
    date,
    venueCode: venue,
    venueName: venue === "HV" ? "跑馬地" : "沙田",
    source: "sample",
    sourceUrl: resultsUrl(date, venue, 1),
    races: races.map((race) => ({
      raceNo: race.raceNo as number,
      raceIndex: race.raceIndex,
      name: race.name,
      classLine: race.classLine,
      distanceM: race.distanceM,
      going: race.going,
      track: race.track,
      prize: race.prize,
      raceTime: race.raceTime,
      status: race.status === "cancelled" ? "cancelled" : "resulted",
      note: race.note,
      runners: race.runners,
    })),
  };
}

const meetings = [build("2026-11-14", "ST"), build("2026-11-11", "HV")];
const outDir = path.join(process.cwd(), "data", "samples");
fs.mkdirSync(outDir, { recursive: true });
for (const meeting of meetings) {
  const file = path.join(outDir, `${meeting.date}-${meeting.venueCode}.json`);
  fs.writeFileSync(file, `${JSON.stringify(meeting, null, 2)}\n`);
  const runners = meeting.races.reduce((sum, race) => sum + race.runners.length, 0);
  const cancelled = meeting.races.filter((race) => race.status === "cancelled").length;
  const missingOdds = meeting.races
    .flatMap((race) => race.runners)
    .filter((runner) => !runner.scratched && runner.winOdds == null).length;
  console.log(
    `${meeting.date} ${meeting.venueName}: ${meeting.races.length} races, ${cancelled} cancelled, ${runners} runners, non-scratch missing odds ${missingOdds}`,
  );
}

const templateMeeting = meetings[0];
const templateRaces = templateMeeting.races.filter((race) => race.raceNo === 1 || race.raceNo === 6);
const template = {
  date: templateMeeting.date,
  venueCode: templateMeeting.venueCode,
  venueName: templateMeeting.venueName,
  races: templateRaces,
};
fs.mkdirSync(path.join(process.cwd(), "public", "templates"), { recursive: true });
fs.writeFileSync(
  path.join(process.cwd(), "public", "templates", "meeting.json"),
  `${JSON.stringify(template, null, 2)}\n`,
);

const header = [
  "date",
  "venue",
  "race_no",
  "race_name",
  "class_line",
  "distance_m",
  "going",
  "track",
  "horse_no",
  "horse_name",
  "jockey",
  "trainer",
  "final_win_odds",
  "position",
];
const race = templateMeeting.races.find((item) => item.raceNo === 1);
if (!race) throw new Error("missing race 1");
const lines = [header.join(",")];
for (const runner of race.runners) {
  const cells = [
    templateMeeting.date,
    templateMeeting.venueName,
    String(race.raceNo),
    race.name || "",
    race.classLine || "",
    race.distanceM ? String(race.distanceM) : "",
    race.going || "",
    race.track || "",
    runner.horseNo,
    runner.horseName,
    runner.jockey || "",
    runner.trainer || "",
    runner.winOddsText || "",
    runner.positionText,
  ].map((value) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value));
  lines.push(cells.join(","));
}
const scratched = templateMeeting.races
  .flatMap((item) => item.runners.map((runner) => ({ race: item, runner })))
  .find((item) => item.runner.scratched);
if (scratched) {
  console.log(
    `scratched example: R${scratched.race.raceNo} ${scratched.runner.horseNo} ${scratched.runner.horseName} ${scratched.runner.positionText} odds=${scratched.runner.winOddsText}`,
  );
}
fs.writeFileSync(path.join(process.cwd(), "public", "templates", "meeting.csv"), `\uFEFF${lines.join("\r\n")}\r\n`);
console.log("wrote templates");
