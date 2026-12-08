import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// jsdom lacks these browser APIs.
Element.prototype.scrollIntoView = function () {};
if (!window.matchMedia) {
  window.matchMedia = (q: string) =>
    ({ matches: false, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }) as MediaQueryList;
}
const written: string[] = [];
Object.defineProperty(navigator, "clipboard", {
  value: { writeText: async (t: string) => void written.push(t), readText: async () => written[written.length - 1] ?? "" },
  configurable: true,
});
(globalThis as unknown as { __clipboard: string[] }).__clipboard = written;

afterEach(() => cleanup());
