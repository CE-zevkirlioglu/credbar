//! Atomic, encrypted reading and writing of the vault file.
//!
//! Save sequence: encrypt → write `vault.credbar.tmp` → fsync → copy the
//! current file to `vault.credbar.bak` → rename tmp over the vault file.

use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};

use zeroize::Zeroizing;

use super::crypto::{self, CryptoError, KEY_LEN};
use super::model::Vault;

pub const FILE_NAME: &str = "vault.credbar";

#[derive(Debug, thiserror::Error)]
pub enum StorageError {
    #[error("{}", crate::i18n::tf("Vault dosyası okunamadı/yazılamadı: {}", "Could not read/write the vault file: {}", .0))]
    Io(#[from] std::io::Error),
    #[error("{0}")]
    Crypto(#[from] CryptoError),
    #[error("{}", crate::i18n::t("Vault verisi okunamadı (geçersiz yapı).", "Could not read the vault data (invalid structure)."))]
    Parse,
}

pub struct Storage {
    dir: PathBuf,
}

impl Storage {
    pub fn new(dir: impl Into<PathBuf>) -> Self {
        Self { dir: dir.into() }
    }

    pub fn path(&self) -> PathBuf {
        self.dir.join(FILE_NAME)
    }

    fn tmp_path(&self) -> PathBuf {
        self.dir.join(format!("{FILE_NAME}.tmp"))
    }

    pub fn backup_path(&self) -> PathBuf {
        self.dir.join(format!("{FILE_NAME}.bak"))
    }

    pub fn exists(&self) -> bool {
        self.path().is_file()
    }

    /// Loads and decrypts the vault. Returns `Ok(None)` when no file exists yet.
    pub fn load(&self, key: &[u8; KEY_LEN]) -> Result<Option<Vault>, StorageError> {
        let path = self.path();
        if !path.is_file() {
            return Ok(None);
        }
        let data = fs::read(&path)?;
        let plaintext = crypto::decrypt(key, &data)?;
        let vault: Vault = serde_json::from_slice(&plaintext).map_err(|_| StorageError::Parse)?;
        Ok(Some(vault))
    }

    pub fn save(&self, key: &[u8; KEY_LEN], vault: &Vault) -> Result<(), StorageError> {
        fs::create_dir_all(&self.dir)?;
        let plaintext = Zeroizing::new(serde_json::to_vec(vault).map_err(|_| StorageError::Parse)?);
        let encrypted = crypto::encrypt(key, &plaintext)?;
        drop(plaintext);

        let tmp = self.tmp_path();
        write_synced(&tmp, &encrypted)?;

        let path = self.path();
        if path.is_file() {
            fs::copy(&path, self.backup_path())?;
        }
        fs::rename(&tmp, &path)?;
        sync_dir(&self.dir);
        Ok(())
    }
}

fn write_synced(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut f = File::create(path)?;
    f.write_all(bytes)?;
    f.sync_all()?;
    restrict_permissions(path);
    Ok(())
}

#[cfg(unix)]
fn restrict_permissions(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
}

#[cfg(not(unix))]
fn restrict_permissions(_path: &Path) {}

#[cfg(unix)]
fn sync_dir(dir: &Path) {
    if let Ok(d) = File::open(dir) {
        let _ = d.sync_all();
    }
}

#[cfg(not(unix))]
fn sync_dir(_dir: &Path) {}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::crypto::generate_key;
    use crate::vault::model::{Entry, EntryType, Fields, Project};

    fn sample_vault() -> Vault {
        let mut v = Vault::default();
        let mut p = Project::new("X Projesi".into(), "#6366F1".into());
        let mut fields = std::collections::BTreeMap::new();
        fields.insert("username".into(), "admin@test.com".into());
        fields.insert("password".into(), "S3cret-Very-Unique!".into());
        p.environments[0].entries.push(Entry {
            id: "e1".into(),
            entry_type: EntryType::Account,
            label: "Admin kullanıcı".into(),
            fields: Fields(fields),
            notes: String::new(),
            tags: vec!["admin".into()],
            pinned: false,
            created_at: "2026-01-01T00:00:00Z".into(),
            updated_at: "2026-01-01T00:00:00Z".into(),
            last_copied_at: None,
        });
        v.projects.push(p);
        v
    }

    #[test]
    fn save_then_load_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let storage = Storage::new(dir.path());
        let key = generate_key();
        assert!(storage.load(&key).unwrap().is_none());

        storage.save(&key, &sample_vault()).unwrap();
        let loaded = storage.load(&key).unwrap().unwrap();
        assert_eq!(loaded.projects[0].name, "X Projesi");
        assert_eq!(
            loaded.projects[0].environments[0].entries[0].fields.get("password").unwrap(),
            "S3cret-Very-Unique!"
        );
    }

