use std::collections::HashMap;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::Manager;
use zip::ZipArchive;

use crate::e2e;
use crate::error::AppError;

const MAX_VSIX_BYTES: usize = 25 * 1024 * 1024;
const OPEN_VSX_BASE: &str = "https://open-vsx.org/api";

/// Validates that a VSIX download URL uses HTTPS and targets Open VSX infrastructure only.
fn is_trusted_vsix_url(url: &str) -> bool {
    let Some(rest) = url.strip_prefix("https://") else {
        return false;
    };
    let authority = rest.split(&['/', '?', '#'][..]).next().unwrap_or("");
    if authority.is_empty() || authority.contains('@') {
        return false;
    }
    let host = authority.split(':').next().unwrap_or("").to_ascii_lowercase();
    host == "open-vsx.org" || host.ends_with(".open-vsx.org")
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq)]
pub struct VscodeExtensionSummary {
    pub id: String,
    pub namespace: String,
    pub name: String,
    pub display_name: String,
    pub description: String,
    pub version: String,
    pub download_count: f64,
    pub verified: bool,
    pub download_url: String,
    pub readme_url: Option<String>,
    pub icon_url: Option<String>,
    pub categories: Vec<String>,
    pub compatibility: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq)]
pub struct VscodeExtensionDetail {
    pub summary: VscodeExtensionSummary,
    pub readme_markdown: String,
    pub permissions: Vec<String>,
    pub versions: Vec<String>,
    pub homepage: Option<String>,
    pub repository: Option<String>,
    pub license: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
pub struct InstalledVscodeTheme {
    pub id: String,
    pub label: String,
    pub ui_theme: String,
    pub bg: Option<String>,
    pub bg_lowest: Option<String>,
    pub panel: Option<String>,
    pub border: Option<String>,
    pub tx: Option<String>,
    pub tx_sec: Option<String>,
    pub accent: Option<String>,
    pub syn_k: Option<String>,
    pub syn_s: Option<String>,
    pub syn_f: Option<String>,
    pub syn_c: Option<String>,
    pub syn_n: Option<String>,
    pub syn_t: Option<String>,
    #[serde(default)]
    pub selection_bg: Option<String>,
    #[serde(default)]
    pub status_bg: Option<String>,
    #[serde(default)]
    pub tab_active_bg: Option<String>,
    #[serde(default)]
    pub line_num_fg: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
pub struct InstalledVscodeSnippet {
    pub language: String,
    pub prefix: String,
    pub body: String,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
pub struct InstalledExtensionRecord {
    pub id: String,
    pub namespace: String,
    pub name: String,
    pub display_name: String,
    pub version: String,
    pub description: String,
    pub publisher: String,
    pub enabled: bool,
    pub kind: String,
    pub compatibility: String,
    pub permissions: Vec<String>,
    pub install_dir: String,
    pub manifest_json: String,
    pub themes: Vec<InstalledVscodeTheme>,
    pub snippets: Vec<InstalledVscodeSnippet>,
    pub worker_source: Option<String>,
    pub commands: Vec<String>,
    #[serde(default)]
    pub main_entry: Option<String>,
    pub readme: String,
}

#[derive(Debug, Deserialize)]
struct OpenVsxSearchResponse {
    #[serde(default)]
    extensions: Vec<OpenVsxExtensionItem>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct OpenVsxExtensionItem {
    namespace: String,
    name: String,
    display_name: Option<String>,
    description: Option<String>,
    version: Option<String>,
    #[serde(default)]
    download_count: u64,
    #[serde(default)]
    verified: bool,
    timestamp: Option<String>,
    #[serde(default)]
    categories: Vec<String>,
    #[serde(default)]
    files: HashMap<String, String>,
    #[serde(default)]
    all_versions: HashMap<String, String>,
    homepage: Option<String>,
    repository: Option<String>,
    license: Option<String>,
}

fn http_client() -> Result<reqwest::Client, AppError> {
    reqwest::Client::builder()
        .user_agent(concat!("Flint-Editor/", env!("CARGO_PKG_VERSION")))
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| AppError::Internal(format!("HTTP client error: {e}")))
}

fn validate_segment(val: &str, field: &str) -> Result<String, AppError> {
    let trimmed = val.trim();
    if trimmed.is_empty()
        || trimmed.contains("..")
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains('\0')
    {
        return Err(AppError::InvalidPath(format!("Invalid extension {field}: {val}")));
    }
    Ok(trimmed.to_string())
}

fn extensions_root(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    let base = e2e::e2e_data_dir()
        .or_else(|| app.path().app_data_dir().ok())
        .ok_or_else(|| AppError::Io("Could not resolve app data directory".to_string()))?;
    let dir = base.join("extensions");
    std::fs::create_dir_all(&dir)?;
    Ok(dir)
}

fn classify_open_vsx_compatibility(categories: &[String], name: &str, desc: &str) -> String {
    let lower_cats: Vec<String> = categories.iter().map(|c| c.to_lowercase()).collect();
    let combined = format!("{} {}", name.to_lowercase(), desc.to_lowercase());
    if lower_cats.iter().any(|c| c.contains("theme") || c.contains("snippet"))
        || combined.contains("color theme")
        || combined.contains("snippets")
    {
        return "theme-snippet".to_string();
    }
    "vscode-host-only".to_string()
}

fn to_summary(item: &OpenVsxExtensionItem) -> VscodeExtensionSummary {
    let version = item.version.clone().unwrap_or_else(|| "0.0.0".to_string());
    let display_name = item
        .display_name
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(&item.name)
        .to_string();
    let description = item.description.clone().unwrap_or_default();
    let download_url = item
        .files
        .get("download")
        .cloned()
        .unwrap_or_else(|| {
            format!(
                "{OPEN_VSX_BASE}/{}/{}/{}/file/{}.{}-{}.vsix",
                item.namespace, item.name, version, item.namespace, item.name, version
            )
        });
    let compatibility = classify_open_vsx_compatibility(&item.categories, &display_name, &description);

    VscodeExtensionSummary {
        id: format!("{}.{}", item.namespace, item.name),
        namespace: item.namespace.clone(),
        name: item.name.clone(),
        display_name,
        description,
        version,
        download_count: item.download_count as f64,
        verified: item.verified,
        download_url,
        readme_url: item.files.get("readme").cloned(),
        icon_url: item.files.get("icon").cloned(),
        categories: item.categories.clone(),
        compatibility,
        updated_at: item.timestamp.clone().unwrap_or_default(),
    }
}

/// Strips UTF-8 BOM, `//` line comments, `/* ... */` block comments, and trailing commas from JSONC cleanly.
pub fn strip_jsonc(input: &str) -> String {
    let trimmed = input.trim_start_matches('\u{FEFF}');
    let chars: Vec<char> = trimmed.chars().collect();
    let mut out = String::with_capacity(trimmed.len());
    let mut i = 0;
    let mut in_string = false;
    let mut escaped = false;

    while i < chars.len() {
        let ch = chars[i];
        if in_string {
            out.push(ch);
            if escaped {
                escaped = false;
            } else if ch == '\\' {
                escaped = true;
            } else if ch == '"' {
                in_string = false;
            }
            i += 1;
            continue;
        }

        if ch == '"' {
            in_string = true;
            out.push(ch);
            i += 1;
            continue;
        }

        if ch == '/' && i + 1 < chars.len() {
            let next = chars[i + 1];
            if next == '/' {
                i += 2;
                while i < chars.len() && chars[i] != '\n' {
                    i += 1;
                }
                continue;
            }
            if next == '*' {
                i += 2;
                while i + 1 < chars.len() && !(chars[i] == '*' && chars[i + 1] == '/') {
                    i += 1;
                }
                i = (i + 2).min(chars.len());
                continue;
            }
        }

        out.push(ch);
        i += 1;
    }

    // Remove trailing commas before `}` or `]`
    let out_chars: Vec<char> = out.chars().collect();
    let mut final_out = String::with_capacity(out.len());
    let mut in_str = false;
    let mut esc = false;
    let mut j = 0;
    while j < out_chars.len() {
        let c = out_chars[j];
        if in_str {
            final_out.push(c);
            if esc {
                esc = false;
            } else if c == '\\' {
                esc = true;
            } else if c == '"' {
                in_str = false;
            }
            j += 1;
            continue;
        }
        if c == '"' {
            in_str = true;
            final_out.push(c);
            j += 1;
            continue;
        }
        if c == ',' {
            let mut k = j + 1;
            while k < out_chars.len() && out_chars[k].is_whitespace() {
                k += 1;
            }
            if k < out_chars.len() && (out_chars[k] == '}' || out_chars[k] == ']') {
                j += 1;
                continue;
            }
        }
        final_out.push(c);
        j += 1;
    }
    final_out
}

fn normalize_hex(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if !trimmed.starts_with('#') {
        return None;
    }
    let hex = &trimmed[1..];
    if hex.len() == 6 && hex.chars().all(|c| c.is_ascii_hexdigit()) {
        return Some(format!("#{}", hex.to_uppercase()));
    }
    if hex.len() == 8 && hex.chars().all(|c| c.is_ascii_hexdigit()) {
        return Some(format!("#{}", hex[..6].to_uppercase()));
    }
    None
}

fn match_token_color(token_colors: &[serde_json::Value], scopes: &[&str]) -> Option<String> {
    for entry in token_colors {
        let settings = entry.get("settings")?;
        let fg = normalize_hex(settings.get("foreground").and_then(|v| v.as_str()));
        if fg.is_none() {
            continue;
        }
        if let Some(scope_val) = entry.get("scope") {
            let matched = match scope_val {
                serde_json::Value::String(s) => s
                    .split(',')
                    .map(|p| p.trim())
                    .any(|p| scopes.iter().any(|target| p == *target || p.starts_with(&format!("{target}.")))),
                serde_json::Value::Array(arr) => arr.iter().any(|item| {
                    item.as_str()
                        .map(|p| {
                            let p = p.trim();
                            scopes.iter().any(|target| p == *target || p.starts_with(&format!("{target}.")))
                        })
                        .unwrap_or(false)
                }),
                _ => false,
            };
            if matched {
                return fg;
            }
        }
    }
    None
}

fn match_semantic_color(
    sem_colors: Option<&serde_json::Map<String, serde_json::Value>>,
    keys: &[&str],
) -> Option<String> {
    let map = sem_colors?;
    for key in keys {
        for (k, val) in map {
            let base_key = k.split(':').next().unwrap_or(k);
            if base_key == *key || base_key.starts_with(&format!("{key}.")) {
                let candidate = match val {
                    serde_json::Value::String(s) => Some(s.as_str()),
                    serde_json::Value::Object(obj) => obj.get("foreground").and_then(|v| v.as_str()),
                    _ => None,
                };
                if let Some(hex) = normalize_hex(candidate) {
                    return Some(hex);
                }
            }
        }
    }
    None
}

fn parse_theme_from_value(
    id: &str,
    label: &str,
    ui_theme_hint: &str,
    val: &serde_json::Value,
) -> InstalledVscodeTheme {
    let colors = val.get("colors").and_then(|v| v.as_object());
    let token_colors = val
        .get("tokenColors")
        .and_then(|v| v.as_array())
        .map(|a| a.as_slice())
        .unwrap_or(&[]);
    let sem_colors = val.get("semanticTokenColors").and_then(|v| v.as_object());

    let ui_type = if val
        .get("type")
        .and_then(|v| v.as_str())
        .map(|t| t.eq_ignore_ascii_case("light"))
        .unwrap_or_else(|| ui_theme_hint.eq_ignore_ascii_case("vs"))
    {
        "light"
    } else {
        "dark"
    };

    let get_color = |key: &str| colors.and_then(|m| m.get(key)).and_then(|v| v.as_str());

    let bg = normalize_hex(get_color("editor.background"));
    let panel = normalize_hex(
        get_color("sideBar.background")
            .or_else(|| get_color("activityBar.background"))
            .or_else(|| get_color("editorGroupHeader.tabsBackground")),
    );

    InstalledVscodeTheme {
        id: id.to_string(),
        label: label.to_string(),
        ui_theme: ui_type.to_string(),
        bg: bg.clone(),
        bg_lowest: bg,
        panel,
        border: normalize_hex(
            get_color("panel.border")
                .or_else(|| get_color("sideBar.border"))
                .or_else(|| get_color("editorGroup.border")),
        ),
        tx: normalize_hex(get_color("editor.foreground").or_else(|| get_color("foreground"))),
        tx_sec: normalize_hex(
            get_color("sideBar.foreground")
                .or_else(|| get_color("foreground"))
                .or_else(|| get_color("descriptionForeground")),
        ),
        accent: normalize_hex(
            get_color("focusBorder")
                .or_else(|| get_color("button.background"))
                .or_else(|| get_color("textLink.foreground"))
                .or_else(|| get_color("activityBarBadge.background"))
                .or_else(|| get_color("statusBar.background")),
        ),
        syn_k: match_token_color(token_colors, &["keyword", "storage", "storage.type"])
            .or_else(|| match_semantic_color(sem_colors, &["keyword"])),
        syn_s: match_token_color(token_colors, &["string"])
            .or_else(|| match_semantic_color(sem_colors, &["string", "regexp"])),
        syn_f: match_token_color(token_colors, &["entity.name.function", "support.function"])
            .or_else(|| match_semantic_color(sem_colors, &["function", "method", "macro"])),
        syn_c: match_token_color(token_colors, &["comment"])
            .or_else(|| match_semantic_color(sem_colors, &["comment"])),
        syn_n: match_token_color(token_colors, &["constant.numeric", "constant.language"])
            .or_else(|| match_semantic_color(sem_colors, &["number", "enumMember"])),
        syn_t: match_token_color(token_colors, &["entity.name.type", "entity.name.class", "support.class"])
            .or_else(|| match_semantic_color(sem_colors, &["type", "class", "interface", "struct", "enum"])),
        selection_bg: normalize_hex(get_color("editor.selectionBackground")),
        status_bg: normalize_hex(get_color("statusBar.background")),
        tab_active_bg: normalize_hex(get_color("tab.activeBackground")),
        line_num_fg: normalize_hex(get_color("editorLineNumber.foreground")),
    }
}

/// Parses a VS Code Color Theme JSONC payload into a Flint `InstalledVscodeTheme`.
pub fn parse_vscode_theme_json(
    id: &str,
    label: &str,
    ui_theme_hint: &str,
    raw_jsonc: &str,
) -> Option<InstalledVscodeTheme> {
    let cleaned = strip_jsonc(raw_jsonc);
    let val: serde_json::Value = serde_json::from_str(&cleaned).ok()?;
    Some(parse_theme_from_value(id, label, ui_theme_hint, &val))
}

fn normalize_snippet_language(lang: &str) -> String {
    match lang.trim().to_lowercase().as_str() {
        "typescriptreact" => "tsx".to_string(),
        "javascriptreact" => "jsx".to_string(),
        "shellscript" => "bash".to_string(),
        "c++" => "cpp".to_string(),
        "csharp" => "cs".to_string(),
        "jsonc" => "json".to_string(),
        "docker" => "dockerfile".to_string(),
        other => other.to_string(),
    }
}

/// Parses a VS Code snippets JSONC file into a list of `InstalledVscodeSnippet`.
pub fn parse_vscode_snippets_json(language: &str, raw_jsonc: &str) -> Vec<InstalledVscodeSnippet> {
    let cleaned = strip_jsonc(raw_jsonc);
    let Ok(serde_json::Value::Object(map)) = serde_json::from_str::<serde_json::Value>(&cleaned) else {
        return Vec::new();
    };
    let normalized_lang = normalize_snippet_language(language);
    let mut out = Vec::new();
    for (name, val) in map {
        let Some(prefix_val) = val.get("prefix") else {
            continue;
        };
        let prefixes: Vec<String> = match prefix_val {
            serde_json::Value::String(s) => vec![s.clone()],
            serde_json::Value::Array(arr) => arr.iter().filter_map(|v| v.as_str().map(String::from)).collect(),
            _ => Vec::new(),
        };
        let body = match val.get("body") {
            Some(serde_json::Value::String(s)) => s.clone(),
            Some(serde_json::Value::Array(lines)) => lines
                .iter()
                .filter_map(|v| v.as_str())
                .collect::<Vec<_>>()
                .join("\n"),
            _ => continue,
        };
        let description = val
            .get("description")
            .and_then(|v| v.as_str())
            .unwrap_or(&name)
            .to_string();

        for prefix in prefixes {
            if !prefix.trim().is_empty() {
                out.push(InstalledVscodeSnippet {
                    language: normalized_lang.clone(),
                    prefix,
                    body: body.clone(),
                    description: description.clone(),
                });
            }
        }
    }
    out
}

fn resolve_zip_relative_path(base_file: &str, rel_target: &str) -> String {
    let norm_base = base_file.trim_start_matches("./").replace('\\', "/");
    let mut parts: Vec<&str> = norm_base.split('/').collect();
    if !parts.is_empty() {
        parts.pop();
    }
    let clean_rel = rel_target.replace('\\', "/");
    for seg in clean_rel.split('/') {
        match seg {
            "" | "." => {}
            ".." => {
                parts.pop();
            }
            s => parts.push(s),
        }
    }
    parts.join("/")
}

fn load_theme_value_recursive(
    archive: &mut ZipArchive<Cursor<Vec<u8>>>,
    rel_path: &str,
    depth: u8,
    visited: &mut std::collections::HashSet<String>,
) -> Option<serde_json::Value> {
    if depth > 6 {
        return None;
    }
    let norm_key = resolve_zip_relative_path("package.json", rel_path).to_lowercase();
    if !visited.insert(norm_key) {
        return None;
    }

    let raw = read_zip_text_case_insensitive(archive, rel_path)?;
    let cleaned = strip_jsonc(&raw);
    let mut child: serde_json::Value = serde_json::from_str(&cleaned).ok()?;

    let include_rel = child
        .get("include")
        .and_then(|v| v.as_str())
        .map(String::from);

    if let Some(inc) = include_rel {
        let resolved_parent_path = resolve_zip_relative_path(rel_path, &inc);
        if let Some(mut parent) = load_theme_value_recursive(archive, &resolved_parent_path, depth + 1, visited) {
            if child.get("type").is_none() {
                if let Some(pt) = parent.get("type").cloned() {
                    child["type"] = pt;
                }
            }
            // Merge colors: parent first, child overrides
            let mut merged_colors = serde_json::Map::new();
            if let Some(pc) = parent.get("colors").and_then(|v| v.as_object()) {
                for (k, v) in pc {
                    merged_colors.insert(k.clone(), v.clone());
                }
            }
            if let Some(cc) = child.get("colors").and_then(|v| v.as_object()) {
                for (k, v) in cc {
                    merged_colors.insert(k.clone(), v.clone());
                }
            }
            child["colors"] = serde_json::Value::Object(merged_colors);

            // Merge tokenColors: child rules first (higher precedence), then parent rules
            let mut merged_tokens = Vec::new();
            if let Some(ct) = child.get("tokenColors").and_then(|v| v.as_array()) {
                merged_tokens.extend(ct.iter().cloned());
            }
            if let Some(pt) = parent.get("tokenColors").and_then(|v| v.as_array()) {
                merged_tokens.extend(pt.iter().cloned());
            }
            child["tokenColors"] = serde_json::Value::Array(merged_tokens);

            // Merge semanticTokenColors: parent first, child overrides
            let mut merged_sem = serde_json::Map::new();
            if let Some(ps) = parent.get_mut("semanticTokenColors").and_then(|v| v.as_object()) {
                for (k, v) in ps {
                    merged_sem.insert(k.clone(), v.clone());
                }
            }
            if let Some(cs) = child.get("semanticTokenColors").and_then(|v| v.as_object()) {
                for (k, v) in cs {
                    merged_sem.insert(k.clone(), v.clone());
                }
            }
            if !merged_sem.is_empty() {
                child["semanticTokenColors"] = serde_json::Value::Object(merged_sem);
            }
        }
    }

    Some(child)
}

fn read_zip_text_case_insensitive(
    archive: &mut ZipArchive<Cursor<Vec<u8>>>,
    rel_path: &str,
) -> Option<String> {
    let normalized = rel_path.trim_start_matches("./").replace('\\', "/");
    let candidates = [
        format!("extension/{normalized}"),
        normalized.clone(),
    ];
    for idx in 0..archive.len() {
        let mut entry = archive.by_index(idx).ok()?;
        let name = entry.name().ok()?.replace('\\', "/");
        if candidates.iter().any(|c| c.eq_ignore_ascii_case(&name)) {
            let mut buf = String::new();
            entry.read_to_string(&mut buf).ok()?;
            return Some(buf);
        }
    }
    None
}

/// Extracts and registers a `.vsix` package archive into `target_dir` and returns the record.
pub fn extract_vsix_to_dir(
    vsix_bytes: Vec<u8>,
    namespace: &str,
    name: &str,
    target_dir: &Path,
) -> Result<InstalledExtensionRecord, AppError> {
    const MAX_VSIX_EXTRACTED_BYTES: u64 = 50 * 1024 * 1024;
    if vsix_bytes.len() > MAX_VSIX_BYTES {
        return Err(AppError::InvalidPath("VSIX package exceeds 25 MB limit".to_string()));
    }
    if target_dir.exists() {
        std::fs::remove_dir_all(target_dir)?;
    }
    std::fs::create_dir_all(target_dir)?;
    let canonical_target = std::fs::canonicalize(target_dir)?;

    let cursor = Cursor::new(vsix_bytes);
    let mut archive = ZipArchive::new(cursor)
        .map_err(|e| AppError::InvalidPath(format!("Invalid VSIX archive: {e}")))?;

    let mut total_extracted: u64 = 0;
    for idx in 0..archive.len() {
        let mut entry = archive
            .by_index(idx)
            .map_err(|e| AppError::Io(format!("ZIP read error: {e}")))?;
        let is_unix_symlink = entry
            .unix_mode()
            .is_some_and(|mode| (mode & 0o170000) == 0o120000);
        if entry.is_symlink() || is_unix_symlink {
            return Err(AppError::InvalidPath(
                "VSIX package contains disallowed symlink entry".to_string(),
            ));
        }
        let Some(rel) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
            return Err(AppError::InvalidPath(
                "VSIX package contains unsafe path traversal entry".to_string(),
            ));
        };
        let out_path = canonical_target.join(rel);
        if entry.is_dir() {
            std::fs::create_dir_all(&out_path)?;
        } else {
            if let Some(parent) = out_path.parent() {
                std::fs::create_dir_all(parent)?;
                let canon_parent = std::fs::canonicalize(parent)?;
                if !canon_parent.starts_with(&canonical_target) {
                    return Err(AppError::InvalidPath(
                        "VSIX extraction escaped target directory".to_string(),
                    ));
                }
            }
            let remaining = MAX_VSIX_EXTRACTED_BYTES.saturating_sub(total_extracted);
            let mut out_file = std::fs::File::create(&out_path)?;
            let mut limited = std::io::Read::take(&mut entry, remaining + 1);
            let copied = std::io::copy(&mut limited, &mut out_file)?;
            total_extracted = total_extracted.saturating_add(copied);
            if total_extracted > MAX_VSIX_EXTRACTED_BYTES {
                drop(out_file);
                let _ = std::fs::remove_dir_all(target_dir);
                return Err(AppError::InvalidPath(
                    "VSIX decompressed size exceeds 50 MB safety limit".to_string(),
                ));
            }
        }
    }

