<div align="center">

<img src="../../public/favicon.svg" alt="Frameiea" width="72" height="72" />

# Frameiea

### 그림을 못 그려도 괜찮습니다. 브라우저에서 바로 만드는 스토리보드 & 웹툰 스튜디오.
**그림 실력 불필요 · 설치 없음 · 로그인 없음 · 100% 무료 & 내 기기 저장**

<br />

[![Frameiea 바로 실행하기](https://img.shields.io/badge/LAUNCH_APP-%EB%AC%B4%EB%A3%8C_%C2%B7_%EB%A1%9C%EA%B7%B8%EC%9D%B8_%EC%97%86%EC%9D%8C-2563eb?style=for-the-badge)](https://frameiea.com/)

[![GitHub Stars](https://img.shields.io/github/stars/NickMoong/frameiea?style=flat-square&color=f59e0b)](https://github.com/NickMoong/frameiea/stargazers)
[![Release](https://img.shields.io/github/v/release/NickMoong/frameiea?style=flat-square&color=8b5cf6)](https://github.com/NickMoong/frameiea/releases)
[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](../../LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-3b82f6?style=flat-square)](../../CONTRIBUTING.md)

[English](../../README.md) · **한국어** · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md)

[3단계 사용법](#-3단계-사용법) · [3가지 화면](#-3가지-화면) · [5가지 포맷](#-5가지-포맷) · [단축키](#-단축키) · [개발자 안내](#-개발자-안내)

<br />

<a href="https://frameiea.com/">
  <img src="../screenshots/demo.gif" alt="Frameiea 스튜디오 데모 — Canvas, Board, Scroll, 포맷 전환 & 내보내기" width="100%" />
</a>

<sub><i>이미지를 클릭하면 설치 없이 바로 실행됩니다. 원고와 이미지는 내 기기에만 안전하게 저장됩니다.</i></sub>

</div>

---

> **"그림이 아닌, 창작자의 스토리가 중요하다."** — [디자인 철학 보기](../../PHILOSOPHY.md)

먼저 장면과 대사를 적고, 레퍼런스 이미지나 간단한 구도 스탬프를 올려 영상처럼 호흡을 미리 본 뒤, 웹툰·쇼츠·영상·AI 제작용 파일로 한 번에 내보내세요. **한국어 / 영어** UI 전환 및 오프라인 작업을 지원합니다.

---

## ⚡ 3단계 사용법

| 단계 | 내가 하는 일 | 결과물 |
| :---: | :--- | :--- |
| **1. 쓰기** | 대본·소설을 붙여넣거나 컷 추가 | 대사·나레이션·효과음을 자동으로 컷과 말풍선으로 분할 |
| **2. 연출** | 이미지 붙여넣기(`Ctrl+V`), 구도 스탬프, 가벼운 스케치 | **Canvas · Board · Scroll** 실시간 동기화 + 영상처럼 호흡 미리보기 |
| **3. 내보내기** | 원하는 포맷 선택 후 원클릭 내보내기 | **웹툰 분할 PNG**, **PDF**, **`.srt` 자막**, **샷리스트(CSV/MD)**, **AI 프롬프트** (Midjourney, Kling, Runway, Veo, ComfyUI) |

---

## 🖼 3가지 화면

같은 스토리를 작업 단계에 맞춰 자유롭게 오가며 편집하세요 — 모든 변경은 실시간 동기화됩니다:

| Canvas *(씬 흐름 설계)* | Scroll *(웹툰 세로 미리보기)* |
| :---: | :---: |
| <img src="../screenshots/canvas.png" alt="Canvas 모드" width="100%" /> | <img src="../screenshots/scroll.png" alt="Scroll 모드" width="100%" /> |
| 컷을 자유롭게 배치하고 화살표로 흐름을 연결합니다. | 모바일 폭(`390 / 560 / 720px`)과 컷 잘림 경고를 바로 확인합니다. |

- **Board 모드** *(상단 대표 이미지)*: 카드 형태로 컷 순서를 드래그 정렬하고 대사를 빠르게 정리합니다.
- **집중 스테이지 (`E` 또는 `Enter`)**: 컷을 더블클릭해 구도 스탬프, 말풍선, 가벼운 스케치에 집중합니다.

---

## 🧩 5가지 포맷

한 번 쓴 스토리를 클릭 한 번으로 원하는 포맷으로 전환하세요. 실무에서 놓치기 쉬운 부분을 자동으로 점검합니다:

| 포맷 | 비율 | 자동 점검 |
| :--- | :---: | :--- |
| **웹툰** | `3:4` | 세로 분할 경계선에 대사나 컷이 걸리면 경고 |
| **영상 / 영화** | `16:9` | 샷 다양성 및 연출 리듬 점검 |
| **쇼츠 / 릴스** | `9:16` | 3초 훅, `60초` 이하 길이, 모바일 버튼 가림 영역 가이드 |
| **SNS 카드뉴스** | `1:1` | 슬라이드 글자 밀도 및 흐름 점검 |
| **애니메이션** | `4:3` | 클래식 스토리보드 비율 및 타이밍 미리보기 |

*AI 영상·이미지를 만드시나요?* **스타일 가이드**와 **캐릭터 설정**을 한 번만 적어두면 모든 컷의 프롬프트에 일관되게 반영됩니다.

---

## ⌨️ 단축키

<details>
<summary><b>단축키 전체 보기</b> (앱 안에서 <code>?</code>를 눌러도 언제든 볼 수 있습니다)</summary>

<br />

| 단축키 | 동작 | 단축키 | 동작 |
| :--- | :--- | :--- | :--- |
| `Ctrl/Cmd + K` | 퀵 커맨드 팔레트 | `Ctrl/Cmd + Z` | 실행 취소 (40단계) |
| `1 / 2 / 3` | Canvas / Board / Scroll | `Ctrl/Cmd + Shift + Z` | 다시 실행 |
| `[ / ]` | 스토리 아웃라인 / 인스펙터 토글 | `Ctrl/Cmd + V` | 클립보드 이미지 붙여넣기 |
| `E` / `Enter` | 집중 컷 스테이지 열기 | `J / K` | 다음 / 이전 컷 이동 |
| `V / H / Space` | 선택 / 패닝 / 홀드 패닝 | `C / F / B / T` | 컷 추가 / 구도 / 스케치 / 말풍선 |
| `Delete` / `Backspace` | 선택된 오버레이 삭제 | `?` | 단축키 안내 |

</details>

---

## 🛠 개발자 안내

<details>
<summary><b>로컬 실행, 기술 스택, 스크립트 & 오픈 스키마 보기</b></summary>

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

| 영역 | 라이브러리 | 역할 |
| :--- | :--- | :--- |
| **UI & 스튜디오 셸** | `react`, `tailwindcss`, `lucide-react` | 3-패널 스튜디오, 집중 스테이지, 5개국어(EN/KO/JA/ZH/ES) i18n |
| **캔버스 & DnD** | `@xyflow/react`, `@dnd-kit/sortable` | 무한 비트 그래프 & 카드 드래그 정렬 |
| **스케치** | `perfect-freehand` | 가변 굵기 SVG 스트로크, 스탬프, 화살표, 박스 |
| **상태 & 저장** | `zustand`, `idb-keyval` | 멀티 프로젝트 IndexedDB & 40단계 Undo/Redo |
| **코어 & 검증** | `zod`, `jszip`, `vitest`, `@playwright/test` | AUF v2 검증, 포맷 투영, 내보내기 & E2E 테스트 |

```bash
npm run typecheck   # TypeScript 타입 체크
npm test            # Vitest 단위 테스트
npm run build       # 정적 빌드 (dist/)
npm run test:e2e    # Playwright E2E 테스트
```

- **오픈 표준:** 프로젝트는 무손실 **AUF v2 (`.auf.json`)** 형식으로 가져오기/내보내기 됩니다 ([명세](../AUF_V2_SPEC.md), [Aether AI](https://nickmoong.com) 호환).
- **배포:** 정적 빌드(`dist/`)는 `.github/workflows/deploy.yml`을 통해 GitHub Pages에 자동 배포됩니다.

</details>

---

## 📚 문서 및 라이선스

[MIT License](../../LICENSE) 오픈소스입니다. 버그 제보, 기능 제안, PR 모두 환영합니다!

[디자인 철학](../../PHILOSOPHY.md) · [AUF v2 명세](../AUF_V2_SPEC.md) · [커스텀 도메인](../CUSTOM_DOMAIN.md) · [기여 가이드](../../CONTRIBUTING.md) · [변경 이력](../../CHANGELOG.md) · [보안 안내](../../SECURITY.md) · [행동 강령](../../CODE_OF_CONDUCT.md)
