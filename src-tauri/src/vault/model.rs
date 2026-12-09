//! Vault data model. Mirrors `src/lib/types.ts` one-to-one.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use zeroize::Zeroize;

pub const VAULT_VERSION: u32 = 1;

/// Field names whose values are treated as secrets. They are never sent to
/// the frontend in summaries, never searched and are masked in the UI.
pub const SENSITIVE_FIELDS: &[&str] = &["password", "value", "text"];

pub fn is_sensitive(field: &str) -> bool {
    SENSITIVE_FIELDS.contains(&field)
}

pub fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

pub fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Vault {
    pub version: u32,
    pub updated_at: String,
    #[serde(default)]
    pub projects: Vec<Project>,
    #[serde(default)]
    pub settings: Settings,
}

impl Default for Vault {
    fn default() -> Self {
        Self {
            version: VAULT_VERSION,
            updated_at: now_iso(),
            projects: Vec::new(),
            settings: Settings::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    pub color: String,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub environments: Vec<Environment>,
}

impl Project {
    pub fn new(name: String, color: String) -> Self {
        let now = now_iso();
        Self {
            id: new_id(),
            name,
            color,
            created_at: now.clone(),
            updated_at: now,
            environments: vec![Environment::new("Dev".into(), EnvKind::Dev)],
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EnvKind {
    Dev,
    Staging,
    Prod,
    Custom,
}

impl EnvKind {
    /// Best-effort guess from a free-form environment name (used by CSV import).
    pub fn infer(name: &str) -> Self {
        let n = name.trim().to_lowercase();
        match n.as_str() {
            "dev" | "development" | "local" | "develop" => EnvKind::Dev,
            "staging" | "stage" | "stg" | "test" | "qa" | "uat" => EnvKind::Staging,
            "prod" | "production" | "live" | "prd" => EnvKind::Prod,
            _ => EnvKind::Custom,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Environment {
    pub id: String,
    pub name: String,
    pub kind: EnvKind,
    #[serde(default)]
    pub entries: Vec<Entry>,
}

impl Environment {
    pub fn new(name: String, kind: EnvKind) -> Self {
        Self { id: new_id(), name, kind, entries: Vec::new() }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EntryType {
    Account,
    Secret,
    Note,
}

impl EntryType {
    /// The field copied by Enter / the main copy action.
    pub fn primary_field(self) -> &'static str {
        match self {
            EntryType::Account => "password",
            EntryType::Secret => "value",
            EntryType::Note => "text",
        }
    }

    pub fn allowed_fields(self) -> &'static [&'static str] {
        match self {
            EntryType::Account => &["username", "password", "role", "url"],
            EntryType::Secret => &["value"],
            EntryType::Note => &["text"],
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            EntryType::Account => "account",
            EntryType::Secret => "secret",
            EntryType::Note => "note",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s.trim().to_lowercase().as_str() {
            "account" => Some(EntryType::Account),
            "secret" => Some(EntryType::Secret),
            "note" => Some(EntryType::Note),
            _ => None,
        }
    }
}

/// Entry field map. Values are wiped from memory when the map is dropped.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Fields(pub BTreeMap<String, String>);

impl Fields {
    pub fn get(&self, key: &str) -> Option<&String> {
        self.0.get(key)
    }
}

impl Drop for Fields {
    fn drop(&mut self) {
        for v in self.0.values_mut() {
            v.zeroize();
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub id: String,
    #[serde(rename = "type")]
    pub entry_type: EntryType,
    pub label: String,
    #[serde(default)]
    pub fields: Fields,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub pinned: bool,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub last_copied_at: Option<String>,
}

impl Entry {
    /// Keep only the fields that belong to this entry type and drop empty
    /// optional ones.
    pub fn normalize(&mut self) {
        let allowed = self.entry_type.allowed_fields();
        let mut clean = BTreeMap::new();
        for (k, v) in std::mem::take(&mut self.fields.0) {
            if allowed.contains(&k.as_str()) && (!v.is_empty() || is_sensitive(&k) || k == "username") {
                clean.insert(k, v);
            }
        }
        self.fields.0 = clean;
        self.label = self.label.trim().to_string();
        self.tags = self
            .tags
            .iter()
            .map(|t| t.trim().to_string())
            .filter(|t| !t.is_empty())
            .collect();
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// 0 disables automatic clipboard clearing.
    pub clipboard_clear_seconds: u32,
    pub global_shortcut: String,
    pub launch_at_login: bool,
    pub import_folder: Option<String>,
    pub mask_values: bool,
    pub last_project_id: Option<String>,
    pub last_environment_id: Option<String>,
    /// "auto" (follow the system), "tr" or "en".
    pub language: String,
    /// Hide the panel when it loses focus. When false it only closes with
    /// the ✕ button, Esc, the tray icon or the global shortcut.
    pub close_on_blur: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            clipboard_clear_seconds: 30,
            global_shortcut: crate::tray::DEFAULT_SHORTCUT.into(),
            launch_at_login: true,
            import_folder: None,
            mask_values: true,
            last_project_id: None,
            last_environment_id: None,
            language: "auto".into(),
            close_on_blur: true,
        }
    }
}

// ---------------------------------------------------------------------------
// Frontend-facing summaries (no sensitive values)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultSummary {
    pub projects: Vec<ProjectSummary>,
    pub settings: Settings,
    pub vault_path: String,
    /// Resolved UI language ("tr" or "en").
    pub locale: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummary {
    pub id: String,
    pub name: String,
    pub color: String,
    pub environments: Vec<EnvironmentSummary>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentSummary {
    pub id: String,
    pub name: String,
    pub kind: EnvKind,
    pub entries: Vec<EntrySummary>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EntrySummary {
    pub id: String,
    #[serde(rename = "type")]
    pub entry_type: EntryType,
    pub label: String,
    /// Non-sensitive fields only (username, role, url).
    pub fields: BTreeMap<String, String>,
    /// Names of sensitive fields that hold a non-empty value.
    pub secret_fields: Vec<String>,
    /// A non-secret prefix of a token such as `sk_test_` or `ghp_`, if any.
    pub hint: Option<String>,
    pub notes: String,
    pub tags: Vec<String>,
    pub pinned: bool,
    pub created_at: String,
    pub updated_at: String,
    pub last_copied_at: Option<String>,
}

/// Returns the conventional, non-secret prefix of an API token
/// (`sk_test_`, `pk_live_`, `ghp_`, `xoxb-`), never more than 10 chars and
/// never more than a third of the value.
pub fn token_prefix(value: &str) -> Option<String> {
    let max = 10.min(value.len() / 3);
    let head: String = value.chars().take(max).collect();
    let cut = head.rfind(['_', '-'])?;
    if cut == 0 {
        return None;
    }
    let prefix = &head[..=cut];
    if prefix.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-') {
        Some(prefix.to_string())
    } else {
        None
    }
}

impl From<&Entry> for EntrySummary {
    fn from(e: &Entry) -> Self {
        let mut fields = BTreeMap::new();
        let mut secret_fields = Vec::new();
        for (k, v) in &e.fields.0 {
            if is_sensitive(k) {
                if !v.is_empty() {
                    secret_fields.push(k.clone());
                }
            } else {
                fields.insert(k.clone(), v.clone());
            }
        }
        let hint = match e.entry_type {
            EntryType::Secret => e.fields.get("value").and_then(|v| token_prefix(v)),
            _ => None,
        };
        Self {
            id: e.id.clone(),
            entry_type: e.entry_type,
            label: e.label.clone(),
            fields,
            secret_fields,
            hint,
            notes: e.notes.clone(),
            tags: e.tags.clone(),
            pinned: e.pinned,
            created_at: e.created_at.clone(),
            updated_at: e.updated_at.clone(),
            last_copied_at: e.last_copied_at.clone(),
        }
    }
}

impl From<&Environment> for EnvironmentSummary {
    fn from(env: &Environment) -> Self {
        Self {
            id: env.id.clone(),
            name: env.name.clone(),
            kind: env.kind,
            entries: env.entries.iter().map(EntrySummary::from).collect(),
        }
    }
}

impl From<&Project> for ProjectSummary {
    fn from(p: &Project) -> Self {
        Self {
            id: p.id.clone(),
            name: p.name.clone(),
            color: p.color.clone(),
            environments: p.environments.iter().map(EnvironmentSummary::from).collect(),
        }
    }
}

/// Input shape for `upsert_entry`. `id` is absent for new entries.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntryInput {
    pub id: Option<String>,
    #[serde(rename = "type")]
    pub entry_type: EntryType,
    pub label: String,
    #[serde(default)]
    pub fields: Fields,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub pinned: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_prefix_detects_common_prefixes() {
        assert_eq!(token_prefix("sk_test_51HabcdefghijklmnopQRST").as_deref(), Some("sk_test_"));
        assert_eq!(token_prefix("ghp_abcdefghijklmnopqrstuvwxyz").as_deref(), Some("ghp_"));
        assert_eq!(token_prefix("short_x"), None);
        assert_eq!(token_prefix("noprefixatallhere1234"), None);
    }

    #[test]
    fn summary_strips_sensitive_fields() {
        let mut fields = BTreeMap::new();
        fields.insert("username".into(), "admin@test.com".into());
        fields.insert("password".into(), "S3cret!".into());
        let e = Entry {
            id: new_id(),
            entry_type: EntryType::Account,
            label: "Admin".into(),
            fields: Fields(fields),
            notes: String::new(),
            tags: vec![],
            pinned: false,
            created_at: now_iso(),
            updated_at: now_iso(),
            last_copied_at: None,
        };
        let s = EntrySummary::from(&e);
        let json = serde_json::to_string(&s).unwrap();
        assert!(!json.contains("S3cret!"));
        assert!(json.contains("admin@test.com"));
        assert_eq!(s.secret_fields, vec!["password".to_string()]);
    }

    #[test]
    fn close_on_blur_defaults_on_for_old_vaults() {
        assert!(Settings::default().close_on_blur);
        // Settings saved before this option existed have no such key.
        let old: Settings = serde_json::from_str(r#"{"clipboardClearSeconds":30,"language":"tr"}"#).unwrap();
        assert!(old.close_on_blur);
        assert_eq!(old.language, "tr");
        let off: Settings = serde_json::from_str(r#"{"closeOnBlur":false}"#).unwrap();
        assert!(!off.close_on_blur);
    }

    #[test]
    fn json_shape_matches_spec() {
        let v = Vault::default();
        let json = serde_json::to_value(&v).unwrap();
        assert!(json.get("updatedAt").is_some());
        assert_eq!(json["settings"]["globalShortcut"], crate::tray::DEFAULT_SHORTCUT);
        assert_eq!(json["settings"]["clipboardClearSeconds"], 30);
    }
}
