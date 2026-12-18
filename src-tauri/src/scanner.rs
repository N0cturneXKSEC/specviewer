use crate::models::{Backlink, Doc, Hit, Node, OutlineItem, Vault, VaultOutline};
use chrono::{DateTime, Local};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

const MAX_DEPTH: usize = 8;
const MAX_BYTES: u64 = 2 * 1024 * 1024;
const MAX_HITS: usize = 80;
const SKIP_DIRS: [&str; 8] = [
    ".git",
    ".svn",
    ".hg",
    "node_modules",
    "dist",
    "build",
    "target",
    ".idea",
];

pub struct Entry {
    pub rel: String,
    pub content: String,
    pub size: u64,
    pub modified: String,
    pub mtime: u64,
}

/// 文件系统时间戳（秒），跨平台统一处理
fn mtime_of(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|time| time.duration_since(SystemTime::UNIX_EPOCH).ok())
        .map(|gap| gap.as_secs())
        .unwrap_or(0)
}

/// 一个打开中的文件夹：目录树 + 全部 Markdown 内容的内存快照。
/// 快照在 scan 时建立，搜索在内存里跑，避免每次按键都读盘。
pub struct VaultIndex {
    pub root: PathBuf,
    pub name: String,
    pub entries: Vec<Entry>,
    pub tree: Vec<Node>,
    pub bytes: u64,
    /// 扫描时的 (相对路径, mtime) 快照，用于判断外部是否改过文件
    pub stamp: Vec<(String, u64)>,
    /// (来源 rel, 目标 rel, 行号, 链接文字)，扫描时建一次，供反向链接查询
    pub links: Vec<(String, String, usize, String)>,
}

fn is_markdown(name: &str) -> bool {
    let lower = name.to_lowercase();
    lower.ends_with(".md") || lower.ends_with(".markdown")
}

fn stamp(time: SystemTime) -> String {
    let converted: DateTime<Local> = time.into();
    converted.to_rfc3339()
}

fn read_text(path: &Path) -> String {
    match fs::read(path) {
        Ok(bytes) => String::from_utf8_lossy(&bytes).to_string(),
        Err(_) => String::new(),
    }
}

fn walk(dir: &Path, rel: &str, depth: usize, entries: &mut Vec<Entry>) -> Vec<Node> {
    let mut dirs: Vec<Node> = Vec::new();
    let mut files: Vec<Node> = Vec::new();

    let Ok(reader) = fs::read_dir(dir) else {
        return Vec::new();
    };

    for item in reader.flatten() {
        let name = item.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let path = item.path();
        let Ok(meta) = item.metadata() else { continue };
        let child_rel = if rel.is_empty() {
            name.clone()
        } else {
            format!("{rel}/{name}")
        };

        if meta.is_dir() {
            if depth >= MAX_DEPTH || SKIP_DIRS.contains(&name.as_str()) {
                continue;
            }
            let children = walk(&path, &child_rel, depth + 1, entries);
            let count: usize = children
                .iter()
                .map(|node| node.count.unwrap_or(usize::from(!node.dir)))
                .sum();
            dirs.push(Node {
                name,
                path: path.to_string_lossy().to_string(),
                dir: true,
                children: Some(children),
                size: None,
                modified: None,
                count: Some(count),
            });
        } else if is_markdown(&name) {
            let size = meta.len();
            if size > MAX_BYTES {
                continue;
            }
            let mtime = mtime_of(&meta);
            let modified = meta.modified().map(stamp).unwrap_or_default();
            entries.push(Entry {
                rel: child_rel,
                content: read_text(&path),
                size,
                modified: modified.clone(),
                mtime,
            });
            files.push(Node {
                name,
                path: path.to_string_lossy().to_string(),
                dir: false,
                children: None,
                size: Some(size),
                modified: Some(modified),
                count: None,
            });
        }
    }

    dirs.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    dirs.extend(files);
    dirs
}

fn clean_heading(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    while let Some(ch) = chars.next() {
        match ch {
            '`' | '*' | '_' => {}
            '[' => {}
            ']' => {}
            '\\' => {
                if let Some(next) = chars.next() {
                    out.push(next);
                }
            }
            _ => out.push(ch),
        }
    }
    out.trim().to_string()
}

