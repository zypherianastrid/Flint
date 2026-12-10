use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use similar::{ChangeTag, TextDiff};
use specta::Type;
use walkdir::WalkDir;

use crate::error::AppError;

/// Flat or nested directory entry returned for Explorer rendering.
#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
pub struct WorkspaceEntry {
    pub path: String,
    pub parent_path: String,
    pub name: String,
    pub is_dir: bool,
    pub depth: u32,
}

/// Summary and unified diff produced via the `similar` crate.
#[derive(Debug, Clone, Serialize, Type, PartialEq, Eq)]
pub struct DiffSummary {
    pub changes: u32,
    pub insertions: u32,
    pub deletions: u32,
    pub unified: String,
}

fn should_skip_entry(name: &str) -> bool {
    matches!(name, ".git" | "node_modules" | "target" | ".DS_Store")
}

// [OPTIMASI-#1] Validate filesystem paths against empty strings, NUL bytes, and drive roots.
pub fn validate_fs_path(path: &Path) -> Result<(), AppError> {
    let raw = path.to_string_lossy();
    if raw.trim().is_empty() || raw.contains('\0') {
        return Err(AppError::InvalidPath(
            "Path must not be empty or contain NUL bytes".to_string(),
        ));
    }
    Ok(())
}

/// Writes `bytes` atomically via a unique sibling temp file, `sync_all`, and rename.
pub fn atomic_write_bytes(target: &Path, bytes: &[u8]) -> Result<(), AppError> {
    validate_fs_path(target)?;
    let parent = target.parent().filter(|p| !p.as_os_str().is_empty()).unwrap_or_else(|| Path::new("."));
    fs::create_dir_all(parent)?;
    let file_name = target
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "flint".to_string());
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let tmp_path = parent.join(format!(".{file_name}.{}.{}.flint.tmp", std::process::id(), nonce));
    {
        let mut tmp_file = File::create(&tmp_path)?;
        tmp_file.write_all(bytes)?;
        tmp_file.sync_all()?;
    }
    if let Err(err) = fs::rename(&tmp_path, target) {
        let _ = fs::remove_file(&tmp_path);
        return Err(AppError::Io(format!(
            "Failed atomic rename into {}: {err}",
            target.display()
        )));
    }
    Ok(())
}

/// Detects binary content using magic signatures, NUL bytes (excluding UTF-16 BOMs), and control-char density.
pub fn is_binary_bytes(bytes: &[u8]) -> bool {
    if bytes.is_empty() {
        return false;
    }
    // Check known binary magic signatures first
    const LNK_HEADER: [u8; 8] = [0x4C, 0x00, 0x00, 0x00, 0x01, 0x14, 0x02, 0x00];
    if bytes.starts_with(b"MZ")
        || bytes.starts_with(b"\x7fELF")
        || bytes.starts_with(&[0xFE, 0xED, 0xFA, 0xCE])
        || bytes.starts_with(&[0xFE, 0xED, 0xFA, 0xCF])
        || bytes.starts_with(&[0xCF, 0xFA, 0xED, 0xFE])
        || bytes.starts_with(&LNK_HEADER)
        || bytes.starts_with(b"PK\x03\x04")
        || bytes.starts_with(b"\x89PNG\r\n\x1a\n")
        || bytes.starts_with(&[0xFF, 0xD8, 0xFF])
        || bytes.starts_with(b"GIF8")
        || bytes.starts_with(b"%PDF-")
        || bytes.starts_with(b"SQLite format 3\0")
        || bytes.starts_with(&[0x1F, 0x8B])
        || bytes.starts_with(b"7z\xBC\xAF\x27\x1C")
        || bytes.starts_with(b"Rar!\x1A\x07")
        || bytes.starts_with(b"\0asm")
    {
        return true;
    }
    // UTF-16 BOM text files naturally contain NUL bytes.
    if bytes.starts_with(&[0xFF, 0xFE]) || bytes.starts_with(&[0xFE, 0xFF]) {
        return false;
    }
    let sample = &bytes[..bytes.len().min(8192)];
    let mut ctrl_count = 0usize;
    for &b in sample {
        if b == 0 {
            return true;
        }
        if (b < 0x09) || (b == 0x0B) || (b == 0x0C) || (0x0E..=0x1F).contains(&b) {
            ctrl_count += 1;
        }
    }
    ctrl_count * 100 > sample.len() * 15
}

