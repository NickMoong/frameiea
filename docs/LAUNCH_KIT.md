# Frameiea Launch Kit (GitHub Stars & Active Usage Playbook)

이 문서는 **GitHub Star**와 **실사용 지표(방문자 · 내보내기 · 재방문)**를 빠르게 끌어올리기 위한 바로 복사·붙여넣기용 런칭 키트입니다.

---

## 0. 배포 전 5분 체크리스트

- [ ] **애널리틱스 활성화**: [docs/ANALYTICS.md](ANALYTICS.md) 참고해 GitHub Repo Variables에 `VITE_UMAMI_WEBSITE_ID` 설정 후 `Deploy to GitHub Pages` 실행
- [ ] **GitHub About 설정**:
  - Website: `https://frameiea.com/`
  - Description: `Story-first, local-first storyboard & webtoon studio in your browser — no login, MIT open source (Webtoon, Film, Shorts, AI video handoff).`
  - Topics: `storyboard`, `webtoon`, `local-first`, `open-source`, `react`, `typescript`, `animatic`, `ai-video`, `shorts`, `canvas`
- [ ] **GitHub Social Preview**: `Settings → General → Social preview`에 `public/og-image.png` 업로드
- [ ] **첫 릴리즈 발행**: `v0.1.0` 태그로 GitHub Release 생성 (README 상단 Release 배지 활성화)

---

## 1. Hacker News (`Show HN`) — GitHub Star 핵심 채널

> **권장 시간**: 화~목 한국시간 22:00 ~ 23:30 (미국 동부 오전 8~9시)

**Title:**
```text
Show HN: Frameiea – Local-first storyboard and webtoon studio in the browser
```

**URL:**
```text
https://github.com/NickMoong/frameiea
```

**First Comment (게시 직후 작성):**
```text
Hi HN! I built Frameiea (https://frameiea.com/) because most storyboard and webtoon tools either assume you can draw well or lock your drafts behind logins and cloud subscriptions.

Frameiea takes a "story first, drawing optional" approach:
- 100% local-first in the browser (IndexedDB + open `.auf.json` schema, zero backend, MIT licensed).
- Paste a rough script -> auto-splits dialogue, narration, and SFX into structured cuts.
- Switch live between 3 synced views: Canvas (spatial flow via React Flow), Board (card reordering), and Scroll (vertical mobile webtoon preview with slice-seam warnings).
- Non-destructive format projections: switch the same story between Webtoon (3:4), Film (16:9), Shorts/Reels (9:16 with 3s hook & HUD safe-zone checks), SNS Carousel (1:1), and Animation (4:3).
- ComfyUI-style Remixable PNGs (full `.auf.json` embedded in PNG metadata — drag any exported PNG back into Frameiea to edit/remix) + zero-backend `#share=` Read-Only Animatic Viewer links.
- Zero-dependency MCP server (`mcp/server.mjs`) & Agent Skill so Claude/Cursor can turn scripts straight into clickable Frameiea storyboard links.
- One-click exports: Remixable PNG sheet, 800/1600px sliced webtoon PNGs, PDF, `.srt` subtitles, CSV/Markdown shotlists, and consistent AI video/image prompt batches (Midjourney, Kling, Runway, Veo, ComfyUI) using a shared Style Bible.

Tech stack: React 18, TypeScript, Vite, Zustand, Zod, React Flow, dnd-kit, JSZip, Vitest + Playwright.

Would love feedback on the local-first UX, the open `.auf.json` schema, or what export/workflow gaps you run into when planning visual stories.
```

---

## 2. GeekNews (`news.hada.io`) — 국내 개발자 Star & 트래픽

**제목:**
```text
Show GN: Frameiea – 로그인 없이 브라우저에서 바로 쓰는 오픈소스 스토리보드 & 웹툰 스튜디오
```

**URL:**
```text
https://github.com/NickMoong/frameiea
```

**본문 요약:**
```text
그림 실력이 없어도 대본과 아이디어만으로 웹툰·쇼츠·영상·AI 콘텐츠의 스토리보드를 만들 수 있는 오픈소스(MIT) 웹 스튜디오입니다.

