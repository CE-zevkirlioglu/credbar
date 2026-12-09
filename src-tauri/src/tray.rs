//! Menu bar / system tray icon and panel window behaviour.
//! Platform-specific code (`cfg(target_os = ...)`) is kept in this module.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Emitter, Manager, Runtime, WebviewWindow};
use tauri_plugin_positioner::{Position, WindowExt};

pub const PANEL: &str = "main";
pub const EVENT_PANEL_SHOWN: &str = "panel-shown";
pub const EVENT_NAVIGATE: &str = "navigate";

/// Default global shortcut: ⌥⌘P on macOS, Ctrl+Alt+P elsewhere.
#[cfg(target_os = "macos")]
pub const DEFAULT_SHORTCUT: &str = "Alt+Cmd+P";
#[cfg(not(target_os = "macos"))]
pub const DEFAULT_SHORTCUT: &str = "Ctrl+Alt+P";

/// Tracks blur-hides so a click on the tray icon that caused the blur does
/// not immediately re-open the panel, and lets the UI keep the panel open
/// while a native dialog (file picker) is showing.
#[derive(Default)]
pub struct PanelState {
    last_blur_hide: Mutex<Option<Instant>>,
    pub keep_open: AtomicBool,
    /// Set when the user turned off "close on click outside".
    pub stay_open: AtomicBool,
}

impl PanelState {
    pub fn set_close_on_blur(&self, close: bool) {
        self.stay_open.store(!close, Ordering::SeqCst);
    }
}

/// macOS: run as an accessory app (menu bar only, no Dock icon) and let the
/// panel open above full-screen apps.
/// Windows/Linux: no native shadow (it would draw a square frame around the
/// rounded, transparent panel).
pub fn platform_setup<R: Runtime>(app: &mut App<R>) {
    #[cfg(target_os = "macos")]
    {
        app.set_activation_policy(tauri::ActivationPolicy::Accessory);
        if let Some(win) = app.get_webview_window(PANEL) {
            float_over_full_screen(&win);
        }
    }
    #[cfg(not(target_os = "macos"))]
    if let Some(win) = app.get_webview_window(PANEL) {
        let _ = win.set_shadow(false);
    }
}

/// By default a window belongs to one Space, so clicking the menu bar icon
/// while another app is full screen opened the panel on the desktop Space.
/// Joining all Spaces as a full-screen auxiliary window, at the menu bar's
/// level, makes it appear on top of whatever Space is active.
#[cfg(target_os = "macos")]
fn float_over_full_screen<R: Runtime>(win: &WebviewWindow<R>) {
    use objc2_app_kit::{NSStatusWindowLevel, NSWindow, NSWindowCollectionBehavior};
    let Ok(ptr) = win.ns_window() else { return };
    if ptr.is_null() {
        return;
    }
    // SAFETY: `ns_window` returns the live NSWindow backing this Tauri window;
    // it stays alive as long as the window does, and setup runs on the main
    // thread, where AppKit requires these calls.
    let ns_window: &NSWindow = unsafe { &*ptr.cast::<NSWindow>() };
    ns_window.setCollectionBehavior(
        NSWindowCollectionBehavior::CanJoinAllSpaces
            | NSWindowCollectionBehavior::FullScreenAuxiliary
            | NSWindowCollectionBehavior::Stationary
            | NSWindowCollectionBehavior::IgnoresCycle,
    );
    ns_window.setLevel(NSStatusWindowLevel);
}

/// Where the panel opens when the tray position is not known yet.
#[cfg(target_os = "macos")]
const FALLBACK_POSITION: Position = Position::TopRight;
#[cfg(not(target_os = "macos"))]
const FALLBACK_POSITION: Position = Position::BottomRight;

fn panel<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    app.get_webview_window(PANEL)
}

pub fn show_panel<R: Runtime>(app: &AppHandle<R>) {
    let Some(win) = panel(app) else { return };
    if win.move_window(Position::TrayCenter).is_err() {
        // Tray position unknown yet (e.g. opened via the global shortcut
        // before the icon was ever clicked).
        let _ = win.move_window(FALLBACK_POSITION);
    }
    let _ = win.show();
    let _ = win.set_focus();
    let _ = app.emit(EVENT_PANEL_SHOWN, ());
}

