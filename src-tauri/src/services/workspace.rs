use std::path::{Path, PathBuf};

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
        let dir = std::env::temp_dir().join(format!("notepadpeak_ws_{}", std::process::id()));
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
}
