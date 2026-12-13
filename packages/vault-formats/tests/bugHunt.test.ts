import { describe, expect, test } from "bun:test";

import type { VaultData } from "@vaultlint/vault-schema";

import { exportVault, parseVault } from "../src/index";

const uriOf = (u: unknown) => (typeof u === "string" ? u : (u as { uri: string }).uri);

describe("bitwarden CSV URIs with commas", () => {
  test("a comma inside a URL survives as one URI without a warning", () => {
    const vault: VaultData = {
      items: [
        {
          type: 1,
          name: "a",
          login: { uris: [{ uri: "https://ex.com/a?b=1,2" }, { uri: "https://two.com" }] },
        },
      ],
    };
    const out = exportVault(vault, "bitwarden-csv");
    expect(out.warnings.some((w) => w.includes("separates URI"))).toBe(false);
    const back = parseVault(out.content as string, { format: "bitwarden-csv" }).vault;
    expect(back.items[0].login?.uris?.map(uriOf)).toEqual([
      "https://ex.com/a?b=1%2C2",
      "https://two.com",
    ]);
  });
});

describe("imported names keep their exported whitespace", () => {
  const vault: VaultData = {
    items: [{ type: 1, name: " Padded name ", login: { username: "u", password: "p" } }],
  };

  test.each(["enpass-json", "roboform-csv"] as const)("%s", (format) => {
    const out = exportVault(structuredClone(vault), format);
    const back = parseVault(
      typeof out.content === "string" ? out.content : (out.content as Uint8Array),
      { format },
    ).vault;
    expect(back.items[0].name).toBe(" Padded name ");
  });
});

describe("1PUX custom fields", () => {
  test("field names do not grow a section prefix on every round trip", async () => {
    const { parseVaultAsync } = await import("../src/index");
    let vault: VaultData = {
      items: [
        {
          id: "1",
          type: 1,
          name: "a",
          login: {},
          fields: [{ name: "PIN", value: "1234", type: 0 }],
        },
      ],
    };
    for (let round = 0; round < 3; round++) {
      const out = exportVault(vault, "1password-1pux");
      vault = (await parseVaultAsync(out.content as Uint8Array, { format: "1password-1pux" }))
        .vault;
    }
    expect(vault.items[0].fields?.map((field) => field.name)).toEqual(["PIN"]);
  });
});

describe("UTF-16 exports", () => {
  const csv =
    "url,username,password,totp,extra,name,grouping,fav\nhttps://ex.com,ü-user,pw1,,,Ex,,0\n";
  const utf16le = (text: string) => {
    const bytes = new Uint8Array(2 + text.length * 2);
    bytes.set([0xff, 0xfe]);
    for (let i = 0; i < text.length; i++) {
      bytes[2 + i * 2] = text.charCodeAt(i) & 0xff;
      bytes[3 + i * 2] = text.charCodeAt(i) >> 8;
    }
    return bytes;
  };

  test("parse a UTF-16 LE file with BOM from bytes (as the Web UI uploads it)", async () => {
    const { parseVaultAsync } = await import("../src/index");
    const parsed = await parseVaultAsync(utf16le(csv), { fileName: "export.csv" });
    expect(parsed.format).toBe("lastpass-csv");
    expect(parsed.vault.items[0].login?.username).toBe("ü-user");
  });

  test("decode a UTF-16 BE file with BOM", async () => {
    const { decodeVaultText } = await import("../src/index");
    const le = utf16le("{}");
    const be = new Uint8Array(le.length);
    for (let i = 0; i < le.length; i += 2) [be[i], be[i + 1]] = [le[i + 1], le[i]];
    expect(decodeVaultText(be)).toBe("{}");
  });
});
