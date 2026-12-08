import { describe, expect, it } from "vitest";
import { accelFromEvent, formatShortcut } from "./format";

const key = (code: string, mods: Partial<Record<"metaKey" | "altKey" | "ctrlKey" | "shiftKey", boolean>> = {}) =>
  new KeyboardEvent("keydown", { code, ...mods });

describe("accelFromEvent", () => {
  it("builds Tauri accelerators", () => {
    expect(accelFromEvent(key("KeyP", { altKey: true, metaKey: true }))).toBe("Alt+Cmd+P");
    expect(accelFromEvent(key("Digit5", { ctrlKey: true, shiftKey: true }))).toBe("Ctrl+Shift+5");
    expect(accelFromEvent(key("Space", { ctrlKey: true, altKey: true }))).toBe("Ctrl+Alt+Space");
  });
  it("rejects modifier-only and unmodified keys", () => {
    expect(accelFromEvent(key("MetaLeft", { metaKey: true }))).toBeNull();
    expect(accelFromEvent(key("KeyP"))).toBeNull();
    expect(accelFromEvent(key("KeyP", { shiftKey: true }))).toBeNull();
  });
});

describe("formatShortcut", () => {
  it("formats an accelerator for display", () => {
    const s = formatShortcut("Alt+Cmd+P");
    expect(s.endsWith("P")).toBe(true);
    expect(s.length).toBeGreaterThan(1);
  });
  it("handles empty input", () => {
    expect(formatShortcut("")).toBe("");
  });
});
