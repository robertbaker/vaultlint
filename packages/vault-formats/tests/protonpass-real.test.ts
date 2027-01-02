import { expect, test } from "bun:test";

import { parseCsvRecords } from "../src/csv";
import { exportVault, parseVault } from "../src/index";

// Shape from bitwarden/clients libs/importer/src/importers/protonpass/types/protonpass-json-type.ts
// and protonpass-json-importer.ts: username = itemUsername, falling back to itemEmail; alias items
// carry the address in the item-level `aliasEmail`.
function protonExport(items: unknown[]): string {
  return JSON.stringify({
    version: "1.21.0",
    userId: "u",
    encrypted: false,
    vaults: {
      shareA: { name: "Personal", description: "", display: { color: 0, icon: 0 }, items },
    },
  });
}

test("Proton Pass login with only itemEmail keeps the email as username", () => {
  const item = parseVault(
    protonExport([
      {
        itemId: "i1",
        shareId: "shareA",
        data: {
          metadata: { name: "Site", note: "", itemUuid: "x" },
          extraFields: [],
          type: "login",
          content: {
            itemEmail: "me@example.com",
            itemUsername: "",
            password: "pw",
            urls: ["https://example.com"],
            totpUri: "",
            passkeys: [],
          },
        },
        state: 1,
        aliasEmail: null,
        contentFormatVersion: 6,
        createTime: 1700000000,
        modifyTime: 1700000001,
        pinned: false,
      },
    ]),
  ).vault.items[0];
  expect(item.login?.username).toBe("me@example.com");
});

test("Proton Pass alias item exposes aliasEmail as username", () => {
  const item = parseVault(
    protonExport([
      {
        itemId: "a1",
        shareId: "shareA",
        data: {
          metadata: { name: "Alias", note: "", itemUuid: "x" },
          extraFields: [],
          type: "alias",
          content: {},
        },
        state: 1,
        aliasEmail: "foo.bar@passmail.net",
        contentFormatVersion: 6,
        createTime: 1700000000,
        modifyTime: 1700000001,
        pinned: false,
      },
    ]),
  ).vault.items[0];
  expect(item.login?.username).toBe("foo.bar@passmail.net");
});

test("Proton Pass CSV preserves a cleared username and keeps secondary email on unchanged items", () => {
  const header = "type,name,url,email,username,password,totp,vault";
  const fallbackLogin =
    "login,Example,https://example.test,fallback@example.test,,example,,Personal";
  const explicitLogin =
    "login,Second,https://example.test,other@example.test,user,example,,Personal";
  const { vault } = parseVault([header, fallbackLogin, explicitLogin].join("\n"));
  expect(vault.items[0].login?.username).toBe("fallback@example.test");
  vault.items[0].login!.username = "";

  const exported = exportVault(vault, "protonpass-csv");
  const { records } = parseCsvRecords(exported.content as string);
  expect(records[0].email).toBe("");
  expect(records[1].email).toBe("other@example.test");
  const items = parseVault(exported.content).vault.items;
  expect(items[0].login?.username ?? "").toBe("");
  expect(items[1].login?.username).toBe("user");
});