    let pkg_raw = read_zip_text_case_insensitive(&mut archive, "package.json")
        .ok_or_else(|| AppError::InvalidPath("VSIX archive missing extension/package.json".to_string()))?;
    let pkg: serde_json::Value = serde_json::from_str(&strip_jsonc(&pkg_raw))?;
    let nls_map: HashMap<String, String> = read_zip_text_case_insensitive(&mut archive, "package.nls.json")
        .and_then(|raw| serde_json::from_str::<HashMap<String, String>>(&strip_jsonc(&raw)).ok())
        .unwrap_or_default();

    let resolve_nls = |raw: Option<&str>, fallback: &str| -> String {
        let Some(s) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
            return fallback.to_string();
        };
        if s.starts_with('%') && s.ends_with('%') && s.len() > 2 {
            let key = &s[1..s.len() - 1];
            return nls_map.get(key).cloned().unwrap_or_else(|| fallback.to_string());
        }
        s.to_string()
    };

    let display_name = resolve_nls(pkg.get("displayName").and_then(|v| v.as_str()), name);
    let version = pkg
        .get("version")
        .and_then(|v| v.as_str())
        .unwrap_or("0.0.0")
        .to_string();
    let description = resolve_nls(pkg.get("description").and_then(|v| v.as_str()), "");
    let publisher = pkg
        .get("publisher")
        .and_then(|v| v.as_str())
        .unwrap_or(namespace)
        .to_string();