    #[test]
    fn file_on_disk_is_unreadable() {
        let dir = tempfile::tempdir().unwrap();
        let storage = Storage::new(dir.path());
        let key = generate_key();
        storage.save(&key, &sample_vault()).unwrap();
        let raw = fs::read(storage.path()).unwrap();
        let text = String::from_utf8_lossy(&raw);
        assert!(raw.starts_with(b"CRDB"));
        assert!(!text.contains("S3cret-Very-Unique!"));
        assert!(!text.contains("admin@test.com"));
        assert!(!text.contains("X Projesi"));
    }

    #[test]
    fn wrong_key_is_rejected() {
        let dir = tempfile::tempdir().unwrap();
        let storage = Storage::new(dir.path());
        storage.save(&generate_key(), &sample_vault()).unwrap();
        let err = storage.load(&generate_key()).unwrap_err();
        assert!(matches!(err, StorageError::Crypto(CryptoError::DecryptFailed)));
    }

    #[test]
    fn corrupt_file_is_rejected() {
        let dir = tempfile::tempdir().unwrap();
        let storage = Storage::new(dir.path());
        let key = generate_key();
        fs::write(storage.path(), b"this is not a vault").unwrap();
        assert!(matches!(storage.load(&key), Err(StorageError::Crypto(CryptoError::BadMagic))));

        storage.save(&key, &sample_vault()).unwrap();
        let mut raw = fs::read(storage.path()).unwrap();
        let mid = raw.len() / 2;
        raw[mid] ^= 0xFF;
        fs::write(storage.path(), &raw).unwrap();
        assert!(matches!(storage.load(&key), Err(StorageError::Crypto(CryptoError::DecryptFailed))));
    }

    #[test]
    fn atomic_write_keeps_backup_and_leaves_no_tmp() {
        let dir = tempfile::tempdir().unwrap();
        let storage = Storage::new(dir.path());
        let key = generate_key();

        let mut v = sample_vault();
        storage.save(&key, &v).unwrap();
        assert!(!storage.backup_path().exists(), "no backup before the second save");

        v.projects[0].name = "Renamed".into();
        storage.save(&key, &v).unwrap();
        assert!(!storage.tmp_path().exists());
        assert!(storage.backup_path().exists());

        // The backup holds the previous version, the main file the new one.
        let backup = Storage::new(dir.path());
        let bak_bytes = fs::read(backup.backup_path()).unwrap();
        let bak_plain = crypto::decrypt(&key, &bak_bytes).unwrap();
        let bak: Vault = serde_json::from_slice(&bak_plain).unwrap();
        assert_eq!(bak.projects[0].name, "X Projesi");
        assert_eq!(storage.load(&key).unwrap().unwrap().projects[0].name, "Renamed");
    }

    #[test]
    fn stale_tmp_file_does_not_affect_load() {
        let dir = tempfile::tempdir().unwrap();
        let storage = Storage::new(dir.path());
        let key = generate_key();
        storage.save(&key, &sample_vault()).unwrap();
        // Simulate a crash mid-write: a half-written tmp file lying around.
        fs::write(storage.tmp_path(), b"CRDB\x01partial").unwrap();
        assert_eq!(storage.load(&key).unwrap().unwrap().projects.len(), 1);
        // The next save overwrites it cleanly.
        storage.save(&key, &sample_vault()).unwrap();
        assert!(!storage.tmp_path().exists());
    }
}
