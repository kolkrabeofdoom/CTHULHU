fn main() {
    // Eigene Befehle bekommen eigene Berechtigungen (allow-session-load usw.),
    // die in capabilities/default.json ausdrücklich freigegeben werden.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "session_load",
            "session_save",
            "session_clear",
        ]),
    ))
    .expect("Tauri-Build-Konfiguration fehlgeschlagen");
}