- 설치·로그인 없음: 모든 원고와 이미지는 브라우저(IndexedDB)에만 로컬 저장되며 `.auf.json` 오픈 스키마로 백업·이동 가능
- ComfyUI식 리믹스 PNG & 무서버 공유 링크: 내보낸 스토리보드 PNG에 원본 데이터가 자동 내장되어 브라우저에 드래그하면 즉시 복원·편집 가능하며, `#share=` 링크로 로그인 없이 애니매틱 감상·리믹스 가능
- AI 에이전트 MCP 서버 & 스킬 내장: Claude/Cursor에서 대본만 짜면 바로 열리는 Frameiea 스토리보드 링크 생성 (`mcp/server.mjs`)
- 3가지 실시간 동기화 뷰: Canvas(씬 흐름 설계), Board(카드 정렬), Scroll(웹툰 세로 미리보기 & 컷 잘림 경고)
- 5가지 포맷 비파괴 전환: 웹툰(3:4), 영상(16:9), 쇼츠/릴스(9:16, 3초 훅·60초·HUD 안전영역 진단), 카드뉴스(1:1), 애니메이션(4:3)
- 원클릭 내보내기: 리믹스 가능 PNG 시트, 웹툰 분할 PNG(800/1600px), PDF, `.srt` 자막, 샷리스트(CSV/MD), AI 영상/이미지 프롬프트 일괄 생성(Midjourney, Kling, Runway, Veo, ComfyUI)
- 5개 언어 UI 지원 (한국어/영어/일본어/중국어/스페인어)

라이브 데모: https://frameiea.com/
```

---

## 3. Reddit — 타겟별 맞춤 포스트

### A. `r/aivideo` (AI 영상 크리에이터 — 실사용 전환 최고)
**Title:**
```text
I built a free, local-first browser storyboard tool that exports consistent prompts for Kling, Runway, Veo & Midjourney (open-source, no login)
```
**Body:**
```text
One of the most annoying parts of making AI short films or reels is keeping style/character continuity across 15+ shots while planning timing and dialogue.

So I built **Frameiea** — a free, open-source browser studio (no login, everything stays local):
1. Paste your script -> auto-splits into cuts with timing & dialogue.
2. Fill in your **Style Bible** once (visual style, genre, negative prompt, continuity notes).
3. Preview pacing in Canvas / Board / Vertical Scroll or Animatic playback.
4. Export ready-to-paste prompt batches for **Kling, Runway, Veo, Midjourney, or ComfyUI**, plus `.srt` subtitles and shotlists.

Try it directly (no sign-up): https://frameiea.com/
GitHub (MIT): https://github.com/NickMoong/frameiea

Curious what AI video workflow friction I should tackle next!
```

### B. `r/opensource` & `r/SideProject` (개발자 — GitHub Star 집중)
**Title:**
```text
Frameiea: Open-source (MIT), 100% local-first storyboard & webtoon studio in your browser
```
**Body:**
```text
Built with React 18, TypeScript, React Flow, Zustand, and Zod. Zero backend, no login, works offline.

- Paste scripts -> auto-split into cuts & speech bubbles
- 3 live-synced views (Canvas / Board / Webtoon Scroll)
- 5 format projections (Webtoon 3:4, Film 16:9, Shorts 9:16, SNS 1:1, Anim 4:3) with automatic format audits
- Exports PNG ZIPs, PDF, `.srt`, CSV/MD shotlists, `.auf.json`, and AI prompt batches

Live app: https://frameiea.com/
Source: https://github.com/NickMoong/frameiea
```

---

## 4. X (Twitter) & Threads — 15초 데모 GIF 첨부용

### 영문 (X)
```text
You don't need to know how to draw to storyboard a webtoon, short film, or AI video.

I open-sourced Frameiea:
• 100% local-first in your browser (no login)
• Paste script → auto-split cuts
• Live Canvas / Board / Webtoon Scroll views
• Export PNGs, PDF, .srt & Kling/Runway/Veo/MJ prompts