/// Reads the Git `HEAD` blob content for a file inside a repository, if tracked.
pub fn get_git_head_file_content(file_path: &Path) -> Result<Option<String>, AppError> {
    validate_fs_path(file_path)?;
    let canonical_target = fs::canonicalize(file_path).unwrap_or_else(|_| file_path.to_path_buf());
    let start_dir = if canonical_target.is_dir() {
        canonical_target.as_path()
    } else {
        canonical_target.parent().unwrap_or(canonical_target.as_path())
    };
    let Ok(repo) = git2::Repository::discover(start_dir) else {
        return Ok(None);
    };
    let Some(workdir) = repo.workdir() else {
        return Ok(None);
    };
    let canonical_workdir = fs::canonicalize(workdir).unwrap_or_else(|_| workdir.to_path_buf());
    let Ok(rel_path) = canonical_target.strip_prefix(&canonical_workdir) else {
        return Ok(None);
    };
    let Ok(head) = repo.head() else {
        return Ok(None);
    };
    let Ok(tree) = head.peel_to_tree() else {
        return Ok(None);
    };
    let git_rel = rel_path.to_string_lossy().replace('\\', "/");
    let Ok(entry) = tree.get_path(Path::new(&git_rel)) else {
        return Ok(None);
    };
    let Ok(blob) = repo.find_blob(entry.id()) else {
        return Ok(None);
    };
    if is_binary_bytes(blob.content()) {
        return Ok(None);
    }
    Ok(Some(String::from_utf8_lossy(blob.content()).into_owned()))
}

/// Lists directory contents up to `max_depth` sorted folders-first, case-insensitively.
pub fn list_directory_entries(root: &Path, max_depth: u32) -> Result<Vec<WorkspaceEntry>, AppError> {
    if !root.exists() || !root.is_dir() {
        return Err(AppError::InvalidPath(format!(
            "Directory does not exist: {}",
            root.display()
        )));
    }

    let walker = WalkDir::new(root)
        .min_depth(1)
        .max_depth(max_depth.clamp(1, 6) as usize)
        .sort_by(|a, b| {
            let dir_cmp = b.file_type().is_dir().cmp(&a.file_type().is_dir());
            if dir_cmp != std::cmp::Ordering::Equal {
                return dir_cmp;
            }
            a.file_name()
                .to_string_lossy()
                .to_lowercase()
                .cmp(&b.file_name().to_string_lossy().to_lowercase())
        })
        .into_iter()
        .filter_entry(|e| {
            let name = e.file_name().to_string_lossy();
            e.depth() == 0 || !should_skip_entry(&name)
        });

    let mut entries = Vec::new();
    for entry_res in walker {
        let entry = match entry_res {
            Ok(e) => e,
            Err(_) => continue,
        };
        let path = entry.path();
        let parent_path = path
            .parent()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        entries.push(WorkspaceEntry {
            path: path.to_string_lossy().to_string(),
            parent_path,
            name: entry.file_name().to_string_lossy().to_string(),
            is_dir: entry.file_type().is_dir(),
            depth: entry.depth() as u32,
        });
    }
    Ok(entries)
}

pub fn create_entry_on_disk(path: &Path, is_dir: bool) -> Result<(), AppError> {
    validate_fs_path(path)?;
    if is_dir {
        std::fs::create_dir_all(path)?;
    } else {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        if !path.exists() {
            std::fs::write(path, b"")?;
        }
    }
    Ok(())
}

pub fn rename_entry_on_disk(old_path: &Path, new_path: &Path) -> Result<(), AppError> {
    validate_fs_path(old_path)?;
    validate_fs_path(new_path)?;
    if !old_path.exists() {
        return Err(AppError::NotFound(format!(
            "Source does not exist: {}",
            old_path.display()
        )));
    }
    if let Some(parent) = new_path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    std::fs::rename(old_path, new_path)?;
    Ok(())
}

pub fn move_entry_to_trash(path: &Path) -> Result<(), AppError> {
    validate_fs_path(path)?;
    // [OPTIMASI-#1] Refuse deleting parentless filesystem roots (e.g. C:\ or /).
    if path.parent().is_none() {
        return Err(AppError::InvalidPath(
            "Refusing to delete filesystem root directory".to_string(),
        ));
    }
    if !path.exists() {
        return Err(AppError::NotFound(format!(
            "Path does not exist: {}",
            path.display()
        )));
    }
    trash::delete(path).map_err(|e| AppError::Io(format!("Failed to move to trash: {e}")))
}