pub fn outline_of(content: &str) -> Vec<OutlineItem> {
    let mut items = Vec::new();
    let mut fence = false;
    for (index, line) in content.lines().enumerate() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") {
            fence = !fence;
            continue;
        }
        if fence || !trimmed.starts_with('#') {
            continue;
        }
        let level = trimmed.chars().take_while(|ch| *ch == '#').count();
        if level == 0 || level > 6 {
            continue;
        }
        let text = clean_heading(&trimmed[level..]);
        if text.is_empty() {
            continue;
        }
        items.push(OutlineItem {
            level: level as u8,
            text,
            line: index + 1,
        });
    }
    items
}

pub fn count_words(content: &str) -> usize {
    content
        .chars()
        .filter(|ch| !ch.is_whitespace() && !"#*`>-|[]()!~".contains(*ch))
        .count()
}

pub fn title_of(content: &str, fallback: &str) -> String {
    for line in content.lines() {
        let trimmed = line.trim_start();
        if let Some(rest) = trimmed.strip_prefix("# ") {
            let text = clean_heading(rest);
            if !text.is_empty() {
                return text;
            }
        }
    }
    fallback.trim_end_matches(".md").trim_end_matches(".markdown").to_string()
}

/// 只 stat 不读内容，用于判断外部是否改动过
fn collect_stamp(dir: &Path, rel: &str, depth: usize, out: &mut Vec<(String, u64)>) {
    let Ok(reader) = fs::read_dir(dir) else { return };
    for item in reader.flatten() {
        let name = item.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let Ok(meta) = item.metadata() else { continue };
        let child_rel = if rel.is_empty() {
            name.clone()
        } else {
            format!("{rel}/{name}")
        };
        if meta.is_dir() {
            if depth >= MAX_DEPTH || SKIP_DIRS.contains(&name.as_str()) {
                continue;
            }
            collect_stamp(&item.path(), &child_rel, depth + 1, out);
        } else if is_markdown(&name) && meta.len() <= MAX_BYTES {
            out.push((child_rel, mtime_of(&meta)));
        }
    }
}

/// 把相对链接解析成库内相对路径（与前端 resolveRel 同规则）
fn resolve_rel(from_rel: &str, href: &str) -> Option<String> {
    let clean = href.split('#').next().unwrap_or("").split('?').next().unwrap_or("");
    let lower = clean.to_lowercase();
    if !lower.ends_with(".md") && !lower.ends_with(".markdown") {
        return None;
    }
    let mut out: Vec<String> = if clean.starts_with('/') {
        Vec::new()
    } else {
        let mut parts: Vec<String> = from_rel.split('/').map(|s| s.to_string()).collect();
        parts.pop();
        parts
    };
    for part in clean.trim_start_matches('/').split('/') {
        match part {
            "" | "." => {}
            ".." => {
                out.pop();
            }
            other => out.push(other.to_string()),
        }
    }
    Some(out.join("/"))
}

/// 从正文里抓出所有指向 .md 的链接（只处理行内链接语法，跳过代码块）
fn extract_links(content: &str, from_rel: &str) -> Vec<(String, usize, String)> {
    let mut out = Vec::new();
    let mut fence: Option<String> = None;

    for (index, line) in content.lines().enumerate() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            let marker = trimmed.chars().next().unwrap_or('`').to_string();
            match &fence {
                None => fence = Some(marker),
                Some(open) if marker == *open => fence = None,
                _ => {}
            }
            continue;
        }
        if fence.is_some() {
            continue;
        }

        let bytes = line.as_bytes();
        let mut cursor = 0usize;
        while cursor < bytes.len() {
            let Some(open) = line[cursor..].find('[') else { break };
            let start = cursor + open;
            let Some(close) = line[start..].find("](") else {
                cursor = start + 1;
                continue;
            };
            let text_end = start + close;
            let Some(paren) = line[text_end..].find(')') else {
                cursor = text_end + 2;
                continue;
            };
            let href_start = text_end + 2;
            let href_end = text_end + paren;
            if href_end <= href_start {
                cursor = href_start;
                continue;
            }
            let text = line[start + 1..text_end].trim().to_string();
            let href = line[href_start..href_end].trim();
            if let Some(target) = resolve_rel(from_rel, href) {
                out.push((target, index + 1, text));
            }
            cursor = href_end + 1;
        }
    }

    out
}

