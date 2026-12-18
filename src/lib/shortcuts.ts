/** 快捷键的唯一事实来源：面板、README 都从这里对齐，避免"文档写了但没实现" */

export interface Shortcut {
  keys: string[];
  what: string;
  /** 还没实现或只在特定模式下有效的，标注一下 */
  note?: string;
}

export interface ShortcutGroup {
  name: string;
  items: Shortcut[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    name: "文件与查找",
    items: [
      { keys: ["Ctrl", "P"], what: "快速跳转：模糊匹配文件名" },
      { keys: ["Ctrl", "N"], what: "新建文档（带模板）" },
      { keys: ["/"], what: "聚焦全文搜索" },
      { keys: ["F5"], what: "重新扫描当前文件夹" },
      { keys: ["J", "K"], what: "下一篇 / 上一篇", note: "↑ ↓ 同效" },
    ],
  },
  {
    name: "阅读",
    items: [
      { keys: ["Alt", "←"], what: "返回上一篇（链接跳转后）" },
      { keys: ["Alt", "Z"], what: "专注模式：收掉左右栏" },
      { keys: ["Esc"], what: "清空搜索 / 关闭当前浮层" },
      { keys: ["?"], what: "打开这个面板" },
    ],
  },
  {
    name: "编辑",
    items: [
      { keys: ["Ctrl", "E"], what: "在阅读和编辑之间切换" },
      { keys: ["Ctrl", "S"], what: "保存当前编辑，写回磁盘" },
      { keys: ["整理格式"], what: "规整表格对齐、标题空格、多余空行" },
    ],
  },
  {
    name: "鼠标",
    items: [
      { keys: ["右键"], what: "径向菜单：路径 / 书签 / 对比 / 定位" },
      { keys: ["拖动"], what: "调左栏宽度 / 正文字号 / 对比中缝" },
      { keys: ["点表头"], what: "表格排序：升序 → 降序 → 原样" },
    ],
  },
];