pub fn hide_panel<R: Runtime>(app: &AppHandle<R>) {
    if let Some(win) = panel(app) {
        let _ = win.hide();
    }
}

pub fn toggle_panel<R: Runtime>(app: &AppHandle<R>) {
    let Some(win) = panel(app) else { return };
    if win.is_visible().unwrap_or(false) {
        hide_panel(app);
        return;
    }
    let state = app.state::<PanelState>();
    let recently_hidden = state
        .last_blur_hide
        .lock()
        .ok()
        .and_then(|t| *t)
        .is_some_and(|t| t.elapsed() < Duration::from_millis(250));
    if !recently_hidden {
        show_panel(app);
    }
}

/// Called on window blur: hide unless a native dialog is open.
pub fn on_blur<R: Runtime>(app: &AppHandle<R>) {
    let state = app.state::<PanelState>();
    if state.keep_open.load(Ordering::SeqCst) || state.stay_open.load(Ordering::SeqCst) {
        return;
    }
    if let Ok(mut t) = state.last_blur_hide.lock() {
        *t = Some(Instant::now());
    }
    hide_panel(app);
}

pub fn navigate<R: Runtime>(app: &AppHandle<R>, view: &str) {
    show_panel(app);
    let _ = app.emit(EVENT_NAVIGATE, view.to_string());
}

/// macOS: monochrome template image that the system tints for light/dark
/// menu bars. Windows/Linux: the full-colour app tile, which stays legible
/// on both light and dark taskbars.
fn with_platform_icon<R: Runtime>(builder: TrayIconBuilder<R>) -> tauri::Result<TrayIconBuilder<R>> {
    #[cfg(target_os = "macos")]
    {
        let icon = Image::from_bytes(include_bytes!("../icons/tray-template.png"))?;
        Ok(builder.icon_templated(icon))
    }
    #[cfg(not(target_os = "macos"))]
    {
        let icon = Image::from_bytes(include_bytes!("../icons/tray-color.png"))?;
        Ok(builder.icon(icon))
    }
}

const TRAY_ID: &str = "credbar-tray";

/// Builds the tray menu in the active language.
fn build_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    use crate::i18n::t;
    let settings = MenuItem::with_id(app, "settings", t("Ayarlar…", "Settings…"), true, Some("CmdOrCtrl+,"))?;
    let about = MenuItem::with_id(app, "about", t("Credbar Hakkında", "About Credbar"), true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", t("Çıkış", "Quit Credbar"), true, Some("CmdOrCtrl+Q"))?;
    let sep = PredefinedMenuItem::separator(app)?;
    Menu::with_items(app, &[&settings, &about, &sep, &quit])
}

/// Rebuilds the tray menu after the language changed.
pub fn refresh_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_menu(Some(build_menu(app)?))?;
    }
    Ok(())
}

pub fn create_tray<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let menu = build_menu(app)?;

    with_platform_icon(TrayIconBuilder::with_id(TRAY_ID))?
        .tooltip("Credbar")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "settings" => navigate(app, "settings"),
            "about" => navigate(app, "about"),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            let app = tray.app_handle();
            tauri_plugin_positioner::on_tray_event(app, &event);
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                toggle_panel(app);
            }
        })
        .build(app)?;
    Ok(())
}

/// Reveals a file in Finder / Explorer.
pub fn reveal_in_file_manager(path: &std::path::Path) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let result = std::process::Command::new("open").arg("-R").arg(path).spawn();
    #[cfg(target_os = "windows")]
    let result = std::process::Command::new("explorer").arg(format!("/select,{}", path.display())).spawn();
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let result = std::process::Command::new("xdg-open")
        .arg(path.parent().unwrap_or(path))
        .spawn();
    result.map(|_| ()).map_err(|_| crate::i18n::t("Dosya yöneticisi açılamadı.", "Could not open the file manager.").to_string())
}
