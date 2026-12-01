export type SortKey = "position" | "horseNo" | "odds" | "draw";
export type SortDir = "asc" | "desc";

export type SortableRunner = {
  horseNo: string;
  positionNum: number | null;
  winOdds: number | null;
  draw: string | null;
};

function asNumber(value: string | null | undefined): number | null {
  if (value == null || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function compareNumbers(left: number | null, right: number | null, direction: SortDir): number {
  if (left == null && right == null) return 0;
  if (left == null) return 1;
  if (right == null) return -1;
  return direction === "asc" ? left - right : right - left;
}

function valueFor(runner: SortableRunner, key: SortKey): number | null {
  if (key === "position") return runner.positionNum;
  if (key === "odds") return runner.winOdds;
  if (key === "draw") return asNumber(runner.draw);
  return asNumber(runner.horseNo);
}

export function sortRunners<T extends SortableRunner>(runners: T[], key: SortKey, direction: SortDir): T[] {
  return [...runners].sort((left, right) => {
    const compared = compareNumbers(valueFor(left, key), valueFor(right, key), direction);
    if (compared !== 0) return compared;
    return compareNumbers(asNumber(left.horseNo), asNumber(right.horseNo), "asc");
  });
}