    let mut themes = Vec::new();
    let mut snippets = Vec::new();
    let contributes = pkg.get("contributes");

    if let Some(theme_arr) = contributes.and_then(|c| c.get("themes")).and_then(|v| v.as_array()) {
        for (i, t) in theme_arr.iter().enumerate() {
            let Some(path_str) = t.get("path").and_then(|v| v.as_str()) else {
                continue;
            };
            let label = resolve_nls(t.get("label").and_then(|v| v.as_str()), &display_name);
            let ui_theme = t.get("uiTheme").and_then(|v| v.as_str()).unwrap_or("vs-dark");
            let mut visited = std::collections::HashSet::new();
            if let Some(merged_val) = load_theme_value_recursive(&mut archive, path_str, 0, &mut visited) {
                let theme_id = format!("{namespace}.{name}#theme-{i}");
                themes.push(parse_theme_from_value(&theme_id, &label, ui_theme, &merged_val));
            }
        }
    }

    if let Some(snip_arr) = contributes.and_then(|c| c.get("snippets")).and_then(|v| v.as_array()) {
        for s in snip_arr {
            let Some(path_str) = s.get("path").and_then(|v| v.as_str()) else {
                continue;
            };
            let lang = s.get("language").and_then(|v| v.as_str()).unwrap_or("plaintext");
            if let Some(raw_snip) = read_zip_text_case_insensitive(&mut archive, path_str) {
                snippets.extend(parse_vscode_snippets_json(lang, &raw_snip));
            }
        }
    }

