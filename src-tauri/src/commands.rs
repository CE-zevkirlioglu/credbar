//! All `#[tauri::command]`s: the Rust ↔ frontend API (spec §7.1).
//!
//! Errors are returned as user-facing Turkish strings and never contain
//! secret values.

use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::sync::Mutex;

use rand::seq::SliceRandom;
use rand::Rng;
use serde::Deserialize;
use tauri::{AppHandle, Manager, State};
use zeroize::Zeroizing;

use crate::import_export::{self, ImportOptions, ImportPreview, ImportSource, ImportStats};
use crate::vault::model::*;
use crate::vault::{VResult, VaultService};
use crate::{clipboard, tray, watcher};

pub type CmdResult<T> = Result<T, String>;

#[derive(Default)]
pub struct AppState {
    pub vault: Mutex<Option<VaultService>>,
    pub init_error: Mutex<Option<String>>,
}

fn with_vault<T>(state: &State<'_, AppState>, f: impl FnOnce(&mut VaultService) -> VResult<T>) -> CmdResult<T> {
    let mut guard = state.vault.lock().map_err(|_| crate::i18n::t("Vault kilitlenemedi.", "Could not lock the vault.").to_string())?;
    match guard.as_mut() {
        Some(svc) => f(svc).map_err(|e| e.to_string()),
        None => Err(state
            .init_error
            .lock()
            .ok()
            .and_then(|e| e.clone())
            .unwrap_or_else(|| crate::i18n::t("Vault açılamadı.", "Could not open the vault.").into())),
    }
}

// ------------------------------------------------------------------ summary

#[tauri::command]
pub fn get_vault_summary(state: State<'_, AppState>) -> CmdResult<VaultSummary> {
    with_vault(&state, |v| Ok(v.summary()))
}

// ----------------------------------------------------------------- projects

#[tauri::command]
pub fn create_project(state: State<'_, AppState>, name: String, color: String) -> CmdResult<ProjectSummary> {
    with_vault(&state, |v| v.create_project(&name, &color))
}

#[tauri::command]
pub fn rename_project(state: State<'_, AppState>, id: String, name: String) -> CmdResult<()> {
    with_vault(&state, |v| v.rename_project(&id, &name))
}

#[tauri::command]
pub fn set_project_color(state: State<'_, AppState>, id: String, color: String) -> CmdResult<()> {
    with_vault(&state, |v| v.set_project_color(&id, &color))
}

#[tauri::command]
pub fn delete_project(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    with_vault(&state, |v| v.delete_project(&id))
}

// ------------------------------------------------------------- environments

#[tauri::command]
pub fn create_environment(
    state: State<'_, AppState>,
    project_id: String,
    name: String,
    kind: EnvKind,
) -> CmdResult<EnvironmentSummary> {
    with_vault(&state, |v| v.create_environment(&project_id, &name, kind))
}

#[tauri::command]
pub fn rename_environment(state: State<'_, AppState>, id: String, name: String, kind: Option<EnvKind>) -> CmdResult<()> {
    with_vault(&state, |v| v.update_environment(&id, &name, kind))
}

#[tauri::command]
pub fn delete_environment(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    with_vault(&state, |v| v.delete_environment(&id))
}

// ------------------------------------------------------------------ entries

#[tauri::command]
pub fn upsert_entry(state: State<'_, AppState>, environment_id: String, entry: EntryInput) -> CmdResult<EntrySummary> {
    with_vault(&state, |v| v.upsert_entry(&environment_id, entry))
}

#[tauri::command]
pub fn delete_entry(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    with_vault(&state, |v| v.delete_entry(&id))
}

#[tauri::command]
pub fn move_entry(state: State<'_, AppState>, id: String, target_environment_id: String) -> CmdResult<()> {
    with_vault(&state, |v| v.move_entry(&id, &target_environment_id))
}

#[tauri::command]
pub fn duplicate_entry(state: State<'_, AppState>, id: String) -> CmdResult<EntrySummary> {
    with_vault(&state, |v| v.duplicate_entry(&id))
}

