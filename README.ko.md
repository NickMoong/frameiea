# Frameiea

> **Open-source, local-first storyboard & webtoon studio in your browser.**  
> 설치·로그인 없이 바로 그리는 오픈소스 스토리보드 & 웹툰 콘티 스튜디오

[English](README.md) · [한국어](README.ko.md)

---

## 주요 기능

- **Zero-Onboarding & 로컬 우선**: 브라우저를 열자마자 바로 컷을 짜고 스케치할 수 있습니다 (IndexedDB 다중 프로젝트 자동 저장).
- **Story First, Drawing Optional**: 지문·대사·나레이션·효과음(SFX)만 먼저 써도 콘티가 완성되며, 필요 시 `perfect-freehand` 러프 스케치, 1클릭 구도 스탬프, 어니언 스킨, 3분할/쇼츠 안전영역 가이드를 사용할 수 있습니다.
- **3가지 모드 (`Canvas | Board | Scroll`)**:
  - **Canvas**: 무한 캔버스 위 자유 배치 및 레퍼런스 구성 (`@xyflow/react`)
  - **Board**: 드래그 순서 변경 카드 보드 (`@dnd-kit`), 샷 사이즈/카메라 앵글/스토리 막/말풍선 편집
  - **Scroll**: `390 / 560 / 720px` 세로 스크롤 미리보기, 드래그 컷 여백 조절, 화이트/다크 배경 전환
- **원고 / 대본 → 컷 자동 분할**: API 키 없이 브라우저 로컬에서 소설·대본 텍스트를 컷으로 즉시 분할합니다.
- **애니매틱 플레이어**: `0.5x / 1x / 1.5x` 배속 및 반복 재생으로 전체 컷 호흡과 러닝타임을 미리 확인합니다.
- **AI 파이프라인 & 멀티 포맷 내보내기**:
  - **Midjourney**, **Kling**, **Runway**, **Google Veo**, **ComfyUI**용 프롬프트 복사 및 배치 내보내기
  - 개별 컷 **PNG ZIP**, **800px / 1600px** 웹툰 세로 슬라이스 ZIP, 클린 **PDF 인쇄**, **Markdown / CSV** 샷리스트, **`.auf.json`** 지원
- **한/영 전환 (`EN / KO`)**: 상단 바에서 즉시 언어를 전환할 수 있습니다 (기본값: English).
- **AUF v2 (`.auf.json`) 호환**: [Aether AI](https://nickmoong.com)에서 원고 자동 분해·캐릭터 일관성 AI 생성이 필요할 때 `.auf.json` 파일을 그대로 열어 이어서 작업할 수 있습니다.

---

## Quick Start

```bash
npm install
npm run dev
```

### 타입 체크 & 빌드

```bash
npm run typecheck
npm run build
```

---

## License

[MIT](LICENSE)
