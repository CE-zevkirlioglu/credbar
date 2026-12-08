//! In-memory vault plus the operations the UI performs on it. Every mutation
//! is persisted immediately through [`Storage`].

pub mod crypto;
pub mod keystore;
pub mod model;
pub mod storage;

use std::path::PathBuf;

use zeroize::Zeroizing;

use self::crypto::VaultKey;
use self::keystore::{KeyStore, KeyStoreError};
use self::model::*;
use self::storage::{Storage, StorageError};

#[derive(Debug, thiserror::Error)]
pub enum VaultError {
    #[error("{0}")]
    Storage(#[from] StorageError),
    #[error("{0}")]
    KeyStore(#[from] KeyStoreError),
    #[error("{}", crate::i18n::tf("{} bulunamadı.", "{} not found.", .0))]
    NotFound(&'static str),
    #[error("{0}")]
    Invalid(String),
}

pub type VResult<T> = Result<T, VaultError>;

pub struct VaultService {
    storage: Storage,
    key: VaultKey,
    pub vault: Vault,
}

impl VaultService {
    /// Opens the vault in `dir`, creating key and file on first run.
    /// Returns the service and whether this was a first run.
    pub fn open(dir: impl Into<PathBuf>, keystore: &dyn KeyStore) -> VResult<(Self, bool)> {
        let storage = Storage::new(dir);
        let existed = storage.exists();
        let key = keystore.load_or_create(!existed)?;
        let (vault, first_run) = match storage.load(&key)? {
            Some(v) => (v, false),
            None => (Vault::default(), true),
        };
        let mut svc = Self { storage, key, vault };
        if first_run {
            svc.persist()?;
        }
        Ok((svc, first_run))
    }

    pub fn path(&self) -> PathBuf {
        self.storage.path()
    }

    pub fn persist(&mut self) -> VResult<()> {
        self.vault.updated_at = now_iso();
        self.storage.save(&self.key, &self.vault)?;
        Ok(())
    }

    pub fn summary(&self) -> VaultSummary {
        VaultSummary {
            projects: self.vault.projects.iter().map(ProjectSummary::from).collect(),
            settings: self.vault.settings.clone(),
            vault_path: self.path().to_string_lossy().into_owned(),
            locale: crate::i18n::current().into(),
        }
    }

    // ---------------------------------------------------------------- lookups

    fn project_idx(&self, id: &str) -> VResult<usize> {
        self.vault.projects.iter().position(|p| p.id == id).ok_or(VaultError::NotFound(crate::i18n::t("Proje", "Project")))
    }

    fn env_idx(&self, id: &str) -> VResult<(usize, usize)> {
        for (pi, p) in self.vault.projects.iter().enumerate() {
            if let Some(ei) = p.environments.iter().position(|e| e.id == id) {
                return Ok((pi, ei));
            }
        }
        Err(VaultError::NotFound(crate::i18n::t("Ortam", "Environment")))
    }

    fn entry_idx(&self, id: &str) -> VResult<(usize, usize, usize)> {
        for (pi, p) in self.vault.projects.iter().enumerate() {
            for (ei, e) in p.environments.iter().enumerate() {
                if let Some(ii) = e.entries.iter().position(|x| x.id == id) {
                    return Ok((pi, ei, ii));
                }
            }
        }
        Err(VaultError::NotFound(crate::i18n::t("Kayıt", "Entry")))
    }

    pub fn entry(&self, id: &str) -> VResult<&Entry> {
        let (p, e, i) = self.entry_idx(id)?;
        Ok(&self.vault.projects[p].environments[e].entries[i])
    }

    fn touch_project(&mut self, pi: usize) {
        self.vault.projects[pi].updated_at = now_iso();
    }

    // --------------------------------------------------------------- projects

    pub fn create_project(&mut self, name: &str, color: &str) -> VResult<ProjectSummary> {
        let name = clean_name(name, crate::i18n::t("Proje adı", "Project name"))?;
        let project = Project::new(name, sanitize_color(color));
        let summary = ProjectSummary::from(&project);
        self.vault.projects.push(project);
        self.persist()?;
        Ok(summary)
    }

    pub fn rename_project(&mut self, id: &str, name: &str) -> VResult<()> {
        let name = clean_name(name, crate::i18n::t("Proje adı", "Project name"))?;
        let pi = self.project_idx(id)?;
        self.vault.projects[pi].name = name;
        self.touch_project(pi);
        self.persist()
    }

    pub fn set_project_color(&mut self, id: &str, color: &str) -> VResult<()> {
        let pi = self.project_idx(id)?;
        self.vault.projects[pi].color = sanitize_color(color);
        self.touch_project(pi);
        self.persist()
    }

    pub fn delete_project(&mut self, id: &str) -> VResult<()> {
        let pi = self.project_idx(id)?;
        self.vault.projects.remove(pi);
        if self.vault.settings.last_project_id.as_deref() == Some(id) {
            self.vault.settings.last_project_id = None;
            self.vault.settings.last_environment_id = None;
        }
        self.persist()
    }

    // ----------------------------------------------------------- environments

    pub fn create_environment(&mut self, project_id: &str, name: &str, kind: EnvKind) -> VResult<EnvironmentSummary> {
        let name = clean_name(name, crate::i18n::t("Ortam adı", "Environment name"))?;
        let pi = self.project_idx(project_id)?;
        let env = Environment::new(name, kind);
        let summary = EnvironmentSummary::from(&env);
        self.vault.projects[pi].environments.push(env);
        self.touch_project(pi);
        self.persist()?;
        Ok(summary)
    }

    pub fn update_environment(&mut self, id: &str, name: &str, kind: Option<EnvKind>) -> VResult<()> {
        let name = clean_name(name, crate::i18n::t("Ortam adı", "Environment name"))?;
        let (pi, ei) = self.env_idx(id)?;
        let env = &mut self.vault.projects[pi].environments[ei];
        env.name = name;
        if let Some(k) = kind {
            env.kind = k;
        }
        self.touch_project(pi);
        self.persist()
    }

    pub fn delete_environment(&mut self, id: &str) -> VResult<()> {
        let (pi, ei) = self.env_idx(id)?;
        if self.vault.projects[pi].environments.len() <= 1 {
            return Err(VaultError::Invalid(crate::i18n::t("Bir projede en az bir ortam bulunmalı.", "A project needs at least one environment.").into()));
        }
        self.vault.projects[pi].environments.remove(ei);
        self.touch_project(pi);
        self.persist()
    }

    // ---------------------------------------------------------------- entries

    pub fn upsert_entry(&mut self, environment_id: &str, input: EntryInput) -> VResult<EntrySummary> {
        let label = input.label.trim();
        if label.is_empty() {
            return Err(VaultError::Invalid(crate::i18n::t("Kayıt adı boş olamaz.", "Entry name cannot be empty.").into()));
        }
        let now = now_iso();
        let (pi, ei) = self.env_idx(environment_id)?;

        let summary = match input.id.as_deref().filter(|s| !s.is_empty()) {
            Some(id) => {
                let (spi, sei, sii) = self.entry_idx(id)?;
                let mut entry = self.vault.projects[spi].environments[sei].entries.remove(sii);
                entry.entry_type = input.entry_type;
                entry.label = input.label.clone();
                entry.fields = input.fields.clone();
                entry.notes = input.notes.clone();
                entry.tags = input.tags.clone();
                entry.pinned = input.pinned;
                entry.updated_at = now;
                entry.normalize();
                let s = EntrySummary::from(&entry);
                // Saving into a different environment moves the entry there.
                if (spi, sei) == (pi, ei) {
                    self.vault.projects[pi].environments[ei].entries.insert(sii, entry);
                } else {
                    self.vault.projects[pi].environments[ei].entries.push(entry);
                }
                s
            }
            None => {
                let mut entry = Entry {
                    id: new_id(),
                    entry_type: input.entry_type,
                    label: input.label.clone(),
                    fields: input.fields.clone(),
                    notes: input.notes.clone(),
                    tags: input.tags.clone(),
                    pinned: input.pinned,
                    created_at: now.clone(),
                    updated_at: now,
                    last_copied_at: None,
                };
                entry.normalize();
                let s = EntrySummary::from(&entry);
                self.vault.projects[pi].environments[ei].entries.push(entry);
                s
            }
        };
        self.touch_project(pi);
        self.persist()?;
        Ok(summary)
    }

    pub fn delete_entry(&mut self, id: &str) -> VResult<()> {
        let (pi, ei, ii) = self.entry_idx(id)?;
        self.vault.projects[pi].environments[ei].entries.remove(ii);
        self.touch_project(pi);
        self.persist()
    }

    pub fn move_entry(&mut self, id: &str, target_environment_id: &str) -> VResult<()> {
        let (tpi, tei) = self.env_idx(target_environment_id)?;
        let (pi, ei, ii) = self.entry_idx(id)?;
        if (pi, ei) == (tpi, tei) {
            return Ok(());
        }
        let mut entry = self.vault.projects[pi].environments[ei].entries.remove(ii);
        entry.updated_at = now_iso();
        self.vault.projects[tpi].environments[tei].entries.push(entry);
        self.touch_project(pi);
        self.touch_project(tpi);
        self.persist()
    }

    pub fn duplicate_entry(&mut self, id: &str) -> VResult<EntrySummary> {
        let (pi, ei, ii) = self.entry_idx(id)?;
        let now = now_iso();
        let mut copy = self.vault.projects[pi].environments[ei].entries[ii].clone();
        copy.id = new_id();
        copy.label = format!("{} (kopya)", copy.label);
        copy.pinned = false;
        copy.created_at = now.clone();
        copy.updated_at = now;
        copy.last_copied_at = None;
        let s = EntrySummary::from(&copy);
        self.vault.projects[pi].environments[ei].entries.insert(ii + 1, copy);
        self.touch_project(pi);
        self.persist()?;
        Ok(s)
    }

    pub fn toggle_pin(&mut self, id: &str) -> VResult<bool> {
        let (pi, ei, ii) = self.entry_idx(id)?;
        let entry = &mut self.vault.projects[pi].environments[ei].entries[ii];
        entry.pinned = !entry.pinned;
        let pinned = entry.pinned;
        self.persist()?;
        Ok(pinned)
    }

    /// Returns a single field value (sensitive or not) without exposing the entry.
    pub fn field_value(&self, entry_id: &str, field: &str) -> VResult<Zeroizing<String>> {
        let entry = self.entry(entry_id)?;
        let field = if field == "primary" { entry.entry_type.primary_field() } else { field };
        match entry.fields.get(field) {
            Some(v) if !v.is_empty() => Ok(Zeroizing::new(v.clone())),
            _ => Err(VaultError::NotFound(crate::i18n::t("Alan", "Field"))),
        }
    }

    /// All fields of an entry as `key: value` lines, for "copy all".
    pub fn all_fields_text(&self, entry_id: &str) -> VResult<Zeroizing<String>> {
        let entry = self.entry(entry_id)?;
        let order: &[(&str, &str)] = match entry.entry_type {
            EntryType::Account => &[("url", "URL"), ("username", "Kullanıcı"), ("password", "Şifre"), ("role", "Rol")],
            EntryType::Secret => &[("value", "Değer")],
            EntryType::Note => &[("text", "Not")],
        };
        let mut out = Zeroizing::new(String::new());
        out.push_str(&entry.label);
        for (k, title) in order {
            if let Some(v) = entry.fields.get(k).filter(|v| !v.is_empty()) {
                out.push('\n');
                out.push_str(title);
                out.push_str(": ");
                out.push_str(v);
            }
        }
        if !entry.notes.trim().is_empty() {
            out.push_str(crate::i18n::t("\nNotlar: ", "\nNotes: "));
            out.push_str(entry.notes.trim());
        }
        Ok(out)
    }

    pub fn mark_copied(&mut self, entry_id: &str) -> VResult<()> {
        let (pi, ei, ii) = self.entry_idx(entry_id)?;
        self.vault.projects[pi].environments[ei].entries[ii].last_copied_at = Some(now_iso());
        self.persist()
    }

    pub fn update_settings(&mut self, settings: Settings) -> VResult<Settings> {
        let mut s = settings;
        s.global_shortcut = s.global_shortcut.trim().to_string();
        self.vault.settings = s;
        self.persist()?;
        Ok(self.vault.settings.clone())
    }

    pub fn set_last_selection(&mut self, project_id: Option<String>, environment_id: Option<String>) -> VResult<()> {
        let s = &mut self.vault.settings;
        if s.last_project_id == project_id && s.last_environment_id == environment_id {
            return Ok(());
        }
        s.last_project_id = project_id;
        s.last_environment_id = environment_id;
        self.persist()
    }
}

fn clean_name(name: &str, what: &str) -> VResult<String> {
    let n = name.trim();
    if n.is_empty() {
        return Err(VaultError::Invalid(crate::i18n::tf("{} boş olamaz.", "{} cannot be empty.", what)));
    }
    if n.chars().count() > 80 {
        return Err(VaultError::Invalid(crate::i18n::tf("{} en fazla 80 karakter olabilir.", "{} can be at most 80 characters.", what)));
    }
    Ok(n.to_string())
}

pub fn sanitize_color(color: &str) -> String {
    let c = color.trim();
    let valid = c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|ch| ch.is_ascii_hexdigit());
    if valid { c.to_uppercase() } else { "#6366F1".into() }
}

#[cfg(test)]
mod tests {
    use super::keystore::MemoryKeyStore;
    use super::*;
    use std::collections::BTreeMap;
    use std::path::Path;

    fn open(dir: &Path, ks: &MemoryKeyStore) -> VaultService {
        VaultService::open(dir, ks).unwrap().0
    }

    fn account(label: &str, user: &str, pass: &str) -> EntryInput {
        let mut f = BTreeMap::new();
        f.insert("username".into(), user.into());
        f.insert("password".into(), pass.into());
        EntryInput {
            id: None,
            entry_type: EntryType::Account,
            label: label.into(),
            fields: Fields(f),
            notes: String::new(),
            tags: vec![],
            pinned: false,
        }
    }

    #[test]
    fn data_survives_restart() {
        let dir = tempfile::tempdir().unwrap();
        let ks = MemoryKeyStore(Default::default());
        let (mut svc, first) = VaultService::open(dir.path(), &ks).unwrap();
        assert!(first);
        let p = svc.create_project("X Projesi", "#6366f1").unwrap();
        assert_eq!(p.environments.len(), 1, "new projects get a Dev environment");
        assert_eq!(p.environments[0].kind, EnvKind::Dev);
        let env = p.environments[0].id.clone();
        let e = svc.upsert_entry(&env, account("Admin", "admin@test.com", "pw1")).unwrap();
        drop(svc);

        let (svc2, first2) = VaultService::open(dir.path(), &ks).unwrap();
        assert!(!first2);
        assert_eq!(svc2.vault.projects[0].color, "#6366F1");
        assert_eq!(svc2.field_value(&e.id, "password").unwrap().as_str(), "pw1");
        assert_eq!(svc2.field_value(&e.id, "primary").unwrap().as_str(), "pw1");
    }

    #[test]
    fn missing_key_with_existing_vault_is_an_error() {
        let dir = tempfile::tempdir().unwrap();
        let ks = MemoryKeyStore(Default::default());
        open(dir.path(), &ks);
        let empty = MemoryKeyStore(Default::default());
        assert!(VaultService::open(dir.path(), &empty).is_err());
    }

    #[test]
    fn entry_lifecycle() {
        let dir = tempfile::tempdir().unwrap();
        let ks = MemoryKeyStore(Default::default());
        let mut svc = open(dir.path(), &ks);
        let p = svc.create_project("P", "#000000").unwrap();
        let dev = p.environments[0].id.clone();
        let prod = svc.create_environment(&p.id, "Prod", EnvKind::Prod).unwrap().id;

        let e = svc.upsert_entry(&dev, account("Admin", "a@b.c", "x")).unwrap();
        assert!(svc.toggle_pin(&e.id).unwrap());
        let dup = svc.duplicate_entry(&e.id).unwrap();
        assert_eq!(dup.label, "Admin (kopya)");
        assert!(!dup.pinned);

        svc.move_entry(&dup.id, &prod).unwrap();
        assert_eq!(svc.vault.projects[0].environments[1].entries.len(), 1);

        let mut edit = account("Admin 2", "a@b.c", "y");
        edit.id = Some(e.id.clone());
        svc.upsert_entry(&dev, edit).unwrap();
        assert_eq!(svc.entry(&e.id).unwrap().label, "Admin 2");
        assert_eq!(svc.field_value(&e.id, "password").unwrap().as_str(), "y");

        svc.delete_entry(&e.id).unwrap();
        assert!(svc.entry(&e.id).is_err());
        assert!(svc.delete_environment(&dev).is_ok());
        assert!(svc.delete_environment(&prod).is_err(), "last environment cannot be deleted");
    }

    #[test]
    fn normalize_drops_foreign_fields() {
        let dir = tempfile::tempdir().unwrap();
        let ks = MemoryKeyStore(Default::default());
        let mut svc = open(dir.path(), &ks);
        let p = svc.create_project("P", "#000000").unwrap();
        let mut input = account("Key", "u", "p");
        input.entry_type = EntryType::Secret;
        input.fields.0.insert("value".into(), "sk_test_51Habcdefghijklmnop".into());
        let s = svc.upsert_entry(&p.environments[0].id, input).unwrap();
        let stored = svc.entry(&s.id).unwrap();
        assert_eq!(stored.fields.0.keys().collect::<Vec<_>>(), vec!["value"]);
        assert_eq!(s.hint.as_deref(), Some("sk_test_"));
    }
}