pub fn scan(root: &Path) -> Result<VaultIndex, String> {
    if !root.is_dir() {
        return Err(format!("不是一个文件夹：{}", root.display()));
    }
    let mut entries = Vec::new();
    let tree = walk(root, "", 0, &mut entries);
    let bytes = entries.iter().map(|entry| entry.size).sum();
    let name = root
        .file_name()
        .map(|part| part.to_string_lossy().to_string())
        .unwrap_or_else(|| root.to_string_lossy().to_string());

    let mut links: Vec<(String, String, usize, String)> = Vec::new();
    for entry in &entries {
        for (target, line, text) in extract_links(&entry.content, &entry.rel) {
            links.push((entry.rel.clone(), target, line, text));
        }
    }

    let mut stamp: Vec<(String, u64)> = entries
        .iter()
        .map(|entry| (entry.rel.clone(), entry.mtime))
        .collect();
    stamp.sort();

    Ok(VaultIndex {
        root: root.to_path_buf(),
        name,
        entries,
        tree,
        bytes,
        stamp,
        links,
    })
}

impl VaultIndex {
    /// 目录里的文件集合或任一 mtime 与快照不同，即视为需要重扫
    pub fn is_stale(&self) -> bool {
        let mut current = Vec::new();
        collect_stamp(&self.root, "", 0, &mut current);
        current.sort();
        current != self.stamp
    }

    pub fn words(&self) -> usize {
        self.entries.iter().map(|entry| count_words(&entry.content)).sum()
    }

    pub fn summary(&self) -> Vault {
        Vault {
            root: self.root.to_string_lossy().to_string(),
            name: self.name.clone(),
            tree: self.tree.clone(),
            count: self.entries.len(),
            words: self.words(),
            bytes: self.bytes,
        }
    }

    /// 全库大纲：每篇文档的标题与各级 heading，供左栏「大纲」标签页用
    pub fn outlines(&self) -> Vec<VaultOutline> {
        self.entries
            .iter()
            .map(|entry| {
                let name = entry.rel.rsplit('/').next().unwrap_or(&entry.rel).to_string();
                VaultOutline {
                    title: title_of(&entry.content, &name),
                    outline: outline_of(&entry.content),
                    name,
                    rel: entry.rel.clone(),
                }
            })
            .collect()
    }

