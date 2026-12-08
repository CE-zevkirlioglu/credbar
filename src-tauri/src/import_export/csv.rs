//! CSV import/export.
//!
//! Columns: `project,environment,type,label,username,password,value,role,url,notes,tags`
//! - `note` entries store their text in the `value` column.
//! - `tags` are separated by `;`.
//! - Missing projects/environments are created on import; the environment
//!   kind is inferred from its name (dev / staging / prod / custom).
//! - Entries are matched by (type, label) inside an environment.

use std::collections::BTreeMap;

use serde::Deserialize;
use zeroize::{Zeroize, ZeroizeOnDrop, Zeroizing};

use super::{ImportError, ImportStats};
use crate::vault::model::*;

pub const HEADERS: [&str; 11] =
    ["project", "environment", "type", "label", "username", "password", "value", "role", "url", "notes", "tags"];

#[derive(Debug, Default, Clone, Deserialize, Zeroize, ZeroizeOnDrop)]
pub struct CsvRow {
    #[serde(default)]
    pub project: String,
    #[serde(default)]
    pub environment: String,
    #[serde(default, rename = "type")]
    pub entry_type: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub value: String,
    #[serde(default)]
    pub role: String,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub tags: String,
}

pub fn export(vault: &Vault) -> Result<Zeroizing<Vec<u8>>, ImportError> {
    let mut w = ::csv::Writer::from_writer(Vec::new());
    let io = |_| ImportError::InvalidCsv(0);
    w.write_record(HEADERS).map_err(io)?;
    for p in &vault.projects {
        for env in &p.environments {
            for e in &env.entries {
                let f = |k: &str| e.fields.get(k).map(String::as_str).unwrap_or("");
                let value = match e.entry_type {
                    EntryType::Secret => f("value"),
                    EntryType::Note => f("text"),
                    EntryType::Account => "",
                };
                let tags = e.tags.join(";");
                w.write_record([
                    p.name.as_str(),
                    env.name.as_str(),
                    e.entry_type.as_str(),
                    e.label.as_str(),
                    f("username"),
                    f("password"),
                    value,
                    f("role"),
                    f("url"),
                    e.notes.as_str(),
                    tags.as_str(),
                ])
                .map_err(io)?;
            }
        }
    }
    let bytes = w.into_inner().map_err(|_| ImportError::InvalidCsv(0))?;
    Ok(Zeroizing::new(bytes))
}

pub fn parse(bytes: &[u8]) -> Result<Vec<CsvRow>, ImportError> {
    let mut r = ::csv::ReaderBuilder::new().trim(::csv::Trim::Headers).flexible(true).from_reader(bytes);
    let mut rows = Vec::new();
    for (i, rec) in r.deserialize::<CsvRow>().enumerate() {
        let row = rec.map_err(|_| ImportError::InvalidCsv(i + 2))?;
        if row.label.trim().is_empty() && row.username.trim().is_empty() && row.value.trim().is_empty() {
            continue;
        }
        rows.push(row);
    }
    Ok(rows)
}

fn row_to_parts(row: &CsvRow) -> (EntryType, String, Fields, Vec<String>) {
    let entry_type = EntryType::parse(&row.entry_type).unwrap_or(
        if !row.username.is_empty() || !row.password.is_empty() { EntryType::Account } else { EntryType::Secret },
    );
    let mut f = BTreeMap::new();
    match entry_type {
        EntryType::Account => {
            f.insert("username".to_string(), row.username.clone());
            f.insert("password".to_string(), row.password.clone());
            if !row.role.is_empty() {
                f.insert("role".to_string(), row.role.clone());
            }
            if !row.url.is_empty() {
                f.insert("url".to_string(), row.url.clone());
            }
        }
        EntryType::Secret => {
            f.insert("value".to_string(), row.value.clone());
        }
        EntryType::Note => {
            f.insert("text".to_string(), row.value.clone());
        }
    }
    let label = if row.label.trim().is_empty() {
        if row.username.is_empty() { crate::i18n::t("İsimsiz kayıt", "Untitled entry").to_string() } else { row.username.clone() }
    } else {
        row.label.trim().to_string()
    };
    let tags = row.tags.split([';', ',']).map(|t| t.trim().to_string()).filter(|t| !t.is_empty()).collect();
    (entry_type, label, Fields(f), tags)
}

