<div align="center">

<img src="public/favicon.svg" alt="Frameiea logo" width="72" height="72" />

# Frameiea

**설치·로그인 없이 브라우저에서 바로 그리는 오픈소스 로컬 퍼스트 스토리보드 & 웹툰 콘티 스튜디오**

[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-6366f1.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178c6.svg)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-5.4-646cff.svg)](https://vitejs.dev/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-10b981.svg)](CONTRIBUTING.md)

[주요 기능](#주요-기능) · [3가지 모드](#3가지-모드) · [단축키](#단축키) · [빠른 시작](#빠른-시작) · [AUF v2 포맷](#auf-v2-오픈-포맷) · [English](README.md)

</div>

---

## 왜 Frameiea인가요?

기존 스토리보드·콘티 툴은 무거운 설치형 구독 프로그램이거나, **컷 번호·샷 사이즈·웹툰 세로 스크롤 여백·AI 프롬프트 핸드오프** 개념이 없는 범용 화이트보드인 경우가 많습니다.

Frameiea는 Excalidraw처럼 브라우저를 열자마자 바로 작업할 수 있는 **스토리텔링 전용 로컬 퍼스트 캔버스**입니다.

- **제로 온보딩 & 로컬 퍼스트**: 로그인 없이 바로 스케치하고 IndexedDB에 자동 저장되며, 40단계 Undo/Redo(`Ctrl+Z` / `Ctrl+Shift+Z`)를 지원합니다.
- **웹툰·영상 콘티에 특화**: `EWS/WS/MS/CU/ECU` 샷 사이즈, `390px` 모바일 세로 스크롤 미리보기, 컷별 여백(`gutter`) 조절, `800px` 웹툰 PNG ZIP 자동 분할을 기본 제공합니다.
- **러프 스케치 + 인라인 말풍선**: 필압 대응 프리핸드 펜, 동선 화살표, 구도 박스, 스트로크 지우개, 드래그·더블클릭 인라인 편집 가능한 말풍선/나레이션 박스를 지원합니다.
- **AI 워크플로우 호환**: Midjourney · Kling 프롬프트 원클릭 복사 및 **AUF v2 (`.auf.json`)** 표준 포맷을 지원합니다.

---

## 3가지 모드

모든 모드는 단일 `StoryboardDocument`(`AUF v2`) 데이터를 실시간으로 공유합니다.

| 모드 | 기반 기술 | 주요 용도 |
| :--- | :--- | :--- |
| **Canvas** | `@xyflow/react` | 무한 캔버스 위 컷 자유 배치·저장, 더블클릭으로 보드 편집 이동, `Space` 홀드 임시 패닝 |
| **Board** | `@dnd-kit/sortable` | 드래그 핸들 순서 변경, 컷 복제, 지문·대사·샷 사이즈 편집, 이미지 드롭, AI 프롬프트 복사 |
| **Scroll** | `390px` 세로 스트립 | 웹툰 세로 스크롤 리듬 확인, 컷 사이 여백(`0–240px`) 조절 및 `+ 컷 삽입`, 화이트/다크 배경 전환 |

---

## 주요 기능

- **러프 스케치 도구**: `perfect-freehand` 기반 펜 · 동선 화살표 · 구도 박스 · 스트로크 지우개 (4색 / 3굵기)
- **인라인 말풍선 편집**: 클릭 배치, 드래그 이동, 더블클릭 인라인 편집, 말풍선 ↔ 나레이션 박스 전환, 도구 잠금(`Lock`)
- **빠른 에셋 워크플로우**: `Ctrl/Cmd + V` 클립보드 이미지 붙여넣기, `.auf.json` 및 이미지 파일 드래그 앤 드롭
- **다양한 내보내기**: `.auf.json` 저장, `800px` 웹툰 PNG ZIP 분할 저장, 인쇄/PDF 출력
- **라이트 / 다크 테마**: 상단 테마 토글 및 로컬 설정 유지

---

## 단축키

| 단축키 | 동작 |
| :--- | :--- |
| `V` | 선택 도구 |
| `H` / `Space (Hold)` | 이동(패닝) / 임시 패닝 |
| `C` | 새 컷 추가 |
| `B` | 스케치 도구 (펜 / 화살표 / 박스 / 지우개) |
| `T` | 말풍선 배치 |
| `Ctrl/Cmd + Z` | 실행 취소 (Undo) |
| `Ctrl/Cmd + Shift + Z` / `Ctrl/Cmd + Y` | 다시 실행 (Redo) |
| `Ctrl/Cmd + V` | 클립보드 이미지를 선택된 컷에 붙여넣기 |
| `Delete` / `Backspace` | 선택된 말풍선 삭제 |

---

## 빠른 시작

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

### 프로덕션 빌드

```bash
npm run typecheck
npm run build
```

`vite.config.ts`에 `base: './'`가 설정되어 있어 **GitHub Pages**, **Vercel**, **Netlify**, **Cloudflare Pages** 어디든 `dist/`를 그대로 배포할 수 있습니다.

---

## AUF v2 오픈 포맷

Frameiea는 [Zod](src/core/schema.ts)로 검증되는 **AUF Storyboard v2 (`.auf.json`)** 표준을 사용합니다.  
가벼운 콘티 작업은 Frameiea에서 바로 시작하고, 원고 자동 분해나 캐릭터 일관성 AI 생성이 필요할 때는 동일한 `.auf.json` 파일을 [Aether AI](https://aetherai.kr)에서 그대로 열어 이어서 작업할 수 있습니다.

---

## 기여 및 라이선스

기여는 언제나 환영합니다! [CONTRIBUTING.md](CONTRIBUTING.md)와 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)를 확인해 주세요.  
본 프로젝트는 [MIT License](LICENSE)를 따릅니다.
