<div align="center">

<img src="../../public/favicon.svg" alt="Frameiea" width="72" height="72" />

# Frameiea

### 不会画画也没关系。在浏览器里直接制作分镜与条漫工作室。
**无需画功 · 无需安装 · 无需登录 · 100% 免费且本地保存**

<br />

[![立即打开 Frameiea](https://img.shields.io/badge/LAUNCH_APP-%E5%85%8D%E8%B4%B9_%C2%B7_%E5%85%8D%E7%99%BB%E5%BD%95-2563eb?style=for-the-badge)](https://frameiea.com/)

[![GitHub Stars](https://img.shields.io/github/stars/NickMoong/frameiea?style=flat-square&color=f59e0b)](https://github.com/NickMoong/frameiea/stargazers)
[![Release](https://img.shields.io/github/v/release/NickMoong/frameiea?style=flat-square&color=8b5cf6)](https://github.com/NickMoong/frameiea/releases)
[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](../../LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-3b82f6?style=flat-square)](../../CONTRIBUTING.md)

[English](../../README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · **简体中文** · [Español](README.es.md)

[使用方法](#-三步上手) · [3种视图](#-3-种工作视图) · [5种格式](#-5-种制作格式) · [快捷键](#-快捷键) · [开发者指南](#-开发者指南)

<br />

<a href="https://frameiea.com/">
  <img src="../screenshots/demo.gif" alt="Frameiea 工作室演示 — Canvas、Board、Scroll、多格式切换与导出" width="100%" />
</a>

<sub><i>点击上方即可在浏览器中立即使用。所有剧本和图片仅保存在您的本地设备，绝不上传服务器。</i></sub>

</div>

---

> **“故事优先，绘画可选。”** — [阅读设计理念](../../PHILOSOPHY.md)

先写好场景和对白，放上参考图或构图印章，像看视频一样预览节奏，再一键导出用于条漫、短视频、影视或 AI 视频工具的成品文件。支持离线运行（应用界面支持 **EN · KO · JA · ZH · ES** 切换）。

---

## ⚡ 三步上手

| 步骤 | 你做什么 | Frameiea 为你生成 |
| :---: | :--- | :--- |
| **1. 写剧本** | 粘贴小说/剧本或逐格添加分镜 | 自动拆分对白、旁白和音效为结构化分镜与气泡 |
| **2. 排画面** | 粘贴图片（`Ctrl+V`）、放构图印章或简单草图 | 实时同步 **Canvas / Board / Scroll** 三种视图 + 动态分镜节奏预览 |
| **3. 导出** | 选择目标格式，一键导出 | **条漫切片 PNG**、**PDF**、**`.srt` 字幕**、**分镜表（CSV/MD）**，或 **AI 提示词包**（Midjourney、Kling、Runway、Veo、ComfyUI） |

---

## 🖼 3 种工作视图

随时切换视角，所有修改在三个视图之间实时同步：

| Canvas *(故事流画布)* | Scroll *(条漫竖屏预览)* |
| :---: | :---: |
| <img src="../screenshots/canvas.png" alt="Canvas Mode" width="100%" /> | <img src="../screenshots/scroll.png" alt="Scroll Mode" width="100%" /> |
| 自由摆放场景卡片，直观连接剧情走向。 | 预览手机端宽度（`390 / 560 / 720px`）并自动提示切片分界线冲突。 |

- **Board 模式** *(顶部演示图)*：卡片网格视图，拖拽排序分镜、快速编辑台词。
- **专注舞台（`E` 或 `Enter`）**：双击任意分镜，在无干扰大画布中添加构图印章、对话气泡或轻草图。

---

## 🧩 5 种制作格式

写一次故事，随时无损切换不同发布格式，内置质检自动提醒常见制作问题：

| 格式 | 比例 | 内置自动检查 |
| :--- | :---: | :--- |
| **条漫 / 网漫** | `3:4` | 检查文字或分镜是否跨越竖向切片线 |
| **影视 / 视频** | `16:9` | 检查景别多样性与剪辑节奏平衡 |
| **短视频 / Reels** | `9:16` | 检查前 3 秒钩子、`<= 60s` 时长与手机界面遮挡安全区 |
| **社交媒体图文** | `1:1` | 检查单页文字密度与滑动节奏 |
| **动画分镜** | `4:3` | 经典分镜比例与动态分镜时间轴预览 |

*使用 AI 创作？* 只需设置一次全局 **风格指南** 和 **角色锚点**，即可在 Midjourney、Kling、Runway、Veo、ComfyUI 中保持每个镜头的画风与角色一致。

---

## ⌨️ 快捷键

<details>
<summary><b>点击展开快捷键速查表</b>（在应用内随时按 <code>?</code> 查看）</summary>

<br />

| 快捷键 | 功能 | 快捷键 | 功能 |
| :--- | :--- | :--- | :--- |
| `Ctrl/Cmd + K` | 命令面板 | `Ctrl/Cmd + Z` | 撤销（40 步） |
| `1 / 2 / 3` | Canvas / Board / Scroll | `Ctrl/Cmd + Shift + Z` | 重做 |
| `[ / ]` | 切换故事大纲 / 属性面板 | `Ctrl/Cmd + V` | 粘贴剪贴板图片 |
| `E` / `Enter` | 打开专注舞台 | `J / K` | 下一格 / 上一格 |
| `V / H / Space` | 选择 / 平移 / 按住平移 | `C / F / B / T` | 新建分镜 / 构图 / 草图 / 气泡 |
| `Delete` / `Backspace` | 删除选中元素 | `?` | 快捷键帮助 |

</details>

---

## 🛠 开发者指南

<details>
<summary><b>本地运行、技术栈、脚本与开放格式规范</b></summary>

<br />

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

![React](https://img.shields.io/badge/React_18-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-443E38?style=flat-square)
![Zod](https://img.shields.io/badge/Zod-3E67B1?style=flat-square&logo=zod&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white)

| 层级 | 技术库 | 作用 |
| :--- | :--- | :--- |
| **UI 与工作台** | `react`, `tailwindcss`, `lucide-react` | 三栏工作室布局、专注舞台、多语言支持 |
| **画布与拖拽** | `@xyflow/react`, `@dnd-kit/sortable` | 节点流画布与流畅卡片排序 |
| **手绘草图** | `perfect-freehand` | 压感风格 SVG 笔触、构图印章、箭头与框线 |
| **状态与存储** | `zustand`, `idb-keyval` | 多项目 IndexedDB 本地持久化与 40 步撤销/重做 |
| **核心与测试** | `zod`, `jszip`, `vitest`, `@playwright/test` | AUF v2 校验、格式投影、ZIP/SRT/CSV 导出与 E2E 测试 |

```bash
npm run typecheck   # TypeScript 严格类型检查
npm test            # Vitest 单元测试
npm run build       # 生产环境静态构建 (dist/)
npm run test:e2e    # Playwright 端到端测试
```

- **开放标准：** 支持无损导入/导出 **AUF v2 (`.auf.json`)**（[规范文档](../AUF_V2_SPEC.md)，兼容 [Aether AI](https://nickmoong.com)）。
- **部署：** 静态构建产物（`dist/`）通过 `.github/workflows/deploy.yml` 自动部署。

</details>

---

## 📚 文档与开源协议

基于 [MIT License](../../LICENSE) 开源发布。欢迎提交 Bug 反馈、功能建议或 Pull Request！

[Philosophy](../../PHILOSOPHY.md) · [AUF v2 Spec](../AUF_V2_SPEC.md) · [Custom Domain](../CUSTOM_DOMAIN.md) · [Contributing](../../CONTRIBUTING.md) · [Changelog](../../CHANGELOG.md) · [Security](../../SECURITY.md) · [Code of Conduct](../../CODE_OF_CONDUCT.md)
