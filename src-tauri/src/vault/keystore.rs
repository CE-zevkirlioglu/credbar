//! Storage of the vault key in the OS credential store
//! (macOS Keychain, Windows Credential Manager) via the `keyring` crate.
//!
//! Platform differences live behind `keyring`'s native backends; anything
//! OS-specific that is ever needed here should stay inside this module.

use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use zeroize::{Zeroize, Zeroizing};

use super::crypto::{generate_key, VaultKey, KEY_LEN};

pub const SERVICE: &str = "com.credbar.app";
pub const ACCOUNT: &str = "vault-key";

#[derive(Debug, thiserror::Error)]
pub enum KeyStoreError {
    #[error("{}", crate::i18n::tf("Anahtar deposuna erişilemedi: {}", "Could not access the key store: {}", .0))]
    Backend(String),
    #[error("{}", crate::i18n::t("Anahtar deposundaki vault anahtarı geçersiz.", "The vault key in the key store is invalid."))]
    InvalidKey,
}

pub trait KeyStore: Send + Sync {
    fn load(&self) -> Result<Option<VaultKey>, KeyStoreError>;
    fn store(&self, key: &[u8; KEY_LEN]) -> Result<(), KeyStoreError>;

    /// Returns the existing key or creates and stores a new one.
    /// `allow_create` must be false when an encrypted vault already exists,
    /// so a missing key never silently orphans the user's data.
    fn load_or_create(&self, allow_create: bool) -> Result<VaultKey, KeyStoreError> {
        if let Some(key) = self.load()? {
            return Ok(key);
        }
        if !allow_create {
            return Err(KeyStoreError::Backend(
                crate::i18n::t(
                    "Vault dosyası var ama anahtarı bulunamadı. Anahtar deposunu (Keychain) kontrol edin.",
                    "The vault file exists but its key is missing. Check the system key store (Keychain).",
                )
                .into(),
            ));
        }
        let key = generate_key();
        self.store(&key)?;
        Ok(key)
    }
}

fn decode_key(encoded: &str) -> Result<VaultKey, KeyStoreError> {
    let mut bytes = Zeroizing::new(B64.decode(encoded.trim()).map_err(|_| KeyStoreError::InvalidKey)?);
    if bytes.len() != KEY_LEN {
        return Err(KeyStoreError::InvalidKey);
    }
    let mut key = Zeroizing::new([0u8; KEY_LEN]);
    key.copy_from_slice(&bytes);
    bytes.zeroize();
    Ok(key)
}

/// Keychain / Credential Manager backed store.
pub struct OsKeyStore;

impl KeyStore for OsKeyStore {
    fn load(&self) -> Result<Option<VaultKey>, KeyStoreError> {
        let entry = keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| KeyStoreError::Backend(e.to_string()))?;
        match entry.get_password() {
            Ok(encoded) => {
                let encoded = Zeroizing::new(encoded);
                decode_key(&encoded).map(Some)
            }
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(KeyStoreError::Backend(e.to_string())),
        }
    }

    fn store(&self, key: &[u8; KEY_LEN]) -> Result<(), KeyStoreError> {
        let entry = keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| KeyStoreError::Backend(e.to_string()))?;
        let encoded = Zeroizing::new(B64.encode(key));
        entry.set_password(&encoded).map_err(|e| KeyStoreError::Backend(e.to_string()))
    }
}

/// In-memory store for tests.
#[cfg(test)]
pub struct MemoryKeyStore(pub std::sync::Mutex<Option<String>>);

#[cfg(test)]
impl KeyStore for MemoryKeyStore {
    fn load(&self) -> Result<Option<VaultKey>, KeyStoreError> {
        match self.0.lock().unwrap().as_deref() {
            Some(s) => decode_key(s).map(Some),
            None => Ok(None),
        }
    }
    fn store(&self, key: &[u8; KEY_LEN]) -> Result<(), KeyStoreError> {
        *self.0.lock().unwrap() = Some(B64.encode(key));
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn creates_then_reuses_key() {
        let ks = MemoryKeyStore(Default::default());
        let a = ks.load_or_create(true).unwrap();
        let b = ks.load_or_create(false).unwrap();
        assert_eq!(*a, *b);
    }

    #[test]
    fn refuses_to_create_when_vault_exists() {
        let ks = MemoryKeyStore(Default::default());
        assert!(ks.load_or_create(false).is_err());
    }

    #[test]
    fn rejects_invalid_key() {
        let ks = MemoryKeyStore(std::sync::Mutex::new(Some("bm90LWEta2V5".into())));
        assert!(matches!(ks.load(), Err(KeyStoreError::InvalidKey)));
    }
}
