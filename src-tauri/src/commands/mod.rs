pub mod config;
pub mod ext_host;
pub mod extensions;
pub mod fs;
pub mod lsp;
pub mod search;
pub mod terminal;
pub mod workspace;

use serde::Serialize;
use specta::Type;

use crate::error::AppError;
use crate::state::AppState;

/// Extracts candidate file path arguments from CLI argv (ignoring executable and `--flag` args).
pub fn collect_cli_file_paths<I>(args: I) -> Vec<String>
where
    I: IntoIterator<Item = String>,
{
    args.into_iter()
        .skip(1)
        .filter(|arg| {
            let trimmed = arg.trim();
            !trimmed.is_empty() && !trimmed.starts_with('-')
        })
        .collect()
}

/// Basic application metadata exposed to the frontend shell.
#[derive(Debug, Clone, Serialize, Type, PartialEq, Eq)]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub os: String,
    pub arch: String,
}

/// Converts a Windows DWM `AccentColor` DWORD (`0xAABBGGRR`) into `#RRGGBB`.
pub fn parse_dwm_abgr_to_hex(abgr: u32) -> String {
    let r = abgr & 0xff;
    let g = (abgr >> 8) & 0xff;
    let b = (abgr >> 16) & 0xff;
    format!("#{r:02X}{g:02X}{b:02X}")
}

/// Converts a Windows DWM `ColorizationColor` DWORD (`0xAARRGGBB`) into `#RRGGBB`.
pub fn parse_dwm_argb_to_hex(argb: u32) -> String {
    let r = (argb >> 16) & 0xff;
    let g = (argb >> 8) & 0xff;
    let b = argb & 0xff;
    format!("#{r:02X}{g:02X}{b:02X}")
}

#[cfg(target_os = "windows")]
fn read_windows_dwm_dword(value_name: &str) -> Option<u32> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    const HKEY_CURRENT_USER: isize = -2147483647; // 0x80000001u32 as i32 as isize
    const RRF_RT_REG_DWORD: u32 = 0x00000010;

    #[link(name = "advapi32")]
    extern "system" {
        fn RegGetValueW(
            hkey: isize,
            lp_sub_key: *const u16,
            lp_value: *const u16,
            dw_flags: u32,
            pdw_type: *mut u32,
            pv_data: *mut core::ffi::c_void,
            pcb_data: *mut u32,
        ) -> i32;
    }

    let sub_key: Vec<u16> = OsStr::new("Software\\Microsoft\\Windows\\DWM")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let val_wide: Vec<u16> = OsStr::new(value_name)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    let mut data: u32 = 0;
    let mut size: u32 = std::mem::size_of::<u32>() as u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            sub_key.as_ptr(),
            val_wide.as_ptr(),
            RRF_RT_REG_DWORD,
            std::ptr::null_mut(),
            (&mut data as *mut u32).cast(),
            &mut size,
        )
    };
    if status == 0 {
        Some(data)
    } else {
        None
    }
}

/// Reads the live OS accent color (on Windows, wallpaper-adaptive DWM accent) as `#RRGGBB`.
#[tauri::command]
#[specta::specta]
pub fn get_system_accent_color() -> Result<Option<String>, AppError> {
    #[cfg(target_os = "windows")]
    {
        if let Some(abgr) = read_windows_dwm_dword("AccentColor") {
            return Ok(Some(parse_dwm_abgr_to_hex(abgr)));
        }
        if let Some(argb) = read_windows_dwm_dword("ColorizationColor") {
            return Ok(Some(parse_dwm_argb_to_hex(argb)));
        }
        Ok(None)
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(None)
    }
}

/// Returns application name, version, and host platform metadata.
#[tauri::command]
#[specta::specta]
pub fn get_app_info() -> Result<AppInfo, AppError> {
    Ok(AppInfo {
        name: "Flint".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
    })
}

/// Returns any file paths supplied on the command line at cold launch (draining once read).
#[tauri::command]
#[specta::specta]
pub fn get_startup_paths(state: tauri::State<'_, AppState>) -> Result<Vec<String>, AppError> {
    Ok(state.take_startup_paths())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_info_returns_flint_metadata() {
        let info = get_app_info().expect("get_app_info should succeed");
        assert_eq!(info.name, "Flint");
        assert_eq!(info.version, "0.3.0");
        assert!(!info.os.is_empty());
        assert!(!info.arch.is_empty());
    }

    #[test]
    fn collect_cli_file_paths_skips_binary_and_flags() {
        let paths = collect_cli_file_paths([
            "flint.exe".to_string(),
            "--new-window".to_string(),
            "".to_string(),
            "notes.md".to_string(),
            "C:\\work\\config.json".to_string(),
        ]);
        assert_eq!(
            paths,
            vec!["notes.md".to_string(), "C:\\work\\config.json".to_string()]
        );
    }

    #[test]
    fn parses_dwm_abgr_and_argb_colors_to_hex() {
        assert_eq!(parse_dwm_abgr_to_hex(0xFFBB_7D50), "#507DBB");
        assert_eq!(parse_dwm_argb_to_hex(0xC450_71BA), "#5071BA");
        let live = get_system_accent_color().expect("command should succeed");
        if let Some(hex) = live {
            assert_eq!(hex.len(), 7);
            assert!(hex.starts_with('#'));
        }
    }
}
