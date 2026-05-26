use std::fs;
use std::path::PathBuf;

fn exe_dir() -> PathBuf {
    std::env::current_exe()
        .map(|p| p.parent().unwrap_or(&p).to_path_buf())
        .unwrap_or_default()
}

#[tauri::command]
fn get_installer_lang() -> String {
    let path = exe_dir().join("applang.cfg");
    fs::read_to_string(&path).unwrap_or_default().trim().to_string()
}

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! Welcome to HomeSmith.", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![greet, get_installer_lang])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
