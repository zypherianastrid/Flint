use chardetng::{EncodingDetector, Iso2022JpDetection, Utf8Detection};
use encoding_rs::{Encoding, GBK, SHIFT_JIS, UTF_16BE, UTF_16LE, UTF_8, WINDOWS_1251, WINDOWS_1252};
use md5::Md5;
use serde::{Deserialize, Serialize};
use sha1::{Digest as _, Sha1};
use sha2::Sha256;
use specta::Type;

use crate::error::AppError;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, Type, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum FileEncoding {
    Utf8,
    Utf8Bom,
    Utf16Le,
    Utf16Be,
    Windows1252,
    Iso88591,
    ShiftJis,
    Gbk,
    Windows1251,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, Type, PartialEq, Eq)]
#[serde(rename_all = "UPPERCASE")]
pub enum LineEnding {
    Lf,
    Crlf,
    Cr,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, Type, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum HashAlgorithm {
    Md5,
    Sha1,
    Sha256,
}

pub fn detect_eol(text: &str) -> LineEnding {
    let mut crlf = 0usize;
    let mut lf = 0usize;
    let mut cr = 0usize;
    let bytes = text.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'\r' => {
                if i + 1 < bytes.len() && bytes[i + 1] == b'\n' {
                    crlf += 1;
                    i += 2;
                    continue;
                }
                cr += 1;
            }
            b'\n' => lf += 1,
            _ => {}
        }
        i += 1;
    }

    if crlf >= lf && crlf >= cr && crlf > 0 {
        LineEnding::Crlf
    } else if cr > lf && cr > 0 {
        LineEnding::Cr
    } else {
        LineEnding::Lf
    }
}

pub fn normalize_to_lf(text: &str) -> String {
    if !text.contains('\r') {
        return text.to_string();
    }
    text.replace("\r\n", "\n").replace('\r', "\n")
}

pub fn normalize_eol(text: &str, eol: LineEnding) -> String {
    let lf = normalize_to_lf(text);
    match eol {
        LineEnding::Lf => lf,
        LineEnding::Crlf => lf.replace('\n', "\r\n"),
        LineEnding::Cr => lf.replace('\n', "\r"),
    }
}

fn map_encoding_rs(enc: &'static Encoding) -> FileEncoding {
    if enc == UTF_8 {
        FileEncoding::Utf8
    } else if enc == UTF_16LE {
        FileEncoding::Utf16Le
    } else if enc == UTF_16BE {
        FileEncoding::Utf16Be
    } else if enc == SHIFT_JIS {
        FileEncoding::ShiftJis
    } else if enc == GBK {
        FileEncoding::Gbk
    } else if enc == WINDOWS_1251 {
        FileEncoding::Windows1251
    } else {
        FileEncoding::Windows1252
    }
}

pub fn detect_and_decode(bytes: &[u8]) -> Result<(String, FileEncoding), AppError> {
    if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        let (cow, _, had_errors) = UTF_8.decode(&bytes[3..]);
        if had_errors {
            return Err(AppError::Encoding("Invalid UTF-8 BOM sequence".to_string()));
        }
        return Ok((cow.into_owned(), FileEncoding::Utf8Bom));
    }
    if bytes.starts_with(&[0xFF, 0xFE]) {
        let (cow, _, _) = UTF_16LE.decode(&bytes[2..]);
        return Ok((cow.into_owned(), FileEncoding::Utf16Le));
    }
    if bytes.starts_with(&[0xFE, 0xFF]) {
        let (cow, _, _) = UTF_16BE.decode(&bytes[2..]);
        return Ok((cow.into_owned(), FileEncoding::Utf16Be));
    }

    if let Ok(utf8) = std::str::from_utf8(bytes) {
        return Ok((utf8.to_string(), FileEncoding::Utf8));
    }

    let mut detector = EncodingDetector::new(Iso2022JpDetection::Deny);
    detector.feed(bytes, true);
    let enc = detector.guess(None, Utf8Detection::Allow);
    let (cow, _, _) = enc.decode(bytes);
    Ok((cow.into_owned(), map_encoding_rs(enc)))
}

