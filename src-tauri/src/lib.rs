mod remote;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(remote::Remote::default())
        .invoke_handler(tauri::generate_handler![remote::start_remote, remote::set_remote_state])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
