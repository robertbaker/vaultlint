import { describe, expect, test } from "bun:test";

import type { VaultData } from "@vaultlint/vault-schema";

import {
  createZipArchive,
  exportVault,
  inspectVaultRoundTrip,
  parseCsvRecords,
  parseVault,
  parseVaultAsync,
} from "../src/index";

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

describe("Proton Pass JSON edits", () => {
  const raw = {
    vaults: {
      personal: {
        name: "Personal",
        folders: [
          { folderId: "source", name: "Source" },
          { folderId: "target", name: "Target" },
        ],
        items: [
          {
            itemId: "entry",
            folderId: "source",
            data: {
              type: "login",
              metadata: { name: "Example" },
              content: { itemEmail: "fixture@example.test", email: "fallback@example.test" },
            },
          },
        ],
      },
    },
  };

  test("exports a folder move and keeps a cleared username empty", () => {
    const { vault } = parseVault(raw);
    const target = vault.folders?.find((folder) => folder.name === "Target");
    const item = vault.items[0];
    expect(item.login?.username).toBe("fixture@example.test");
    expect(target).toBeDefined();
    item.login!.username = "";
    item.folderId = target!.id;

    const out = exportVault(vault, "protonpass-json");
    const record = JSON.parse(out.content as string).vaults.personal.items[0];
    expect(record.folderId).toBe("target");
    const restored = parseVault(out.content).vault;
    expect(restored.items[0].login?.username).toBe("");
    expect(restored.folders?.find((folder) => folder.id === restored.items[0].folderId)?.name).toBe(
      "Target",
    );
  });

  test("exports a new folder and a subsequent move to no folder", () => {
    const { vault } = parseVault(raw);
    vault.folders!.push({ id: "source", name: "New folder" });
    vault.items[0].folderId = "source";

    const out = exportVault(vault, "protonpass-json");
    const restored = parseVault(out.content).vault;
    expect(restored.folders?.find((folder) => folder.id === restored.items[0].folderId)?.name).toBe(
      "New folder",
    );
    expect(restored.items[0].login?.username).toBe("fixture@example.test");
    restored.items[0].folderId = null;
    expect(
      parseVault(exportVault(restored, "protonpass-json").content).vault.items[0].folderId,
    ).toBeNull();
  });
});

describe("Firefox CSV metadata", () => {
  test("round-trips authentication targets and original timestamps", () => {
    const csv = [
      "url,username,password,httpRealm,formActionOrigin,guid,timeCreated,timeLastUsed,timePasswordChanged",
      "https://example.test,fixture,example,Restricted Area,,first,1760000000000,1761111111111,1762222222222",
      "https://login.example.test,fixture,example,,https://sso.example.test,second,1763333333333,1764444444444,1765555555555",
    ].join("\n");
    const out = exportVault(parseVault(csv).vault, "firefox-csv");
    expect(parseCsvRecords(out.content as string).records).toEqual(parseCsvRecords(csv).records);
  });
});

describe("KeePass XML fidelity", () => {
  test("round-trips repeated custom fields as distinct XML keys with their own protection", () => {
    const fields = [
      { name: "Code", value: "first", type: 1 },
      { name: "Code", value: "second", type: 0 },
      { name: "vaultlint:field.2:Code", value: "existing", type: 0 },
    ];
    const out = exportVault({ items: [{ name: "Example", fields }] }, "keepass-xml");
    const keys = [...(out.content as string).matchAll(/<Key>(.*?)<\/Key>/g)].map(
      (match) => match[1],
    );
    expect(new Set(keys).size).toBe(keys.length);
    expect(parseVault(out.content).vault.items[0].fields).toEqual(fields);
  });

  test("compares regrouped entries by identity and folders by name", async () => {
    const vault: VaultData = {
      folders: [{ id: "original-folder-id", name: "Examples" }],
      items: [
        { name: "Grouped entry", notes: "First note", type: 1, folderId: "original-folder-id" },
        { name: "Root entry", notes: "Second note", type: 1 },
        { name: "Grouped entry", notes: "Root note with same title", type: 1 },
      ],
    };
    const out = exportVault(vault, "keepass-xml");
    expect(parseVault(out.content).vault.items.map((item) => item.name)).toEqual([
      "Root entry",
      "Grouped entry",
      "Grouped entry",
    ]);
    const report = await inspectVaultRoundTrip(vault, "keepass-xml");
    expect(report.fieldChanges).toEqual([]);
    expect(report.unchangedItemCount).toBe(3);
  });
});

describe("1PUX archive attributes", () => {
  test.each([
    [JSON.stringify({ version: 42 }), "Unrecognized 1PUX format version 42"],
    [JSON.stringify({ version: "invalid" }), "Unrecognized 1PUX format version;"],
    ["invalid JSON", "Could not read 1PUX export.attributes."],
  ])(
    "checks attributes on the synchronous and asynchronous import paths",
    async (attributes, warning) => {
      const zip = createZipArchive({
        "export.data": JSON.stringify({ accounts: [{ vaults: [] }] }),
        "export.attributes": attributes,
      });
      const syncWarnings = parseVault(zip).warnings;
      expect(syncWarnings.join(" ")).toContain(warning);
      expect((await parseVaultAsync(zip)).warnings).toEqual(syncWarnings);
    },
  );
});
