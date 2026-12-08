//! `.env` import: every `KEY=VALUE` line becomes a `secret` entry with
//! `label = KEY` in a user-chosen project/environment. Existing secrets with
//! the same label in that environment are updated instead of duplicated.

use std::collections::BTreeMap;

use zeroize::{Zeroize, ZeroizeOnDrop};

use super::{ImportError, ImportStats};
use crate::vault::model::*;

#[derive(Debug, Clone, PartialEq, Eq, Zeroize, ZeroizeOnDrop)]
pub struct EnvPair {
    pub key: String,
    pub value: String,
}

/// Parses dotenv text. Supports `export KEY=...`, `#` comments, blank lines,
/// single quotes (literal), double quotes (with `\n`, `\"`, `\\` escapes,
/// may span lines) and inline ` #` comments after unquoted values.
pub fn parse(text: &str) -> Vec<EnvPair> {
    let mut out = Vec::new();
    let mut lines = text.lines().peekable();

    while let Some(raw) = lines.next() {
        let line = raw.trim_start_matches('\u{feff}').trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let line = line.strip_prefix("export ").map(str::trim_start).unwrap_or(line);
        let Some((k, v)) = line.split_once('=') else { continue };
        let key = k.trim();
        if key.is_empty() || !key.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '.' || c == '-') {
            continue;
        }
        let v = v.trim_start();

        let value = if let Some(rest) = v.strip_prefix('"') {
            // Double-quoted, possibly multi-line.
            let mut buf = rest.to_string();
            while !closing_quote(&buf, '"') {
                match lines.next() {
                    Some(next) => {
                        buf.push('\n');
                        buf.push_str(next);
                    }
                    None => break,
                }
            }
            let inner = match find_closing(&buf, '"') {
                Some(i) => &buf[..i],
                None => buf.as_str(),
            };
            unescape(inner)
        } else if let Some(rest) = v.strip_prefix('\'') {
            match rest.find('\'') {
                Some(i) => rest[..i].to_string(),
                None => rest.to_string(),
            }
        } else {
            let without_comment = match v.find(" #") {
                Some(i) => &v[..i],
                None => v,
            };
            without_comment.trim_end().to_string()
        };

        out.push(EnvPair { key: key.to_string(), value });
    }
    out
}

fn find_closing(s: &str, quote: char) -> Option<usize> {
    let mut escaped = false;
    for (i, c) in s.char_indices() {
        if escaped {
            escaped = false;
        } else if c == '\\' {
            escaped = true;
        } else if c == quote {
            return Some(i);
        }
    }
    None
}

fn closing_quote(s: &str, quote: char) -> bool {
    find_closing(s, quote).is_some()
}

fn unescape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars();
    while let Some(c) = chars.next() {
        if c == '\\' {
            match chars.next() {
                Some('n') => out.push('\n'),
                Some('r') => out.push('\r'),
                Some('t') => out.push('\t'),
                Some(other) => out.push(other),
                None => out.push('\\'),
            }
        } else {
            out.push(c);
        }
    }
    out
}

pub fn merge(vault: &mut Vault, pairs: &[EnvPair], project_id: &str, environment_id: &str) -> Result<ImportStats, ImportError> {
    let project = vault.projects.iter_mut().find(|p| p.id == project_id).ok_or(ImportError::TargetNotFound)?;
    let env = project.environments.iter_mut().find(|e| e.id == environment_id).ok_or(ImportError::TargetNotFound)?;
    let now = now_iso();
    let mut stats = ImportStats::default();

    for pair in pairs {
        let existing = env.entries.iter_mut().find(|e| e.entry_type == EntryType::Secret && e.label == pair.key);
        match existing {
            Some(e) => {
                if e.fields.get("value") == Some(&pair.value) {
                    stats.unchanged += 1;
                } else {
                    e.fields.0.insert("value".into(), pair.value.clone());
                    e.updated_at = now.clone();
                    stats.updated += 1;
                }
            }
            None => {
                let mut f = BTreeMap::new();
                f.insert("value".to_string(), pair.value.clone());
                env.entries.push(Entry {
                    id: new_id(),
                    entry_type: EntryType::Secret,
                    label: pair.key.clone(),
                    fields: Fields(f),
                    notes: String::new(),
                    tags: vec!["env".into()],
                    pinned: false,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    last_copied_at: None,
                });
                stats.added += 1;
            }
        }
    }
    project.updated_at = now;
    Ok(stats)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn kv(pairs: &[EnvPair]) -> Vec<(&str, &str)> {
        pairs.iter().map(|p| (p.key.as_str(), p.value.as_str())).collect()
    }

    #[test]
    fn parses_common_dotenv_syntax() {
        let text = "\
# comment line
DATABASE_URL=postgres://u:p@localhost:5432/db
export API_KEY=sk_test_123
QUOTED=\"hello world\" # trailing comment
SINGLE='literal $value # not a comment'
ESCAPED=\"line1\\nline2 \\\"q\\\"\"
INLINE=abc # comment
EMPTY=
   SPACED  =  value with spaces
MULTI=\"first
second\"
not a valid line
=novalue
";
        let pairs = parse(text);
        assert_eq!(
            kv(&pairs),
            vec![
                ("DATABASE_URL", "postgres://u:p@localhost:5432/db"),
                ("API_KEY", "sk_test_123"),
                ("QUOTED", "hello world"),
                ("SINGLE", "literal $value # not a comment"),
                ("ESCAPED", "line1\nline2 \"q\""),
                ("INLINE", "abc"),
                ("EMPTY", ""),
                ("SPACED", "value with spaces"),
                ("MULTI", "first\nsecond"),
            ]
        );
    }

    #[test]
    fn merge_adds_then_updates() {
        let mut v = Vault::default();
        let p = Project::new("P".into(), "#000000".into());
        let (pid, eid) = (p.id.clone(), p.environments[0].id.clone());
        v.projects.push(p);

        let s1 = merge(&mut v, &parse("A=1\nB=2"), &pid, &eid).unwrap();
        assert_eq!((s1.added, s1.updated), (2, 0));
        let s2 = merge(&mut v, &parse("A=1\nB=3\nC=4"), &pid, &eid).unwrap();
        assert_eq!((s2.added, s2.updated, s2.unchanged), (1, 1, 1));
        assert!(merge(&mut v, &parse("A=1"), "nope", &eid).is_err());
    }
}