pub fn merge(vault: &mut Vault, rows: &[CsvRow]) -> ImportStats {
    let mut stats = ImportStats::default();
    let now = now_iso();

    for row in rows {
        let project_name = if row.project.trim().is_empty() { crate::i18n::t("İçe aktarılan", "Imported") } else { row.project.trim() };
        let env_name = if row.environment.trim().is_empty() { "Dev" } else { row.environment.trim() };

        let pi = match vault.projects.iter().position(|p| p.name.eq_ignore_ascii_case(project_name)) {
            Some(i) => i,
            None => {
                let mut p = Project::new(project_name.to_string(), "#6366F1".to_string());
                p.environments.clear();
                vault.projects.push(p);
                stats.projects_created += 1;
                vault.projects.len() - 1
            }
        };
        let ei = match vault.projects[pi].environments.iter().position(|e| e.name.eq_ignore_ascii_case(env_name)) {
            Some(i) => i,
            None => {
                vault.projects[pi].environments.push(Environment::new(env_name.to_string(), EnvKind::infer(env_name)));
                stats.environments_created += 1;
                vault.projects[pi].environments.len() - 1
            }
        };

        let (entry_type, label, fields, tags) = row_to_parts(row);
        let notes = row.notes.clone();
        let entries = &mut vault.projects[pi].environments[ei].entries;
        match entries.iter_mut().find(|e| e.entry_type == entry_type && e.label.eq_ignore_ascii_case(&label)) {
            Some(existing) => {
                if existing.fields != fields || existing.notes != notes || existing.tags != tags {
                    existing.fields = fields;
                    existing.notes = notes;
                    existing.tags = tags;
                    existing.updated_at = now.clone();
                    existing.normalize();
                    stats.updated += 1;
                } else {
                    stats.unchanged += 1;
                }
            }
            None => {
                let mut e = Entry {
                    id: new_id(),
                    entry_type,
                    label,
                    fields,
                    notes,
                    tags,
                    pinned: false,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    last_copied_at: None,
                };
                e.normalize();
                entries.push(e);
                stats.added += 1;
            }
        }
        vault.projects[pi].updated_at = now.clone();
    }
    stats
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = "project,environment,type,label,username,password,value,role,url,notes,tags\n\
X Projesi,Staging,account,Admin,admin@test.com,\"S3c,ret\",,admin,https://s.example.com,,admin;ops\n\
X Projesi,Staging,secret,Stripe test key,,,sk_test_123,,,,payment\n\
X Projesi,Prod,note,Test kartı,,,\"4242 4242 4242 4242\",,,,\n";

    #[test]
    fn parses_and_creates_missing_structure() {
        let rows = parse(SAMPLE.as_bytes()).unwrap();
        assert_eq!(rows.len(), 3);
        let mut v = Vault::default();
        let stats = merge(&mut v, &rows);
        assert_eq!(stats.added, 3);
        assert_eq!(stats.projects_created, 1);
        assert_eq!(stats.environments_created, 2);
        let p = &v.projects[0];
        assert_eq!(p.environments[0].kind, EnvKind::Staging);
        assert_eq!(p.environments[1].kind, EnvKind::Prod);
        let admin = &p.environments[0].entries[0];
        assert_eq!(admin.fields.get("password").unwrap(), "S3c,ret");
        assert_eq!(admin.tags, vec!["admin", "ops"]);
        assert_eq!(p.environments[1].entries[0].fields.get("text").unwrap(), "4242 4242 4242 4242");
    }

    #[test]
    fn export_import_roundtrip_updates_nothing() {
        let rows = parse(SAMPLE.as_bytes()).unwrap();
        let mut v = Vault::default();
        merge(&mut v, &rows);
        let out = export(&v).unwrap();
        let again = parse(&out).unwrap();
        let stats = merge(&mut v, &again);
        assert_eq!(stats.added, 0);
        assert_eq!(stats.updated, 0);
        assert_eq!(stats.unchanged, 3);
    }
}
