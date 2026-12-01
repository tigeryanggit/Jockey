export type ExportRow = {
  date: string;
  venue: string;
  race: number | string;
  horseNo: string;
  name: string;
  finalWinOdds: string;
  position: string;
  won: boolean;
};

export const EXPORT_HEADERS = [
  "date",
  "venue",
  "race",
  "horse_no",
  "name",
  "final_win_odds",
  "position",
  "won",
] as const;

function escapeCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function toCsv(rows: ExportRow[]): string {
  const lines = [
    EXPORT_HEADERS.join(","),
    ...rows.map((row) =>
      [
        row.date,
        row.venue,
        String(row.race),
        row.horseNo,
        row.name,
        row.finalWinOdds,
        row.position,
        row.won ? "Y" : "N",
      ]
        .map(escapeCell)
        .join(","),
    ),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function parseCsv(text: string): Record<string, string>[] {
  const source = text.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      record.push(field);
      field = "";
      continue;
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      record.push(field);
      field = "";
      if (record.some((cell) => cell.trim() !== "")) records.push(record);
      record = [];
      continue;
    }
    field += char;
  }
  if (field.length > 0 || record.length > 0) {
    record.push(field);
    if (record.some((cell) => cell.trim() !== "")) records.push(record);
  }
  if (records.length === 0) return [];

  const headers = records[0].map((header) => header.trim());
  return records.slice(1).map((cells) => {
    const row: Record<string, string> = {};
    headers.forEach((header, cellIndex) => {
      if (!header) return;
      row[header] = cells[cellIndex] ?? "";
    });
    return row;
  });
}
