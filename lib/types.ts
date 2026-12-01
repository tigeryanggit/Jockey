export type VenueCode = "ST" | "HV";

export type DataSource = "official" | "sample" | "file";

export type RaceStatus = "resulted" | "cancelled" | "upcoming";

export type RunnerDraft = {
  horseNo: string;
  horseName: string;
  horseCode: string | null;
  horseId: string | null;
  jockey: string | null;
  jockeyCode: string | null;
  trainer: string | null;
  trainerCode: string | null;
  actualWeight: string | null;
  horseWeight: string | null;
  draw: string | null;
  margin: string | null;
  runningPosition: string | null;
  finishTime: string | null;
  winOddsText: string | null;
  winOdds: number | null;
  positionText: string;
  positionNum: number | null;
  won: boolean;
  scratched: boolean;
  trump: boolean | null;
};

export type RaceDividend = { pool: string; combination: string; payout: string };

export type RaceDraft = {
  raceNo: number;
  raceIndex: string | null;
  name: string | null;
  classLine: string | null;
  distanceM: number | null;
  going: string | null;
  track: string | null;
  prize: string | null;
  raceTime: string | null;
  status: RaceStatus;
  note: string | null;
  dividends?: RaceDividend[];
  runners: RunnerDraft[];
};

export type MeetingDraft = {
  date: string;
  venueCode: VenueCode;
  venueName: string;
  source: DataSource;
  sourceUrl: string | null;
  races: RaceDraft[];
};

export type ParsedRacePage = {
  date: string | null;
  venueCode: VenueCode | null;
  venueName: string | null;
  raceNo: number | null;
  raceIndex: string | null;
  name: string | null;
  classLine: string | null;
  distanceM: number | null;
  going: string | null;
  track: string | null;
  prize: string | null;
  raceTime: string | null;
  status: RaceStatus | "missing";
  note: string | null;
  dividends?: RaceDividend[];
  runners: RunnerDraft[];
  discoveredRaceNos: number[];
};

export type RunnerView = RunnerDraft & { id: number };

export type RaceView = Omit<RaceDraft, "runners"> & {
  id: number;
  runners: RunnerView[];
};

export type MeetingView = {
  id: number;
  date: string;
  venueCode: VenueCode;
  venueName: string;
  source: DataSource;
  sourceUrl: string | null;
  fetchedAt: string;
  races: RaceView[];
};

export type MeetingSummary = {
  id: number;
  date: string;
  venueCode: VenueCode;
  venueName: string;
  source: DataSource;
  fetchedAt: string;
  raceCount: number;
  cancelledCount: number;
  runnerCount: number;
  cards: { raceNo: number; text: string }[];
  winners: {
    raceNo: number;
    horseNo: string;
    horseName: string;
    jockey: string | null;
    winOddsText: string | null;
  }[];
};

export type SearchHit = {
  date: string;
  venueCode: VenueCode;
  venueName: string;
  raceNo: number;
  raceName: string | null;
  classLine: string | null;
  distanceM: number | null;
  going: string | null;
  horseNo: string;
  horseName: string;
  horseCode: string | null;
  jockey: string | null;
  trainer: string | null;
  winOddsText: string | null;
  positionText: string | null;
  positionNum: number | null;
  won: boolean;
  scratched: boolean;
};
