use crate::models::Commit;
use std::path::Path;
use std::process::Command;

/// 调一次 git，返回 stdout。失败时把 git 的 stderr 原文带出去，便于定位。
fn git(root: &Path, args: &[&str]) -> Result<String, String> {
    let mut command = Command::new("git");
    command.arg("-C").arg(root).args(args);
    // Windows 上不给 CREATE_NO_WINDOW 的话，每次 spawn 都要给控制台程序分配窗口，
    // 实测会让 `git log` 从 0.1s 变成 4s
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    let out = command
        .output()
        .map_err(|_| "没找到 git 命令，无法读取版本历史".to_string())?;

    if !out.status.success() {
        // 有的失败写在 stderr，有的（比如 nothing to commit）写在 stdout
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
        let err = if stderr.is_empty() { stdout } else { stderr };
        if err.contains("not a git repository") {
            return Err("这个文件夹不在 git 仓库里，没有版本历史".to_string());
        }
        return Err(if err.is_empty() { "git 执行失败".to_string() } else { err });
    }
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

/// 库根目录相对仓库根的前缀：仓库就是库本身时为空串，库是仓库子目录时形如 "docs/"
fn prefix(root: &Path) -> Result<String, String> {
    Ok(git(root, &["rev-parse", "--show-prefix"])?.trim().to_string())
}

/// 某一篇文档的提交列表，最新的在前
pub fn commits(root: &Path, rel: &str, limit: usize) -> Result<Vec<Commit>, String> {
    // :/ 让 pathspec 一律按仓库根解析，不受 -C 工作目录影响
    let path = format!(":/{}{}", prefix(root)?, rel);
    let out = git(
        root,
        &[
            "log",
            "--follow",
            "--no-color",
            "-n",
            &limit.to_string(),
            // 用单元分隔符拼字段，避免提交说明里的空格把解析搞乱
            "--format=%H%x1f%h%x1f%ai%x1f%s",
            "--",
            &path,
        ],
    )?;

    let mut list = Vec::new();
    for line in out.lines() {
        let mut parts = line.split('\u{1f}');
        let (Some(sha), Some(short), Some(date), Some(subject)) =
            (parts.next(), parts.next(), parts.next(), parts.next())
        else {
            continue;
        };
        list.push(Commit {
            sha: sha.to_string(),
            short: short.to_string(),
            // "2026-11-27 16:53:32 +0800" → "2026-11-27 16:53"
            date: date.chars().take(16).collect(),
            subject: subject.trim().to_string(),
        });
    }
    Ok(list)
}

/// 取某一篇文档在指定提交里的内容
pub fn show(root: &Path, rel: &str, rev: &str) -> Result<String, String> {
    let clean = rev.trim();
    if clean.len() < 4 || clean.len() > 40 || !clean.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err(format!("版本号不合法：{rev}"));
    }
    let path = format!("{}{}", prefix(root)?, rel);
    git(root, &["show", &format!("{clean}:{path}")])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn commits_only_the_given_file() {
        let dir = std::env::temp_dir().join("specviewer-commit-test");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("docs")).unwrap();

        let run = |args: &[&str]| {
            std::process::Command::new("git")
                .current_dir(&dir)
                .args(args)
                .env("GIT_AUTHOR_NAME", "t")
                .env("GIT_AUTHOR_EMAIL", "t@t")
                .env("GIT_COMMITTER_NAME", "t")
                .env("GIT_COMMITTER_EMAIL", "t@t")
                .output()
                .unwrap()
        };
        run(&["init", "-q"]);
        fs::write(dir.join("docs/a.md"), "v1
").unwrap();
        fs::write(dir.join("docs/b.md"), "b1
").unwrap();
        run(&["add", "."]);
        run(&["commit", "-qm", "first"]);

        let root = dir.join("docs");
        // 两篇都改了，只提交 a.md
        fs::write(root.join("a.md"), "v2
").unwrap();
        fs::write(root.join("b.md"), "b2
").unwrap();
        let sha = commit(&root, "a.md", "docs: 改 a").expect("提交应该成功");
        assert!(!sha.is_empty());

        let list = commits(&root, "a.md", 5).unwrap();
        assert_eq!(list[0].subject, "docs: 改 a");
        // b.md 还是未提交状态
        let b_list = commits(&root, "b.md", 5).unwrap();
        assert_eq!(b_list.len(), 1, "b.md 不该被这次提交带走");

        // 同一篇再提交一次：没有改动了，要给一句人话而不是 git 原文
        let err = commit(&root, "a.md", "docs: 重复提交").unwrap_err();
        assert!(err.contains("没有改动"), "实际返回：{err}");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn init_creates_a_repo_once() {
        let dir = std::env::temp_dir().join("specviewer-init-test");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("note.md"), "# 笔记
").unwrap();

        assert!(toplevel(&dir).is_none(), "一开始不该是仓库");
        let msg = init(&dir).expect("初始化应该成功");
        assert!(msg.contains("已初始化"), "返回说明：{msg}");
        assert!(toplevel(&dir).is_some(), "现在应该在仓库里了");

        let again = init(&dir);
        assert!(again.is_err(), "重复初始化要拒绝");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn reads_history_from_a_temp_repo() {
        let dir = std::env::temp_dir().join("specviewer-history-test");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("docs")).unwrap();

        let run = |args: &[&str]| {
            std::process::Command::new("git")
                .current_dir(&dir)
                .args(args)
                .env("GIT_AUTHOR_NAME", "t")
                .env("GIT_AUTHOR_EMAIL", "t@t")
                .env("GIT_COMMITTER_NAME", "t")
                .env("GIT_COMMITTER_EMAIL", "t@t")
                .output()
                .unwrap()
        };

        run(&["init", "-q"]);
        fs::write(dir.join("docs/a.md"), "v1\n").unwrap();
        run(&["add", "."]);
        run(&["commit", "-qm", "first"]);
        fs::write(dir.join("docs/a.md"), "v2\n").unwrap();
        run(&["add", "."]);
        run(&["commit", "-qm", "second"]);

        // 库根目录故意选仓库子目录，验证 --show-prefix 的拼接
        let root = dir.join("docs");
        let list = commits(&root, "a.md", 10).unwrap();
        assert_eq!(list.len(), 2, "应该有两次提交");
        assert_eq!(list[0].subject, "second");
        assert_eq!(list[1].subject, "first");

        let old = show(&root, "a.md", &list[1].sha).unwrap();
        assert_eq!(old.trim(), "v1");
        assert!(show(&root, "a.md", "zzzz").is_err(), "非法版本号要拒绝");

        let _ = fs::remove_dir_all(&dir);
    }
}

/// 目录所在的仓库根（不在仓库里返回 None）
pub fn toplevel(dir: &Path) -> Option<String> {
    git(dir, &["rev-parse", "--show-toplevel"])
        .ok()
        .map(|out| out.trim().to_string())
        .filter(|s| !s.is_empty())
}

/// 在一个目录里建仓库，并尽力做一次首次提交。
/// 用户在别处已有仓库时不重复 init——这会把历史切开。
pub fn init(dir: &Path) -> Result<String, String> {
    if let Some(top) = toplevel(dir) {
        return Err(format!("这个目录已经在仓库里了：{top}"));
    }
    git(dir, &["init", "-q"])?;
    git(dir, &["add", "-A"])?;

    match git(dir, &["commit", "-qm", "chore: 初始化仓库（SpecViewer）"]) {
        Ok(_) => Ok("已初始化仓库，并把现有文档提交成了第一个快照".to_string()),
        // 没配 user.name 之类的失败不该让整个操作算输：仓库已经建好了
        Err(err) => Ok(format!("已初始化仓库；首次提交没成功（{err}）")),
    }
}

/// 提交单篇文档的改动，返回新提交的短 sha
pub fn commit(root: &Path, rel: &str, message: &str) -> Result<String, String> {
    let msg = message.trim();
    if msg.is_empty() {
        return Err("提交说明不能为空".to_string());
    }
    let path = format!(":/{}{}", prefix(root)?, rel);
    git(root, &["add", "--", &path])?;

    // 直接问暂存区有没有这篇的改动，比解析 git 的提示文案可靠（还带本地化和 CRLF 警告）
    let staged = git(root, &["diff", "--cached", "--name-only", "--", &path])?;
    if staged.trim().is_empty() {
        return Err("这篇没有改动可以提交".to_string());
    }

    git(root, &["commit", "-m", msg, "--", &path])?;
    Ok(git(root, &["rev-parse", "--short", "HEAD"])?.trim().to_string())
}
