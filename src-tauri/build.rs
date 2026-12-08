fn main() {
    println!("cargo:rerun-if-changed=icons/icon.ico");
    println!("cargo:rerun-if-changed=icons/icon.png");
    println!("cargo:rerun-if-changed=icons/nsis-header.bmp");
    println!("cargo:rerun-if-changed=icons/nsis-sidebar.bmp");
    println!("cargo:rerun-if-changed=tauri.conf.json");
    tauri_build::build();
}
