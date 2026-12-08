//! Minimal Turkish/English localisation for strings produced on the Rust side
//! (tray menu and error messages). The frontend has its own dictionaries.

use std::fmt::Display;
use std::sync::atomic::{AtomicBool, Ordering};

static ENGLISH: AtomicBool = AtomicBool::new(false);

/// Resolves a language preference ("auto", "tr", "en") to a concrete locale.
pub fn resolve(pref: &str) -> &'static str {
    match pref {
        "tr" => "tr",
        "en" => "en",
        _ => system_locale(),
    }
}

fn system_locale() -> &'static str {
    match sys_locale::get_locale() {
        Some(l) if l.to_lowercase().starts_with("tr") => "tr",
        _ => "en",
    }
}

/// Makes `pref` the active language and returns the resolved locale.
pub fn apply(pref: &str) -> &'static str {
    let locale = resolve(pref);
    ENGLISH.store(locale == "en", Ordering::Relaxed);
    locale
}

pub fn current() -> &'static str {
    if ENGLISH.load(Ordering::Relaxed) {
        "en"
    } else {
        "tr"
    }
}

/// Picks the string for the active language.
pub fn t(tr: &'static str, en: &'static str) -> &'static str {
    if ENGLISH.load(Ordering::Relaxed) {
        en
    } else {
        tr
    }
}

/// Like [`t`], replacing the first `{}` with `arg`.
pub fn tf(tr: &'static str, en: &'static str, arg: impl Display) -> String {
    t(tr, en).replacen("{}", &arg.to_string(), 1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn explicit_preferences_resolve() {
        assert_eq!(resolve("tr"), "tr");
        assert_eq!(resolve("en"), "en");
        assert!(matches!(resolve("auto"), "tr" | "en"));
    }

    #[test]
    fn tf_substitutes() {
        // The global is Turkish unless a test switches it; don't switch it here
        // so parallel tests stay deterministic.
        let s = tf("{} bulunamadı.", "{} not found.", "Proje");
        assert!(s == "Proje bulunamadı." || s == "Proje not found.");
    }
}
