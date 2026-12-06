# Contributing to Frameiea

Frameiea에 기여해 주셔서 감사합니다! 버그 리포트, 기능 제안, 문서 개선, 코드 PR 모두 환영합니다.

## Development Setup

Node.js 18 이상이 필요합니다.

```bash
git clone https://github.com/<your-org>/frameiea.git
cd frameiea
npm install
npm run dev
```

## Before Submitting a PR

1. **타입체크 및 빌드 확인**
   ```bash
   npm run typecheck
   npm run build
   ```
2. **AUF v2 스키마 호환성 유지**
   - `src/types/storyboard.ts`와 `src/core/schema.ts`의 `.auf.json` 포맷 하위 호환성을 깨뜨리지 않도록 주의해주세요.
   - 캔버스 UI 전용 상태(예: 노드 위치, 툴바 설정)는 `useFrameieaStore` 또는 `localStorage`에 분리하는 것을 권장합니다.
3. **작고 명확한 PR**
   - 한 번에 하나의 기능이나 버그 수정에 집중해 주세요.
   - UI 변경이 포함된 경우 스크린샷이나 간단한 동작 설명을 함께 적어주시면 리뷰에 큰 도움이 됩니다.

## Code of Conduct

모든 참여자는 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)를 준수해 주세요.
