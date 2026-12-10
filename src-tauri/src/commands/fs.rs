use std::fs::{self, File};
use std::path::Path;

use memmap2::Mmap;
use serde::Serialize;
use specta::Type;

use crate::error::AppError;
use crate::services::encoding::{
    compute_hash, detect_and_decode, detect_eol, encode_text, normalize_to_lf, FileEncoding,
    HashAlgorithm, LineEnding,
};
use crate::services::workspace::{atomic_write_bytes, is_binary_bytes, validate_fs_path};

pub const HUGE_FILE_THRESHOLD_BYTES: u64 = 10 * 1024 * 1024;
const DEFAULT_HUGE_CHUNK_BYTES: usize = 256 * 1024;

#[derive(Debug, Clone, Serialize, Type)]
pub struct FileReadResult {
    pub path: String,
    pub content: String,
    pub encoding: FileEncoding,
    pub eol: LineEnding,
    #[specta(type = f64)]
    pub size_bytes: u64,
    pub is_huge_file: bool,
    pub is_binary: bool,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct HugeChunkResult {
    pub content: String,
    #[specta(type = f64)]
    pub offset: u64,
    #[specta(type = f64)]
    pub bytes_read: u64,
    #[specta(type = f64)]
    pub total_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct BinaryChunkResult {
    pub bytes: Vec<u8>,
    #[specta(type = f64)]
    pub offset: u64,
    #[specta(type = f64)]
    pub total_bytes: u64,
}

fn read_file_text_inner(path: String, force_text: bool) -> Result<FileReadResult, AppError> {
    let target = Path::new(&path);
    // [OPTIMASI-#1] Validate non-empty, NUL-free, non-directory paths before reading.
    validate_fs_path(target)?;
    if !target.exists() {
        return Err(AppError::NotFound(format!("File not found: {path}")));
    }
    if target.is_dir() {
        return Err(AppError::InvalidPath(format!(
            "Cannot open directory as file: {path}"
        )));
    }
    let meta = fs::metadata(target)?;
    let size_bytes = meta.len();

    if size_bytes >= HUGE_FILE_THRESHOLD_BYTES {
        let file = File::open(target)?;
        // SAFETY: The file is opened read-only for chunked preview mapping.
        let mmap = unsafe { Mmap::map(&file)? };
        let end = mmap.len().min(DEFAULT_HUGE_CHUNK_BYTES);
        let binary = is_binary_bytes(&mmap[..end]);
        if binary && !force_text {
            return Ok(FileReadResult {
                path,
                content: String::new(),
                encoding: FileEncoding::Utf8,
                eol: LineEnding::Lf,
                size_bytes,
                is_huge_file: true,
                is_binary: true,
            });
        }
        let (decoded, encoding) = detect_and_decode(&mmap[..end])?;
        let eol = detect_eol(&decoded);
        return Ok(FileReadResult {
            path,
            content: normalize_to_lf(&decoded),
            encoding,
            eol,
            size_bytes,
            is_huge_file: true,
            is_binary: binary,
        });
    }

    let bytes = fs::read(target)?;
    let binary = is_binary_bytes(&bytes);
    if binary && !force_text {
        return Ok(FileReadResult {
            path,
            content: String::new(),
            encoding: FileEncoding::Utf8,
            eol: LineEnding::Lf,
            size_bytes,
            is_huge_file: false,
            is_binary: true,
        });
    }
    let (decoded, encoding) = detect_and_decode(&bytes)?;
    let eol = detect_eol(&decoded);
    Ok(FileReadResult {
        path,
        content: normalize_to_lf(&decoded),
        encoding,
        eol,
        size_bytes,
        is_huge_file: false,
        is_binary: binary,
    })
}

#[tauri::command]
#[specta::specta]
pub fn read_file_text(path: String) -> Result<FileReadResult, AppError> {
    read_file_text_inner(path, false)
}

#[tauri::command]
#[specta::specta]
pub fn read_file_text_force(path: String, force_text: bool) -> Result<FileReadResult, AppError> {
    read_file_text_inner(path, force_text)
}

#[tauri::command]
#[specta::specta]
pub fn read_huge_file_chunk(
    path: String,
    offset: f64,
    max_bytes: u32,
) -> Result<HugeChunkResult, AppError> {
    let target = Path::new(&path);
    validate_fs_path(target)?;
    if !target.exists() {
        return Err(AppError::NotFound(format!("File not found: {path}")));
    }
    if target.is_dir() {
        return Err(AppError::InvalidPath(format!(
            "Cannot read directory chunk: {path}"
        )));
    }
    let file = File::open(target)?;
    // SAFETY: Read-only memory mapping for bounded chunk inspection.
    let mmap = unsafe { Mmap::map(&file)? };
    let total_bytes = mmap.len() as u64;
    let start = (offset.max(0.0) as usize).min(mmap.len());
    let len = (max_bytes as usize).clamp(1024, 2 * 1024 * 1024);
    let end = start.saturating_add(len).min(mmap.len());
    let (decoded, _) = detect_and_decode(&mmap[start..end])?;
    Ok(HugeChunkResult {
        content: normalize_to_lf(&decoded),
        offset: start as u64,
        bytes_read: (end - start) as u64,
        total_bytes,
    })
}

#[tauri::command]
#[specta::specta]
pub fn write_file_text(
    path: String,
    content: String,
    encoding: FileEncoding,
    eol: LineEnding,
) -> Result<f64, AppError> {
    let target = Path::new(&path);
    validate_fs_path(target)?;
    if target.is_dir() {
        return Err(AppError::InvalidPath(format!(
            "Cannot overwrite directory as file: {path}"
        )));
    }
    let bytes = encode_text(&content, encoding, eol)?;
    let written_len = bytes.len() as f64;
    atomic_write_bytes(target, &bytes)?;
    Ok(written_len)
}

#[tauri::command]
#[specta::specta]
pub fn hash_text(algorithm: HashAlgorithm, text: String) -> Result<String, AppError> {
    Ok(compute_hash(algorithm, &text))
}

#[tauri::command]
#[specta::specta]
pub fn export_html_document(path: String, html: String) -> Result<(), AppError> {
    let target = Path::new(&path);
    validate_fs_path(target)?;
    atomic_write_bytes(target, html.as_bytes())
}

/// Reads bounded raw bytes from disk for Hex Viewer inspection via mmap.
#[tauri::command]
#[specta::specta]
pub fn read_file_bytes(
    path: String,
    offset: f64,
    max_bytes: u32,
) -> Result<BinaryChunkResult, AppError> {
    let target = Path::new(&path);
    validate_fs_path(target)?;
    if !target.exists() {
        return Err(AppError::NotFound(format!("File not found: {path}")));
    }
    if target.is_dir() {
        return Err(AppError::InvalidPath(format!(
            "Cannot read directory bytes: {path}"
        )));
    }
    let file = File::open(target)?;
    // SAFETY: Read-only memory mapping for bounded hex chunk inspection.
    let mmap = unsafe { Mmap::map(&file)? };
    let total_bytes = mmap.len() as u64;
    let start = (offset.max(0.0) as usize).min(mmap.len());
    let len = (max_bytes as usize).clamp(256, 512 * 1024);
    let end = start.saturating_add(len).min(mmap.len());
    Ok(BinaryChunkResult {
        bytes: mmap[start..end].to_vec(),
        offset: start as u64,
        total_bytes,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn reads_writes_and_reads_chunks_roundtrip() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("time")
            .as_nanos();
        let file_path = std::env::temp_dir().join(format!("flint_test_{unique}.txt"));
        let path_str = file_path.to_string_lossy().into_owned();

        let written = write_file_text(
            path_str.clone(),
            "alpha\nbeta".to_string(),
            FileEncoding::Utf8Bom,
            LineEnding::Crlf,
        )
        .expect("write should succeed");
        assert!(written > 0.0);

        let read_back = read_file_text(path_str.clone()).expect("read should succeed");
        assert_eq!(read_back.encoding, FileEncoding::Utf8Bom);
        assert_eq!(read_back.eol, LineEnding::Crlf);
        assert_eq!(read_back.content, "alpha\nbeta");
        assert!(!read_back.is_huge_file);
        assert!(!read_back.is_binary);

        let chunk = read_huge_file_chunk(path_str.clone(), 3.0, 4096).expect("chunk read");
        assert_eq!(chunk.offset, 3);
        assert!(chunk.content.contains("alpha"));

        let bin = read_file_bytes(path_str, 0.0, 256).expect("binary read");
        assert_eq!(&bin.bytes[..3], &[0xEF, 0xBB, 0xBF]);

        let exe_path = std::env::temp_dir().join(format!("flint_test_{unique}.exe"));
        std::fs::write(&exe_path, b"MZ\x90\x00\x03\x00\x00\x00").expect("write exe");
        let exe_str = exe_path.to_string_lossy().into_owned();
        let blocked = read_file_text(exe_str.clone()).expect("binary detected");
        assert!(blocked.is_binary);
        assert!(blocked.content.is_empty());
        let forced = read_file_text_force(exe_str, true).expect("forced read");
        assert!(forced.is_binary);
        assert!(!forced.content.is_empty());

        let _ = fs::remove_file(exe_path);
        let _ = fs::remove_file(file_path);
    }
}
