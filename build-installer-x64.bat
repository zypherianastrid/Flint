@echo off
setlocal EnableExtensions EnableDelayedExpansion

cd /d "%~dp0"

echo ============================================================
echo   NotepadPeak - Build Windows 64-bit Installer (.exe)
echo ============================================================
echo.

where pnpm >nul 2>nul
if errorlevel 1 (
    echo [ERROR] pnpm not found in PATH. Install Node.js + pnpm first.
    goto :fail
)

where cargo >nul 2>nul
if errorlevel 1 (
    echo [ERROR] cargo / Rust toolchain not found in PATH. Install rustup first.
    goto :fail
)

where rustup >nul 2>nul
if errorlevel 1 (
    echo [ERROR] rustup not found in PATH.
    goto :fail
)

echo [1/4] Checking Rust 64-bit Windows target (x86_64-pc-windows-msvc)...
rustup target list --installed | findstr /b /c:"x86_64-pc-windows-msvc" >nul
if errorlevel 1 (
    echo Installing target x86_64-pc-windows-msvc...
    call rustup target add x86_64-pc-windows-msvc
    if errorlevel 1 goto :fail
)

if not exist "node_modules" (
    echo [2/4] Installing frontend dependencies...
    call pnpm install --frozen-lockfile
    if errorlevel 1 goto :fail
) else (
    echo [2/4] Frontend dependencies ready.
)

echo [3/4] Building Tauri 64-bit NSIS installer (.exe)...
call pnpm tauri build --target x86_64-pc-windows-msvc --bundles nsis
if errorlevel 1 goto :fail

set "NSIS_DIR=%~dp0src-tauri\target\x86_64-pc-windows-msvc\release\bundle\nsis"
set "OUT_DIR=%~dp0dist-installer"
if not exist "%OUT_DIR%" mkdir "%OUT_DIR%"

set "FOUND_EXE="
for %%F in ("%NSIS_DIR%\*-setup.exe") do (
    set "FOUND_EXE=%%~fF"
    copy /Y "%%~fF" "%OUT_DIR%\NotepadPeak-x64-setup.exe" >nul
)

if not defined FOUND_EXE (
    echo [ERROR] NSIS installer .exe was not found in:
    echo         %NSIS_DIR%
    goto :fail
)

echo.
echo ============================================================
echo   BUILD SUCCESSFUL (64-bit Windows Installer)
echo   NSIS Output : !FOUND_EXE!
echo   Copied To   : %OUT_DIR%\NotepadPeak-x64-setup.exe
echo ============================================================
goto :done

:fail
echo.
echo [FAILED] Installer build failed. Check errors above.
set "EXIT_CODE=1"
goto :maybe_pause

:done
set "EXIT_CODE=0"

:maybe_pause
if /i "%~1"=="--no-pause" exit /b %EXIT_CODE%
if defined CI exit /b %EXIT_CODE%
echo %cmdcmdline% | find /i "cmd /c """ >nul
if not errorlevel 1 (
    echo.
    pause
)
exit /b %EXIT_CODE%
