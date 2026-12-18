mod history;
mod models;
mod scanner;

use models::{Commit, Doc, Hit, Vault, VaultOutline};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{Manager, State};

pub struct AppState {
    vault: Mutex<Option<scanner::VaultIndex>>,
    config: PathBuf,
}

#[tauri::command]
fn scan_vault(path: String, state: State<'_, AppState>) -> Result<Vault, String> {
    let index = scanner::scan(Path::new(&path))?;
    let summary = index.summary();
    {
        let mut guard = state.vault.lock().map_err(|_| "状态锁损坏".to_string())?;
        *guard = Some(index);
    }
    if let Some(parent) = state.config.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let value = serde_json::json!({ "last": path });
    let _ = fs::write(&state.config, value.to_string());
    Ok(summary)
}

#[tauri::command]
fn read_doc(rel: String, state: State<'_, AppState>) -> Result<Doc, String> {
    let guard = state.vault.lock().map_err(|_| "状态锁损坏".to_string())?;
    let index = guard.as_ref().ok_or_else(|| "尚未打开文件夹".to_string())?;
    index.doc(&rel)
}

#[tauri::command]
fn save_doc(rel: String, content: String, state: State<'_, AppState>) -> Result<Doc, String> {
    let mut guard = state.vault.lock().map_err(|_| "状态锁损坏".to_string())?;
    {
        let index = guard.as_mut().ok_or_else(|| "尚未打开文件夹".to_string())?;
        index.save(&rel, &content)?;
    }
    let index = guard.as_ref().ok_or_else(|| "尚未打开文件夹".to_string())?;
    index.doc(&rel)
}

#[tauri::command]
fn create_doc(
    dir: String,
    name: String,
    content: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let guard = state.vault.lock().map_err(|_| "状态锁损坏".to_string())?;
    let index = guard.as_ref().ok_or_else(|| "尚未打开文件夹".to_string())?;
    index.create(&dir, &name, &content)
}

/// 全库大纲：一次取出所有文档的 heading，左栏「大纲」标签页用
#[tauri::command]
fn vault_outline(state: State<'_, AppState>) -> Result<Vec<VaultOutline>, String> {
    let guard = state.vault.lock().map_err(|_| "状态锁损坏".to_string())?;
    let index = guard.as_ref().ok_or_else(|| "尚未打开文件夹".to_string())?;
    Ok(index.outlines())
}

#[tauri::command]
fn search_vault(query: String, state: State<'_, AppState>) -> Result<Vec<Hit>, String> {
    let guard = state.vault.lock().map_err(|_| "状态锁损坏".to_string())?;
    let index = guard.as_ref().ok_or_else(|| "尚未打开文件夹".to_string())?;
    Ok(index.search(&query))
}

/* ---------- git ---------- */

fn repo_root(state: &State<'_, AppState>) -> Result<PathBuf, String> {
    let guard = state.vault.lock().map_err(|_| "状态锁损坏".to_string())?;
    Ok(guard
        .as_ref()
        .ok_or_else(|| "尚未打开文件夹".to_string())?
        .root
        .clone())
}

/// 某篇文档的 git 提交列表（最新在前）
#[tauri::command]
fn doc_history(rel: String, state: State<'_, AppState>) -> Result<Vec<Commit>, String> {
    let root = repo_root(&state)?;
    history::commits(&root, &rel, 60)
}

/// 某篇文档在指定提交里的内容
#[tauri::command]
fn doc_revision(rel: String, rev: String, state: State<'_, AppState>) -> Result<String, String> {
    let root = repo_root(&state)?;
    history::show(&root, &rel, &rev)
}

/// 提交这一篇文档的改动
#[tauri::command]
fn commit_doc(rel: String, message: String, state: State<'_, AppState>) -> Result<String, String> {
    let root = repo_root(&state)?;
    history::commit(&root, &rel, &message)
}

/// 给当前打开的库建 git 仓库
#[tauri::command]
fn init_repo(state: State<'_, AppState>) -> Result<String, String> {
    let root = repo_root(&state)?;
    history::init(&root)
}

/// 在资源管理器里定位到该文件
#[tauri::command]
fn reveal_path(path: String) -> Result<(), String> {
    if !Path::new(&path).exists() {
        return Err(format!("文件不存在：{path}"));
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let mut command = std::process::Command::new("explorer.exe");
        command.arg("/select,").arg(&path);
        // 不加这个会闪一个控制台窗口
        command.creation_flags(CREATE_NO_WINDOW);
        command
            .spawn()
            .map_err(|err| format!("无法打开资源管理器：{err}"))?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        Err("当前平台不支持".to_string())
    }
}

/// 外部改动检测：只比对文件集合与 mtime，不读内容
#[tauri::command]
fn check_vault(state: State<'_, AppState>) -> Result<bool, String> {
    let guard = state.vault.lock().map_err(|_| "状态锁损坏".to_string())?;
    match guard.as_ref() {
        Some(index) => Ok(index.is_stale()),
        None => Ok(false),
    }
}

#[tauri::command]
fn last_vault(state: State<'_, AppState>) -> Option<String> {
    let raw = fs::read_to_string(&state.config).ok()?;
    let value: serde_json::Value = serde_json::from_str(&raw).ok()?;
    let last = value.get("last")?.as_str()?.to_string();
    if Path::new(&last).is_dir() {
        Some(last)
    } else {
        None
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let config = app
                .path()
                .app_config_dir()
                .unwrap_or_else(|_| PathBuf::from("."))
                .join("prefs.json");
            app.manage(AppState {
                vault: Mutex::new(None),
                config,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            scan_vault,
            read_doc,
            save_doc,
            create_doc,
            vault_outline,
            search_vault,
            doc_history,
            doc_revision,
            commit_doc,
            init_repo,
            last_vault,
            check_vault,
            reveal_path
        ])
        .run(tauri::generate_context!())
        .expect("SpecViewer 启动失败");
}
