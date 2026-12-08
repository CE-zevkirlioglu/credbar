import { beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import { api } from "./lib/commands";
import { SENSITIVE_FIELDS } from "./lib/types";
import { useVault } from "./store/vaultStore";

const clipboard = () => (globalThis as unknown as { __clipboard: string[] }).__clipboard;

async function renderApp() {
  render(<App />);
  await screen.findByText("Admin kullanıcı");
}

describe("Credbar UI (mock backend)", () => {
  beforeEach(() => {
    useVault.setState({ query: "", selectedIndex: 0, view: { name: "list" } });
  });

  it("never puts sensitive values in the summary", async () => {
    const s = await api.getVaultSummary();
    for (const p of s.projects)
      for (const env of p.environments)
        for (const e of env.entries)
          for (const f of SENSITIVE_FIELDS) expect(Object.keys(e.fields)).not.toContain(f);
  });

  it("renders the active project and environment", async () => {
    await renderApp();
    expect(screen.getAllByText("Atlas Checkout").length).toBeGreaterThan(0);
    expect(screen.getByText("Stripe test key")).toBeInTheDocument();
    // Passwords are masked in the list.
    expect(screen.queryByText("Dev-Admin-2026!")).not.toBeInTheDocument();
  });

  it("filters with search and copies with Enter", async () => {
    await renderApp();
    const search = screen.getByRole("textbox");
    fireEvent.change(search, { target: { value: "stripe" } });
    await waitFor(() => expect(screen.queryByText("Admin kullanıcı")).not.toBeInTheDocument());
    await act(async () => {
      fireEvent.keyDown(window, { key: "Enter" });
    });
    await waitFor(() => expect(clipboard()[clipboard().length - 1]).toMatch(/^sk_test_/));
  });

  it("opens settings with the keyboard and returns with Escape", async () => {
    await renderApp();
    await act(async () => {
      fireEvent.keyDown(window, { key: ",", metaKey: true, ctrlKey: true });
    });
    expect(await screen.findByText("Ayarlar")).toBeInTheDocument();
    await act(async () => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    await screen.findByText("Admin kullanıcı");
  });
});
