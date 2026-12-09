//! Credbar: project-scoped test credentials in the menu bar.

mod clipboard;
mod commands;
mod i18n;
mod import_export;
mod tray;
mod vault;
mod watcher;

use tauri::{AppHandle, Emitter, Manager, Runtime, WindowEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use commands::AppState;
use vault::keystore::OsKeyStore;
use vault::VaultService;

pub const EVENT_FOCUS_SEARCH: &str = "focus-search";

/// Registers `shortcut` as the global "open panel" hotkey. If that fails
/// and `previous` is given, the previous shortcut is restored.
pub fn apply_shortcut<R: Runtime>(app: &AppHandle<R>, shortcut: &str, previous: Option<&str>) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    if shortcut.trim().is_empty() {
        return Ok(());
    }
    match gs.register(shortcut) {
        Ok(()) => Ok(()),
        Err(_) => {
            if let Some(prev) = previous.filter(|p| !p.is_empty()) {
                let _ = gs.register(prev);
            }
            Err(crate::i18n::tf(
                "Kısayol kaydedilemedi: {}. Başka bir uygulama kullanıyor olabilir.",
                "Could not register the shortcut {}. Another app may be using it.",
                shortcut,
            ))
        }
    }
}

/// Enables or disables launch-at-login. Skipped in debug builds so
/// `tauri dev` does not register the dev binary as a login item.
pub fn apply_autostart<R: Runtime>(app: &AppHandle<R>, enabled: bool) -> Result<(), String> {
    if cfg!(debug_assertions) {
        return Ok(());
    }
    let al = app.autolaunch();
    let current = al.is_enabled().unwrap_or(false);
    let res = match (enabled, current) {
        (true, false) => al.enable(),
        (false, true) => al.disable(),
        _ => Ok(()),
    };
    res.map_err(|_| crate::i18n::t("Oturum açılışında başlatma ayarı değiştirilemedi.", "Could not change the launch at login setting.").to_string())
}

pub const DEVELOPER_URL: &str = "https://cezevkirlioglu.com";

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Must be registered first: a second launch (desktop shortcut, Start
    // menu, Spotlight) exits right away and opens the panel of the instance
    // that is already running.
    let builder = tauri::Builder::default().plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        tray::show_panel(app);
    }));
    let result = tray::platform_plugins(builder)
        .plugin(tauri_plugin_positioner::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        tray::show_panel(app);
                        let _ = app.emit(EVENT_FOCUS_SEARCH, ());
                    }
                })
                .build(),
        )
        .manage(AppState::default())
        .manage(tray::PanelState::default())
        .manage(watcher::WatcherState::default())
        .setup(|app| {
            tray::platform_setup(app);
            i18n::apply("auto");

            let handle = app.handle().clone();
            let dir = handle.path().app_data_dir()?;
            let state = handle.state::<AppState>();
            match VaultService::open(dir, &OsKeyStore) {
                Ok((svc, first_run)) => {
                    let settings = svc.vault.settings.clone();
                    i18n::apply(&settings.language);
                    handle.state::<tray::PanelState>().set_close_on_blur(settings.close_on_blur);
                    if let Ok(mut slot) = state.vault.lock() {
                        *slot = Some(svc);
                    }
                    if let Err(e) = apply_shortcut(&handle, &settings.global_shortcut, None) {
                        eprintln!("[credbar] {e}");
                    }
                    if let Some(folder) = settings.import_folder.as_deref() {
                        if let Err(e) = watcher::watch(&handle, Some(folder)) {
                            eprintln!("[credbar] {e}");
                        }
                    }
                    if first_run && settings.launch_at_login {
                        let _ = apply_autostart(&handle, true);
                    }
                }
                Err(e) => {
                    eprintln!("[credbar] vault could not be opened: {e}");
                    if let Ok(mut slot) = state.init_error.lock() {
                        *slot = Some(e.to_string());
                    }
                }
            }

            tray::create_tray(&handle)?;
            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::Focused(false) if window.label() == tray::PANEL => tray::on_blur(window.app_handle()),
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                let _ = window.hide();
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_vault_summary,
            commands::create_project,
            commands::rename_project,
            commands::set_project_color,
            commands::delete_project,
            commands::create_environment,
            commands::rename_environment,
            commands::delete_environment,
            commands::upsert_entry,
            commands::delete_entry,
            commands::move_entry,
            commands::duplicate_entry,
            commands::toggle_pin,
            commands::copy_field,
            commands::copy_all_fields,
            commands::reveal_field,
            commands::get_entry_for_edit,
            commands::get_settings,
            commands::update_settings,
            commands::set_last_selection,
            commands::export_vault,
            commands::preview_import,
            commands::apply_import,
            commands::generate_password,
            commands::reveal_vault_in_finder,
            commands::hide_panel,
            commands::set_keep_open,
            commands::quit_app,
            commands::get_locale,
            commands::open_developer_site,
        ])
        .build(tauri::generate_context!())
        .map(|app| {
            app.run(|app, event| {
                // macOS: opening Credbar again (Spotlight, Finder, Launchpad)
                // while it runs sends "reopen" instead of a new launch.
                #[cfg(target_os = "macos")]
                if let tauri::RunEvent::Reopen { .. } = event {
                    tray::show_panel(app);
                }
                #[cfg(not(target_os = "macos"))]
                let _ = (app, event);
            })
        });
    if let Err(e) = result {
        eprintln!("[credbar] failed to start: {e}");
        std::process::exit(1);
    }
}
