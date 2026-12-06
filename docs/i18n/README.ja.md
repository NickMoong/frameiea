<div align="center">

<img src="../../public/favicon.svg" alt="Frameiea" width="72" height="72" />

# Frameiea

### 絵が描けなくても大丈夫。ブラウザだけで作れるストーリーボード＆ウェブトゥーン制作スタジオ。
**画力不要 · インストール不要 · ログイン不要 · 完全無料＆ローカル保存**

<br />

[![Frameieaを今すぐ開く](https://img.shields.io/badge/LAUNCH_APP-%E7%84%A1%E6%96%99_%C2%B7_%E3%83%AD%E3%82%B0%E3%82%A4%E3%83%B3%E4%B8%8D%E8%A6%81-2563eb?style=for-the-badge)](https://frameiea.com/)

[![GitHub Stars](https://img.shields.io/github/stars/NickMoong/frameiea?style=flat-square&color=f59e0b)](https://github.com/NickMoong/frameiea/stargazers)
[![Release](https://img.shields.io/github/v/release/NickMoong/frameiea?style=flat-square&color=8b5cf6)](https://github.com/NickMoong/frameiea/releases)
[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](../../LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-3b82f6?style=flat-square)](../../CONTRIBUTING.md)

[English](../../README.md) · [한국어](README.ko.md) · **日本語** · [简体中文](README.zh-CN.md) · [Español](README.es.md)

[使い方](#-3ステップの使い方) · [3つの画面](#-3つの作業ビュー) · [5つのフォーマット](#-5つの制作フォーマット) · [ショートカット](#-キーボードショートカット) · [開発者向け](#-開発者向け)

<br />

<a href="https://frameiea.com/">
  <img src="../screenshots/demo.gif" alt="Frameiea スタジオデモ — Canvas、Board、Scroll、フォーマット切替＆書き出し" width="100%" />
</a>

<sub><i>クリックするとブラウザですぐに起動します。原稿や画像は外部送信されず、お使いの端末内に安全に保存されます。</i></sub>

</div>

---

> **「絵ではなく、ストーリーが主役。」** — [デザイン哲学を読む](../../PHILOSOPHY.md)

まずはシーンとセリフを書き、参考画像や構図スタンプを置いて動画のようにテンポを確認。そのままウェブトゥーン、ショート動画、映像、AI動画ツール用のデータへ一括書き出しできます。オフライン動作対応（アプリUIは **EN · KO · JA · ZH · ES** 切替対応）。

---

## ⚡ 3ステップの使い方

| ステップ | やること | 得られること |
| :---: | :--- | :--- |
| **1. 書く** | 台本・小説を貼り付けるかカットを追加 | セリフ・ナレーション・効果音を自動でカットと吹き出しに分割 |
| **2. 演出する** | 画像貼付（`Ctrl+V`）・構図スタンプ・軽いラフ | **Canvas / Board / Scroll** の3画面をリアルタイム同期＋動画風の再生プレビュー |
| **3. 書き出す** | 目的のフォーマットを選んでワンクリック出力 | **縦読み分割PNG**、**PDF**、**`.srt` 字幕**、**カット表（CSV/MD）**、**AIプロンプト**（Midjourney・Kling・Runway・Veo・ComfyUI） |

---

## 🖼 3つの作業ビュー

いつでも画面を切り替え可能。編集内容は3つのビューすべてに即座に同期されます：

| Canvas *(ストーリーの流れ)* | Scroll *(縦読みプレビュー)* |
| :---: | :---: |
| <img src="../screenshots/canvas.png" alt="Canvas Mode" width="100%" /> | <img src="../screenshots/scroll.png" alt="Scroll Mode" width="100%" /> |
| カットを自由に配置し、シーン同士のつながりを俯瞰できます。 | スマホ幅（`390 / 560 / 720px`）と画像分割ラインの警告を確認できます。 |

- **Board モード** *(上部デモ画面)*：カード形式でカット順をドラッグ並べ替え、セリフやト書きを素早く編集。
- **集中ステージ（`E` または `Enter`）**：カットをダブルクリックすると、構図スタンプ・吹き出し・ラフ描きに集中できる専用画面が開きます。

---

## 🧩 5つの制作フォーマット

1つのストーリーを書くだけで、いつでもフォーマットを切り替えられます。制作時によくあるミスも自動でチェックします：

| フォーマット | 比率 | 自動チェック機能 |
| :--- | :---: | :--- |
| **ウェブトゥーン** | `3:4` | 縦分割ラインにセリフやコマが重なる箇所を警告 |
| **映像 / 映画** | `16:9` | ショットのバリエーションとテンポのバランスをチェック |
| **ショート / リール** | `9:16` | 冒頭3秒フック、`60秒`以内の尺、スマホUIの重なり安全領域をチェック |
| **SNSカルーセル** | `1:1` | テキスト密度とスライドの流れをチェック |
| **アニメーション** | `4:3` | 定番の絵コンテ比率とアニマティック再生確認 |

*AI動画・画像で制作中ですか？* 共通の **スタイルガイド** と **キャラクター設定** を一度登録すれば、全カットの一貫性を保ったままAI用プロンプトを出力できます。

---

## ⌨️ キーボードショートカット

<details>
<summary><b>ショートカット一覧を開く</b>（アプリ内で <code>?</code> を押すといつでも表示できます）</summary>

<br />

| キー | 動作 | キー | 動作 |
| :--- | :--- | :--- | :--- |
| `Ctrl/Cmd + K` | コマンドパレット | `Ctrl/Cmd + Z` | 元に戻す（40段階） |
| `1 / 2 / 3` | Canvas / Board / Scroll | `Ctrl/Cmd + Shift + Z` | やり直す |
| `[ / ]` | アウトライン / インスペクタ開閉 | `Ctrl/Cmd + V` | クリップボード画像を貼付 |
| `E` / `Enter` | 集中ステージを開く | `J / K` | 次 / 前のカットへ移動 |
| `V / H / Space` | 選択 / パン / ホールドパン | `C / F / B / T` | カット追加 / 構図 / ラフ / 吹き出し |
| `Delete` / `Backspace` | 選択オーバーレイを削除 | `?` | ショートカット一覧 |

</details>

---

## 🛠 開発者向け

<details>
<summary><b>ローカル起動・技術スタック・テスト・オープン仕様</b></summary>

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

| レイヤー | ライブラリ | 役割 |
| :--- | :--- | :--- |
| **UI & シェル** | `react`, `tailwindcss`, `lucide-react` | 3ペインスタジオUI、集中ステージ、多言語対応 |
| **キャンバス & DnD** | `@xyflow/react`, `@dnd-kit/sortable` | シーンフローグラフ＆カードドラッグ並べ替え |
| **スケッチ** | `perfect-freehand` | 可変幅SVGストローク、スタンプ、矢印・枠線 |
| **状態 & 保存** | `zustand`, `idb-keyval` | マルチプロジェクトIndexedDB保存＆40段階Undo/Redo |
| **コア & 検証** | `zod`, `jszip`, `vitest`, `@playwright/test` | AUF v2検証、フォーマット投影、ZIP/SRT/CSV出力＆E2Eテスト |

```bash
npm run typecheck   # TypeScript型チェック
npm test            # Vitest単体テスト
npm run build       # 本番用静的ビルド (dist/)
npm run test:e2e    # Playwright E2Eテスト
```

- **オープン標準：** プロジェクトはロスレスな **AUF v2 (`.auf.json`)** で入出力可能（[仕様書](../AUF_V2_SPEC.md)、[Aether AI](https://nickmoong.com) 互換）。
- **デプロイ：** 静的ビルド（`dist/`）は `.github/workflows/deploy.yml` 経由で自動デプロイされます。

</details>

---

## 📚 ドキュメント＆ライセンス

[MIT License](../../LICENSE) で公開されています。バグ報告・機能提案・プルリクエスト大歓迎です！

[Philosophy](../../PHILOSOPHY.md) · [AUF v2 Spec](../AUF_V2_SPEC.md) · [Custom Domain](../CUSTOM_DOMAIN.md) · [Contributing](../../CONTRIBUTING.md) · [Changelog](../../CHANGELOG.md) · [Security](../../SECURITY.md) · [Code of Conduct](../../CODE_OF_CONDUCT.md)
