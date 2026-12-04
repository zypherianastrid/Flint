use std::fs::{self, File};
use std::io::Write;
use std::path::Path;

use memmap2::Mmap;
use serde::Serialize;
use specta::Type;

use crate::error::AppError;
use crate::services::encoding::{
    compute_hash, detect_and_decode, detect_eol, encode_text, normalize_to_lf, FileEncoding,
    HashAlgorithm, LineEnding,
};

pub const HUGE_FILE_THRESHOLD_BYTES: u64 = 500 * 1024 * 1024;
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

#[tauri::command]
#[specta::specta]
pub fn read_file_text(path: String) -> Result<FileReadResult, AppError> {
    let target = Path::new(&path);
    // [OPTIMASI-#1] Validate non-empty, NUL-free, non-directory paths before reading.
    crate::services::workspace::validate_fs_path(target)?;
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
        let (decoded, encoding) = detect_and_decode(&mmap[..end])?;
        let eol = detect_eol(&decoded);
        return Ok(FileReadResult {
            path,
            content: normalize_to_lf(&decoded),
            encoding,
            eol,
            size_bytes,
            is_huge_file: true,
        });
    }

    let bytes = fs::read(target)?;
    let (decoded, encoding) = detect_and_decode(&bytes)?;
    let eol = detect_eol(&decoded);
    Ok(FileReadResult {
        path,
        content: normalize_to_lf(&decoded),
        encoding,
        eol,
        size_bytes,
        is_huge_file: false,
    })
}

#[tauri::command]
#[specta::specta]
pub fn read_huge_file_chunk(
    path: String,
    offset: f64,
    max_bytes: u32,
) -> Result<HugeChunkResult, AppError> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err(AppError::NotFound(format!("File not found: {path}")));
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
    if let Some(parent) = target.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)?;
        }
    }

    let bytes = encode_text(&content, encoding, eol)?;
    let written_len = bytes.len() as f64;

    let tmp_path = target.with_extension("notepadpeak.tmp");
    {
        let mut tmp_file = File::create(&tmp_path)?;
        tmp_file.write_all(&bytes)?;
        tmp_file.sync_all()?;
    }

    if let Err(rename_err) = fs::rename(&tmp_path, target) {
        let _ = fs::remove_file(&tmp_path);
        // Fallback direct write (e.g. Windows handle lock or special permissions)
        let mut direct = File::create(target).map_err(|e| {
            AppError::Io(format!(
                "Failed to save {path}: {rename_err}; direct write also failed: {e}"
            ))
        })?;
        direct.write_all(&bytes)?;
        direct.sync_all()?;
    }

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
    fs::write(path, html.as_bytes())?;
    Ok(())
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
    if !target.exists() {
        return Err(AppError::NotFound(format!("File not found: {path}")));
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
        let file_path = std::env::temp_dir().join(format!("notepadpeak_test_{unique}.txt"));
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

        let chunk = read_huge_file_chunk(path_str.clone(), 3.0, 4096).expect("chunk read");
        assert_eq!(chunk.offset, 3);
        assert!(chunk.content.contains("alpha"));

        let bin = read_file_bytes(path_str, 0.0, 256).expect("binary read");
        assert_eq!(&bin.bytes[..3], &[0xEF, 0xBB, 0xBF]);

        let _ = fs::remove_file(file_path);
    }
}
