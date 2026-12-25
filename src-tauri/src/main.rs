// No console window behind the app on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// Everything happens in the web layer. Fullscreen and window dragging use
// Tauri's own commands, allowed in capabilities/main.json.
fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("HUSHSCAPE could not open its window");
}
