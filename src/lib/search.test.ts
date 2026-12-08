import { describe, expect, it } from "vitest";
import { compareEntries, fuzzyScore, listItems, scoreEntry } from "./search";
import type { EntrySummary, EnvironmentSummary } from "./types";

const e = (over: Partial<EntrySummary>): EntrySummary => ({
  id: Math.random().toString(36).slice(2),
  type: "account",
  label: "x",
  fields: {},
  secretFields: [],
  hint: null,
  notes: "",
  tags: [],
  pinned: false,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  lastCopiedAt: null,
  ...over,
});

describe("fuzzyScore", () => {
  it("matches substrings above subsequences", () => {
    expect(fuzzyScore("adm", "Admin kullanıcı")).toBeGreaterThan(fuzzyScore("adm", "a data mart"));
  });
  it("matches subsequences with gaps", () => {
    expect(fuzzyScore("admn", "Admin")).toBeGreaterThan(0);
  });
  it("returns 0 when there is no match", () => {
    expect(fuzzyScore("xyz", "Admin")).toBe(0);
  });
  it("folds Turkish characters and case", () => {
    expect(fuzzyScore("kullanici", "Admin KULLANICI")).toBeGreaterThan(0);
    expect(fuzzyScore("satici", "Satıcı hesabı")).toBeGreaterThan(0);
  });
});

describe("scoreEntry", () => {
  it("searches label, username, role, tags and notes", () => {
    expect(scoreEntry("merchant", e({ fields: { role: "merchant" } }))).toBeGreaterThan(0);
    expect(scoreEntry("payment", e({ tags: ["payment"] }))).toBeGreaterThan(0);
    expect(scoreEntry("okuma", e({ notes: "Sadece okuma" }))).toBeGreaterThan(0);
    expect(scoreEntry("test.com", e({ fields: { username: "admin@test.com" } }))).toBeGreaterThan(0);
  });
  it("never searches inside secret values (they are not in summaries)", () => {
    expect(scoreEntry("sk_test", e({ type: "secret", label: "Stripe", secretFields: ["value"], hint: "sk_test_" }))).toBe(0);
  });
});

describe("compareEntries / listItems", () => {
  const pinned = e({ label: "Zed", pinned: true });
  const recent = e({ label: "Beta", lastCopiedAt: "2026-05-01T00:00:00Z" });
  const older = e({ label: "Alpha", lastCopiedAt: "2026-04-01T00:00:00Z" });
  const never1 = e({ label: "Çay" });
  const never2 = e({ label: "Ayva" });
  const dev: EnvironmentSummary = { id: "dev", name: "Dev", kind: "dev", entries: [never1, older, pinned, never2, recent] };
  const prod: EnvironmentSummary = { id: "prod", name: "Prod", kind: "prod", entries: [e({ label: "Admin prod" })] };

  it("orders pinned, then recently copied, then alphabetical (Turkish collation)", () => {
    expect([...dev.entries].sort(compareEntries).map((x) => x.label)).toEqual(["Zed", "Beta", "Alpha", "Ayva", "Çay"]);
  });
  it("lists only the active environment without a query", () => {
    expect(listItems([dev, prod], "prod", "").map((i) => i.entry.label)).toEqual(["Admin prod"]);
  });
  it("searches all environments with a query", () => {
    const r = listItems([dev, prod], "dev", "a");
    expect(r.some((i) => i.env.id === "prod")).toBe(true);
    expect(r.some((i) => i.env.id === "dev")).toBe(true);
  });
});