    let main_entry = pkg
        .get("main")
        .and_then(|v| v.as_str())
        .or_else(|| pkg.get("browser").and_then(|v| v.as_str()))
        .map(String::from);
    let has_js_main = main_entry.is_some();
    let contributed_commands: Vec<String> = contributes
        .and_then(|c| c.get("commands"))
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|item| item.get("command").and_then(|c| c.as_str()).map(String::from))
                .collect()
        })
        .unwrap_or_default();

    let compatibility = if has_js_main {
        if !themes.is_empty() || !snippets.is_empty() {
            "partial".to_string()
        } else {
            "sidecar-host".to_string()
        }
    } else if !themes.is_empty() || !snippets.is_empty() {
        "theme-snippet".to_string()
    } else {
        "vscode-host-only".to_string()
    };

    let mut permissions = Vec::new();
    if !themes.is_empty() {
        permissions.push("theme:palette".to_string());
    }
    if !snippets.is_empty() {
        permissions.push("editor:snippets".to_string());
    }
    if has_js_main {
        permissions.push("vscode:host-api".to_string());
    }
    if permissions.is_empty() {
        permissions.push("metadata:read".to_string());
    }

    let readme = read_zip_text_case_insensitive(&mut archive, "README.md").unwrap_or_default();
    let id = format!("{namespace}.{name}");

    let record = InstalledExtensionRecord {
        id: id.clone(),
        namespace: namespace.to_string(),
        name: name.to_string(),
        display_name,
        version,
        description,
        publisher,
        enabled: true,
        kind: "vscode-vsix".to_string(),
        compatibility,
        permissions,
        install_dir: target_dir.to_string_lossy().to_string(),
        manifest_json: pkg_raw,
        themes,
        snippets,
        worker_source: None,
        commands: contributed_commands,
        main_entry,
        readme,
    };

    let record_path = target_dir.join("flint-extension.json");
    std::fs::write(&record_path, serde_json::to_string_pretty(&record)?)?;
    Ok(record)
}