Try it free: https://frameiea.com
GitHub (MIT): https://github.com/NickMoong/frameiea
```
*(첨부: `docs/screenshots/demo.gif`)*

### 국문 (Threads / X / 디스콰이엇)
```text
그림을 못 그려도 브라우저에서 바로 웹툰·쇼츠·AI 영상 스토리보드를 만들 수 있는 오픈소스 툴을 공개했습니다.

✅ 설치·로그인 없음 (100% 내 기기 저장)
✅ 대본 붙여넣기 → 컷·말풍선 자동 분할
✅ Canvas / Board / 웹툰 세로 스크롤 실시간 동기화
✅ 웹툰 컷 잘림 경고 · 쇼츠 3초 훅/60초 자동 진단
✅ 분할 PNG, PDF, .srt 자막, Kling/Runway/Veo/Midjourney 프롬프트 원클릭 내보내기

바로 써보기: https://frameiea.com/
GitHub (MIT, ⭐ 환영!): https://github.com/NickMoong/frameiea
```

---

## 5. 7일 런칭 실행 순서 (트래픽 분산 없이 모멘텀 쌓기)

| Day | 채널 | 목표 |
| :--- | :--- | :--- |
| **Day 1** | Umami 연동 + GitHub Release `v0.1.0` + Topics 정리 | 측정 파이프라인 가동 |
| **Day 2** | **GeekNews (Show GN)** + **디스콰이엇** + **Threads** | 초기 Star 20~50 & 한국어 실사용자 피드백 확보 |

---

## 6. Global-First Distribution & Backlink Checklist (해외 타겟 핵심 채널)

해외 구글 검색 순위와 지속 유입(Evergreen Traffic)을 끌어올리는 **고신뢰 백링크 + 해외 실사용자** 채널입니다.

### A. 글로벌 디렉토리 등록 (1회 등록으로 지속 유입 + 구글 SEO 백링크)
| 플랫폼 | URL | 등록 포인트 (복사해서 사용) |
| :--- | :--- | :--- |
| **AlternativeTo** | https://alternativeto.net/ | `Boords`, `StudioBinder`, `Storyboarder`, `Plot`의 **Free · Open Source · Online** 대안으로 등록 (`https://frameiea.com/free-storyboard-maker`) |
| **Product Hunt** | https://www.producthunt.com/ | Tagline: `Free, local-first storyboard & AI video prompt studio (no login)` |
| **OpenAlternative** | https://openalternative.co/submit | MIT 오픈소스 웹 앱으로 제출 (`https://github.com/NickMoong/frameiea`) |
| **There's An AI For That** | https://theresanaiforthat.com/submit/ | 카테고리: AI Video Storyboard / Prompt Generator (`https://frameiea.com/ai-video-storyboard`) |
| **Bing Webmaster Tools** | https://www.bing.com/webmasters | Google Search Console 계정 연동 1클릭으로 자동 Import (IndexNow는 이미 연동 완료) |

### B. 해외 Reddit 고전환 서브레딧 추가 타겟
- `r/aivideo`, `r/KlingAI`, `r/runwayml`, `r/Midjourney`: 1클릭 체험 링크 `https://frameiea.com/?template=ai-shorts&lang=en` 공유
- `r/Filmmakers`, `r/Screenwriting`, `r/VideoEditing`: `https://frameiea.com/free-storyboard-maker` (무료 · 노로그인 · PDF/SRT/CSV 내보내기 + 무서버 `#share=` 링크 강조)
- `r/webtoons`, `r/ComicBookCollabs`: `https://frameiea.com/?template=webtoon-ep1&lang=en` (그림 못 그리는 스토리 작가용 콘티 툴 강조)
| **Day 3** | 피드백 버그 1~2개 즉시 수정 후 커밋 | "살아있는 오픈소스" 신호 강화 |
| **Day 4** | **Hacker News (`Show HN`)** + **X(영문)** | 글로벌 개발자 Star 폭발 |
| **Day 5** | **Reddit (`r/aivideo`, `r/opensource`)** | 창작자 실사용(내보내기 이벤트) + 추가 Star |
| **Day 7** | Umami 대시보드 + GitHub Star 스냅샷 정리 | 오픈소스 프로그램/크레딧 지원 근거 자료 완성 |