pub fn encode_text(text: &str, encoding: FileEncoding, eol: LineEnding) -> Result<Vec<u8>, AppError> {
    let normalized = normalize_eol(text, eol);
    match encoding {
        FileEncoding::Utf8 => Ok(normalized.into_bytes()),
        FileEncoding::Utf8Bom => {
            let mut out = Vec::with_capacity(3 + normalized.len());
            out.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
            out.extend_from_slice(normalized.as_bytes());
            Ok(out)
        }
        FileEncoding::Utf16Le => {
            let mut out = Vec::with_capacity(2 + normalized.len() * 2);
            out.extend_from_slice(&[0xFF, 0xFE]);
            for unit in normalized.encode_utf16() {
                out.extend_from_slice(&unit.to_le_bytes());
            }
            Ok(out)
        }
        FileEncoding::Utf16Be => {
            let mut out = Vec::with_capacity(2 + normalized.len() * 2);
            out.extend_from_slice(&[0xFE, 0xFF]);
            for unit in normalized.encode_utf16() {
                out.extend_from_slice(&unit.to_be_bytes());
            }
            Ok(out)
        }
        FileEncoding::Windows1252 | FileEncoding::Iso88591 => {
            let (cow, _, _) = WINDOWS_1252.encode(&normalized);
            Ok(cow.into_owned())
        }
        FileEncoding::ShiftJis => {
            let (cow, _, _) = SHIFT_JIS.encode(&normalized);
            Ok(cow.into_owned())
        }
        FileEncoding::Gbk => {
            let (cow, _, _) = GBK.encode(&normalized);
            Ok(cow.into_owned())
        }
        FileEncoding::Windows1251 => {
            let (cow, _, _) = WINDOWS_1251.encode(&normalized);
            Ok(cow.into_owned())
        }
    }
}

fn to_hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub fn compute_hash(algorithm: HashAlgorithm, text: &str) -> String {
    let bytes = text.as_bytes();
    match algorithm {
        HashAlgorithm::Md5 => to_hex(&Md5::digest(bytes)),
        HashAlgorithm::Sha1 => to_hex(&Sha1::digest(bytes)),
        HashAlgorithm::Sha256 => to_hex(&Sha256::digest(bytes)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_and_roundtrips_utf8_bom_and_utf16le() {
        let bom_bytes = [0xEF, 0xBB, 0xBF, b'h', b'i'];
        let (text, enc) = detect_and_decode(&bom_bytes).expect("decode utf8 bom");
        assert_eq!(text, "hi");
        assert_eq!(enc, FileEncoding::Utf8Bom);
        assert_eq!(
            encode_text("hi", FileEncoding::Utf8Bom, LineEnding::Lf).expect("encode"),
            bom_bytes
        );

        let encoded_u16 =
            encode_text("peak\nline2", FileEncoding::Utf16Le, LineEnding::Crlf).expect("u16le");
        let (decoded_u16, enc_u16) = detect_and_decode(&encoded_u16).expect("decode u16le");
        assert_eq!(enc_u16, FileEncoding::Utf16Le);
        assert_eq!(decoded_u16, "peak\r\nline2");
    }

    #[test]
    fn detects_windows_1252_legacy_bytes() {
        // "café" in Windows-1252 (0xE9 = é, invalid standalone UTF-8)
        let bytes = [b'c', b'a', b'f', 0xE9];
        let (text, enc) = detect_and_decode(&bytes).expect("decode legacy");
        assert_eq!(text, "café");
        assert_eq!(enc, FileEncoding::Windows1252);
    }

    #[test]
    fn detects_and_normalizes_eol() {
        assert_eq!(detect_eol("a\r\nb\r\nc"), LineEnding::Crlf);
        assert_eq!(detect_eol("a\rb\rc"), LineEnding::Cr);
        assert_eq!(detect_eol("a\nb\nc"), LineEnding::Lf);
        assert_eq!(normalize_eol("a\r\nb\rc", LineEnding::Lf), "a\nb\nc");
        assert_eq!(normalize_eol("a\nb", LineEnding::Crlf), "a\r\nb");
    }

    #[test]
    fn computes_standard_digests() {
        assert_eq!(
            compute_hash(HashAlgorithm::Md5, "abc"),
            "900150983cd24fb0d6963f7d28e17f72"
        );
        assert_eq!(
            compute_hash(HashAlgorithm::Sha1, "abc"),
            "a9993e364706816aba3e25717850c26c9cd0d89d"
        );
        assert_eq!(
            compute_hash(HashAlgorithm::Sha256, "abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }
}