/// Searches the live Open VSX Registry for VS Code extensions.
#[tauri::command]
#[specta::specta]
pub async fn search_vscode_extensions(
    query: String,
    category: Option<String>,
    offset: u32,
    size: u32,
) -> Result<Vec<VscodeExtensionSummary>, AppError> {
    let client = http_client()?;
    let limit = size.clamp(1, 36);
    let q = urlencoding_encode(query.trim());
    let mut url = format!("{OPEN_VSX_BASE}/-/search?query={q}&size={limit}&offset={offset}&sortBy=relevance&sortOrder=desc");
    if let Some(cat) = category.as_deref().map(str::trim).filter(|c| !c.is_empty()) {
        url.push_str("&category=");
        url.push_str(&urlencoding_encode(cat));
    }

    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| AppError::Io(format!("Failed to query Open VSX registry: {e}")))?;
    if !resp.status().is_success() {
        return Err(AppError::Io(format!("Open VSX returned HTTP {}", resp.status())));
    }
    let body = resp
        .text()
        .await
        .map_err(|e| AppError::Io(format!("Failed reading registry response: {e}")))?;
    let parsed: OpenVsxSearchResponse = serde_json::from_str(&body)?;
    Ok(parsed.extensions.iter().map(to_summary).collect())
}

/// Fetches detailed metadata and README markdown for a specific Open VSX extension.
#[tauri::command]
#[specta::specta]
pub async fn get_vscode_extension_detail(
    namespace: String,
    name: String,
) -> Result<VscodeExtensionDetail, AppError> {
    let ns = validate_segment(&namespace, "namespace")?;
    let ext_name = validate_segment(&name, "name")?;
    let client = http_client()?;

    let url = format!("{OPEN_VSX_BASE}/{ns}/{ext_name}");
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| AppError::Io(format!("Failed to load extension detail: {e}")))?;
    if !resp.status().is_success() {
        return Err(AppError::NotFound(format!("Extension {ns}.{ext_name} not found ({})", resp.status())));
    }
    let body = resp
        .text()
        .await
        .map_err(|e| AppError::Io(format!("Failed reading detail body: {e}")))?;
    let item: OpenVsxExtensionItem = serde_json::from_str(&body)?;
    let summary = to_summary(&item);

    let readme_markdown = if let Some(readme_url) = summary.readme_url.as_deref() {
        match client.get(readme_url).send().await {
            Ok(r) if r.status().is_success() => r.text().await.unwrap_or_default().chars().take(65536).collect(),
            _ => String::new(),
        }
    } else {
        String::new()
    };

    let mut versions: Vec<String> = item.all_versions.keys().cloned().collect();
    versions.sort();
    versions.reverse();
    if versions.is_empty() {
        versions.push(summary.version.clone());
    }

    let mut permissions = Vec::new();
    if summary.compatibility == "theme-snippet" {
        permissions.push("theme:palette".to_string());
        permissions.push("editor:snippets".to_string());
    } else {
        permissions.push("vscode:host-api".to_string());
    }

    Ok(VscodeExtensionDetail {
        summary,
        readme_markdown,
        permissions,
        versions: versions.into_iter().take(10).collect(),
        homepage: item.homepage,
        repository: item.repository,
        license: item.license,
    })
}