#[tauri::command]
pub fn toggle_pin(state: State<'_, AppState>, id: String) -> CmdResult<bool> {
    with_vault(&state, |v| v.toggle_pin(&id))
}

/// Copies one field (or `"primary"`) to the clipboard. The value never
/// reaches the frontend.
#[tauri::command]
pub fn copy_field(app: AppHandle, state: State<'_, AppState>, entry_id: String, field: String) -> CmdResult<()> {
    let (value, secs) = with_vault(&state, |v| {
        let value = v.field_value(&entry_id, &field)?;
        v.mark_copied(&entry_id)?;
        Ok((value, v.vault.settings.clipboard_clear_seconds))
    })?;
    clipboard::copy(&app, value, secs)
}

/// Copies all fields of an entry as `Label / key: value` lines.
#[tauri::command]
pub fn copy_all_fields(app: AppHandle, state: State<'_, AppState>, entry_id: String) -> CmdResult<()> {
    let (value, secs) = with_vault(&state, |v| {
        let value = v.all_fields_text(&entry_id)?;
        v.mark_copied(&entry_id)?;
        Ok((value, v.vault.settings.clipboard_clear_seconds))
    })?;
    clipboard::copy(&app, value, secs)
}

/// Returns a single value to unmask it in the UI.
#[tauri::command]
pub fn reveal_field(state: State<'_, AppState>, entry_id: String, field: String) -> CmdResult<String> {
    with_vault(&state, |v| v.field_value(&entry_id, &field).map(|z| z.as_str().to_owned()))
}

#[tauri::command]
pub fn get_entry_for_edit(state: State<'_, AppState>, entry_id: String) -> CmdResult<Entry> {
    with_vault(&state, |v| v.entry(&entry_id).cloned())
}

// ----------------------------------------------------------------- settings

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> CmdResult<Settings> {
    with_vault(&state, |v| Ok(v.vault.settings.clone()))
}

#[tauri::command]
pub fn update_settings(app: AppHandle, state: State<'_, AppState>, settings: Settings) -> CmdResult<Settings> {
    let old = with_vault(&state, |v| Ok(v.vault.settings.clone()))?;

    if old.global_shortcut != settings.global_shortcut {
        crate::apply_shortcut(&app, &settings.global_shortcut, Some(&old.global_shortcut))?;
    }
    if old.import_folder != settings.import_folder {
        watcher::watch(&app, settings.import_folder.as_deref())?;
    }
    if old.launch_at_login != settings.launch_at_login {
        crate::apply_autostart(&app, settings.launch_at_login)?;
    }
    let close_on_blur = settings.close_on_blur;
    let language_changed = old.language != settings.language;
    if language_changed {
        crate::i18n::apply(&settings.language);
    }
    let saved = with_vault(&state, |v| v.update_settings(settings));
    if saved.is_ok() {
        app.state::<tray::PanelState>().set_close_on_blur(close_on_blur);
    }
    if language_changed {
        let _ = tray::refresh_menu(&app);
    }
    saved
}

/// Resolved UI language, available even when the vault failed to open.
#[tauri::command]
pub fn get_locale() -> String {
    crate::i18n::current().into()
}

/// Opens the developer's website in the default browser. The URL is fixed
/// here so the webview cannot ask to open arbitrary links.
#[tauri::command]
pub fn open_developer_site(app: AppHandle) -> CmdResult<()> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_url(crate::DEVELOPER_URL, None::<&str>)
        .map_err(|_| crate::i18n::t("Tarayıcı açılamadı.", "Could not open the browser.").to_string())
}

#[tauri::command]
pub fn set_last_selection(
    state: State<'_, AppState>,
    project_id: Option<String>,
    environment_id: Option<String>,
) -> CmdResult<()> {
    with_vault(&state, |v| v.set_last_selection(project_id, environment_id))
}

// ----------------------------------------------------------- import/export

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    Json,
    Csv,
}

