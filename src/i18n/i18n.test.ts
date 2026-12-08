import { afterEach, describe, expect, it } from "vitest";
import { en } from "./en";
import { tr } from "./tr";
import { resolveLocale, setLocale, t, tAround } from "./index";

afterEach(() => setLocale("en"));

describe("i18n", () => {
  it("has an English string for every Turkish key", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(tr).sort());
    for (const v of Object.values(en)) expect(v.trim()).not.toBe("");
  });

  it("keeps the same placeholders in both languages", () => {
    const vars = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort();
    for (const k of Object.keys(tr) as (keyof typeof tr)[]) {
      expect(vars(en[k]), k).toEqual(vars(tr[k]));
    }
  });

  it("interpolates and picks English plurals", () => {
    setLocale("en");
    expect(t("list.results", { n: 1 })).toBe("1 result · all environments");
    expect(t("list.results", { n: 3 })).toBe("3 results · all environments");
    setLocale("tr");
    expect(t("list.results", { n: 3 })).toBe("3 sonuç · tüm ortamlar");
    expect(t("row.deleteTitle", { name: "Admin" })).toBe("“Admin” silinsin mi?");
  });

  it("splits a message around a variable", () => {
    setLocale("en");
    expect(tAround("dialog.typeToConfirm", "name")).toEqual(["Type ", " to confirm"]);
  });

  it("resolves explicit preferences and falls back to the browser language", () => {
    expect(resolveLocale("tr")).toBe("tr");
    expect(resolveLocale("en")).toBe("en");
    expect(["tr", "en"]).toContain(resolveLocale("auto"));
  });
});
