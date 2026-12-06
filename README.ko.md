<div align="center">

<img src="public/favicon.svg" alt="Frameiea" width="72" height="72" />

# Frameiea

**설치·로그인 없이 브라우저에서 바로 쓰는 오픈소스 멀티 포맷 스토리보드 & 웹툰 스튜디오**  
*"그림이 아닌, 창작자의 스토리가 중요하다."* — 글만으로도 살아 움직이는 스토리 비트를 짜고, 다양한 포맷으로 확장하세요.

[![Live Demo](https://img.shields.io/badge/Demo-Try_Live-6366f1?style=for-the-badge)](https://nickmoong.github.io/frameiea/)
[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg?style=for-the-badge)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](LICENSE)

[철학](PHILOSOPHY.md) · [주요 기능](#-주요-기능) · [멀티 포맷 파이프라인](#-멀티-포맷-파이프라인) · [단축키](#-단축키) · [빠른 시작](#-빠른-시작) · [English](README.md)

<br />

<img src="docs/screenshots/board.png" alt="Frameiea Board Mode" width="100%" />

</div>

---

## ✨ 개요

> **"그림이 아닌, 창작자의 스토리가 중요하다."** — [Frameiea 디자인 철학 전문 보기](PHILOSOPHY.md)

Frameiea는 **Excalidraw의 즉각적인 속도**를 **멀티 포맷 스토리보드·웹툰 콘티·AI 영상 프리프로덕션**에 결합한 오픈소스 캔버스입니다.  
모든 프로젝트는 브라우저 IndexedDB에 자동 저장되며 40단계 Undo/Redo(`Ctrl+Z` / `Ctrl+Shift+Z`)와 **AUF v2 (`.auf.json`)** 표준 포맷을 지원합니다.

| 모드 | 용도 | 핵심 인터랙션 |
| :--- | :--- | :--- |
| **Canvas** | 씬·컷 공간 배치 | 컷 위치 자유 드래그·저장, `Space` 홀드 패닝, 더블클릭 편집 진입 |
| **Board** | 컷 순서·콘티 편집 | 드래그 핸들 정렬, 스토리 비트 카드, 비율 자동 반영 프레임, AI 프롬프트 복사 |
| **Scroll** | 웹툰 세로 스크롤 | `390px` 모바일 뷰, 여백 직접 드래그(`0–240px`), 컷 삽입, 화이트/다크 배경 |

### 📸 화면 미리보기

| Canvas 모드 | Scroll 모드 (`390px` 웹툰 뷰) |
| :---: | :---: |
| <img src="docs/screenshots/canvas.png" alt="Canvas Mode" width="100%" /> | <img src="docs/screenshots/scroll.png" alt="Scroll Mode" width="100%" /> |

---

## 🧩 멀티 포맷 파이프라인

하나의 **AUF v2 문서 모델**을 토대로 텍스트·이미지·스케치를 다양한 포맷으로 입출력할 수 있습니다:

1. **5종 포맷 프리셋 & 멀티 프로젝트 관리** — `웹툰(3:4)`, `영상/영화(16:9)`, `쇼츠/릴스(9:16)`, `카드뉴스/SNS(1:1)`, `애니메이션(4:3)` 프로젝트를 로컬 IndexedDB에 여러 개 생성·전환할 수 있습니다.
2. **원고/대본 → 컷 자동 분할 (로컬 파서)** — API 키 없이 대본 텍스트(`[CU]`, `[2.5s]`, `"대사"`, `나레이션:`, `효과음:`)를 붙여넣으면 즉시 여러 컷과 말풍선으로 분할됩니다.
3. **우측 컷 인스펙터 & 이미지 버전(Take) 비교** — 샷 사이즈, 앵글, 카메라 무브, 재생 시간, 화면 비율, 나레이션/SFX 편집 및 한 컷에 올린 여러 이미지 시안(`T1`, `T2`, ...)을 클릭으로 전환·비교합니다.
4. **애니매틱(Animatic) 재생기** — 컷별 재생 시간(`durationMs`)을 기준으로 자동 재생(`0.5x` / `1x` / `1.5x`, 반복, 키보드 이동)하며 호흡을 검수할 수 있습니다.
5. **멀티 포맷 내보내기 허브**:
   - **시각 결과물**: 개별 컷 PNG ZIP (`1280px`), 웹툰 세로 분할 ZIP (`800px` / `1600px`), PDF 인쇄
   - **제작 문서**: Markdown 샷리스트(`.md`), Excel 호환 UTF-8 CSV(`.csv`), `.auf.json`
   - **AI 파이프라인 배치**: `Midjourney`, `Kling Video`, `Runway Gen-3/4`, `Google Veo`, `ComfyUI JSON`

---

## 🚀 주요 기능

- **Story Arc 바 & 스토리 비트 카드** — 각 컷에 막(`도입 / 전개 / 위기 / 절정`)을 지정해 전체 러닝타임과 극적 호흡을 한눈에 점검하고, 그림 없이 글만으로도 콘티와 애니매틱을 완성합니다.
- **연출 어시스트 (그림 실력 불필요)** — 3분할선 · 쇼츠 안전영역 가이드, 이전 컷 어니언 스킨(잔상 투과), 1클릭 구도 스탬프(`상반신`, `2인 대치`, `전신 · 지평선`, `집중선`)를 제공합니다.
- **러프 스케치 & 인라인 말풍선** — 필압 대응 프리핸드 펜, 동선 화살표, 구도 박스, 스트로크 지우개, 드래그·더블클릭 인라인 말풍선 편집, 도구 잠금(`Lock`).
- **생각의 속도 키보드 UX** — `Ctrl/Cmd + K` 퀵 커맨드 팔레트, `J / K` 컷 이동, `1 / 2 / 3` 모드 전환, `?` 단축키 치트시트.
- **빠른 에셋 & 파일명 매칭 드롭** — `Ctrl/Cmd + V` 클립보드 붙여넣기, 여러 이미지를 한꺼번에 드롭 시 `cut_01.png` 등 파일명 기준 자동 컷 매칭.
- **라이트 / 다크 모드** — 시스템 테마 감지 및 로컬 저장.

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
| **UI & 스타일** | `react`, `tailwindcss`, `lucide-react` | 3모드 스튜디오, 컷 인스펙터 & 다크 테마 |
| **캔버스 & DnD** | `@xyflow/react`, `@dnd-kit/sortable` | 무한 노드 캔버스 & 카드 순서 변경 |
| **스케치** | `perfect-freehand` | 가변 굵기 SVG 스트로크, 화살표, 박스 |
| **상태 & 저장** | `zustand`, `idb-keyval` | 멀티 프로젝트 IndexedDB & 40단계 Undo/Redo |
| **검증 & 내보내기** | `zod`, `jszip` | AUF v2 검증, PNG ZIP 분할 & MD/CSV/AI 내보내기 |

---

## ⌨️ 단축키

| 단축키 | 동작 | 단축키 | 동작 |
| :--- | :--- | :--- | :--- |
| `Ctrl/Cmd + K` | 퀵 커맨드 팔레트 | `Ctrl/Cmd + Z` | 실행 취소 (Undo) |
| `1 / 2 / 3` | Canvas / Board / Scroll | `Ctrl/Cmd + Shift + Z` | 다시 실행 (Redo) |
| `J / K` | 다음 / 이전 컷 이동 | `Ctrl/Cmd + V` | 클립보드 이미지 붙여넣기 |
| `V / H / Space` | 선택 / 이동 / 홀드 패닝 | `Delete` / `Backspace` | 선택된 말풍선 삭제 |
| `C / B / T` | 컷 추가 / 스케치 / 말풍선 | `?` | 단축키 안내 열기 |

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

`dist/`에 정적 번들이 생성되며(`base: './'`), `.github/workflows/deploy.yml`을 통해 **GitHub Pages**에 자동 배포되거나 **Vercel**, **Netlify**, **Cloudflare Pages** 어디서나 바로 호스팅할 수 있습니다.

---

## 📁 프로젝트 구조

```text
frameiea/
├── public/favicon.svg          # 앱 아이콘
├── src/
│   ├── core/                   # AUF v2 Zod 스키마, 프리셋, 원고 파서, 불변 연산, 핸드오프 포맷터
│   ├── adapters/               # 멀티 프로젝트 IndexedDB 저장 & PNG/MD/CSV/AI/JSON 내보내기
│   ├── store/                  # Zustand 스토어 (프로젝트, Undo/Redo, 인스펙터, 캔버스 상태)
│   └── components/             # Canvas/Board/Scroll 모드, 인스펙터, 애니매틱·원고·내보내기 모달
└── .github/workflows/          # CI (typecheck + build) & GitHub Pages 배포 워크플로우
```

---

## 🤝 기여 및 라이선스

- **AUF v2 호환**: [Aether AI](https://aetherai.kr) 및 외부 AI 툴(Midjourney, Kling, Runway, Veo, ComfyUI)과 호환됩니다.
- **기여 안내**: [CONTRIBUTING.md](CONTRIBUTING.md) 및 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)를 참고해 주세요.
- **라이선스**: [MIT](LICENSE)
