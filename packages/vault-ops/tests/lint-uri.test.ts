import { describe, expect, test } from "bun:test";

import {
  isInsecureHttpUri,
  isUriMalformed,
  tryFixMalformedUri,
  tryUpgradeHttpUri,
  uriDuplicateKey,
} from "../src/lint-uri";

describe("lint URI handling", () => {
  test("keeps local HTTP addresses unchanged while upgrading public hosts", () => {
    for (const uri of ["http://localhost:8080", "http://192.168.1.1", "http://[::1]"]) {
      expect(isInsecureHttpUri(uri)).toBe(false);
      expect(tryUpgradeHttpUri(uri)).toBeNull();
    }
    expect(tryUpgradeHttpUri("http://example.com:80/login")).toBe("https://example.com/login");
    expect(tryUpgradeHttpUri("http://example.com:8080/login")).toBe(
      "https://example.com:8080/login",
    );
  });

  test("repairs supported schemeless hosts without inventing mobile app IDs", () => {
    expect(isUriMalformed("example.com:8080")).toBe(true);
    expect(tryFixMalformedUri(" example.com:8080 ")).toBe("https://example.com:8080");
    expect(tryFixMalformedUri("androidapp://")).toBeNull();
    expect(isUriMalformed("androidapp://com.example.app")).toBe(false);
  });

  test("distinguishes URI match settings while normalizing whitespace", () => {
    expect(uriDuplicateKey(" https://example.com ")).toBe(uriDuplicateKey("https://example.com"));
    expect(uriDuplicateKey({ uri: "https://example.com", match: 1 })).not.toBe(
      uriDuplicateKey({ uri: "https://example.com", match: 2 }),
    );
  });
});
