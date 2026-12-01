import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { compareRunners } from "./format";
import { dataDir, sampleDir } from "./paths";
import type {
  DataSource,
  MeetingDraft,
  MeetingSummary,
  MeetingView,
  RaceView,
  RunnerView,
  SearchHit,
  VenueCode,
} from "./types";

type SqlDatabase = Database.Database;

const globalForDb = globalThis as unknown as {
  hkjcDb?: SqlDatabase;
  hkjcDbPath?: string;
};

let seeding = false;

function databasePath(): string {
  return process.env.HKJC_DB_PATH || path.join(dataDir(), "hkjc.sqlite");
}

export function closeDb(): void {
  if (globalForDb.hkjcDb) {
    globalForDb.hkjcDb.close();
    globalForDb.hkjcDb = undefined;
    globalForDb.hkjcDbPath = undefined;
  }
}

function migrate(db: SqlDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS meetings (
      id INTEGER PRIMARY KEY,
      race_date TEXT NOT NULL,
      venue_code TEXT NOT NULL,
      venue_name TEXT NOT NULL,
      source TEXT NOT NULL,
      source_url TEXT,
      fetched_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (race_date, venue_code)
    );
    CREATE TABLE IF NOT EXISTS races (
      id INTEGER PRIMARY KEY,
      meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
      race_no INTEGER NOT NULL,
      race_index TEXT,
      name_zh TEXT,
      class_line TEXT,
      distance_m INTEGER,
      going TEXT,
      track TEXT,
      prize TEXT,
      race_time TEXT,
      status TEXT NOT NULL,
      note TEXT,
      UNIQUE (meeting_id, race_no)
    );
    CREATE TABLE IF NOT EXISTS runners (
      id INTEGER PRIMARY KEY,
      race_id INTEGER NOT NULL REFERENCES races(id) ON DELETE CASCADE,
      horse_no TEXT NOT NULL,
      horse_code TEXT,
      horse_id TEXT,
      horse_name TEXT NOT NULL,
      jockey TEXT,
      jockey_code TEXT,
      trainer TEXT,
      trainer_code TEXT,
      actual_weight TEXT,
      horse_weight TEXT,
      draw TEXT,
      margin TEXT,
      running_position TEXT,
      finish_time TEXT,
      win_odds_text TEXT,
      win_odds REAL,
      position_text TEXT,
      position_num INTEGER,
      won INTEGER NOT NULL DEFAULT 0,
      scratched INTEGER NOT NULL DEFAULT 0,
      trump INTEGER,
      UNIQUE (race_id, horse_no)
    );
    CREATE INDEX IF NOT EXISTS idx_meetings_date ON meetings(race_date);
    CREATE INDEX IF NOT EXISTS idx_runners_name ON runners(horse_name);
    CREATE INDEX IF NOT EXISTS idx_races_meeting ON races(meeting_id);
  `);
  db.transaction(() => {
    const columns = db.prepare("PRAGMA table_info(races)").all() as { name: string }[];
    if (!columns.some((column) => column.name === "dividends_json")) {
      db.exec("ALTER TABLE races ADD COLUMN dividends_json TEXT");
    }
  }).immediate();
  const columns = db.prepare("PRAGMA table_info(runners)").all() as { name: string }[];
  if (!columns.some((column) => column.name === "trump")) {
    db.exec("ALTER TABLE runners ADD COLUMN trump INTEGER");
  }
}

function sampleDirectory(): string {
  return sampleDir();
}

export function loadBundledSamples(): { date: string; venueCode: VenueCode; venueName: string }[] {
  const directory = sampleDirectory();
  if (!fs.existsSync(directory)) return [];
  const files = fs.readdirSync(directory).filter((file) => file.endsWith(".json")).sort();
  const loaded: { date: string; venueCode: VenueCode; venueName: string }[] = [];
  for (const file of files) {
    const draft = JSON.parse(fs.readFileSync(path.join(directory, file), "utf8")) as MeetingDraft;
    draft.source = "sample";
    saveMeeting(draft, { replace: true });
    loaded.push({
      date: draft.date,
      venueCode: draft.venueCode,
      venueName: draft.venueName,
    });
  }
  return loaded;
}

function seedIfNeeded(db: SqlDatabase): void {
  const existing = db.prepare("SELECT value FROM meta WHERE key = 'seeded'").get() as
    | { value: string }
    | undefined;
  if (existing?.value === "1") return;
  const count = db.prepare("SELECT COUNT(*) AS n FROM meetings").get() as { n: number };
  if (count.n === 0) loadBundledSamples();
  db.prepare(
    "INSERT INTO meta (key, value) VALUES ('seeded', '1') ON CONFLICT(key) DO UPDATE SET value = '1'",
  ).run();
}

export function getDb(): SqlDatabase {
  const file = databasePath();
  if (globalForDb.hkjcDb && globalForDb.hkjcDbPath === file) return globalForDb.hkjcDb;
  if (globalForDb.hkjcDb) closeDb();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  migrate(db);
  globalForDb.hkjcDb = db;
  globalForDb.hkjcDbPath = file;
  if (process.env.HKJC_SKIP_SEED !== "1" && !seeding) {
    seeding = true;
    try {
      seedIfNeeded(db);
    } catch (error) {
      closeDb();
      throw error;
    } finally {
      seeding = false;
    }
  }
  return db;
}

export function saveMeeting(draft: MeetingDraft, options: { replace?: boolean } = {}): number {
  const replace = options.replace !== false;
  const db = getDb();
  const now = new Date().toISOString();
  const insertMeeting = db.prepare(`
    INSERT INTO meetings (race_date, venue_code, venue_name, source, source_url, fetched_at, updated_at)
    VALUES (@race_date, @venue_code, @venue_name, @source, @source_url, @fetched_at, @updated_at)
  `);
  const updateMeeting = db.prepare(`
    UPDATE meetings
    SET venue_name = @venue_name, source = @source, source_url = @source_url,
        fetched_at = @fetched_at, updated_at = @updated_at
    WHERE id = @id
  `);
  const deleteAllRaces = db.prepare("DELETE FROM races WHERE meeting_id = ?");
  const deleteRace = db.prepare("DELETE FROM races WHERE meeting_id = ? AND race_no = ?");
  const insertRace = db.prepare(`
    INSERT INTO races (
      meeting_id, race_no, race_index, name_zh, class_line, distance_m, going, track,
      prize, race_time, status, note, dividends_json
    ) VALUES (
      @meeting_id, @race_no, @race_index, @name_zh, @class_line, @distance_m, @going, @track,
      @prize, @race_time, @status, @note, @dividends_json
    )
  `);
  const insertRunner = db.prepare(`
    INSERT INTO runners (
      race_id, horse_no, horse_code, horse_id, horse_name, jockey, jockey_code, trainer,
      trainer_code, actual_weight, horse_weight, draw, margin, running_position, finish_time,
      win_odds_text, win_odds, position_text, position_num, won, scratched, trump
    ) VALUES (
      @race_id, @horse_no, @horse_code, @horse_id, @horse_name, @jockey, @jockey_code, @trainer,
      @trainer_code, @actual_weight, @horse_weight, @draw, @margin, @running_position, @finish_time,
      @win_odds_text, @win_odds, @position_text, @position_num, @won, @scratched, @trump
    )
  `);

  const run = db.transaction(() => {
    const existing = db
      .prepare("SELECT id FROM meetings WHERE race_date = ? AND venue_code = ?")
      .get(draft.date, draft.venueCode) as { id: number } | undefined;
    let meetingId: number;
    const fields = {
      race_date: draft.date,
      venue_code: draft.venueCode,
      venue_name: draft.venueName,
      source: draft.source,
      source_url: draft.sourceUrl,
      fetched_at: now,
      updated_at: now,
    };
    if (existing) {
      meetingId = existing.id;
      updateMeeting.run({ ...fields, id: meetingId });
      if (replace) deleteAllRaces.run(meetingId);
    } else {
      const info = insertMeeting.run(fields);
      meetingId = Number(info.lastInsertRowid);
    }

    for (const race of draft.races) {
      if (!replace) deleteRace.run(meetingId, race.raceNo);
      const raceInfo = insertRace.run({
        meeting_id: meetingId,
        race_no: race.raceNo,
        race_index: race.raceIndex,
        name_zh: race.name,
        class_line: race.classLine,
        distance_m: race.distanceM,
        going: race.going,
        track: race.track,
        prize: race.prize,
        race_time: race.raceTime,
        status: race.status,
        note: race.note,
        dividends_json: race.dividends?.length ? JSON.stringify(race.dividends) : null,
      });
      const raceId = Number(raceInfo.lastInsertRowid);
      for (const runner of race.runners) {
        insertRunner.run({
          race_id: raceId,
          horse_no: runner.horseNo,
          horse_code: runner.horseCode,
          horse_id: runner.horseId,
          horse_name: runner.horseName,
          jockey: runner.jockey,
          jockey_code: runner.jockeyCode,
          trainer: runner.trainer,
          trainer_code: runner.trainerCode,
          actual_weight: runner.actualWeight,
          horse_weight: runner.horseWeight,
          draw: runner.draw,
          margin: runner.margin,
          running_position: runner.runningPosition,
          finish_time: runner.finishTime,
          win_odds_text: runner.winOddsText,
          win_odds: runner.winOdds,
          position_text: runner.positionText,
          position_num: runner.positionNum,
          won: runner.won ? 1 : 0,
          scratched: runner.scratched ? 1 : 0,
          trump: runner.trump == null ? null : runner.trump ? 1 : 0,
        });
      }
    }
    return meetingId;
  });
  return run();
}

type RunnerRow = {
  id: number;
  horse_no: string;
  horse_code: string | null;
  horse_id: string | null;
  horse_name: string;
  jockey: string | null;
  jockey_code: string | null;
  trainer: string | null;
  trainer_code: string | null;
  actual_weight: string | null;
  horse_weight: string | null;
  draw: string | null;
  margin: string | null;
  running_position: string | null;
  finish_time: string | null;
  win_odds_text: string | null;
  win_odds: number | null;
  position_text: string | null;
  position_num: number | null;
  won: number;
  scratched: number;
  trump: number | null;
};

function mapRunner(row: RunnerRow): RunnerView {
  return {
    id: row.id,
    horseNo: row.horse_no,
    horseName: row.horse_name,
    horseCode: row.horse_code,
    horseId: row.horse_id,
    jockey: row.jockey,
    jockeyCode: row.jockey_code,
    trainer: row.trainer,
    trainerCode: row.trainer_code,
    actualWeight: row.actual_weight,
    horseWeight: row.horse_weight,
    draw: row.draw,
    margin: row.margin,
    runningPosition: row.running_position,
    finishTime: row.finish_time,
    winOddsText: row.win_odds_text,
    winOdds: row.win_odds,
    positionText: row.position_text || "",
    positionNum: row.position_num,
    won: row.won === 1,
    scratched: row.scratched === 1,
    trump: row.trump == null ? null : row.trump === 1,
  };
}

export function getMeeting(date: string, venue: VenueCode): MeetingView | null {
  const db = getDb();
  const meeting = db
    .prepare(
      `SELECT id, race_date, venue_code, venue_name, source, source_url, fetched_at
       FROM meetings WHERE race_date = ? AND venue_code = ?`,
    )
    .get(date, venue) as
    | {
        id: number;
        race_date: string;
        venue_code: VenueCode;
        venue_name: string;
        source: DataSource;
        source_url: string | null;
        fetched_at: string;
      }
    | undefined;
  if (!meeting) return null;

  const races = db
    .prepare(
      `SELECT id, race_no, race_index, name_zh, class_line, distance_m, going, track,
              prize, race_time, status, note, dividends_json
       FROM races WHERE meeting_id = ? ORDER BY race_no`,
    )
    .all(meeting.id) as {
    id: number;
    race_no: number;
    race_index: string | null;
    name_zh: string | null;
    class_line: string | null;
    distance_m: number | null;
    going: string | null;
    track: string | null;
    prize: string | null;
    race_time: string | null;
    status: "resulted" | "cancelled" | "upcoming";
    note: string | null;
    dividends_json: string | null;
  }[];

  const runnerStmt = db.prepare(
    `SELECT id, horse_no, horse_code, horse_id, horse_name, jockey, jockey_code, trainer,
            trainer_code, actual_weight, horse_weight, draw, margin, running_position,
            finish_time, win_odds_text, win_odds, position_text, position_num, won, scratched, trump
     FROM runners WHERE race_id = ?`,
  );

  const raceViews: RaceView[] = races.map((race) => {
    const runners = (runnerStmt.all(race.id) as RunnerRow[]).map(mapRunner).sort(compareRunners);
    return {
      id: race.id,
      raceNo: race.race_no,
      raceIndex: race.race_index,
      name: race.name_zh,
      classLine: race.class_line,
      distanceM: race.distance_m,
      going: race.going,
      track: race.track,
      prize: race.prize,
      raceTime: race.race_time,
      status: race.status,
      note: race.note,
      dividends: race.dividends_json ? JSON.parse(race.dividends_json) : [],
      runners,
    };
  });

  return {
    id: meeting.id,
    date: meeting.race_date,
    venueCode: meeting.venue_code,
    venueName: meeting.venue_name,
    source: meeting.source,
    sourceUrl: meeting.source_url,
    fetchedAt: meeting.fetched_at,
    races: raceViews,
  };
}

export function listMeetings(): MeetingSummary[] {
  const db = getDb();
  const meetings = db
    .prepare(
      `SELECT m.id, m.race_date, m.venue_code, m.venue_name, m.source, m.fetched_at,
              (SELECT COUNT(*) FROM races r WHERE r.meeting_id = m.id) AS race_count,
              (SELECT COUNT(*) FROM races r WHERE r.meeting_id = m.id AND r.status = 'cancelled') AS cancelled_count,
              (SELECT COUNT(*) FROM runners ru JOIN races r ON r.id = ru.race_id WHERE r.meeting_id = m.id) AS runner_count
       FROM meetings m
       ORDER BY m.race_date DESC, m.venue_code`,
    )
    .all() as {
    id: number;
    race_date: string;
    venue_code: VenueCode;
    venue_name: string;
    source: DataSource;
    fetched_at: string;
    race_count: number;
    cancelled_count: number;
    runner_count: number;
  }[];

  const winnersStmt = db.prepare(
    `SELECT r.race_no, r.status, ru.horse_no, ru.horse_name, ru.jockey, ru.win_odds_text
     FROM races r
     LEFT JOIN runners ru ON ru.race_id = r.id AND ru.won = 1
     WHERE r.meeting_id = ?
     ORDER BY r.race_no, CAST(ru.horse_no AS INTEGER)`,
  );

  return meetings.map((meeting) => ({
    id: meeting.id,
    date: meeting.race_date,
    venueCode: meeting.venue_code,
    venueName: meeting.venue_name,
    source: meeting.source,
    fetchedAt: meeting.fetched_at,
    raceCount: meeting.race_count,
    cancelledCount: meeting.cancelled_count,
    runnerCount: meeting.runner_count,
    ...(() => {
      const rows = winnersStmt.all(meeting.id) as {
        race_no: number;
        status: string;
        horse_no: string | null;
        horse_name: string | null;
        jockey: string | null;
        win_odds_text: string | null;
      }[];
      const byRace = new Map<number, typeof rows>();
      for (const row of rows) {
        const list = byRace.get(row.race_no) || [];
        list.push(row);
        byRace.set(row.race_no, list);
      }
      const cards = [...byRace.entries()].map(([raceNo, list]) => {
        const status = list[0]?.status;
        if (status === "upcoming") return { raceNo, text: "尚未開跑" };
        if (status === "cancelled") return { raceNo, text: "取消" };
        const names = list
          .filter((row) => row.horse_name)
          .map((row) => (row.jockey ? `${row.horse_name}(${row.jockey})` : row.horse_name));
        return { raceNo, text: names.join("、") || "未有勝出" };
      });
      const winners = rows
        .filter((row) => row.horse_name && row.horse_no)
        .map((row) => ({
          raceNo: row.race_no,
          horseNo: row.horse_no as string,
          horseName: row.horse_name as string,
          jockey: row.jockey,
          winOddsText: row.win_odds_text,
        }));
      return { cards, winners };
    })(),
  }));
}

export type SearchQuery = {
  from?: string;
  to?: string;
  venue?: string;
  horse?: string;
  race?: string;
  limit?: number;
};

function likePattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

export function searchRunners(query: SearchQuery): { hits: SearchHit[]; truncated: boolean } {
  const db = getDb();
  const limit = Math.min(Math.max(query.limit ?? 400, 1), 50000);
  const horse = query.horse?.trim() || "";
  const race = query.race?.trim() || "";
  const rows = db
    .prepare(
      `SELECT m.race_date, m.venue_code, m.venue_name,
              r.race_no, r.name_zh, r.class_line, r.distance_m, r.going,
              ru.horse_no, ru.horse_name, ru.horse_code, ru.jockey, ru.trainer,
              ru.win_odds_text, ru.position_text, ru.won, ru.scratched, ru.position_num
       FROM runners ru
       JOIN races r ON r.id = ru.race_id
       JOIN meetings m ON m.id = r.meeting_id
       WHERE m.race_date >= @from_date AND m.race_date <= @to_date
         AND (@venue = '' OR m.venue_code = @venue)
         AND (
           @horse = ''
           OR ru.horse_name LIKE @horse_like ESCAPE '\\'
           OR IFNULL(ru.horse_code, '') LIKE @horse_like ESCAPE '\\'
         )
         AND (
           @race = ''
           OR CAST(r.race_no AS TEXT) = @race
           OR IFNULL(r.name_zh, '') LIKE @race_like ESCAPE '\\'
           OR IFNULL(r.class_line, '') LIKE @race_like ESCAPE '\\'
         )
       ORDER BY m.race_date DESC, m.venue_code, r.race_no,
         CASE WHEN ru.scratched = 1 THEN 2 WHEN ru.position_num IS NULL THEN 1 ELSE 0 END,
         ru.position_num,
         CAST(ru.horse_no AS INTEGER)
       LIMIT @limit`,
    )
    .all({
      from_date: query.from || "1900-01-01",
      to_date: query.to || "2999-12-31",
      venue: query.venue || "",
      horse,
      horse_like: horse ? likePattern(horse) : "",
      race,
      race_like: race ? likePattern(race) : "",
      limit: limit + 1,
    }) as {
    race_date: string;
    venue_code: VenueCode;
    venue_name: string;
    race_no: number;
    name_zh: string | null;
    class_line: string | null;
    distance_m: number | null;
    going: string | null;
    horse_no: string;
    horse_name: string;
    horse_code: string | null;
    jockey: string | null;
    trainer: string | null;
    win_odds_text: string | null;
    position_text: string | null;
    position_num: number | null;
    won: number;
    scratched: number;
  }[];

  const truncated = rows.length > limit;
  return {
    truncated,
    hits: rows.slice(0, limit).map((row) => ({
      date: row.race_date,
      venueCode: row.venue_code,
      venueName: row.venue_name,
      raceNo: row.race_no,
      raceName: row.name_zh,
      classLine: row.class_line,
      distanceM: row.distance_m,
      going: row.going,
      horseNo: row.horse_no,
      horseName: row.horse_name,
      horseCode: row.horse_code,
      jockey: row.jockey,
      trainer: row.trainer,
      winOddsText: row.win_odds_text,
      positionText: row.position_text,
      positionNum: row.position_num,
      won: row.won === 1,
      scratched: row.scratched === 1,
    })),
  };
}

export function replaceDay(date: string, drafts: MeetingDraft[], venues: VenueCode[] | null): void {
  const db = getDb();
  const deleteOne = db.prepare("DELETE FROM meetings WHERE race_date = ? AND venue_code = ?");
  const deleteAll = db.prepare("DELETE FROM meetings WHERE race_date = ?");
  const tx = db.transaction(() => {
    if (venues == null) deleteAll.run(date);
    else for (const venue of venues) deleteOne.run(date, venue);
    for (const draft of drafts) saveMeeting(draft, { replace: true });
  });
  tx();
}

export function deleteMeeting(date: string, venue: VenueCode): boolean {
  const db = getDb();
  const info = db.prepare("DELETE FROM meetings WHERE race_date = ? AND venue_code = ?").run(date, venue);
  return info.changes > 0;
}