/// Downloads and unpacks a VS Code `.vsix` package from Open VSX into Flint's local extensions directory.
#[tauri::command]
#[specta::specta]
pub async fn install_vscode_extension(
    app: tauri::AppHandle,
    namespace: String,
    name: String,
    version: Option<String>,
    download_url: Option<String>,
) -> Result<InstalledExtensionRecord, AppError> {
    let ns = validate_segment(&namespace, "namespace")?;
    let ext_name = validate_segment(&name, "name")?;
    let client = http_client()?;

    let resolved_url = match download_url.filter(|u| !u.trim().is_empty()) {
        Some(u) => {
            if !is_trusted_vsix_url(&u) {
                return Err(AppError::InvalidPath(
                    "Untrusted VSIX download URL; only https://open-vsx.org hosts are permitted".to_string(),
                ));
            }
            u
        }
        None => {
            let meta_url = if let Some(v) = version.as_deref().filter(|v| !v.is_empty()) {
                format!("{OPEN_VSX_BASE}/{ns}/{ext_name}/{v}")
            } else {
                format!("{OPEN_VSX_BASE}/{ns}/{ext_name}")
            };
            let meta_resp = client
                .get(&meta_url)
                .send()
                .await
                .map_err(|e| AppError::Io(format!("Failed to resolve VSIX URL: {e}")))?;
            let meta_text = meta_resp
                .text()
                .await
                .map_err(|e| AppError::Io(format!("Failed reading extension metadata: {e}")))?;
            let item: OpenVsxExtensionItem = serde_json::from_str(&meta_text)?;
            let url = to_summary(&item).download_url;
            if !is_trusted_vsix_url(&url) {
                return Err(AppError::InvalidPath(
                    "Resolved VSIX download URL points outside trusted Open VSX hosts".to_string(),
                ));
            }
            url
        }
    };

    let mut vsix_resp = client
        .get(&resolved_url)
        .send()
        .await
        .map_err(|e| AppError::Io(format!("Failed downloading VSIX: {e}")))?;
    if !vsix_resp.status().is_success() {
        return Err(AppError::Io(format!("VSIX download returned HTTP {}", vsix_resp.status())));
    }
    if let Some(len) = vsix_resp.content_length() {
        if len > MAX_VSIX_BYTES as u64 {
            return Err(AppError::InvalidPath("VSIX package exceeds 25 MB limit".to_string()));
        }
    }
    let mut vsix_bytes: Vec<u8> = Vec::new();
    while let Some(chunk) = vsix_resp
        .chunk()
        .await
        .map_err(|e| AppError::Io(format!("Failed reading VSIX stream: {e}")))?
    {
        if vsix_bytes.len().saturating_add(chunk.len()) > MAX_VSIX_BYTES {
            return Err(AppError::InvalidPath("VSIX package exceeds 25 MB limit".to_string()));
        }
        vsix_bytes.extend_from_slice(&chunk);
    }

    let target_dir = extensions_root(&app)?.join(format!("{ns}.{ext_name}"));
    extract_vsix_to_dir(vsix_bytes, &ns, &ext_name, &target_dir)
}

