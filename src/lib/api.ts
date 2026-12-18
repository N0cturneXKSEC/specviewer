import { mockApi } from "./mock";
import type { Commit, Doc, Hit, Vault, VaultOutlineDoc } from "./types";

export const inTauri = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const core = await import("@tauri-apps/api/core");
  return core.invoke<T>(cmd, args);
}

export const api = {
  /** 弹出系统文件夹选择器；浏览器预览时直接返回示例库路径。 */
  async pickFolder(): Promise<string | null> {
    if (!inTauri()) return mockApi.pickFolder();
    const { open } = await import("@tauri-apps/plugin-dialog");
    const selected = await open({
      directory: true,
      multiple: false,
      title: "选择包含 Markdown 的文件夹",
    });
    return typeof selected === "string" ? selected : null;
  },

  async scan(path: string): Promise<Vault> {
    if (!inTauri()) return mockApi.scan(path);
    return invoke<Vault>("scan_vault", { path });
  },

  async read(rel: string): Promise<Doc> {
    if (!inTauri()) return mockApi.read(rel);
    return invoke<Doc>("read_doc", { rel });
  },

  async save(rel: string, content: string): Promise<Doc> {
    if (!inTauri()) return mockApi.save(rel, content);
    return invoke<Doc>("save_doc", { rel, content });
  },

  async create(dir: string, name: string, content: string): Promise<string> {
    if (!inTauri()) return mockApi.create(dir, name, content);
    return invoke<string>("create_doc", { dir, name, content });
  },

  /** 提交这一篇文档的改动，返回新的短 sha */
  async commit(rel: string, message: string): Promise<string> {
    if (!inTauri()) return mockApi.commit(rel, message);
    return invoke<string>("commit_doc", { rel, message });
  },

  /** 给当前库建 git 仓库（已在仓库里会报错） */
  async initRepo(): Promise<string> {
    if (!inTauri()) return mockApi.initRepo();
    return invoke<string>("init_repo");
  },

  /** 给已登记的镜像目录建 git 仓库 */
  async initRepoAt(path: string): Promise<string> {
    if (!inTauri()) return mockApi.initRepo();
    return invoke<string>("init_repo_at", { path });
  },

  /** 某篇文档的 git 提交列表 */
  async history(rel: string): Promise<Commit[]> {
    if (!inTauri()) return mockApi.history(rel);
    return invoke<Commit[]>("doc_history", { rel });
  },

  /** 某篇文档在指定提交里的内容 */
  async revision(rel: string, rev: string): Promise<string> {
    if (!inTauri()) return mockApi.revision(rel, rev);
    return invoke<string>("doc_revision", { rel, rev });
  },

  /** 全库大纲：所有文档的 heading，一次取回 */
  async vaultOutline(): Promise<VaultOutlineDoc[]> {
    if (!inTauri()) return mockApi.vaultOutline();
    return invoke<VaultOutlineDoc[]>("vault_outline");
  },

  async search(query: string): Promise<Hit[]> {
    if (!inTauri()) return mockApi.search(query);
    return invoke<Hit[]>("search_vault", { query });
  },

  /** 目录里是否有文件被外部改动（只比对 mtime，不读内容） */
  async checkVault(): Promise<boolean> {
    if (!inTauri()) return false;
    return invoke<boolean>("check_vault");
  },

  /** 在系统资源管理器里定位文件；浏览器预览下不可用 */
  async reveal(path: string): Promise<void> {
    if (!inTauri()) throw new Error("浏览器预览模式无法打开资源管理器");
    return invoke<void>("reveal_path", { path });
  },

  async lastVault(): Promise<string | null> {
    if (!inTauri()) return mockApi.lastVault();
    return (await invoke<string | null>("last_vault")) ?? null;
  },
};

/** 窗口控制：非 Tauri 环境下全部降级为安全空操作。 */
export const win = {
  async minimize() {
    if (!inTauri()) return;
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().minimize();
  },
  async toggleMaximize() {
    if (!inTauri()) return;
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().toggleMaximize();
  },
  async close() {
    if (!inTauri()) return;
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().close();
  },
};

/** 复制文本，失败时回退到 execCommand。 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}