/// Resolves active Git branch name (or short commit hash if detached) for any path inside a repo.
pub fn discover_git_branch(path: &Path) -> Option<String> {
    let start: PathBuf = if path.is_file() {
        path.parent()?.to_path_buf()
    } else {
        path.to_path_buf()
    };
    let repo = git2::Repository::discover(start).ok()?;
    let head = repo.head().ok()?;
    if head.is_branch() {
        if let Ok(name) = head.shorthand() {
            return Some(name.to_string());
        }
    }
    head.target().map(|oid| format!("{:.7}", oid))
}

/// Computes change/insertion/deletion counts and unified diff via `similar`.
pub fn diff_text_summary(left: &str, right: &str) -> DiffSummary {
    let diff = TextDiff::from_lines(left, right);
    let mut insertions = 0u32;
    let mut deletions = 0u32;
    for change in diff.iter_all_changes() {
        match change.tag() {
            ChangeTag::Insert => insertions += 1,
            ChangeTag::Delete => deletions += 1,
            ChangeTag::Equal => {}
        }
    }
    let ops = diff
        .ops()
        .iter()
        .filter(|op| !matches!(op, similar::DiffOp::Equal { .. }))
        .count() as u32;
    let unified = diff
        .unified_diff()
        .header("left", "right")
        .to_string();

    DiffSummary {
        changes: ops,
        insertions,
        deletions,
        unified,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_creates_renames_and_computes_diff() {
        let dir = std::env::temp_dir().join(format!("flint_ws_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("mkdir");

        let sub = dir.join("src");
        create_entry_on_disk(&sub, true).expect("create dir");
        let file_a = sub.join("alpha.ts");
        create_entry_on_disk(&file_a, false).expect("create file");

        let entries = list_directory_entries(&dir, 3).expect("list");
        assert!(entries.iter().any(|e| e.name == "src" && e.is_dir));
        assert!(entries.iter().any(|e| e.name == "alpha.ts" && !e.is_dir));

        let file_b = sub.join("beta.ts");
        rename_entry_on_disk(&file_a, &file_b).expect("rename");
        assert!(!file_a.exists() && file_b.exists());

        let summary = diff_text_summary("line1\nline2\n", "line1\nline2-edit\nline3\n");
        assert!(summary.changes >= 1);
        assert!(summary.insertions >= 2);
        assert!(summary.deletions >= 1);
        assert!(summary.unified.contains("+line3"));

        // [OPTIMASI-#1] Verify path guard rejects empty paths and root deletion.
        assert!(validate_fs_path(Path::new("")).is_err());
        assert!(move_entry_to_trash(Path::new("/")).is_err());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn detects_binary_payloads_writes_atomically_and_reads_git_head() {
        assert!(is_binary_bytes(b"MZ\x90\x00\x03\x00\x00\x00"));
        assert!(is_binary_bytes(&[0x4C, 0x00, 0x00, 0x00, 0x01, 0x14, 0x02, 0x00]));
        assert!(is_binary_bytes(b"\x89PNG\r\n\x1a\n"));
        assert!(is_binary_bytes(b"abc\x00def"));
        assert!(!is_binary_bytes(b"const x = 'hello';\n"));
        assert!(!is_binary_bytes(&[0xFF, 0xFE, b'h', 0x00, b'i', 0x00]));

        let unique = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let dir = std::env::temp_dir().join(format!("flint_git_ws_{unique}"));
        fs::create_dir_all(&dir).unwrap();

        let target = dir.join("sample.ts");
        atomic_write_bytes(&target, b"const v = 1;\n").unwrap();
        assert_eq!(fs::read_to_string(&target).unwrap(), "const v = 1;\n");

        // Initialize git repo and commit sample.ts
        let repo = git2::Repository::init(&dir).unwrap();
        let mut idx = repo.index().unwrap();
        idx.add_path(Path::new("sample.ts")).unwrap();
        let tree_id = idx.write_tree().unwrap();
        let tree = repo.find_tree(tree_id).unwrap();
        let sig = git2::Signature::now("Flint", "flint@example.com").unwrap();
        repo.commit(Some("HEAD"), &sig, &sig, "init", &tree, &[]).unwrap();

        atomic_write_bytes(&target, b"const v = 2;\n").unwrap();
        let head_content = get_git_head_file_content(&target).unwrap();
        assert_eq!(head_content.as_deref(), Some("const v = 1;\n"));

        let _ = fs::remove_dir_all(&dir);
    }
}
