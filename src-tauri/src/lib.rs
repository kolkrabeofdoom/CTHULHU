mod session_store;

use session_store::StoredSession;
use tauri::webview::DownloadEvent;
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

#[tauri::command]
fn session_load() -> Result<Option<StoredSession>, String> {
    session_store::load()
}

#[tauri::command]
fn session_save(session: StoredSession) -> Result<(), String> {
    session_store::save(&session)
}

#[tauri::command]
fn session_clear() -> Result<(), String> {
    session_store::clear()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Nur eine Instanz: zwei Fenster würden sich bei Warteschlangen in die Quere kommen.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        // Updates kommen nur, wenn ihre Signatur zum Schlüssel in tauri.conf.json passt.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            session_load,
            session_save,
            session_clear
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("C.T.H.U.L.H.U.")
                .inner_size(1360.0, 900.0)
                .min_inner_size(900.0, 640.0)
                .center()
                // Exporte (JSON/CSV) landen im Download-Ordner; die Oberfläche bekommt den Pfad gemeldet.
                .on_download(move |_webview, event| {
                    if let DownloadEvent::Finished { path, success, .. } = event {
                        let shown = path.map(|p| p.display().to_string()).unwrap_or_default();
                        let _ = handle.emit("cthulhu://download", (success, shown));
                    }
                    true
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("C.T.H.U.L.H.U. konnte nicht gestartet werden");
}
