//! Credbar JSON: the unencrypted form of the vault (spec §3.2).
//! Merge rule: items are matched by `id`; when both sides have the same
//! entry, the one with the newer `updatedAt` wins.

use zeroize::Zeroizing;

use super::{ImportError, ImportStats};
use crate::vault::model::Vault;

pub fn export(vault: &Vault) -> Result<Zeroizing<Vec<u8>>, ImportError> {
    serde_json::to_vec_pretty(vault).map(Zeroizing::new).map_err(|_| ImportError::InvalidJson)
}

pub fn parse(bytes: &[u8]) -> Result<Vault, ImportError> {
    serde_json::from_slice::<Vault>(bytes).map_err(|_| ImportError::InvalidJson)
}

/// True when timestamp `a` is strictly newer than `b`.
pub fn is_newer(a: &str, b: &str) -> bool {
    match (chrono::DateTime::parse_from_rfc3339(a), chrono::DateTime::parse_from_rfc3339(b)) {
        (Ok(a), Ok(b)) => a > b,
        _ => a > b,
    }
}

fn find_entry(vault: &Vault, id: &str) -> Option<(usize, usize, usize)> {
    for (pi, p) in vault.projects.iter().enumerate() {
        for (ei, e) in p.environments.iter().enumerate() {
            if let Some(ii) = e.entries.iter().position(|x| x.id == id) {
                return Some((pi, ei, ii));
            }
        }
    }
    None
}

pub fn merge(target: &mut Vault, incoming: &Vault) -> ImportStats {
    let mut stats = ImportStats::default();

    for in_project in &incoming.projects {
        let mut project_is_new = false;
        let pi = match target.projects.iter().position(|p| p.id == in_project.id) {
            Some(pi) => {
                if is_newer(&in_project.updated_at, &target.projects[pi].updated_at) {
                    let p = &mut target.projects[pi];
                    p.name = in_project.name.clone();
                    p.color = in_project.color.clone();
                    p.updated_at = in_project.updated_at.clone();
                }
                pi
            }
            None => {
                let mut shell = in_project.clone();
                shell.environments.clear();
                target.projects.push(shell);
                stats.projects_created += 1;
                project_is_new = true;
                target.projects.len() - 1
            }
        };

        for in_env in &in_project.environments {
            let ei = match target.projects[pi].environments.iter().position(|e| e.id == in_env.id) {
                Some(ei) => ei,
                None => {
                    let mut shell = in_env.clone();
                    shell.entries.clear();
                    target.projects[pi].environments.push(shell);
                    if !project_is_new {
                        stats.environments_created += 1;
                    }
                    target.projects[pi].environments.len() - 1
                }
            };

            for in_entry in &in_env.entries {
                match find_entry(target, &in_entry.id) {
                    Some((p, e, i)) => {
                        let existing = &mut target.projects[p].environments[e].entries[i];
                        if is_newer(&in_entry.updated_at, &existing.updated_at) {
                            *existing = in_entry.clone();
                            stats.updated += 1;
                        } else {
                            stats.unchanged += 1;
                        }
                    }
                    None => {
                        target.projects[pi].environments[ei].entries.push(in_entry.clone());
                        stats.added += 1;
                    }
                }
            }
        }
    }
    stats
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::model::*;
    use std::collections::BTreeMap;

    fn vault_with_entry(updated_at: &str, password: &str) -> Vault {
        let mut v = Vault::default();
        let mut p = Project::new("P".into(), "#111111".into());
        p.id = "p1".into();
        p.environments[0].id = "env1".into();
        let mut f = BTreeMap::new();
        f.insert("username".into(), "u".into());
        f.insert("password".into(), password.into());
        p.environments[0].entries.push(Entry {
            id: "e1".into(),
            entry_type: EntryType::Account,
            label: "Admin".into(),
            fields: Fields(f),
            notes: "n".into(),
            tags: vec!["t".into()],
            pinned: true,
            created_at: "2026-01-01T00:00:00Z".into(),
            updated_at: updated_at.into(),
            last_copied_at: Some("2026-01-02T00:00:00Z".into()),
        });
        v.projects.push(p);
        v
    }

    #[test]
    fn export_then_import_is_lossless() {
        let original = vault_with_entry("2026-01-01T00:00:00Z", "pw");
        let bytes = export(&original).unwrap();
        let parsed = parse(&bytes).unwrap();

        let mut empty = Vault::default();
        let stats = merge(&mut empty, &parsed);
        assert_eq!(stats.added, 1);
        assert_eq!(stats.projects_created, 1);
        assert_eq!(serde_json::to_value(&empty.projects).unwrap(), serde_json::to_value(&original.projects).unwrap());

        // Re-importing the same file changes nothing.
        let again = merge(&mut empty, &parsed);
        assert_eq!(again.added, 0);
        assert_eq!(again.unchanged, 1);
    }

    #[test]
    fn newer_updated_at_wins() {
        let mut target = vault_with_entry("2026-03-01T00:00:00Z", "current");
        let older = vault_with_entry("2026-02-01T00:00:00Z", "old");
        assert_eq!(merge(&mut target, &older).updated, 0);
        assert_eq!(target.projects[0].environments[0].entries[0].fields.get("password").unwrap(), "current");

        let newer = vault_with_entry("2026-04-01T00:00:00Z", "new");
        assert_eq!(merge(&mut target, &newer).updated, 1);
        assert_eq!(target.projects[0].environments[0].entries[0].fields.get("password").unwrap(), "new");
    }

    #[test]
    fn rejects_garbage() {
        assert!(parse(b"not json").is_err());
    }
}
