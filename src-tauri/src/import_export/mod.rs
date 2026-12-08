//! Import and export of vault data: Credbar JSON, CSV and `.env` files.

pub mod csv;
pub mod dotenv;
pub mod json;

use std::path::Path;

use serde::{Deserialize, Serialize};
use zeroize::Zeroizing;

use crate::vault::model::{Entry, Vault};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ImportFormat {
    Json,
    Csv,
    Env,
}

impl ImportFormat {
    pub fn detect(path: &Path) -> Option<Self> {
        let name = path.file_name()?.to_string_lossy().to_lowercase();
        if name.ends_with(".json") {
            Some(Self::Json)
        } else if name.ends_with(".csv") {
            Some(Self::Csv)
        } else if name.ends_with(".env") || name == ".env" || name.starts_with(".env.") {
            Some(Self::Env)
        } else {
            None
        }
    }
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportOptions {
    /// Required for `.env` imports.
    pub target_project_id: Option<String>,
    pub target_environment_id: Option<String>,
    /// Move the source file into an `imported/` sibling folder afterwards
    /// (used for files picked up by the import-folder watcher).
    #[serde(default)]
    pub move_to_imported: bool,
}

#[derive(Debug, Clone, Default, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ImportStats {
    pub added: usize,
    pub updated: usize,
    pub unchanged: usize,
    pub projects_created: usize,
    pub environments_created: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportPreview {
    pub format: ImportFormat,
    pub file_name: String,
    pub needs_target: bool,
    pub stats: ImportStats,
    /// Up to 8 labels of the entries in the file (never values).
    pub sample_labels: Vec<String>,
    pub total: usize,
}

#[derive(Debug, thiserror::Error)]
pub enum ImportError {
    #[error("{}", crate::i18n::tf("Dosya okunamadı: {}", "Could not read the file: {}", .0))]
    Io(#[from] std::io::Error),
    #[error("Desteklenmeyen dosya türü. .json, .csv veya .env kullanın.")]
    UnsupportedFormat,
    #[error("{}", crate::i18n::t("Geçersiz Credbar JSON dosyası.", "Invalid Credbar JSON file."))]
    InvalidJson,
    #[error("{}", crate::i18n::tf("CSV dosyası okunamadı (satır {}).", "Could not read the CSV file (line {}).", .0))]
    InvalidCsv(usize),
    #[error(".env içe aktarmak için hedef proje ve ortam seçin.")]
    MissingTarget,
    #[error("{}", crate::i18n::t("Hedef proje veya ortam bulunamadı.", "Target project or environment not found."))]
    TargetNotFound,
}

/// Parsed content of an import file.
pub enum ImportSource {
    Json(Vault),
    Csv(Vec<csv::CsvRow>),
    Env(Vec<dotenv::EnvPair>),
}

impl ImportSource {
    pub fn load(path: &Path) -> Result<(ImportFormat, Self), ImportError> {
        let format = ImportFormat::detect(path).ok_or(ImportError::UnsupportedFormat)?;
        let bytes = Zeroizing::new(std::fs::read(path)?);
        let source = match format {
            ImportFormat::Json => ImportSource::Json(json::parse(&bytes)?),
            ImportFormat::Csv => ImportSource::Csv(csv::parse(&bytes)?),
            ImportFormat::Env => {
                let text = Zeroizing::new(String::from_utf8_lossy(&bytes).into_owned());
                ImportSource::Env(dotenv::parse(&text))
            }
        };
        Ok((format, source))
    }

    pub fn labels(&self) -> Vec<String> {
        match self {
            ImportSource::Json(v) => v
                .projects
                .iter()
                .flat_map(|p| p.environments.iter())
                .flat_map(|e| e.entries.iter())
                .map(|e: &Entry| e.label.clone())
                .collect(),
            ImportSource::Csv(rows) => rows.iter().map(|r| r.label.clone()).collect(),
            ImportSource::Env(pairs) => pairs.iter().map(|p| p.key.clone()).collect(),
        }
    }

    /// Merges the source into `vault`, returning what changed.
    pub fn apply(&self, vault: &mut Vault, options: &ImportOptions) -> Result<ImportStats, ImportError> {
        match self {
            ImportSource::Json(incoming) => Ok(json::merge(vault, incoming)),
            ImportSource::Csv(rows) => Ok(csv::merge(vault, rows)),
            ImportSource::Env(pairs) => {
                let (Some(p), Some(e)) = (&options.target_project_id, &options.target_environment_id) else {
                    return Err(ImportError::MissingTarget);
                };
                dotenv::merge(vault, pairs, p, e)
            }
        }
    }
}

/// Builds a preview by applying the import to a throwaway copy of the vault.
pub fn preview(path: &Path, vault: &Vault, options: &ImportOptions) -> Result<ImportPreview, ImportError> {
    let (format, source) = ImportSource::load(path)?;
    let labels = source.labels();
    let needs_target = format == ImportFormat::Env;
    let has_target = options.target_project_id.is_some() && options.target_environment_id.is_some();
    let stats = if needs_target && !has_target {
        ImportStats { added: labels.len(), ..Default::default() }
    } else {
        let mut scratch = vault.clone();
        source.apply(&mut scratch, options)?
        // `scratch` is dropped (and its secrets zeroized) here.
    };
    Ok(ImportPreview {
        format,
        file_name: path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
        needs_target,
        stats,
        total: labels.len(),
        sample_labels: labels.into_iter().take(8).collect(),
    })
}

/// Writes an export file with owner-only permissions where supported.
pub fn write_private(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    std::fs::write(path, bytes)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
    }
    Ok(())
}