    /// 在指定相对目录下新建一篇 Markdown，返回新文件的相对路径
    pub fn create(&self, dir: &str, name: &str, content: &str) -> Result<String, String> {
        let trimmed = name.trim().trim_end_matches(".md").trim_end_matches(".markdown");
        if trimmed.is_empty() {
            return Err("文件名不能为空".to_string());
        }
        if trimmed.contains('/') || trimmed.contains('\\') || trimmed.contains("..") {
            return Err("文件名不能包含路径分隔符".to_string());
        }
        let rel = if dir.is_empty() {
            format!("{trimmed}.md")
        } else {
            format!("{dir}/{trimmed}.md")
        };
        let mut path = self.root.join(&rel);
        // 重名不覆盖，自动补序号：name.md → name-2.md → name-3.md
        let mut rel = rel;
        if path.exists() {
            let mut n = 2;
            loop {
                let candidate = if dir.is_empty() {
                    format!("{trimmed}-{n}.md")
                } else {
                    format!("{dir}/{trimmed}-{n}.md")
                };
                let candidate_path = self.root.join(&candidate);
                if !candidate_path.exists() {
                    path = candidate_path;
                    rel = candidate;
                    break;
                }
                n += 1;
                if n > 99 {
                    return Err(format!("同名文件太多：{trimmed}"));
                }
            }
        }
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|err| format!("创建目录失败：{err}"))?;
        }
        fs::write(&path, content.as_bytes()).map_err(|err| format!("写入失败：{err}"))?;
        Ok(rel)
    }

    /// 把编辑后的正文写回磁盘，并同步内存快照里的 mtime，避免自己触发「外部改动」
    pub fn save(&mut self, rel: &str, content: &str) -> Result<(), String> {
        let index = self
            .entries
            .iter()
            .position(|entry| entry.rel == rel)
            .ok_or_else(|| format!("文档不存在：{rel}"))?;

        let path = self.root.join(rel);
        fs::write(&path, content.as_bytes()).map_err(|err| format!("写入失败：{err}"))?;
        let meta = fs::metadata(&path).map_err(|err| format!("读取文件信息失败：{err}"))?;

        let mtime = mtime_of(&meta);
        let modified = meta.modified().map(stamp).unwrap_or_default();
        {
            let entry = &mut self.entries[index];
            entry.content = content.to_string();
            entry.size = meta.len();
            entry.mtime = mtime;
            entry.modified = modified;
        }
        if let Some(slot) = self.stamp.iter_mut().find(|(item, _)| item == rel) {
            slot.1 = mtime;
        }
        Ok(())
    }

    pub fn doc(&self, rel: &str) -> Result<Doc, String> {
        let entry = self
            .entries
            .iter()
            .find(|entry| entry.rel == rel)
            .ok_or_else(|| format!("文档不存在：{rel}"))?;
        let name = rel.rsplit('/').next().unwrap_or(rel).to_string();
        let title = title_of(&entry.content, &name);

        let backlinks: Vec<Backlink> = self
            .links
            .iter()
            .filter(|(_, target, _, _)| target == rel)
            .map(|(source, _, line, text)| Backlink {
                rel: source.clone(),
                name: source.rsplit('/').next().unwrap_or(source).to_string(),
                line: *line,
                text: text.clone(),
            })
            .collect();

        Ok(Doc {
            path: self.root.join(rel).to_string_lossy().to_string(),
            name,
            rel: entry.rel.clone(),
            title,
            content: entry.content.clone(),
            size: entry.size,
            modified: entry.modified.clone(),
            lines: entry.content.lines().count(),
            words: count_words(&entry.content),
            outline: outline_of(&entry.content),
            backlinks,
        })
    }

    pub fn search(&self, query: &str) -> Vec<Hit> {
        let needle = query.trim().to_lowercase();
        if needle.is_empty() {
            return Vec::new();
        }
        let mut hits = Vec::new();

        for entry in &self.entries {
            let haystack = entry.content.to_lowercase();
            if !haystack.contains(&needle) && !entry.rel.to_lowercase().contains(&needle) {
                continue;
            }
            let name = entry.rel.rsplit('/').next().unwrap_or(entry.rel.as_str()).to_string();

            if !haystack.contains(&needle) {
                hits.push(Hit {
                    path: self.root.join(&entry.rel).to_string_lossy().to_string(),
                    name,
                    rel: entry.rel.clone(),
                    line: 1,
                    preview: "（文件名命中）".to_string(),
                    before: String::new(),
                });
                if hits.len() >= MAX_HITS {
                    break;
                }
                continue;
            }

            let lines: Vec<&str> = entry.content.lines().collect();
            for (index, line) in lines.iter().enumerate() {
                if !line.to_lowercase().contains(&needle) {
                    continue;
                }
                let preview: String = line.trim().chars().take(160).collect();
                let before = if index > 0 {
                    lines[index - 1].trim().chars().take(90).collect::<String>()
                } else {
                    String::new()
                };
                hits.push(Hit {
                    path: self.root.join(&entry.rel).to_string_lossy().to_string(),
                    name: name.clone(),
                    rel: entry.rel.clone(),
                    line: index + 1,
                    preview,
                    before,
                });
                if hits.len() >= MAX_HITS {
                    return hits;
                }
            }
        }
        hits
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn create_never_overwrites() {
        let root = std::env::temp_dir().join("specviewer-create-test");
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("note.md"), "old").unwrap();

        let index = scan(&root).unwrap();
        assert_eq!(index.create("", "note", "a").unwrap(), "note-2.md");
        assert_eq!(index.create("", "note", "b").unwrap(), "note-3.md");
        assert_eq!(index.create("deep/dir", "note", "c").unwrap(), "deep/dir/note.md");
        // 原始文件内容不能被改动
        assert_eq!(fs::read_to_string(root.join("note.md")).unwrap(), "old");

        let _ = fs::remove_dir_all(&root);
    }
}
