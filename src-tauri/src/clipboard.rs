//! Copying values to the clipboard with timed clearing.
//!
//! After `clear_after` seconds the clipboard is cleared **only if it still
//! contains the value we wrote**: if the user copied something else in the
//! meantime it is left untouched.

use std::time::Duration;

use tauri::{AppHandle, Runtime};
use tauri_plugin_clipboard_manager::ClipboardExt;
use zeroize::Zeroizing;

pub fn copy<R: Runtime>(app: &AppHandle<R>, value: Zeroizing<String>, clear_after_secs: u32) -> Result<(), String> {
    app.clipboard()
        .write_text(value.as_str())
        .map_err(|_| crate::i18n::t("Panoya yazılamadı.", "Could not write to the clipboard.").to_string())?;

    if clear_after_secs == 0 {
        return Ok(());
    }

    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(u64::from(clear_after_secs)));
        let still_ours = app
            .clipboard()
            .read_text()
            .map(|current| {
                let current = Zeroizing::new(current);
                constant_time_eq(current.as_bytes(), value.as_bytes())
            })
            .unwrap_or(false);
        if still_ours {
            let _ = app.clipboard().clear();
        }
        drop(value);
    });
    Ok(())
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

#[cfg(test)]
mod tests {
    use super::constant_time_eq;

    #[test]
    fn eq_works() {
        assert!(constant_time_eq(b"abc", b"abc"));
        assert!(!constant_time_eq(b"abc", b"abd"));
        assert!(!constant_time_eq(b"abc", b"ab"));
    }
}
