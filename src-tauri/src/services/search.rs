use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Instant;

use globset::{Glob, GlobSet, GlobSetBuilder};
use grep_matcher::Matcher;
use grep_regex::RegexMatcherBuilder;
use grep_searcher::{SearcherBuilder, Sink, SinkError, SinkMatch};
use ignore::WalkBuilder;
use regex::RegexBuilder;
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::AppError;
use crate::services::encoding::{detect_and_decode, detect_eol, encode_text};

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct OpenTabInput {
    pub id: String,
    pub path: Option<String>,
    pub title: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SearchScope {
    CurrentFile {
        path: String,
        content: Option<String>,
    },
    OpenTabs {
        tabs: Vec<OpenTabInput>,
    },
    Folder {
        root: String,
        include_globs: Vec<String>,
        exclude_globs: Vec<String>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct SearchOptions {
    pub query: String,
    pub regex: bool,
    pub match_case: bool,
    pub whole_word: bool,
    pub multiline: bool,
    pub extended_escapes: bool,
    pub scope: SearchScope,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct SearchHit {
    pub search_id: String,
    pub file_path: String,
    pub display_name: String,
    pub line: u32,
    pub column: u32,
    pub match_len: u32,
    pub line_text: String,
    pub match_text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct SearchProgress {
    pub search_id: String,
    pub files_scanned: u32,
    pub total_matches: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct SearchSummary {
    pub search_id: String,
    pub total_matches: u32,
    pub files_matched: u32,
    pub files_scanned: u32,
    pub elapsed_ms: u32,
    pub cancelled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct ReplaceInFilesResult {
    pub files_modified: u32,
    pub replacements_made: u32,
    pub elapsed_ms: u32,
}

pub fn decode_extended_escapes(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();
    while let Some(c) = chars.next() {
        if c != '\\' {
            out.push(c);
            continue;
        }
        match chars.next() {
            Some('n') => out.push('\n'),
            Some('r') => out.push('\r'),
            Some('t') => out.push('\t'),
            Some('0') => out.push('\0'),
            Some('\\') => out.push('\\'),
            Some('x') => {
                let h1 = chars.next();
                let h2 = chars.next();
                if let (Some(a), Some(b)) = (h1, h2) {
                    let hex: String = [a, b].into_iter().collect();
                    if let Ok(byte) = u8::from_str_radix(&hex, 16) {
                        out.push(byte as char);
                        continue;
                    }
                    out.push_str("\\x");
                    out.push(a);
                    out.push(b);
                } else {
                    out.push_str("\\x");
                    if let Some(a) = h1 {
                        out.push(a);
                    }
                }
            }
            Some(other) => {
                out.push('\\');
                out.push(other);
            }
            None => out.push('\\'),
        }
    }
    out
}

pub fn preserve_case(matched: &str, replacement: &str) -> String {
    let letters: Vec<char> = matched.chars().filter(|c| c.is_alphabetic()).collect();
    if letters.is_empty() {
        return replacement.to_string();
    }
    if letters.iter().all(|c| c.is_uppercase()) && (letters.len() > 1 || replacement.len() <= 1) {
        return replacement.to_uppercase();
    }
    if letters.iter().all(|c| c.is_lowercase()) {
        return replacement.to_lowercase();
    }
    if let Some(first) = letters.first() {
        if first.is_uppercase() && letters.iter().skip(1).all(|c| c.is_lowercase()) {
            let mut chars = replacement.chars();
            if let Some(head) = chars.next() {
                let tail: String = chars.collect();
                return format!("{}{}", head.to_uppercase(), tail.to_lowercase());
            }
        }
    }
    replacement.to_string()
}

fn build_pattern(opts: &SearchOptions) -> Result<String, AppError> {
    if opts.query.is_empty() {
        return Err(AppError::Search("Search query cannot be empty".to_string()));
    }
    let raw = if opts.extended_escapes {
        decode_extended_escapes(&opts.query)
    } else {
        opts.query.clone()
    };
    if opts.regex {
        Ok(raw)
    } else {
        Ok(regex::escape(&raw))
    }
}

fn build_grep_matcher(opts: &SearchOptions) -> Result<grep_regex::RegexMatcher, AppError> {
    let pattern = build_pattern(opts)?;
    let mut builder = RegexMatcherBuilder::new();
    builder
        .case_insensitive(!opts.match_case)
        .word(opts.whole_word)
        .multi_line(opts.multiline);
    builder
        .build(&pattern)
        .map_err(|e| AppError::Search(format!("Invalid search pattern: {e}")))
}

fn build_globset(globs: &[String]) -> Result<Option<GlobSet>, AppError> {
    if globs.is_empty() {
        return Ok(None);
    }
    let mut builder = GlobSetBuilder::new();
    for raw in globs {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            continue;
        }
        let glob = Glob::new(trimmed)
            .map_err(|e| AppError::Search(format!("Invalid glob '{trimmed}': {e}")))?;
        builder.add(glob);
    }
    builder
        .build()
        .map(Some)
        .map_err(|e| AppError::Search(format!("Glob build error: {e}")))
}

#[derive(Debug)]
struct SearchIoError(String);

impl std::fmt::Display for SearchIoError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl SinkError for SearchIoError {
    fn error_message<T: std::fmt::Display>(message: T) -> Self {
        Self(message.to_string())
    }
}

struct HitCollector<'a, F: FnMut(SearchHit)> {
    search_id: &'a str,
    file_path: &'a str,
    display_name: &'a str,
    matcher: &'a grep_regex::RegexMatcher,
    cancel: &'a AtomicBool,
    on_hit: &'a mut F,
    file_matches: u32,
}

impl<F: FnMut(SearchHit)> Sink for HitCollector<'_, F> {
    type Error = SearchIoError;

    fn matched(
        &mut self,
        _searcher: &grep_searcher::Searcher,
        mat: &SinkMatch<'_>,
    ) -> Result<bool, Self::Error> {
        if self.cancel.load(Ordering::Relaxed) {
            return Ok(false);
        }

        let line_num = mat.line_number().unwrap_or(1) as u32;
        let line_str = String::from_utf8_lossy(mat.bytes())
            .trim_end_matches(&['\r', '\n'][..])
            .to_string();

        let mut offset = 0usize;
        let bytes = line_str.as_bytes();
        while offset <= bytes.len() {
            match self.matcher.find_at(bytes, offset) {
                Ok(Some(found)) => {
                    let col = line_str[..found.start()].chars().count() as u32 + 1;
                    let match_text = line_str[found.start()..found.end()].to_string();
                    let match_len = match_text.chars().count() as u32;
                    self.file_matches += 1;
                    (self.on_hit)(SearchHit {
                        search_id: self.search_id.to_string(),
                        file_path: self.file_path.to_string(),
                        display_name: self.display_name.to_string(),
                        line: line_num,
                        column: col,
                        match_len,
                        line_text: line_str.clone(),
                        match_text,
                    });
                    if found.end() == offset {
                        offset += 1;
                    } else {
                        offset = found.end();
                    }
                }
                _ => break,
            }
        }

        Ok(!self.cancel.load(Ordering::Relaxed))
    }
}

struct SearchContext<'a> {
    search_id: &'a str,
    matcher: &'a grep_regex::RegexMatcher,
    multiline: bool,
    cancel: &'a AtomicBool,
}

fn is_known_binary_extension(path: &Path) -> bool {
    let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
        return false;
    };
    matches!(
        ext.to_ascii_lowercase().as_str(),
        "exe"
            | "dll"
            | "sys"
            | "msi"
            | "bin"
            | "obj"
            | "lib"
            | "a"
            | "so"
            | "dylib"
            | "wasm"
            | "png"
            | "jpg"
            | "jpeg"
            | "gif"
            | "webp"
            | "ico"
            | "pdf"
            | "zip"
            | "gz"
            | "7z"
            | "rar"
            | "tar"
            | "lnk"
            | "ttf"
            | "woff"
            | "woff2"
            | "sqlite"
            | "db"
    )
}

fn search_slice(
    ctx: &SearchContext<'_>,
    file_path: &str,
    display_name: &str,
    bytes: &[u8],
    on_hit: &mut impl FnMut(SearchHit),
) -> Result<u32, AppError> {
    let mut searcher = SearcherBuilder::new()
        .line_number(true)
        .multi_line(ctx.multiline)
        .build();
    let mut sink = HitCollector {
        search_id: ctx.search_id,
        file_path,
        display_name,
        matcher: ctx.matcher,
        cancel: ctx.cancel,
        on_hit,
        file_matches: 0,
    };
    searcher
        .search_slice(ctx.matcher, bytes, &mut sink)
        .map_err(|e| AppError::Search(e.to_string()))?;
    Ok(sink.file_matches)
}

pub fn execute_search(
    search_id: &str,
    opts: &SearchOptions,
    cancel: &Arc<AtomicBool>,
    mut on_hit: impl FnMut(SearchHit),
    mut on_progress: impl FnMut(SearchProgress),
) -> Result<SearchSummary, AppError> {
    let started = Instant::now();
    let matcher = build_grep_matcher(opts)?;
    let ctx = SearchContext {
        search_id,
        matcher: &matcher,
        multiline: opts.multiline,
        cancel,
    };
    let mut total_matches = 0u32;
    let mut files_matched = 0u32;
    let mut files_scanned = 0u32;

    match &opts.scope {
        SearchScope::CurrentFile { path, content } => {
            files_scanned = 1;
            let bytes = if let Some(text) = content {
                text.as_bytes().to_vec()
            } else {
                fs::read(path)?
            };
            let name = Path::new(path)
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_else(|| path.clone());
            let count = search_slice(&ctx, path, &name, &bytes, &mut on_hit)?;
            if count > 0 {
                files_matched = 1;
                total_matches += count;
            }
        }
        SearchScope::OpenTabs { tabs } => {
            for tab in tabs {
                if cancel.load(Ordering::Relaxed) {
                    break;
                }
                files_scanned += 1;
                let file_path = tab.path.clone().unwrap_or_else(|| tab.id.clone());
                let count = search_slice(
                    &ctx,
                    &file_path,
                    &tab.title,
                    tab.content.as_bytes(),
                    &mut on_hit,
                )?;
                if count > 0 {
                    files_matched += 1;
                    total_matches += count;
                }
            }
        }
        SearchScope::Folder {
            root,
            include_globs,
            exclude_globs,
        } => {
            let root_path = Path::new(root);
            if !root_path.exists() {
                return Err(AppError::NotFound(format!("Folder not found: {root}")));
            }
            let include_set = build_globset(include_globs)?;
            let exclude_set = build_globset(exclude_globs)?;

            let walker = WalkBuilder::new(root_path)
                .hidden(false)
                .git_ignore(true)
                .git_global(true)
                .build();

            for entry in walker.flatten() {
                if cancel.load(Ordering::Relaxed) {
                    break;
                }
                let path = entry.path();
                if !path.is_file() {
                    continue;
                }
                let rel = path.strip_prefix(root_path).unwrap_or(path);
                if let Some(inc) = &include_set {
                    if !inc.is_match(rel) && !inc.is_match(path) {
                        continue;
                    }
                }
                if let Some(exc) = &exclude_set {
                    if exc.is_match(rel) || exc.is_match(path) {
                        continue;
                    }
                }

                if is_known_binary_extension(path) {
                    continue;
                }
                files_scanned += 1;
                if let Ok(bytes) = fs::read(path) {
                    if crate::services::workspace::is_binary_bytes(&bytes) {
                        continue;
                    }
                    let path_str = path.to_string_lossy().into_owned();
                    let rel_str = rel.to_string_lossy().into_owned();
                    let count = search_slice(&ctx, &path_str, &rel_str, &bytes, &mut on_hit)?;
                    if count > 0 {
                        files_matched += 1;
                        total_matches += count;
                    }
                }

                if files_scanned.is_multiple_of(25) {
                    on_progress(SearchProgress {
                        search_id: search_id.to_string(),
                        files_scanned,
                        total_matches,
                    });
                }
            }
        }
    }

    Ok(SearchSummary {
        search_id: search_id.to_string(),
        total_matches,
        files_matched,
        files_scanned,
        elapsed_ms: started.elapsed().as_millis() as u32,
        cancelled: cancel.load(Ordering::Relaxed),
    })
}

pub fn execute_replace_in_files(
    opts: &SearchOptions,
    replacement: &str,
    preserve_case_flag: bool,
) -> Result<ReplaceInFilesResult, AppError> {
    let started = Instant::now();
    let raw_pattern = build_pattern(opts)?;
    let pattern = if opts.whole_word {
        format!(r"\b(?:{raw_pattern})\b")
    } else {
        raw_pattern
    };
    let re = RegexBuilder::new(&pattern)
        .case_insensitive(!opts.match_case)
        .multi_line(opts.multiline)
        .build()
        .map_err(|e| AppError::Search(format!("Invalid regex: {e}")))?;

    let actual_replacement = if opts.extended_escapes {
        decode_extended_escapes(replacement)
    } else {
        replacement.to_string()
    };

    let target_paths: Vec<String> = match &opts.scope {
        SearchScope::CurrentFile { path, .. } => vec![path.clone()],
        SearchScope::OpenTabs { tabs } => tabs.iter().filter_map(|t| t.path.clone()).collect(),
        SearchScope::Folder {
            root,
            include_globs,
            exclude_globs,
        } => {
            let root_path = Path::new(root);
            let include_set = build_globset(include_globs)?;
            let exclude_set = build_globset(exclude_globs)?;
            let mut paths = Vec::new();
            for entry in WalkBuilder::new(root_path).git_ignore(true).build().flatten() {
                let p = entry.path();
                if !p.is_file() {
                    continue;
                }
                let rel = p.strip_prefix(root_path).unwrap_or(p);
                if let Some(inc) = &include_set {
                    if !inc.is_match(rel) && !inc.is_match(p) {
                        continue;
                    }
                }
                if let Some(exc) = &exclude_set {
                    if exc.is_match(rel) || exc.is_match(p) {
                        continue;
                    }
                }
                paths.push(p.to_string_lossy().into_owned());
            }
            paths
        }
    };

    let mut files_modified = 0u32;
    let mut replacements_made = 0u32;

    for path in target_paths {
        if is_known_binary_extension(Path::new(&path)) {
            continue;
        }
        let bytes = match fs::read(&path) {
            Ok(b) => b,
            Err(_) => continue,
        };
        if crate::services::workspace::is_binary_bytes(&bytes) {
            continue;
        }
        let (decoded, enc) = detect_and_decode(&bytes)?;
        let eol = detect_eol(&decoded);
        let mut count_in_file = 0u32;
        let replaced = re.replace_all(&decoded, |caps: &regex::Captures<'_>| {
            count_in_file += 1;
            let matched = caps.get(0).map(|m| m.as_str()).unwrap_or("");
            if preserve_case_flag {
                preserve_case(matched, &actual_replacement)
            } else if opts.regex {
                let mut dst = String::new();
                caps.expand(&actual_replacement, &mut dst);
                dst
            } else {
                actual_replacement.clone()
            }
        });

        if count_in_file > 0 {
            let out_bytes = encode_text(&replaced, enc, eol)?;
            crate::services::workspace::atomic_write_bytes(Path::new(&path), &out_bytes)?;
            files_modified += 1;
            replacements_made += count_in_file;
        }
    }

    Ok(ReplaceInFilesResult {
        files_modified,
        replacements_made,
        elapsed_ms: started.elapsed().as_millis() as u32,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn decodes_extended_escapes_and_preserves_case() {
        assert_eq!(decode_extended_escapes(r"a\nb\tc\\d\x41"), "a\nb\tc\\dA");
        assert_eq!(preserve_case("hello", "WORLD"), "world");
        assert_eq!(preserve_case("Hello", "WORLD"), "World");
        assert_eq!(preserve_case("HELLO", "world"), "WORLD");
    }

    #[test]
    fn searches_open_tabs_with_regex_case_and_whole_word() {
        let cancel = Arc::new(AtomicBool::new(false));
        let opts = SearchOptions {
            query: "query".to_string(),
            regex: false,
            match_case: true,
            whole_word: true,
            multiline: false,
            extended_escapes: false,
            scope: SearchScope::OpenTabs {
                tabs: vec![OpenTabInput {
                    id: "t1".into(),
                    path: Some("search.ts".into()),
                    title: "search.ts".into(),
                    content: "const query = 1;\nconst queryAll = 2;\nconst QUERY = 3;".into(),
                }],
            },
        };

        let mut hits = Vec::new();
        let summary = execute_search("s1", &opts, &cancel, |h| hits.push(h), |_| {}).unwrap();
        assert_eq!(summary.total_matches, 1);
        assert_eq!(hits[0].line, 1);
        assert_eq!(hits[0].column, 7);
    }

    #[test]
    fn searches_and_replaces_folder_respecting_globs_and_gitignore() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("flint_search_{unique}"));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join(".gitignore"), "ignored.txt\n").unwrap();
        fs::write(dir.join("a.ts"), "let alpha = 1;\nlet Alpha = 2;").unwrap();
        fs::write(dir.join("b.md"), "alpha in markdown").unwrap();
        fs::write(dir.join("ignored.txt"), "alpha ignored").unwrap();

        let cancel = Arc::new(AtomicBool::new(false));
        let opts = SearchOptions {
            query: "alpha".to_string(),
            regex: false,
            match_case: false,
            whole_word: true,
            multiline: false,
            extended_escapes: false,
            scope: SearchScope::Folder {
                root: dir.to_string_lossy().into_owned(),
                include_globs: vec!["*.ts".into()],
                exclude_globs: vec![],
            },
        };

        let mut hits = Vec::new();
        let summary = execute_search("s2", &opts, &cancel, |h| hits.push(h), |_| {}).unwrap();
        assert_eq!(summary.total_matches, 2);
        assert_eq!(summary.files_matched, 1);

        let rep = execute_replace_in_files(&opts, "beta", true).unwrap();
        assert_eq!(rep.files_modified, 1);
        assert_eq!(rep.replacements_made, 2);
        let updated = fs::read_to_string(dir.join("a.ts")).unwrap();
        assert_eq!(updated, "let beta = 1;\nlet Beta = 2;");

        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn respects_cancellation_flag() {
        let cancel = Arc::new(AtomicBool::new(true));
        let opts = SearchOptions {
            query: "foo".to_string(),
            regex: false,
            match_case: false,
            whole_word: false,
            multiline: false,
            extended_escapes: false,
            scope: SearchScope::OpenTabs {
                tabs: vec![OpenTabInput {
                    id: "t1".into(),
                    path: None,
                    title: "a.txt".into(),
                    content: "foo bar foo".into(),
                }],
            },
        };
        let mut hits = Vec::new();
        let summary = execute_search("s3", &opts, &cancel, |h| hits.push(h), |_| {}).unwrap();
        assert!(summary.cancelled);
        assert_eq!(hits.len(), 0);
    }
}
