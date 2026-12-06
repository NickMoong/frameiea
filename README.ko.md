<div align="center">

<img src="public/favicon.svg" alt="Frameiea" width="72" height="72" />

# Frameiea

**설치·로그인 없이 브라우저에서 바로 쓰는 오픈소스 멀티 포맷 스토리보드 & 웹툰 스튜디오**  
*"그림이 아닌, 창작자의 스토리가 중요하다."* — 스토리 비트와 호흡을 먼저 잡고, 5가지 제작 포맷으로 투영·검수·내보내기하세요.

[![Live Demo](https://img.shields.io/badge/Demo-Try_Live-6366f1?style=for-the-badge)](https://nickmoong.github.io/frameiea/)
[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg?style=for-the-badge)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-3b82f6?style=for-the-badge)](CONTRIBUTING.md)

[디자인 철학](PHILOSOPHY.md) · [멀티 포맷 파이프라인](#-멀티-포맷-파이프라인) · [주요 기능](#-주요-기능) · [기술 스택](#-기술-스택) · [단축키](#-단축키) · [빠른 시작](#-빠른-시작) · [English](README.md)

<br />

<img src="docs/screenshots/board.png" alt="Frameiea 3-패널 스튜디오 Board 모드" width="100%" />

</div>

---

## ✨ 개요

> **"그림이 아닌, 창작자의 스토리가 중요하다."** — [Frameiea 디자인 철학 전문 보기](PHILOSOPHY.md)

대부분의 콘티·웹툰 툴은 그림 실력을 전제로 합니다. Frameiea는 **서사·연출 호흡·포맷 투영**을 최우선에 두고, Excalidraw처럼 설치·로그인 없는 즉각적 조작감과 IndexedDB 로컬 저장, 40단계 Undo/Redo, **AUF v2 (`.auf.json`)** 표준 호환성을 제공합니다.

| 모드 | 용도 | 핵심 인터랙션 |
| :--- | :--- | :--- |
| **Canvas** | 씬·비트 공간 배치 | 자유 드래그 배치, 시퀀스 흐름 엣지, 자동 그리드 정렬, `Space` 홀드 패닝, 더블클릭 집중 스테이지 |
| **Board** | 컷 순서·콘티 편집 | `@dnd-kit` 드래그 정렬, 스토리 비트 카드, 포맷 비율 자동 프레임, 분할·병합·복제 |
| **Scroll** | 웹툰·세로 스트립 | `390 / 560 / 720px` 폭 전환, `1280px` 분할 경계선 표시, 여백 직접 드래그, 화이트/다크 종이 |

### 📸 화면 미리보기

| Canvas 모드 (시퀀스 흐름 그래프) | Scroll 모드 (`390px` 웹툰 뷰 & 경계선 진단) |
| :---: | :---: |
| <img src="docs/screenshots/canvas.png" alt="Canvas Mode" width="100%" /> | <img src="docs/screenshots/scroll.png" alt="Scroll Mode" width="100%" /> |

---

## 🧩 멀티 포맷 파이프라인

하나의 스토리를 훼손하지 않으면서 **5가지 제작 포맷**으로 실시간 투영(Projection)하고 진단할 수 있습니다:

- **5종 포맷 투영 & 자동 진단 (Format Audit)**: **웹툰(`3:4`)**, **영상/영화(`16:9`)**, **쇼츠/릴스(`9:16`)**, **SNS 카드뉴스(`1:1`)**, **애니메이션(`4:3`)** 간 즉시 전환하며, 포맷별 실무 경고(웹툰 `1280px` 슬라이스 걸침, 쇼츠 3초 훅/`60초` 이하 러닝타임/HUD 가림, SNS 텍스트 밀도, 영화 샷 다양성)를 실시간 안내합니다.
- **집중 컷 스테이지 (`E` / `Enter`)**: 방해 없는 큰 화면에서 지문·대사·나레이션·SFX·구도 스탬프·스케치·말풍선과 **컷 분할(`Split Beat`)** · **다음 컷 병합(`Merge Next`)** 을 한 번에 처리합니다.
- **원고/대본 → 컷 자동 분할**: API 키 없이 소설·대본 텍스트(`[CU]`, `[2.5s]`, `"대사"`, `나레이션:`, `효과음:`)를 붙여넣어 구조화된 컷과 말풍선으로 즉시 변환합니다.
- **애니매틱 플레이어**: 컷별 재생 시간(`durationMs`) 기반으로 연속 재생(`0.5x / 1x / 1.5x`, 반복, 키보드 탐색)하며 호흡을 검수합니다.
- **실무 & AI 파이프라인 내보내기**:
  - **시각 출력**: 포맷 비율 반영 개별 컷 PNG ZIP (`1280px`), 웹툰 세로 분할 ZIP (`800px` / `1600px`), 클린 PDF 인쇄
  - **제작 문서**: 타임코드 **`.srt` 자막**, **SNS 캐러셀 카피 팩**, Markdown 샷리스트(`.md`), Excel 호환 CSV(`.csv`), `.auf.json`
  - **AI 연속성 핸드오프**: 프로젝트 **Style Bible** + **캐릭터 앵커** + 컷별 레퍼런스를 **Midjourney**, **Kling Video**, **Runway**, **Google Veo**, **ComfyUI JSON** 포맷으로 출력

---

## 🚀 주요 기능

- **Excalidraw식 직관적 도구**: 펜 모드로 강제 전환하지 않는 독립 **구도/스탬프(`F`)** 도구(4종 구도 스탬프 + 중앙 십자·3분할·쇼츠 안전영역 가이드), **스케치(`B`)**, **말풍선/자막(`T`)**(대사/나레이션/자막/메모), **도구 잠금(`Lock`)** 지원.
- **Story Arc & 점진적 완성도**: `도입 / 전개 / 위기 / 절정` Story Arc 바, 접이식 좌측 **스토리 아웃라인**(`[`), 2-탭 우측 **컷 인스펙터**(`]`), 이전 컷 **어니언 스킨**, 컷별 이미지 **Take(`T1`, `T2`)** 비교.
- **제로 마찰 에셋 & 한/영 전환**: `Ctrl/Cmd + V` 클립보드 붙여넣기, 파일명 매칭 다중 이미지 드롭(`cut_01.png`), `Ctrl/Cmd + K` 커맨드 팔레트, 상단 **`EN / KO`** 즉시 전환.
- **AUF v2 호환**: [Aether AI](https://nickmoong.com) 등과 외부 메타데이터까지 손실 없이 왕복 호환되는 `.auf.json` 지원.

---

## 🛠 기술 스택

<div align="center">

![React](https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-443E38?style=for-the-badge&logo=react&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=for-the-badge&logo=playwright&logoColor=white)

</div>

| 영역 | 라이브러리 | 역할 |
| :--- | :--- | :--- |
| **UI & 스튜디오 셸** | `react`, `tailwindcss`, `lucide-react` | 3-패널 스튜디오, 집중 스테이지, 한/영 i18n, 다크 테마 |
| **캔버스 & DnD** | `@xyflow/react`, `@dnd-kit/sortable` | 무한 비트 그래프 & 카드 드래그 정렬 |
| **스케치** | `perfect-freehand` | 가변 굵기 SVG 스트로크, 스탬프, 화살표, 박스 |
| **상태 & 저장** | `zustand`, `idb-keyval` | 멀티 프로젝트 IndexedDB & 40단계 Undo/Redo |
| **코어 & 검증** | `zod`, `jszip`, `vitest`, `@playwright/test` | AUF v2 검증, 포맷 투영, ZIP/SRT/CSV/MD 출력 & E2E 테스트 |

---

## ⌨️ 단축키

| 단축키 | 동작 | 단축키 | 동작 |
| :--- | :--- | :--- | :--- |
| `Ctrl/Cmd + K` | 퀵 커맨드 팔레트 | `Ctrl/Cmd + Z` | 실행 취소 (Undo) |
| `1 / 2 / 3` | Canvas / Board / Scroll | `Ctrl/Cmd + Shift + Z` | 다시 실행 (Redo) |
| `[ / ]` | 스토리 아웃라인 / 인스펙터 토글 | `Ctrl/Cmd + V` | 클립보드 이미지 붙여넣기 |
| `E` / `Enter` | 집중 컷 스테이지 열기 | `J / K` | 다음 / 이전 컷 이동 |
| `V / H / Space` | 선택 / 패닝 / 홀드 패닝 | `C / F / B / T` | 컷 추가 / 구도 / 스케치 / 말풍선 |
| `Delete` / `Backspace` | 선택된 오버레이 삭제 | `?` | 단축키 안내 열기 |

---

## 📦 빠른 시작

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

### 테스트, 타입체크 & 빌드

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e
```

`dist/`에 정적 번들이 생성되며(`.github/workflows/deploy.yml`을 통해 **GitHub Pages**에 자동 배포됩니다).

---

## 라이선스

[MIT License](LICENSE)
