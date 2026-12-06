<div align="center">

<img src="public/favicon.svg" alt="Frameiea" width="72" height="72" />

# Frameiea

**설치·로그인 없이 브라우저에서 바로 그리는 오픈소스 로컬 퍼스트 스토리보드 & 웹툰 콘티 스튜디오**

[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-6366f1.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-10b981.svg)](CONTRIBUTING.md)

[주요 기능](#-주요-기능) · [기술 스택](#-기술-스택) · [단축키](#-단축키) · [빠른 시작](#-빠른-시작) · [프로젝트 구조](#-프로젝트-구조) · [English](README.md)

<br />

<img src="docs/screenshots/board.png" alt="Frameiea Board Mode" width="100%" />

</div>

---

## ✨ 개요

Frameiea는 **Excalidraw의 즉각적인 속도**를 **스토리보드·웹툰 콘티 작업**에 맞춘 오픈소스 캔버스입니다.  
모든 작업은 브라우저 IndexedDB에 자동 저장되며 40단계 Undo/Redo(`Ctrl+Z` / `Ctrl+Shift+Z`)와 **AUF v2 (`.auf.json`)** 표준 포맷을 지원합니다.

| 모드 | 용도 | 핵심 인터랙션 |
| :--- | :--- | :--- |
| **Canvas** | 씬·컷 공간 배치 | 컷 위치 자유 드래그·저장, `Space` 홀드 패닝, 더블클릭 편집 진입 |
| **Board** | 컷 순서·콘티 편집 | 드래그 핸들 정렬, 컷 복제, 지문·대사·샷 사이즈, AI 프롬프트 복사 |
| **Scroll** | 웹툰 세로 스크롤 | `390px` 모바일 뷰, 여백(`0–240px`) 조절, 컷 삽입, 화이트/다크 배경 |

### 📸 화면 미리보기

| Canvas 모드 | Scroll 모드 (`390px` 웹툰 뷰) |
| :---: | :---: |
| <img src="docs/screenshots/canvas.png" alt="Canvas Mode" width="100%" /> | <img src="docs/screenshots/scroll.png" alt="Scroll Mode" width="100%" /> |

---

## 🚀 주요 기능

- **러프 스케치** — 필압 대응 프리핸드 펜, 동선 화살표, 구도 박스, 스트로크 지우개 (`4`색 / `3`굵기)
- **인라인 말풍선** — 클릭 배치, 드래그 이동, 더블클릭 인라인 편집, 말풍선 ↔ 나레이션 박스 전환, 도구 잠금(`Lock`)
- **빠른 에셋 입력** — `Ctrl/Cmd + V` 클립보드 이미지 붙여넣기, `.auf.json` 및 이미지 파일 드래그 앤 드롭
- **다양한 내보내기** — `.auf.json` 저장, `800px` 웹툰 PNG ZIP 분할 저장, 인쇄 / PDF 출력
- **라이트 / 다크 모드** — 시스템 테마 감지 및 로컬 저장

---

## 🛠 기술 스택

<div align="center">

![React](https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-443E38?style=for-the-badge&logo=react&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white)

</div>

| 영역 | 라이브러리 | 역할 |
| :--- | :--- | :--- |
| **UI & 스타일** | `react`, `tailwindcss`, `lucide-react` | 3모드 스튜디오 UI & 다크 테마 |
| **캔버스 & DnD** | `@xyflow/react`, `@dnd-kit/sortable` | 무한 노드 캔버스 & 카드 순서 변경 |
| **스케치** | `perfect-freehand` | 가변 굵기 SVG 스트로크, 화살표, 박스 |
| **상태 & 저장** | `zustand`, `idb-keyval` | 40단계 Undo/Redo & IndexedDB 자동 저장 |
| **검증 & 내보내기** | `zod`, `jszip` | AUF v2 스키마 검증 & 800px PNG ZIP 분할 |

---

## ⌨️ 단축키

| 단축키 | 동작 | 단축키 | 동작 |
| :--- | :--- | :--- | :--- |
| `V` | 선택 | `Ctrl/Cmd + Z` | 실행 취소 (Undo) |
| `H` / `Space` | 이동 / 홀드 패닝 | `Ctrl/Cmd + Shift + Z` | 다시 실행 (Redo) |
| `C` | 새 컷 추가 | `Ctrl/Cmd + V` | 클립보드 이미지 붙여넣기 |
| `B` | 스케치 모드 | `Delete` / `Backspace` | 선택된 말풍선 삭제 |
| `T` | 말풍선 모드 | | |

---

## 📦 빠른 시작

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

### 프로덕션 빌드 & 배포

```bash
npm run typecheck && npm run build
```

`dist/`에 정적 번들이 생성되며(`base: './'`), **GitHub Pages**, **Vercel**, **Netlify**, **Cloudflare Pages** 어디서나 바로 배포할 수 있습니다.

---

## 📁 프로젝트 구조

```text
frameiea/
├── public/favicon.svg          # 앱 아이콘
├── src/
│   ├── core/                   # AUF v2 Zod 스키마, 불변 연산, SVG & 프롬프트 포맷터
│   ├── adapters/               # IndexedDB 저장 & JSON / PNG ZIP / 인쇄 내보내기
│   ├── store/                  # Zustand 스토어 (Undo/Redo, 토스트, 도구·캔버스 상태)
│   └── components/             # CanvasMode, BoardMode, ScrollMode, 스케치·오버레이 레이어
└── .github/workflows/ci.yml    # 자동 타입체크 & 빌드 CI
```

---

## 🤝 기여 및 라이선스

- **AUF v2 호환**: [Aether AI](https://aetherai.kr) 및 외부 AI 툴(Midjourney, Kling)과 호환됩니다.
- **기여 안내**: [CONTRIBUTING.md](CONTRIBUTING.md) 및 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)를 참고해 주세요.
- **라이선스**: [MIT](LICENSE)
