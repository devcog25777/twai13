import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(d: string): string[] {
  return readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
}

describe("Kite access token stays server-side", () => {
  it("has no ticker-auth route", () => expect(existsSync("src/app/api/broker/kite/ticker-auth/route.ts")).toBe(false));
  it("no client file references the access token or a broker websocket", () => {
    const client = walk("src").filter((f) => /\.(tsx?|ts)$/.test(f) && readFileSync(f, "utf8").startsWith('"use client"'));
    for (const f of client) {
      const s = readFileSync(f, "utf8");
      expect(s, f).not.toMatch(/accessToken|access_token|ws\.kite\.trade|ticker-auth/);
    }
  });
});
