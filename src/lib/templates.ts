export interface DocTemplate {
  key: string;
  label: string;
  hint: string;
  body: (title: string, date: string) => string;
}

/** 新建文档的起手模板，结构对齐库里已有的调研 / 技术 / 审计三类文档 */
export const TEMPLATES: DocTemplate[] = [
  {
    key: "blank",
    label: "空白",
    hint: "只有标题",
    body: (title) => `# ${title}\n\n`,
  },
  {
    key: "research",
    label: "调研",
    hint: "竞品 / 品类调研",
    body: (title, date) => `# ${title}

> 归档编号：research-XXX
> 版本：v0.1
> 整理日期：${date}

## 1. 一句话结论

## 2. 基本信息

| 项目 | 内容 |
| --- | --- |
| 开发商 |  |
| 上线时间 |  |
| 平台 |  |
| 商业模式 |  |

## 3. 核心循环

## 4. 可借鉴点

## 5. 风险与不适配

## 6. 参考
`,
  },
  {
    key: "tech",
    label: "技术",
    hint: "方案 / 实现蓝图",
    body: (title, date) => `# ${title}

> 归档编号：tech-XXX
> 版本：v0.1
> 整理日期：${date}

## 1. 问题

## 2. 方案

## 3. 关键指标

| 指标 | 目标 | 实测 |
| --- | --- | --- |
|  |  |  |

## 4. 代价与取舍

## 5. 风险
`,
  },
  {
    key: "audit",
    label: "审计",
    hint: "对照检查",
    body: (title, date) => `# ${title}

> 归档编号：audit-XXX
> 版本：v0.1
> 审计日期：${date}

## 总体结论

## 逐项对照

| 审计项 | 文档要求 | 当前实现 | 结论 |
| --- | --- | --- | --- |
|  |  |  |  |

## 下一步建议
`,
  },
];
