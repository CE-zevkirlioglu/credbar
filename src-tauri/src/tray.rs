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
    /// macOS: distance (points) from the screen's right edge to the tray
    /// icon at the last click, so shortcut opens land under the icon too.
    #[cfg(target_os = "macos")]
    tray_offset_from_right: Mutex<Option<f64>>,
}

/// Where to put the panel when it opens.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Anchor {
    /// Opened by clicking the tray icon: centre the panel on the cursor.
    TrayClick,
    /// Opened by the shortcut, a second launch, etc.
    Remembered,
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
            make_panel(&win);
        }
    }
    #[cfg(not(target_os = "macos"))]
    if let Some(win) = app.get_webview_window(PANEL) {
        let _ = win.set_shadow(false);
    }
}

#[cfg(target_os = "macos")]
tauri_nspanel::tauri_panel! {
    panel!(CredbarPanel {
        config: {
            can_become_key_window: true,
            is_floating_panel: true
        }
    })
}

/// A normal window belongs to one Space, and showing it activates the app,
/// which makes macOS leave a full-screen app and jump to the desktop.
/// As a non-activating NSPanel that joins every Space as a full-screen
/// auxiliary window, the panel opens on top of whatever is on screen.
#[cfg(target_os = "macos")]
fn make_panel<R: Runtime>(win: &WebviewWindow<R>) {
    use tauri_nspanel::objc2_app_kit::NSWindowStyleMask;
    use tauri_nspanel::{CollectionBehavior, PanelLevel, WebviewWindowExt};

    let Ok(panel) = win.to_panel::<CredbarPanel<R>>() else { return };
    panel.set_level(PanelLevel::Floating.value());
    let _ = panel.set_style_mask(panel.as_panel().styleMask() | NSWindowStyleMask::NonactivatingPanel);
    panel.set_hides_on_deactivate(false);
    panel.set_collection_behavior(
        CollectionBehavior::new()
            .can_join_all_spaces()
            .full_screen_auxiliary()
            .stationary()
            .ignores_cycle()
            .value(),
    );
}

/// Registers plugins only one platform needs.
pub fn platform_plugins<R: Runtime>(builder: tauri::Builder<R>) -> tauri::Builder<R> {
    #[cfg(target_os = "macos")]
    let builder = builder.plugin(tauri_nspanel::init());
    builder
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
    show_panel_with(app, Anchor::Remembered);
}

fn show_panel_with<R: Runtime>(app: &AppHandle<R>, anchor: Anchor) {
    // Callers include the single-instance handler, which may not run on the
    // main thread; window and panel calls must.
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || show_panel_now(&handle, anchor));
}

fn show_panel_now<R: Runtime>(app: &AppHandle<R>, anchor: Anchor) {
    let Some(win) = panel(app) else { return };
    place_panel(app, &win, anchor);
    present(app, &win);
    let _ = app.emit(EVENT_PANEL_SHOWN, ());
}

/// macOS: positions in AppKit points on the screen under the cursor, right
/// below the menu bar. The positioner plugin works in physical pixels, which
/// put the panel on the wrong screen or off screen when displays have
/// different scale factors, and on top of the menu bar.
#[cfg(target_os = "macos")]
fn place_panel<R: Runtime>(app: &AppHandle<R>, win: &WebviewWindow<R>, anchor: Anchor) {
    use tauri_nspanel::objc2::MainThreadMarker;
    use tauri_nspanel::objc2_app_kit::{NSEvent, NSScreen, NSStatusBar};
    use tauri_nspanel::{ManagerExt, NSPoint};

    const MARGIN: f64 = 8.0;
    let (Some(mtm), Ok(panel)) = (MainThreadMarker::new(), app.get_webview_panel(PANEL)) else {
        let _ = win.move_window(FALLBACK_POSITION);
        return;
    };
    let ns_panel = panel.as_panel();
    let mouse = NSEvent::mouseLocation();
    let screens = NSScreen::screens(mtm);
    let screen = screens
        .iter()
        .find(|s| {
            let f = s.frame();
            mouse.x >= f.origin.x && mouse.x < f.origin.x + f.size.width && mouse.y >= f.origin.y && mouse.y <= f.origin.y + f.size.height
        })
        .or_else(|| NSScreen::mainScreen(mtm));
    let Some(screen) = screen else { return };

    let frame = screen.frame();
    let visible = screen.visibleFrame();
    let frame_right = frame.origin.x + frame.size.width;
    let frame_top = frame.origin.y + frame.size.height;
    // On a full-screen Space the menu bar is hidden and the visible frame
    // reaches the top; keep clear of where the menu bar slides in.
    let menu_bar = (frame_top - (visible.origin.y + visible.size.height)).max(NSStatusBar::systemStatusBar().thickness());
    let width = ns_panel.frame().size.width;

    let state = app.state::<PanelState>();
    let centre = match anchor {
        Anchor::TrayClick => {
            if let Ok(mut offset) = state.tray_offset_from_right.lock() {
                *offset = Some(frame_right - mouse.x);
            }
            Some(mouse.x)
        }
        Anchor::Remembered => state.tray_offset_from_right.lock().ok().and_then(|o| *o).map(|o| frame_right - o),
    };
    let min_x = visible.origin.x + MARGIN;
    let max_x = (visible.origin.x + visible.size.width - width - MARGIN).max(min_x);
    let x = centre.map_or(max_x, |c| c - width / 2.0).clamp(min_x, max_x);
    ns_panel.setFrameTopLeftPoint(NSPoint::new(x, frame_top - menu_bar));
}

#[cfg(not(target_os = "macos"))]
fn place_panel<R: Runtime>(_app: &AppHandle<R>, win: &WebviewWindow<R>, _anchor: Anchor) {
    if win.move_window(Position::TrayCenter).is_err() {
        // Tray position unknown yet (e.g. opened via the global shortcut
        // before the icon was ever clicked).
        let _ = win.move_window(FALLBACK_POSITION);
    }
    keep_in_work_area(win);
}

/// Never let the panel cover a taskbar at the top of the screen.
#[cfg(not(target_os = "macos"))]
fn keep_in_work_area<R: Runtime>(win: &WebviewWindow<R>) {
    let (Ok(pos), Ok(Some(monitor))) = (win.outer_position(), win.current_monitor()) else { return };
    let top = monitor.work_area().position.y;
    if pos.y < top {
        let _ = win.set_position(tauri::PhysicalPosition::new(pos.x, top));
    }
}

#[cfg(target_os = "macos")]
fn present<R: Runtime>(app: &AppHandle<R>, win: &WebviewWindow<R>) {
    use tauri_nspanel::ManagerExt;
    match app.get_webview_panel(PANEL) {
        // Key window without activating the app, so a full-screen app stays put.
        Ok(panel) => {
            panel.order_front_regardless();
            panel.make_key_window();
        }
        Err(_) => {
            let _ = win.show();
            let _ = win.set_focus();
        }
    }
}

#[cfg(not(target_os = "macos"))]
fn present<R: Runtime>(_app: &AppHandle<R>, win: &WebviewWindow<R>) {
    let _ = win.show();
    let _ = win.set_focus();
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
        show_panel_with(app, Anchor::TrayClick);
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
