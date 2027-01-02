import { describe, expect, test } from "bun:test";

import { getRecordField, parseCsv, parseCsvRecords, serializeCsvRecords } from "../src/csv";

describe("CSV parser validation", () => {
  test("preserves escaped quotes and allows whitespace after quoted fields", () => {
    expect(parseCsv('name,note\nGitHub,"A ""quoted"" note"  \n').rows).toEqual([
      ["GitHub", 'A "quoted" note'],
    ]);
  });

  test("rejects malformed quote syntax instead of shifting or joining records", () => {
    expect(() => parseCsv('name,note\nGitHub,unfinished"quote\nNext,record')).toThrow(
      /quote inside an unquoted field/,
    );
    expect(() => parseCsv('name,note\nGitHub,"unfinished\nNext,record')).toThrow(
      /unterminated quoted field/,
    );
    expect(() => parseCsv('name,note\nGitHub,"closed"junk')).toThrow(
      /unexpected character after a quoted field/,
    );
  });

  test("preserves CSV columns named after prototype properties", () => {
    const { records } = parseCsvRecords("__proto__,constructor\npayload,header\n");
    expect(records[0]["__proto__"]).toBe("payload");
    expect(records[0].constructor).toBe("header");
    expect(Object.getPrototypeOf(records[0])).toBeNull();
  });
});

describe("CSV edge cases", () => {
  test("checks a preferred header case-insensitively before using a fallback", () => {
    const { records } = parseCsvRecords("Username,email\npreferred,fallback\n,fallback");
    expect(getRecordField(records[0], "username", "email")).toBe("preferred");
    expect(getRecordField(records[1], "username", "email")).toBe("fallback");
  });

  test("allows padding before an opening quote", () => {
    expect(parseCsv('a,b\n1, "x, y"\n').rows).toEqual([["1", "x, y"]]);
    expect(() => parseCsv('a,b\n1, z"x"\n')).toThrow(/quote inside an unquoted field/);
  });

  test("round-trips a single-column row whose value is empty", () => {
    const records = [{ a: "x" }, { a: "" }, { a: "  " }, { a: "\t" }, { a: "y" }];
    const csv = serializeCsvRecords(["a"], records);
    expect(parseCsvRecords(csv).records).toEqual(records);
  });

  test("still drops genuinely blank lines", () => {
    expect(parseCsv("a,b\n\n1,2\n   \n").rows).toEqual([["1", "2"]]);
  });
});
