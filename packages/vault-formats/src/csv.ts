/** RFC 4180-compliant CSV parser and serializer with UTF-8 BOM stripping. */

export interface CsvTable {
  headers: string[];
  rows: string[][];
}

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** Parse CSV into raw rows (BOM stripped, blank lines dropped, cells untrimmed). */
export function parseCsvRows(input: string): string[][] {
  const text = stripBom(input);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let afterQuote = false;
  // A row made only of `""` is a real (single, empty) cell, not a blank line to drop.
  let rowQuoted = false;
  const endRow = () => {
    row.push(field);
    if (rowQuoted || !(row.length === 1 && row[0].trim() === "")) rows.push(row);
    row = [];
    field = "";
    rowQuoted = false;
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
          afterQuote = true;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (afterQuote) {
      if (ch === " " || ch === "\t") continue;
      if (ch !== "," && ch !== "\r" && ch !== "\n") {
        throw new Error(`Invalid CSV: unexpected character after a quoted field at ${i + 1}.`);
      }
      afterQuote = false;
    }

    if (ch === '"') {
      // Tolerate padding before an opening quote (`a, "b"`), mirroring the padding allowed after
      // a closing quote.
      if (field.trim().length !== 0) {
        throw new Error(`Invalid CSV: quote inside an unquoted field at character ${i + 1}.`);
      }
      field = "";
      inQuotes = true;
      rowQuoted = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      endRow();
    } else if (ch === "\n") {
      endRow();
    } else {
      field += ch;
    }
  }

  if (inQuotes) throw new Error("Invalid CSV: unterminated quoted field.");

  if (field.length > 0 || row.length > 0 || rowQuoted) endRow();

  return rows;
}

export function parseCsv(input: string): CsvTable {
  const nonEmptyRows = parseCsvRows(input);
  if (nonEmptyRows.length === 0) {
    return { headers: [], rows: [] };
  }

  const [headers, ...dataRows] = nonEmptyRows;
  return {
    headers: headers.map((h) => h.trim()),
    rows: dataRows,
  };
}

export function parseCsvRecords(input: string): {
  headers: string[];
  records: Record<string, string>[];
} {
  const { headers, rows } = parseCsv(input);
  const records: Record<string, string>[] = [];
  for (const row of rows) {
    const rec = Object.create(null) as Record<string, string>;
    for (let i = 0; i < headers.length; i++) {
      rec[headers[i]] = row[i] ?? "";
    }
    records.push(rec);
  }
  return { headers, records };
}

export function escapeCsvCell(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n") || value.includes("\r")) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

export function serializeCsvRecords(
  headers: readonly string[],
  records: readonly Record<string, string>[],
): string {
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const rec of records) {
    const row = headers.map((h) => escapeCsvCell(rec[h] ?? ""));
    // A lone whitespace-only cell would be dropped as a blank line unless quoted.
    lines.push(row.length === 1 && row[0].trim() === "" ? `"${row[0]}"` : row.join(","));
  }
  return lines.join("\n") + "\n";
}

export function hasAllHeaders(headers: readonly string[], required: readonly string[]): boolean {
  const set = new Set(headers.map((h) => h.toLowerCase()));
  return required.every((r) => set.has(r.toLowerCase()));
}

/**
 * Returns the first non-empty value among `candidates` (exact key, then case-insensitive), so an
 * empty primary column falls back to later candidates (e.g. `username` then `email`). Returns ""
 * when every candidate is missing or empty.
 */
export function getRecordField(record: Record<string, string>, ...candidates: string[]): string {
  let lowerMap: Map<string, string> | undefined;
  for (const key of candidates) {
    const value = record[key];
    if (value) return value;
    if (!lowerMap) {
      lowerMap = new Map<string, string>();
      for (const [header, cell] of Object.entries(record)) {
        if (cell) lowerMap.set(header.toLowerCase(), cell);
      }
    }
    const hit = lowerMap.get(key.toLowerCase());
    if (hit) return hit;
  }
  return "";
}
