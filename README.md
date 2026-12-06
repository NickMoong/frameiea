# Frameiea

> **Open-source, local-first storyboard & webtoon canvas in your browser.**  
> 설치·로그인 없이 브라우저에서 바로 그리는 오픈소스 스토리보드 & 웹툰 콘티 스튜디오 (`AUF v2` 호환)

---

## Features

- **Zero-Onboarding & Local-First**: 브라우저를 열자마자 IndexedDB에 자동 저장되며, 40단계 Undo/Redo(`Ctrl+Z` / `Ctrl+Shift+Z`)를 지원합니다.
- **3 Modes (`Canvas | Board | Scroll`)**:
  - **Canvas**: 무한 캔버스 위 컷 자유 배치·저장 (`@xyflow/react`), 컷 더블클릭 시 보드 편집 이동, `Space` 홀드 임시 패닝
  - **Board**: `@dnd-kit/sortable` 기반 컷 카드 순서 변경, 컷 복제, 샷 사이즈·지문·대사 편집, Midjourney/Kling 프롬프트 복사
  - **Scroll**: 웹툰 세로 스크롤 미리보기 (`390px` 모바일 가이드, 화이트/다크 배경 전환), 컷 사이 여백(`gutter`) 조절 및 `+ 컷 삽입`, `800px` PNG ZIP 자동 분할 내보내기 & PDF 인쇄
- **Rough Sketch & Inline Bubbles**:
  - `perfect-freehand` 기반 펜 · 동선 화살표 · 구도 박스 · 스트로크 지우개, 4색/3굵기 지원
  - 말풍선/나레이션 박스 드래그 이동, 더블클릭 인라인 텍스트 편집, 타입 전환, 도구 잠금(`Lock`)
- **Fast Asset Workflow**:
  - `Ctrl+V` 클립보드 이미지 붙여넣기로 선택된 컷에 즉시 삽입
  - 창 전체 드래그 앤 드롭으로 `.auf.json` 불러오기 및 컷 이미지 첨부
- **AUF v2 (`.auf.json`) Compatible**: [Aether AI](https://aetherai.kr) 등 AUF v2 호환 툴과 문서를 그대로 주고받을 수 있습니다.

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `V` | 선택 도구 |
| `H` / `Space (Hold)` | 이동(패닝) / 임시 패닝 |
| `C` | 새 컷 추가 |
| `B` | 스케치 모드 |
| `T` | 말풍선 배치 |
| `Ctrl/Cmd + Z` | 실행 취소 (Undo) |
| `Ctrl/Cmd + Shift + Z` / `Ctrl/Cmd + Y` | 다시 실행 (Redo) |
| `Ctrl/Cmd + V` | 클립보드 이미지를 선택된 컷에 붙여넣기 |
| `Delete` / `Backspace` | 선택된 말풍선 삭제 |

## Tech Stack

- **UI**: React 18, TypeScript, Tailwind CSS, Lucide Icons
- **Canvas & DnD**: `@xyflow/react`, `@dnd-kit/core`, `@dnd-kit/sortable`
- **Sketch & Export**: `perfect-freehand`, `jszip`, `zod`
- **State & Persistence**: `zustand`, `idb-keyval` (IndexedDB)

## Quick Start

```bash
npm install
npm run dev
```

### Build for Production

```bash
npm run typecheck
npm run build
```

빌드된 정적 파일은 `dist/` 디렉토리에 생성되며, `base: './'` 설정이 적용되어 Vercel, Netlify, Cloudflare Pages, GitHub Pages 어디서든 바로 호스팅할 수 있습니다.

## Contributing

기여를 환영합니다! 자세한 내용은 [CONTRIBUTING.md](CONTRIBUTING.md)를 참고해주세요.

## License

[MIT](LICENSE)
