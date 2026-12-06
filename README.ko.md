<div align="center">

<img src="public/favicon.svg" alt="Frameiea" width="76" height="76" />

# Frameiea

### 그림을 못 그려도 괜찮습니다. 브라우저에서 바로 만드는 스토리보드 & 웹툰 스튜디오.
**설치 없음 · 로그인 없음 · 100% 무료 & 내 기기 로컬 저장**

<br />

[![Frameiea 바로 실행하기](https://img.shields.io/badge/LAUNCH_APP-%EB%AC%B4%EB%A3%8C_%C2%B7_%EB%A1%9C%EA%B7%B8%EC%9D%B8_%EC%97%86%EC%9D%8C-6366f1?style=for-the-badge)](https://nickmoong.github.io/frameiea/)

[![Release](https://img.shields.io/github/v/release/NickMoong/frameiea?style=flat-square&color=8b5cf6)](https://github.com/NickMoong/frameiea/releases)
[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-3b82f6?style=flat-square)](CONTRIBUTING.md)

[3단계 사용법](#-3단계-사용법) · [추천 사용자](#-이런-분께-추천합니다) · [3가지 작업 뷰](#-내-스토리를-보는-3가지-화면) · [5가지 제작 포맷](#-하나의-스토리--5가지-제작-포맷) · [개발자 안내](#-개발자-안내) · [오픈소스 및 문서](#-오픈소스-및-문서) · **[English](README.md)**

<br />

<a href="https://nickmoong.github.io/frameiea/">
  <img src="docs/screenshots/board.png" alt="Frameiea 스튜디오 Board 모드" width="100%" />
</a>

<sub><i>위 이미지를 클릭하면 설치 없이 브라우저에서 바로 실행됩니다. 모든 작업물은 내 기기에만 안전하게 저장됩니다.</i></sub>

</div>

---

## 💡 왜 Frameiea인가요?

> **"그림이 아닌, 창작자의 스토리가 중요하다."** — [디자인 철학 전문 보기](PHILOSOPHY.md)

대부분의 콘티·웹툰 툴은 첫 컷부터 그림 실력을 요구합니다.  
**Frameiea는 순서를 바꿨습니다.** 먼저 스토리와 대사를 적고, 구도 스탬프나 레퍼런스 이미지만 올려 호흡을 맞춘 뒤, 웹툰·영상·쇼츠·AI 제작용 파일로 한 번에 내보내세요.

- **설치·가입 제로:** 링크를 여는 순간 바로 작업을 시작할 수 있습니다.
- **100% 로컬 저장:** 원고와 이미지는 외부 서버로 전송되지 않고 내 브라우저에만 저장됩니다.
- **한국어 / 영어 즉시 전환:** 상단 버튼으로 언제든 `KO / EN` UI를 바꿀 수 있습니다.

---

## ⚡ 3단계 사용법

| 단계 | 내가 하는 일 | Frameiea가 해주는 일 |
| :---: | :--- | :--- |
| **1. 쓰기** | 소설·대본을 붙여넣거나 컷을 추가 | `"대사"`, `나레이션:`, `효과음:`, `[CU]`, `[2.5s]`를 자동으로 인식해 컷과 말풍선으로 분할 |
| **2. 연출** | 이미지 붙여넣기(`Ctrl+V`), 구도 스탬프, 가벼운 스케치 | **Canvas / Board / Scroll** 3개 화면 실시간 동기화 + **애니매틱 플레이어**로 영상처럼 호흡 검수 |
| **3. 내보내기** | 원하는 제작 포맷 선택 후 클릭 | **웹툰 분할 PNG**, **PDF**, **`.srt` 자막**, **샷리스트(CSV/MD)**, **AI 프롬프트 팩**(Midjourney, Kling, Runway, Veo, ComfyUI) 출력 |

---

## 🎯 이런 분께 추천합니다

- **웹툰·만화 스토리 작가:** 세로 스크롤 호흡을 미리 보고, `1280px` 분할 경계선에 대사/컷이 걸리지 않는지 자동 점검한 뒤 분할 PNG로 내보내기
- **유튜브 쇼츠 / 릴스 크리에이터:** 3초 훅, `60초` 이하 러닝타임, 모바일 UI(HUD) 가림 영역을 실시간으로 체크
- **독립 영화·애니메이션 제작자:** 샷리스트 정리, 컷별 재생 시간으로 애니매틱 미리보기, `.srt` 자막 및 인쇄용 PDF 출력
- **AI 영상·이미지 창작자:** 프로젝트 **Style Bible** + **캐릭터 앵커** + 컷별 이미지 Take(`T1`, `T2`) 비교로 일관된 톤 유지

---

## 🖼 내 스토리를 보는 3가지 화면

같은 스토리를 작업 단계에 맞춰 자유롭게 오가며 편집할 수 있습니다:

| Canvas 모드 *(씬 흐름 한눈에 보기)* | Scroll 모드 *(웹툰 세로 스크롤 미리보기)* |
| :---: | :---: |
| <img src="docs/screenshots/canvas.png" alt="Canvas Mode" width="100%" /> | <img src="docs/screenshots/scroll.png" alt="Scroll Mode" width="100%" /> |
| 컷을 자유롭게 배치하고 화살표로 흐름을 연결하며 전체 구조를 설계합니다. | `390 / 560 / 720px` 모바일 폭 전환 및 `1280px` 컷 분할 경계선 경고를 바로 확인합니다. |

- **Board 모드** *(상단 대표 이미지)*: 카드 형태로 컷 순서를 드래그 정렬하고 대사·지문을 빠르게 정리합니다.
- **집중 컷 스테이지 (`E` 또는 `Enter`)**: 컷을 더블클릭하면 구도 스탬프, 가이드라인, 이전 컷 어니언 스킨, 말풍선, 자유 스케치까지 한 화면에서 집중 편집할 수 있습니다.

---

## 🧩 하나의 스토리 → 5가지 제작 포맷

원본 스토리를 망가뜨리지 않고 클릭 한 번으로 제작 포맷을 전환하세요. 포맷별 실무 경고(**Format Audit**)도 실시간으로 안내합니다:

| 포맷 | 비율 | 실시간 자동 검수 |
| :--- | :---: | :--- |
| **웹툰** | `3:4` | `1280px` 세로 분할 경계선 걸침 경고 |
| **영상 / 영화** | `16:9` | 샷 다양성 및 연출 리듬 체크 |
| **쇼츠 / 릴스** | `9:16` | 초반 3초 훅, `60초` 이하 러닝타임, 모바일 HUD 안전영역 가이드 |
| **SNS 카드뉴스** | `1:1` | 슬라이드 텍스트 밀도 및 `1/N` 구성 점검 |
| **애니메이션** | `4:3` | 클래식 스토리보드 비율 및 애니매틱 타이밍 |

---

## 📦 내보내기 지원 포맷

- **이미지 & 인쇄:** 포맷 비율 반영 PNG ZIP (`1280px`), 웹툰 세로 분할 PNG ZIP (`800px` / `1600px`), 클린 PDF 인쇄
- **제작 문서:** 타임코드 **`.srt` 자막**, **SNS 캐러셀 카피 팩**, Markdown 샷리스트(`.md`), Excel 호환 CSV(`.csv`)
- **AI 연속성 팩:** Style Bible + 캐릭터 앵커가 포함된 **Midjourney**, **Kling**, **Runway**, **Google Veo**, **ComfyUI JSON** 출력
- **오픈 표준 파일:** 외부 메타데이터까지 손실 없이 호환되는 **AUF v2 (`.auf.json`)** ([Aether AI](https://nickmoong.com) 호환)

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

로컬에서 직접 실행하거나 셀프 호스팅·기여를 원하신다면:

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

<details>
<summary><b>기술 스택, 스크립트 & 구조 보기</b></summary>

<br />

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
| **UI & 스튜디오 셸** | `react`, `tailwindcss`, `lucide-react` | 3-패널 스튜디오, 집중 스테이지, 한/영 i18n |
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

`dist/` 정적 번들은 `.github/workflows/deploy.yml`을 통해 **GitHub Pages**에 자동 배포됩니다.

</details>

---

## 📚 오픈소스 및 문서

버그 제보, 기능 제안, PR 모두 환영합니다! Frameiea는 [MIT License](LICENSE)로 배포됩니다.

| 문서 | 설명 |
| :--- | :--- |
| [PHILOSOPHY.md](PHILOSOPHY.md) | **"Story First, Drawing Optional."** 디자인 철학 및 기능 기준 |
| [docs/AUF_V2_SPEC.md](docs/AUF_V2_SPEC.md) | 오픈 표준 **AUF v2 (`.auf.json`)** 스키마 명세 및 호환성 규칙 |
| [docs/CUSTOM_DOMAIN.md](docs/CUSTOM_DOMAIN.md) | GitHub Pages 커스텀 도메인 및 HTTPS 연결 가이드 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 로컬 개발 환경, 아키텍처 개요, AUF v2 및 한/영 i18n 기여 규칙 |
| [CHANGELOG.md](CHANGELOG.md) | 버전별 변경 이력 |
| [SECURITY.md](SECURITY.md) | 100% 로컬 저장 프라이버시 구조 및 보안 취약점 비공개 제보 안내 |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | 커뮤니티 행동 강령 |