/// Lists all locally installed Flint & VS Code `.vsix` extensions.
#[tauri::command]
#[specta::specta]
pub fn list_installed_extensions(
    app: tauri::AppHandle,
) -> Result<Vec<InstalledExtensionRecord>, AppError> {
    let root = extensions_root(&app)?;
    let mut list = Vec::new();
    for entry in std::fs::read_dir(root)? {
        let entry = entry?;
        if !entry.path().is_dir() {
            continue;
        }
        let meta = entry.path().join("flint-extension.json");
        if !meta.exists() {
            continue;
        }
        if let Ok(raw) = std::fs::read_to_string(&meta) {
            if let Ok(rec) = serde_json::from_str::<InstalledExtensionRecord>(&raw) {
                list.push(rec);
            }
        }
    }
    list.sort_by(|a, b| a.display_name.cmp(&b.display_name));
    Ok(list)
}

/// Enables or disables an installed extension and persists its state.
#[tauri::command]
#[specta::specta]
pub fn set_extension_enabled(
    app: tauri::AppHandle,
    id: String,
    enabled: bool,
) -> Result<InstalledExtensionRecord, AppError> {
    let clean_id = validate_segment(&id, "id")?;
    let meta = extensions_root(&app)?.join(&clean_id).join("flint-extension.json");
    if !meta.exists() {
        return Err(AppError::NotFound(format!("Extension not installed: {clean_id}")));
    }
    let raw = std::fs::read_to_string(&meta)?;
    let mut rec: InstalledExtensionRecord = serde_json::from_str(&raw)?;
    rec.enabled = enabled;
    std::fs::write(&meta, serde_json::to_string_pretty(&rec)?)?;
    Ok(rec)
}

/// Uninstalls an extension from disk cleanly.
#[tauri::command]
#[specta::specta]
pub fn uninstall_extension(app: tauri::AppHandle, id: String) -> Result<(), AppError> {
    let clean_id = validate_segment(&id, "id")?;
    let target = extensions_root(&app)?.join(&clean_id);
    if target.exists() {
        std::fs::remove_dir_all(target)?;
    }
    Ok(())
}

/// Installs a native Flint sandboxed Web Worker extension from raw JSON manifest text.
#[tauri::command]
#[specta::specta]
pub fn install_flint_manifest_extension(
    app: tauri::AppHandle,
    manifest_json: String,
) -> Result<InstalledExtensionRecord, AppError> {
    let val: serde_json::Value = serde_json::from_str(&manifest_json)?;
    let id_raw = val
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::InvalidPath("Manifest missing 'id'".to_string()))?;
    let clean_id = validate_segment(id_raw, "id")?;
    let name = val
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or(&clean_id)
        .to_string();
    let version = val
        .get("version")
        .and_then(|v| v.as_str())
        .unwrap_or("1.0.0")
        .to_string();
    let description = val
        .get("description")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let worker_source = val
        .get("workerSource")
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::InvalidPath("Manifest missing 'workerSource'".to_string()))?
        .to_string();
    let permissions: Vec<String> = val
        .get("permissions")
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().filter_map(|v| v.as_str().map(String::from)).collect())
        .unwrap_or_default();
    let commands: Vec<String> = val
        .get("commands")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|c| c.get("title").and_then(|t| t.as_str()).map(String::from))
                .collect()
        })
        .unwrap_or_default();

    let (ns, short_name) = clean_id
        .split_once('.')
        .map(|(a, b)| (a.to_string(), b.to_string()))
        .unwrap_or_else(|| ("local".to_string(), clean_id.clone()));

    let target_dir = extensions_root(&app)?.join(&clean_id);
    std::fs::create_dir_all(&target_dir)?;

    let rec = InstalledExtensionRecord {
        id: clean_id,
        namespace: ns.clone(),
        name: short_name,
        display_name: name,
        version,
        description,
        publisher: ns,
        enabled: true,
        kind: "flint-worker".to_string(),
        compatibility: "worker-native".to_string(),
        permissions,
        install_dir: target_dir.to_string_lossy().to_string(),
        manifest_json,
        themes: Vec::new(),
        snippets: Vec::new(),
        worker_source: Some(worker_source),
        commands,
        main_entry: None,
        readme: String::new(),
    };

    std::fs::write(
        target_dir.join("flint-extension.json"),
        serde_json::to_string_pretty(&rec)?,
    )?;
    Ok(rec)
}

