import { beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import { api } from "./lib/commands";
import { SENSITIVE_FIELDS } from "./lib/types";
import { useVault } from "./store/vaultStore";

const clipboard = () => (globalThis as unknown as { __clipboard: string[] }).__clipboard;

async function renderApp() {
  render(<App />);
  await screen.findByText("Admin user");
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
    await waitFor(() => expect(screen.queryByText("Admin user")).not.toBeInTheDocument());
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
    expect(await screen.findByRole("heading", { name: "Settings" })).toBeInTheDocument();
    await act(async () => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    await screen.findByText("Admin user");
  });

  it("switches the whole UI between English and Turkish", async () => {
    await renderApp();
    expect(screen.getByPlaceholderText("Search all environments…")).toBeInTheDocument();
    await act(async () => {
      await useVault.getState().updateSettings({ language: "tr" });
    });
    expect(await screen.findByPlaceholderText("Tüm ortamlarda ara…")).toBeInTheDocument();
    expect(screen.getByText("Yeni kayıt")).toBeInTheDocument();
    await act(async () => {
      await useVault.getState().updateSettings({ language: "en" });
    });
    expect(await screen.findByText("New entry")).toBeInTheDocument();
  });

  it("shows the developer and a red quit button in About", async () => {
    await renderApp();
    await act(async () => useVault.getState().setView({ name: "settings", section: "about" }));
    expect(await screen.findByText("Coşkun Emre Zevkirlioğlu")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /cezevkirlioglu\.com/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quit" }).className).toContain("bg-danger");
  });

  it("keeps an unsaved new entry when the panel is hidden and shown again", async () => {
    await renderApp();
    fireEvent.click(screen.getByRole("button", { name: /New entry/ }));
    await screen.findByRole("heading", { name: "New entry" });
    fireEvent.change(screen.getAllByRole("textbox")[0] as HTMLInputElement, { target: { value: "Draft account" } });
    // What the backend's "panel-shown" / global shortcut events trigger:
    await act(async () => useVault.getState().focusSearch());
    expect(useVault.getState().view.name).toBe("form");
    expect(screen.getByDisplayValue("Draft account")).toBeInTheDocument();
  });

  it("has a close button next to settings and a close behaviour setting", async () => {
    await renderApp();
    expect(screen.getByRole("button", { name: "Close panel" })).toBeInTheDocument();
    await act(async () => useVault.getState().setView({ name: "settings" }));
    fireEvent.click(await screen.findByRole("radio", { name: "Only with ✕" }));
    await waitFor(() => expect(useVault.getState().summary?.settings.closeOnBlur).toBe(false));
    fireEvent.click(screen.getByRole("radio", { name: "On click outside" }));
    await waitFor(() => expect(useVault.getState().summary?.settings.closeOnBlur).toBe(true));
  });
});
