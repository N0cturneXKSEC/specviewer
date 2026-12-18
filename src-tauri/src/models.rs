use serde::{Deserialize, Serialize};

/// 目录树节点。目录带 children，文件带 size / modified。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Node {
    pub name: String,
    pub path: String,
    pub dir: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub children: Option<Vec<Node>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub size: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub modified: Option<String>,
    /// 目录下（递归）的 Markdown 数量
    #[serde(skip_serializing_if = "Option::is_none")]
    pub count: Option<usize>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Vault {
    pub root: String,
    pub name: String,
    pub tree: Vec<Node>,
    pub count: usize,
    pub words: usize,
    pub bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutlineItem {
    pub level: u8,
    pub text: String,
    pub line: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct Backlink {
    pub rel: String,
    pub name: String,
    pub line: usize,
    pub text: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Doc {
    pub path: String,
    pub name: String,
    pub rel: String,
    pub title: String,
    pub content: String,
    pub size: u64,
    pub modified: String,
    pub lines: usize,
    pub words: usize,
    pub outline: Vec<OutlineItem>,
    /// 哪些文档链接到了本篇
    pub backlinks: Vec<Backlink>,
}

/// 一次 git 提交（按文档过滤后的）
#[derive(Debug, Clone, Serialize)]
pub struct Commit {
    pub sha: String,
    pub short: String,
    pub date: String,
    pub subject: String,
}

/// 全库大纲的一项：一篇文档的标题与各级 heading
#[derive(Debug, Clone, Serialize)]
pub struct VaultOutline {
    pub rel: String,
    pub name: String,
    pub title: String,
    pub outline: Vec<OutlineItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Hit {
    pub path: String,
    pub name: String,
    pub rel: String,
    pub line: usize,
    /// 命中行原文，已截断
    pub preview: String,
    /// 命中行在正文中的前两行，用于定位
    pub before: String,
}
