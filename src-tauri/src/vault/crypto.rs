//! AES-256-GCM encryption and the on-disk vault file format.
//!
//! ```text
//! [4 byte magic "CRDB"][1 byte format version][12 byte nonce][ciphertext + 16 byte GCM tag]
//! ```
//!
//! The 5-byte header (magic + version) is bound to the ciphertext as
//! associated data, so tampering with it also fails authentication.

use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::{Aes256Gcm, Nonce};
use rand::RngCore;
use zeroize::Zeroizing;

pub const MAGIC: &[u8; 4] = b"CRDB";
pub const FORMAT_VERSION: u8 = 1;
pub const NONCE_LEN: usize = 12;
pub const TAG_LEN: usize = 16;
pub const HEADER_LEN: usize = MAGIC.len() + 1;
pub const KEY_LEN: usize = 32;

pub type VaultKey = Zeroizing<[u8; KEY_LEN]>;

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum CryptoError {
    #[error("{}", crate::i18n::t("Bu dosya bir Credbar vault dosyası değil.", "This is not a Credbar vault file."))]
    BadMagic,
    #[error("{}", crate::i18n::tf("Vault dosyası daha yeni bir Credbar sürümüyle oluşturulmuş (format {}).", "The vault was created by a newer Credbar version (format {}).", .0))]
    UnsupportedVersion(u8),
    #[error("{}", crate::i18n::t("Vault dosyası eksik veya bozuk.", "The vault file is truncated or corrupted."))]
    Truncated,
    #[error("{}", crate::i18n::t("Vault çözülemedi: anahtar yanlış ya da dosya bozulmuş.", "Could not decrypt the vault: wrong key or corrupted file."))]
    DecryptFailed,
    #[error("{}", crate::i18n::t("Şifreleme başarısız oldu.", "Encryption failed."))]
    EncryptFailed,
}

pub fn generate_key() -> VaultKey {
    let mut key = Zeroizing::new([0u8; KEY_LEN]);
    rand::rngs::OsRng.fill_bytes(&mut key[..]);
    key
}

fn header() -> [u8; HEADER_LEN] {
    let mut h = [0u8; HEADER_LEN];
    h[..4].copy_from_slice(MAGIC);
    h[4] = FORMAT_VERSION;
    h
}

/// Encrypts `plaintext` with a fresh random nonce and returns the full file bytes.
pub fn encrypt(key: &[u8; KEY_LEN], plaintext: &[u8]) -> Result<Vec<u8>, CryptoError> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| CryptoError::EncryptFailed)?;
    let mut nonce_bytes = [0u8; NONCE_LEN];
    rand::rngs::OsRng.fill_bytes(&mut nonce_bytes);
    let header = header();
    let ciphertext = cipher
        .encrypt(Nonce::from_slice(&nonce_bytes), Payload { msg: plaintext, aad: &header })
        .map_err(|_| CryptoError::EncryptFailed)?;

    let mut out = Vec::with_capacity(HEADER_LEN + NONCE_LEN + ciphertext.len());
    out.extend_from_slice(&header);
    out.extend_from_slice(&nonce_bytes);
    out.extend_from_slice(&ciphertext);
    Ok(out)
}

/// Validates the header and decrypts the file bytes. The plaintext is wiped
/// from memory when the returned buffer is dropped.
pub fn decrypt(key: &[u8; KEY_LEN], data: &[u8]) -> Result<Zeroizing<Vec<u8>>, CryptoError> {
    if data.len() < HEADER_LEN {
        return Err(if data.len() >= 4 && &data[..4] != MAGIC {
            CryptoError::BadMagic
        } else {
            CryptoError::Truncated
        });
    }
    if &data[..4] != MAGIC {
        return Err(CryptoError::BadMagic);
    }
    if data[4] != FORMAT_VERSION {
        return Err(CryptoError::UnsupportedVersion(data[4]));
    }
    if data.len() < HEADER_LEN + NONCE_LEN + TAG_LEN {
        return Err(CryptoError::Truncated);
    }
    let (header, rest) = data.split_at(HEADER_LEN);
    let (nonce, ciphertext) = rest.split_at(NONCE_LEN);
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| CryptoError::DecryptFailed)?;
    cipher
        .decrypt(Nonce::from_slice(nonce), Payload { msg: ciphertext, aad: header })
        .map(Zeroizing::new)
        .map_err(|_| CryptoError::DecryptFailed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip() {
        let key = generate_key();
        let msg = br#"{"hello":"world"}"#;
        let enc = encrypt(&key, msg).unwrap();
        assert_eq!(&enc[..4], MAGIC);
        assert_eq!(enc[4], FORMAT_VERSION);
        assert_eq!(enc.len(), HEADER_LEN + NONCE_LEN + msg.len() + TAG_LEN);
        let dec = decrypt(&key, &enc).unwrap();
        assert_eq!(dec.as_slice(), msg);
    }

    #[test]
    fn ciphertext_does_not_contain_plaintext() {
        let key = generate_key();
        let msg = b"super-secret-password-S3cret!";
        let enc = encrypt(&key, msg).unwrap();
        assert!(!enc.windows(msg.len()).any(|w| w == msg));
    }

    #[test]
    fn fresh_nonce_each_time() {
        let key = generate_key();
        let a = encrypt(&key, b"same").unwrap();
        let b = encrypt(&key, b"same").unwrap();
        assert_ne!(a[HEADER_LEN..HEADER_LEN + NONCE_LEN], b[HEADER_LEN..HEADER_LEN + NONCE_LEN]);
        assert_ne!(a, b);
    }

    #[test]
    fn wrong_key_fails() {
        let enc = encrypt(&generate_key(), b"data").unwrap();
        assert_eq!(decrypt(&generate_key(), &enc), Err(CryptoError::DecryptFailed));
    }

    #[test]
    fn tampered_ciphertext_fails() {
        let key = generate_key();
        let mut enc = encrypt(&key, b"some vault data").unwrap();
        let last = enc.len() - 1;
        enc[last] ^= 0x01;
        assert_eq!(decrypt(&key, &enc), Err(CryptoError::DecryptFailed));
    }

    #[test]
    fn tampered_header_fails() {
        let key = generate_key();
        let enc = encrypt(&key, b"x").unwrap();
        let mut bad_magic = enc.clone();
        bad_magic[0] = b'X';
        assert_eq!(decrypt(&key, &bad_magic), Err(CryptoError::BadMagic));
        let mut bad_version = enc;
        bad_version[4] = 9;
        assert_eq!(decrypt(&key, &bad_version), Err(CryptoError::UnsupportedVersion(9)));
    }

    #[test]
    fn truncated_file_fails() {
        let key = generate_key();
        let enc = encrypt(&key, b"hello").unwrap();
        assert_eq!(decrypt(&key, &enc[..3]), Err(CryptoError::Truncated));
        assert_eq!(decrypt(&key, &enc[..HEADER_LEN + 4]), Err(CryptoError::Truncated));
        assert_eq!(decrypt(&key, &[]), Err(CryptoError::Truncated));
    }
}
