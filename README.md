<div align="center">

<p align="right"><b>🇬🇧 English</b> · <a href="README.tr.md">🇹🇷 Türkçe</a></p>

<img src="docs/assets/icon.png" width="112" alt="Credbar icon" />

# Credbar

**Your test accounts, passwords and API keys, right in the menu bar.<br/>Organised by project → environment, encrypted, one click to copy.**

<br/>

[![macOS](https://img.shields.io/badge/macOS-11%2B-000000?style=for-the-badge&logo=apple&logoColor=white)](#-download)
[![Windows](https://img.shields.io/badge/Windows-10%2B-0078D4?style=for-the-badge&logo=windows&logoColor=white)](#-download)
[![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app)
[![Rust](https://img.shields.io/badge/Rust-stable-CE422B?style=for-the-badge&logo=rust&logoColor=white)](https://www.rust-lang.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)

[![AES-256-GCM](https://img.shields.io/badge/encryption-AES--256--GCM-5B5BF0?style=flat-square&logo=letsencrypt&logoColor=white)](#%EF%B8%8F-security-model)
[![Local-first](https://img.shields.io/badge/network_requests-zero-10B981?style=flat-square)](#%EF%B8%8F-security-model)
[![Tests](https://img.shields.io/badge/tests-62_passing-22C55E?style=flat-square&logo=vitest&logoColor=white)](#-tests)
[![Languages](https://img.shields.io/badge/languages-EN_·_TR-EC4899?style=flat-square)](#-features)
[![License: MIT](https://img.shields.io/badge/license-MIT-F59E0B?style=flat-square)](LICENSE)

<br/>

<a href="https://github.com/CE-zevkirlioglu/credbar/releases/latest/download/Credbar_0.1.1_aarch64.dmg"><img src="https://img.shields.io/badge/Download_for_macOS-.dmg-111111?style=for-the-badge&logo=apple&logoColor=white" alt="Download for macOS" height="40" /></a>
&nbsp;
<a href="https://github.com/CE-zevkirlioglu/credbar/releases/latest/download/Credbar_0.1.1_x64-setup.exe"><img src="https://img.shields.io/badge/Download_for_Windows-.exe-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Download for Windows" height="40" /></a>

<br/><br/>

<img src="docs/assets/screenshot-light.png" width="420" alt="Credbar light theme" />&nbsp;&nbsp;<img src="docs/assets/screenshot-dark.png" width="420" alt="Credbar dark theme" />

</div>

---

## 🤔 Why Credbar?

Test users end up scattered across note files, Slack messages and `.txt` files. *"What was the password for the merchant account on staging?"* gets asked dozens of times a day.

Credbar keeps them all in one encrypted vault, organised by **project → environment**, and puts it in your menu bar:

<div align="center">

**`⌥⌘P`** &nbsp;→&nbsp; type &nbsp;→&nbsp; **`⏎`** &nbsp;→&nbsp; ✅ copied, wiped from the clipboard 30 s later

</div>

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

### 🔐 Actually encrypted
The vault is always encrypted on disk with **AES-256-GCM**. The key lives in the macOS **Keychain** or Windows **Credential Manager**; nothing is ever written in plain text.

</td>
<td width="50%" valign="top">

### ⚡ Two seconds, keyboard only
Global shortcut, fuzzy search, arrow keys, `⏎` to copy. You never have to touch the mouse.

</td>
</tr>
<tr>
<td valign="top">

### 🗂️ Project → Environment
🟢 **Dev**, 🟡 **Staging**, 🔴 **Prod** and custom environments for each project. The Prod tab carries a red warning strip so you always notice it.

</td>
<td valign="top">

### 🧹 Self-cleaning clipboard
Copied values are wiped after 15/30/60/120 s, **but only if the clipboard still holds that value**. If you've copied something else in the meantime, it's left alone.

</td>
</tr>
<tr>
<td valign="top">

### 📥 Import / export
Drag and drop `.env`, `.csv` and Credbar `.json` files, with a preview and conflict report. Optionally watch a folder and get asked when a new file shows up.

</td>
<td valign="top">

### 🌐 Zero network requests
No server, no account, no telemetry. CSP is `default-src 'self'`; the app itself never goes online.

</td>
</tr>
<tr>
<td valign="top">

### 🧩 Four entry types
👤 **Account** (username, password, role, URL) · 🔑 **Secret** (API key, token) · 📝 **Secret note** · 🔗 **URL**

</td>
<td valign="top">

### 🎨 Native feel, two languages
Vibrancy popover on macOS, tray panel on Windows. Light/dark theme and the **English / Turkish** UI follow your system and can be changed in Settings.

</td>
</tr>
</table>

## 📦 Download

Use the buttons above or grab the latest build from the **[Releases](https://github.com/CE-zevkirlioglu/credbar/releases/latest)** page:

| Platform | File | Install |
|:--|:--|:--|
| 🍎 **macOS** (Apple Silicon) | `Credbar_0.1.1_aarch64.dmg` | Open the `.dmg` and drag Credbar into **Applications** |
| 🪟 **Windows** (x64) | `Credbar_0.1.1_x64-setup.exe` | Run the installer; Credbar settles into the system tray |

> [!NOTE]
> Builds are ad-hoc signed but not notarized by Apple yet.
> - **macOS:** Drag Credbar into **Applications**. If macOS says it can't verify the app, open **System Settings → Privacy & Security** and click **Open Anyway**. Or run this once in Terminal:
>   ```bash
>   xattr -dr com.apple.quarantine /Applications/Credbar.app
>   ```
> - **Windows:** When SmartScreen warns you, click **More info → Run anyway**.

## ⌨️ Shortcuts

| Action | 🍎 macOS | 🪟 Windows |
|:--|:--:|:--:|
| Open the panel, focus search *(configurable)* | `⌥⌘P` | `Ctrl+Alt+P` |
| Select an entry | `↑` `↓` | `↑` `↓` |
| Copy the main value (password / secret / note) | `⏎` | `Enter` |
| Copy the username | `⌘⏎` | `Ctrl+Enter` |
| Switch environment | `⌘1` … `⌘9` | `Ctrl+1` … `Ctrl+9` |
| New entry | `⌘N` | `Ctrl+N` |
| Edit the selected entry | `⌘E` | `Ctrl+E` |
| Focus search | `⌘F` or `/` | `Ctrl+F` or `/` |
| Settings | `⌘,` | `Ctrl+,` |
| Back / clear search / close panel | `Esc` | `Esc` |

💡 Clicking a value copies it too. Right-click or the `⋯` menu: edit, copy all fields, pin, move to another environment, duplicate, delete.

## 🛡️ Security model

```mermaid
flowchart LR
    UI["🖥️ UI<br/>(React)"] -- "copy_field(id, field)" --> R["🦀 Rust core"]
    R -. "summary (no secret fields)" .-> UI
    R -- "value" --> CB["📋 Clipboard<br/>⏱ wiped after the timeout"]
    R <-- "AES-256-GCM" --> V[("🔒 vault.credbar")]
    R <-- "32-byte key" --> K["🔑 Keychain /<br/>Credential Manager"]
```

- **The UI never sees secret values.** `get_vault_summary` contains no passwords, secrets or secret notes; it only reports which fields are filled in, plus non-secret prefixes such as `sk_test_` or `ghp_`.
- **Copying happens in Rust** (`copy_field`); the value never reaches the webview. Pressing "Show" fetches that single value, which is masked again after 20 s or when the panel loses focus.
- **Memory hygiene:** Decrypted data and entry fields are wiped with `zeroize`.
- **Secret values are never logged** or put into error messages.
- **A missing key is never silently replaced;** the app shows an error instead, so your data can't become unreadable without you noticing.

### 📍 Where is my data?

| | 🍎 macOS | 🪟 Windows |
|:--|:--|:--|
| Encrypted vault | `~/Library/Application Support/com.credbar.app/vault.credbar` | `%APPDATA%\com.credbar.app\vault.credbar` |
| Backup | `vault.credbar.bak` in the same folder | `vault.credbar.bak` in the same folder |
| Encryption key | **Keychain** → `com.credbar.app` / `vault-key` | **Credential Manager** → `com.credbar.app` |

File format: `[4 bytes "CRDB"][1 byte version][12 byte nonce][ciphertext + 16 byte GCM tag]`. The header is bound as *associated data*, so changing even a single byte makes decryption fail. Writes are atomic (`.tmp` → `fsync` → `.bak` → `rename`) and files are created with `0600` permissions.

## 🛠️ Building from source

**Requirements:** [Rust](https://rustup.rs) (stable) · Node.js 20+ · Xcode Command Line Tools on macOS · [WebView2 and MSVC](https://tauri.app/start/prerequisites/) on Windows

```bash
git clone https://github.com/CE-zevkirlioglu/credbar.git
cd credbar
npm install
```

| Command | What it does |
|:--|:--|
| `npm run tauri dev` | Runs the app in development mode |
| `npm run dev` | Opens only the UI in a browser (`localhost:1420`) with a demo-data **mock backend** |
| `npm run tauri build` | Release build for the current platform (`.app` + `.dmg`, or `.exe`) |

<details>
<summary><b>🪟 Building the Windows <code>.exe</code> on macOS</b></summary>

<br/>

```bash
rustup target add x86_64-pc-windows-msvc
brew install llvm lld makensis
cargo install --locked cargo-xwin

export PATH="$(brew --prefix llvm)/bin:$(brew --prefix lld)/bin:$PATH"
# makensis crashes when no locale is set; use an English locale:
export LC_ALL=en_US.UTF-8 LANG=en_US.UTF-8
npm run tauri build -- --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis
```

Output: `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/Credbar_0.1.1_x64-setup.exe`

</details>

## 🧪 Tests

| Command | Covers |
|:--|:--|
| `cd src-tauri && cargo test` | 🦀 36 Rust tests: encryption, wrong key, corrupted file, atomic writes, `.env` / CSV / JSON import & export, localisation |
| `npm test` | ⚛️ 26 UI tests: fuzzy search, sorting, shortcuts, keyboard copy, drafts that survive closing the panel, no secrets in the summary, EN/TR dictionary completeness |
| `npm run typecheck` | TypeScript `strict` |
| `cd src-tauri && cargo clippy --all-targets` | Rust lint |

## 🗺️ Project structure

```
src/                     ⚛️  React UI
├─ components/           ProjectSelector, EnvironmentTabs, EntryList, EntryForm, Settings…
├─ store/vaultStore.ts   Zustand store
├─ lib/                  typed commands, mock backend, search, formatting
├─ hooks/                keyboard navigation
└─ i18n/                 English and Turkish dictionaries
src-tauri/src/           🦀  Rust core
├─ vault/                model, crypto (AES-GCM), keystore, storage, VaultService
├─ import_export/        json, csv, dotenv
├─ tray.rs               menu bar / system tray (platform-specific code lives here)
├─ clipboard.rs          copying + conditional timed clearing
├─ watcher.rs            import folder watcher
├─ i18n.rs               EN/TR for the tray menu and error messages
└─ commands.rs           all Tauri commands
```

<details>
<summary><b>🎯 Design decisions</b></summary>

<br/>

1. **The data folder** comes from Tauri's `app_data_dir()`, so the path contains the bundle identifier (`com.credbar.app`). No paths are hard-coded.
2. **Token prefix:** For masked secrets like `sk_test_••••`, only a non-secret prefix (at most 10 characters and a third of the value, ending in `_`/`-`) is added to the summary.
3. **With "Mask values" off**, values aren't sent in bulk; each visible row requests its own value.
4. **Sorting by last use** updates every time the panel opens, so rows don't jump under your cursor right after you copy.
5. **Esc** first leaves the form or settings, then clears the search, and finally closes the panel (like Spotlight).
6. **Search** covers every environment and shows an environment badge on results; the active environment gets a small boost. Turkish characters are folded (`ı`→`i`).
7. **The last environment can't be deleted:** every project keeps at least one.
8. **CSV:** The environment kind is inferred from its name (`dev/local` → Dev, `staging/qa/uat` → Staging, `prod/live` → Prod).
9. **.env:** A secret with the same name is updated rather than duplicated. `export`, comments, single/double quotes and multi-line values are supported.
10. **JSON:** Entries are matched by `id`; the one with the newer `updatedAt` wins.
11. **Watched folder:** When a new file arrives, the panel opens with a preview; imported files are never deleted, they're moved to an `imported/` subfolder.
12. **Launch at login** isn't applied in debug builds.
13. **The panel** hides when it loses focus, except while a file picker is open. A 250 ms guard stops a tray click from closing and instantly reopening it.
14. **macOS:** `popover` vibrancy, 12 px rounded corners, template tray icon, top-right fallback position.
15. **Windows:** Opaque panel surface, coloured tray icon, no window shadow, bottom-right fallback position, default shortcut `Ctrl+Alt+P`.
16. **Language:** Defaults to "System": Turkish if the system language is Turkish, English otherwise. It applies to both the UI and the Rust side (tray menu, error messages).
17. **The developer link** is fixed on the Rust side, so the UI can't open arbitrary URLs. It only opens in your default browser when you click it.

</details>

## 🤝 Contributing

Bug reports, ideas and pull requests are all welcome!

1. Fork the repo and create a branch: `git checkout -b feature/great-idea`
2. Make your change and run the tests: `npm test && (cd src-tauri && cargo test)`
3. Commit and open a pull request 🚀

If you find a security issue, please contact me directly instead of opening a public issue.

## 📄 License

[MIT](LICENSE) © Coşkun Emre Zevkirlioğlu · [cezevkirlioglu.com](https://cezevkirlioglu.com)

<div align="center">
<br/>
<sub>If Credbar saves you time, consider leaving a ⭐</sub>
</div>