#[tauri::command]
pub fn export_vault(state: State<'_, AppState>, format: ExportFormat, path: String) -> CmdResult<()> {
    let bytes: Zeroizing<Vec<u8>> = with_vault(&state, |v| {
        let r = match format {
            ExportFormat::Json => import_export::json::export(&v.vault),
            ExportFormat::Csv => import_export::csv::export(&v.vault),
        };
        r.map_err(|e| crate::vault::VaultError::Invalid(e.to_string()))
    })?;
    import_export::write_private(&PathBuf::from(path), &bytes).map_err(|_| crate::i18n::t("Dışa aktarma dosyası yazılamadı.", "Could not write the export file.").into())
}

#[tauri::command]
pub fn preview_import(state: State<'_, AppState>, path: String, options: Option<ImportOptions>) -> CmdResult<ImportPreview> {
    let options = options.unwrap_or_default();
    with_vault(&state, |v| {
        import_export::preview(&PathBuf::from(&path), &v.vault, &options)
            .map_err(|e| crate::vault::VaultError::Invalid(e.to_string()))
    })
}

#[tauri::command]
pub fn apply_import(state: State<'_, AppState>, path: String, options: Option<ImportOptions>) -> CmdResult<ImportStats> {
    let options = options.unwrap_or_default();
    let path = PathBuf::from(path);
    let (_, source) = ImportSource::load(&path).map_err(|e| e.to_string())?;
    let stats = with_vault(&state, |v| {
        let stats = source
            .apply(&mut v.vault, &options)
            .map_err(|e| crate::vault::VaultError::Invalid(e.to_string()))?;
        v.persist()?;
        Ok(stats)
    })?;
    drop(source);
    if options.move_to_imported {
        watcher::move_to_imported(&path).map_err(|_| crate::i18n::t("İçe aktarıldı ama dosya 'imported' klasörüne taşınamadı.", "Imported, but the file could not be moved to the 'imported' folder.").to_string())?;
    }
    Ok(stats)
}

// -------------------------------------------------------------------- misc

const LOWER: &[u8] = b"abcdefghijkmnopqrstuvwxyz";
const UPPER: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS: &[u8] = b"23456789";
const SYMBOLS: &[u8] = b"!@#$%^&*-_=+?";

/// Random password with at least one lower, upper, digit and symbol.
pub fn make_password(length: usize) -> String {
    let length = length.clamp(8, 128);
    let mut rng = rand::rngs::OsRng;
    let all: Vec<u8> = [LOWER, UPPER, DIGITS, SYMBOLS].concat();
    let mut chars: Vec<u8> = [LOWER, UPPER, DIGITS, SYMBOLS]
        .iter()
        .map(|set| set[rng.gen_range(0..set.len())])
        .collect();
    while chars.len() < length {
        chars.push(all[rng.gen_range(0..all.len())]);
    }
    chars.shuffle(&mut rng);
    String::from_utf8(chars).unwrap_or_default()
}

#[tauri::command]
pub fn generate_password(length: Option<usize>) -> String {
    make_password(length.unwrap_or(16))
}

#[tauri::command]
pub fn reveal_vault_in_finder(state: State<'_, AppState>) -> CmdResult<()> {
    let path = with_vault(&state, |v| Ok(v.path()))?;
    tray::reveal_in_file_manager(&path)
}

#[tauri::command]
pub fn hide_panel(app: AppHandle) {
    tray::hide_panel(&app);
}

/// Keeps the panel open while a native dialog is showing.
#[tauri::command]
pub fn set_keep_open(app: AppHandle, keep: bool) {
    use tauri::Manager;
    app.state::<tray::PanelState>().keep_open.store(keep, Ordering::SeqCst);
}

#[tauri::command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[cfg(test)]
mod tests {
    use super::make_password;

    #[test]
    fn password_has_all_classes() {
        for _ in 0..50 {
            let p = make_password(16);
            assert_eq!(p.len(), 16);
            assert!(p.chars().any(|c| c.is_ascii_lowercase()));
            assert!(p.chars().any(|c| c.is_ascii_uppercase()));
            assert!(p.chars().any(|c| c.is_ascii_digit()));
            assert!(p.chars().any(|c| !c.is_ascii_alphanumeric()));
        }
    }
}
