//! Watches the user's import folder. When a `.json`, `.csv` or `.env` file
//! appears, the panel is shown and the frontend asks whether to import it.
//! Imported files are moved into an `imported/` subfolder, never deleted.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use notify::event::{CreateKind, ModifyKind, RenameMode};
use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime};

use crate::import_export::ImportFormat;

pub const EVENT_FILE_DETECTED: &str = "import-file-detected";
pub const IMPORTED_DIR: &str = "imported";

#[derive(Default)]
pub struct WatcherState {
    watcher: Mutex<Option<RecommendedWatcher>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DetectedFile {
    path: String,
    file_name: String,
}

fn is_candidate(path: &Path) -> bool {
    path.is_file() && ImportFormat::detect(path).is_some()
}

/// (Re)starts watching `folder`, or stops watching when `None`.
pub fn watch<R: Runtime>(app: &AppHandle<R>, folder: Option<&str>) -> Result<(), String> {
    let state = app.state::<WatcherState>();
    let mut slot = state.watcher.lock().map_err(|_| crate::i18n::t("İzleyici kilitlenemedi.", "Could not lock the folder watcher.").to_string())?;
    *slot = None; // drops (and stops) any previous watcher

    let Some(folder) = folder.filter(|f| !f.trim().is_empty()) else {
        return Ok(());
    };
    let folder = PathBuf::from(folder);
    if !folder.is_dir() {
        return Err(crate::i18n::t("İçe aktarma klasörü bulunamadı.", "Import folder not found.").into());
    }

    let handle = app.clone();
    let recent: Mutex<HashMap<PathBuf, Instant>> = Mutex::new(HashMap::new());
    let mut watcher = notify::recommended_watcher(move |res: notify::Result<Event>| {
        let Ok(event) = res else { return };
        let relevant = matches!(
            event.kind,
            EventKind::Create(CreateKind::File | CreateKind::Any)
                | EventKind::Modify(ModifyKind::Name(RenameMode::To | RenameMode::Any | RenameMode::Both))
                | EventKind::Modify(ModifyKind::Data(_))
        );
        if !relevant {
            return;
        }
        for path in event.paths {
            if !is_candidate(&path) {
                continue;
            }
            // Debounce: editors and Finder emit several events per drop.
            if let Ok(mut seen) = recent.lock() {
                let now = Instant::now();
                seen.retain(|_, t| now.duration_since(*t) < Duration::from_secs(10));
                if seen.contains_key(&path) {
                    continue;
                }
                seen.insert(path.clone(), now);
            }
            let payload = DetectedFile {
                file_name: path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
                path: path.to_string_lossy().into_owned(),
            };
            crate::tray::show_panel(&handle);
            let _ = handle.emit(EVENT_FILE_DETECTED, payload);
        }
    })
    .map_err(|_| crate::i18n::t("Klasör izleyici başlatılamadı.", "Could not start the folder watcher.").to_string())?;

    watcher
        .watch(&folder, RecursiveMode::NonRecursive)
        .map_err(|_| crate::i18n::t("Klasör izlenemiyor.", "Could not watch the folder.").to_string())?;
    *slot = Some(watcher);
    Ok(())
}

/// Moves an imported file to `<its folder>/imported/`, keeping the name
/// unique. Returns the new path.
pub fn move_to_imported(path: &Path) -> std::io::Result<PathBuf> {
    let parent = path.parent().ok_or_else(|| std::io::Error::other("no parent folder"))?;
    let dir = parent.join(IMPORTED_DIR);
    std::fs::create_dir_all(&dir)?;
    let name = path.file_name().ok_or_else(|| std::io::Error::other("no file name"))?;
    let mut dest = dir.join(name);
    if dest.exists() {
        let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S");
        dest = dir.join(format!("{stamp}-{}", name.to_string_lossy()));
    }
    std::fs::rename(path, &dest)?;
    Ok(dest)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn moves_into_imported_folder_without_deleting() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("staging.env");
        std::fs::write(&file, "A=1").unwrap();
        let dest = move_to_imported(&file).unwrap();
        assert!(!file.exists());
        assert_eq!(std::fs::read_to_string(&dest).unwrap(), "A=1");
        assert!(dest.starts_with(dir.path().join(IMPORTED_DIR)));

        std::fs::write(&file, "A=2").unwrap();
        let dest2 = move_to_imported(&file).unwrap();
        assert_ne!(dest, dest2, "name collisions get a timestamp prefix");
    }
}