fn urlencoding_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for byte in input.as_bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*byte as char)
            }
            b' ' => out.push('+'),
            other => out.push_str(&format!("%{other:02X}")),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn parses_jsonc_vscode_theme_and_snippets() {
        let theme_raw = r##"{
            // Graphite style VS Code theme
            "type": "dark",
            "colors": {
                "editor.background": "#1E1E2E",
                "sideBar.background": "#181825",
                "editor.foreground": "#CDD6F4",
                "focusBorder": "#CBA6F7",
            },
            "tokenColors": [
                { "scope": ["keyword", "storage.type"], "settings": { "foreground": "#CBA6F7" } },
                { "scope": "string", "settings": { "foreground": "#A6E3A1" } },
                { "scope": "comment", "settings": { "foreground": "#6C7086" } }
            ]
        }"##;
        let theme = parse_vscode_theme_json("cat.theme#0", "Catppuccin", "vs-dark", theme_raw)
            .expect("theme parses");
        assert_eq!(theme.ui_theme, "dark");
        assert_eq!(theme.bg.as_deref(), Some("#1E1E2E"));
        assert_eq!(theme.panel.as_deref(), Some("#181825"));
        assert_eq!(theme.syn_k.as_deref(), Some("#CBA6F7"));
        assert_eq!(theme.syn_s.as_deref(), Some("#A6E3A1"));

        let snips_raw = r#"{
            // TS log snippet
            "Console Log": {
                "prefix": ["clg", "log"],
                "body": ["console.log($1);"],
                "description": "Log output"
            }
        }"#;
        let snips = parse_vscode_snippets_json("typescript", snips_raw);
        assert_eq!(snips.len(), 2);
        assert_eq!(snips[0].prefix, "clg");
        assert_eq!(snips[1].body, "console.log($1);");
    }

    #[test]
    fn extracts_vsix_archive_themes_and_snippets_to_disk() {
        let mut buf = Cursor::new(Vec::new());
        {
            let mut zw = zip::ZipWriter::new(&mut buf);
            let opts = zip::write::SimpleFileOptions::default();
            zw.start_file("extension/package.json", opts).unwrap();
            zw.write_all(
                br#"{
                  "name": "ember-pack",
                  "displayName": "Ember Pack",
                  "version": "1.0.2",
                  "publisher": "acme",
                  "description": "Dark theme and TS snippets",
                  "contributes": {
                    "themes": [{ "label": "Ember Dark", "uiTheme": "vs-dark", "path": "./themes/ember.json" }],
                    "snippets": [{ "language": "typescript", "path": "./snippets/ts.json" }]
                  }
                }"#,
            )
            .unwrap();
            zw.start_file("extension/themes/ember.json", opts).unwrap();
            zw.write_all(br##"{"type":"dark","colors":{"editor.background":"#18181B","editor.foreground":"#EDEDED"}}"##)
                .unwrap();
            zw.start_file("extension/snippets/ts.json", opts).unwrap();
            zw.write_all(br#"{"Arrow": {"prefix": "afn", "body": "const $1 = () => {$2};"}}"#)
                .unwrap();
            zw.finish().unwrap();
        }

        let tmp = std::env::temp_dir().join(format!("flint_vsix_test_{}", std::process::id()));
        let rec = extract_vsix_to_dir(buf.into_inner(), "acme", "ember-pack", &tmp)
            .expect("VSIX extracts cleanly");
        assert_eq!(rec.id, "acme.ember-pack");
        assert_eq!(rec.compatibility, "theme-snippet");
        assert_eq!(rec.themes.len(), 1);
        assert_eq!(rec.themes[0].bg.as_deref(), Some("#18181B"));
        assert_eq!(rec.snippets.len(), 1);
        assert_eq!(rec.snippets[0].prefix, "afn");
        assert!(tmp.join("flint-extension.json").exists());
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn merges_included_base_theme_strips_bom_resolves_nls_and_semantic_tokens() {
        let mut buf = Cursor::new(Vec::new());
        {
            let mut zw = zip::ZipWriter::new(&mut buf);
            let opts = zip::write::SimpleFileOptions::default();
            zw.start_file("extension/package.json", opts).unwrap();
            zw.write_all(
                br##"{
                  "name": "modern-pro",
                  "displayName": "%extTitle%",
                  "version": "2.1.0",
                  "publisher": "themes",
                  "contributes": {
                    "themes": [
                      { "label": "Modern Dark", "uiTheme": "vs-dark", "path": "./themes/dark.json" },
                      { "label": "Modern Light", "uiTheme": "vs", "path": "./themes/light.json" }
                    ],
                    "snippets": [{ "language": "typescriptreact", "path": "./snippets/tsx.json" }]
                  }
                }"##,
            )
            .unwrap();
            zw.start_file("extension/package.nls.json", opts).unwrap();
            zw.write_all(br##"{"extTitle": "Modern Pro (Frapp\u00e9 & Dark)"}"##)
                .unwrap();
            zw.start_file("extension/themes/base.json", opts).unwrap();
            zw.write_all(
                br##"{
                  "type": "dark",
                  "colors": {
                    "editor.background": "#1A1B26",
                    "sideBar.background": "#16161E",
                    "editor.selectionBackground": "#33467C",
                    "statusBar.background": "#16161E"
                  },
                  "semanticTokenColors": {
                    "keyword": "#BB9AF7",
                    "string": { "foreground": "#9ECE6A" },
                    "function": "#7AA2F7"
                  }
                }"##,
            )
            .unwrap();
            zw.start_file("extension/themes/dark.json", opts).unwrap();
            // Include UTF-8 BOM + UTF-8 accented comment + child override via relative include
            let mut dark_bytes = vec![0xEF, 0xBB, 0xBF];
            dark_bytes.extend_from_slice(
                r##"{
                  // Thème enfant hérité
                  "include": "./base.json",
                  "colors": {
                    "editor.foreground": "#C0CAF5",
                    "focusBorder": "#7AA2F7",
                  }
                }"##
                .as_bytes(),
            );
            zw.write_all(&dark_bytes).unwrap();
            zw.start_file("extension/themes/light.json", opts).unwrap();
            zw.write_all(
                br##"{
                  "type": "light",
                  "colors": { "editor.background": "#D5D6DB", "editor.foreground": "#343B58" }
                }"##,
            )
            .unwrap();
            zw.start_file("extension/snippets/tsx.json", opts).unwrap();
            zw.write_all(br##"{"RFC": {"prefix": "rfc", "body": "export function $1() {}"}}"##)
                .unwrap();
            zw.finish().unwrap();
        }

        let tmp = std::env::temp_dir().join(format!("flint_vsix_inc_test_{}", std::process::id()));
        let rec = extract_vsix_to_dir(buf.into_inner(), "themes", "modern-pro", &tmp)
            .expect("inherited VSIX extracts cleanly");
        assert!(rec.display_name.contains("Modern Pro"));
        assert_eq!(rec.themes.len(), 2);
        assert_eq!(rec.themes[0].bg.as_deref(), Some("#1A1B26"));
        assert_eq!(rec.themes[0].tx.as_deref(), Some("#C0CAF5"));
        assert_eq!(rec.themes[0].selection_bg.as_deref(), Some("#33467C"));
        assert_eq!(rec.themes[0].syn_k.as_deref(), Some("#BB9AF7"));
        assert_eq!(rec.themes[0].syn_s.as_deref(), Some("#9ECE6A"));
        assert_eq!(rec.themes[1].ui_theme, "light");
        assert_eq!(rec.snippets.len(), 1);
        assert_eq!(rec.snippets[0].language, "tsx");
        let _ = std::fs::remove_dir_all(&tmp);
    }
}
