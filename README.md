# SpecViewer

指向一个**本地文件夹**，把里面的 Markdown 读成可检索、可阅读的规格文档库。
Rust 扫描文件系统，React 负责阅读体验，Tauri 2 打包成 Windows 桌面应用。

没有数据库、没有账号、没有云端——文件夹就是唯一数据源，外部改完文件切回窗口就是新内容。

![阅读界面](docs/screenshots/reader.png)

## 功能

**阅读**

- Markdown 渲染：表格、代码块（行号 + 语言 + 一键复制）、引用、列表、mermaid 图
- 长表格撑满内容区、独立横向滚动、首列钉住；点表头三态排序（升序 → 降序 → 原样）
- 文档内 `[文字](other.md)` 链接直达，`#锚点` 原地滚动；`Alt+←` 返回上一篇
- 大纲跟随与折叠、每篇记住阅读位置、阅读进度线
- 字号旋钮 5 档、六套主题色、专注模式（`Alt+Z`）、拖拽调左栏宽度

**查找**

- 全文搜索（文件名 + 正文），命中按文件聚合、高亮，点击定位并闪烁命中行
- `Ctrl+P` 快速跳转，文件名模糊匹配
- 左栏四页：文件（平铺库按文件名前缀分组）/ 最近 / 书签 / 全库大纲（按文档折叠，点标题跳到对应章节）
- 反向链接：文末列出引用本篇的文档与那一行原文

**编辑与版本**

- 叶片「编辑」或 `Ctrl+E` 进入源码编辑器，`Ctrl+S` 写回磁盘；有未保存改动时编辑器边框流光
- 「整理格式」：对齐 Markdown 表格、规范标题与列表空格、压缩多余空行
- `Ctrl+N` 新建文档（4 个模板），重名自动加后缀；最多 9 个标签页
- 版本历史：列出这篇文档的 git 提交，查看「选中提交 → 当前工作区」的行级 diff
- 提交这次改动：只提交当前这一个文件；库目录还不是 git 仓库时可一键初始化

**并排对比**

- 文件行右键「并排对比」，右侧出现只读对照窗格；中间分隔条可拖动（26%–76%）

**桌面**

- 自绘标题栏、无浏览器右键菜单、无调试器快捷键
- `?` 快捷键面板

## 截图

| 搜索 | 编辑 |
| --- | --- |
| ![搜索](docs/screenshots/search.png) | ![编辑](docs/screenshots/edit.png) |

| 并排对比 | 快捷键 |
| --- | --- |
| ![并排对比](docs/screenshots/compare.png) | ![快捷键](docs/screenshots/shortcuts.png) |

## 安装

Windows 10 / 11。安装包在 [Releases](https://github.com/N0cturneXKSEC/specviewer/releases) 下载
（`SpecViewer_0.2.0_x64-setup.exe`，当前用户级安装，无需管理员权限）。也可以从源码构建，见「开发」。

## 使用

1. 点「打开文件夹」，选择一个包含 `.md` 的目录
2. 左栏浏览或搜索，`Ctrl+P` 按文件名快速跳转
3. 阅读时正文自动渲染；需要改内容就切到「编辑」叶片，`Ctrl+S` 保存
4. 若这个库本身是一个 git 仓库，「历史」页会列出每篇文档的提交与 diff
5. 右键文件行：复制路径、加书签、并排对比、在资源管理器定位

## 快捷键

| 键 | 作用 |
| --- | --- |
| `/` | 聚焦全文搜索 |
| `J` / `K` 或 `↑` / `↓` | 下一篇 / 上一篇 |
| `Ctrl+P` | 快速跳转（文件名） |
| `Ctrl+N` | 新建文档 |
| `Ctrl+E` | 阅读 / 编辑切换 |
| `Ctrl+S` | 保存当前编辑 |
| `Alt+←` | 返回上一篇 |
| `Alt+Z` | 专注模式 |
| `?` | 快捷键面板 |
| `F5` | 重新扫描当前文件夹 |
| `Esc` | 清空搜索 / 关闭浮层 |

## 技术栈

- **前端**：React 18 · TypeScript · Vite 5 · marked；mermaid 按需加载
- **后端**：Rust 2021 · Tauri 2 · serde · chrono；版本历史调用本机 `git`
- **样式**：原生 CSS，`tokens.css` + `app.css`，无 UI 框架
- **字体**：Geist / Geist Mono（SIL OFL 1.1，见 `src/assets/fonts/`）

后端共 13 个 Tauri 命令：`scan_vault` `read_doc` `save_doc` `create_doc` `vault_outline` `search_vault`
`doc_history` `doc_revision` `commit_doc` `init_repo` `check_vault` `last_vault` `reveal_path`。
扫描时在内存中建立一次快照（正文、大纲、链接索引），搜索不再读盘。

## 目录结构

```
SpecViewer/
├── src/
│   ├── App.tsx                应用状态：文件夹、文档、搜索、键盘
│   ├── components/            DocView / HistoryView / FileTree / VaultOutlinePanel 等
│   ├── lib/                   api（Tauri 与浏览器双通道）、mock、diff、markdown、motion……
│   ├── styles/                tokens.css（色板与尺度）+ app.css
│   └── assets/fonts/          Geist / Geist Mono
├── src-tauri/
│   ├── src/                   lib.rs（命令）、scanner.rs、history.rs、models.rs
│   ├── capabilities/          窗口与对话框权限
│   └── tauri.conf.json
├── shared/sample-vault.json   浏览器预览用的示例库（14 篇虚构规格文档）
├── scripts/                   图标生成与截图脚本
├── docs/screenshots/          README 配图
└── LICENSE
```

## 开发

需要 Node.js 18+、Rust stable；Windows 上还需要 Visual Studio Build Tools 的「使用 C++ 的桌面开发」。

```bash
npm install
npm run dev        # 浏览器预览 http://localhost:5173（读取示例库）
npm run app:dev    # 桌面窗口（读取真实文件夹）
npm run build      # 类型检查 + 打包前端
npm test           # Rust 单元测试
npm run app:build  # 生成 Windows 安装包（NSIS，产物在 src-tauri/target/release/bundle）
```

- 浏览器预览没有文件系统，前端会自动切到 `src/lib/mock.ts`，把 `shared/sample-vault.json` 当成真实文件夹来读
- `npm run shots` 重新生成 README 截图（需先运行 `npm run dev`）
- `npm run icons` 重新生成应用图标

## 数据与隐私

- 只读你选择的文件夹；仅在保存编辑、提交或初始化仓库时写入
- 不联网、无遥测。本地只保存：上次打开的路径（`prefs.json`）以及阅读位置、书签、主题等界面偏好
- 版本历史与提交调用本机 `git`，需要 PATH 中有 git

## 已知限制

- 仅在 Windows 10 / 11 上验证与打包；macOS / Linux 未验证
- 单个文件读取上限 2MB，目录递归深度上限 8 层
- 版本历史需要本机安装 git

## 许可证

[MIT](LICENSE) © 2026 Nocturne

界面字体 [Geist](https://vercel.com/font) 与 Geist Mono 按 SIL Open Font License 1.1 分发，许可文本见 `src/assets/fonts/`。
