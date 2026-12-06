# Frameiea Social Command Center (`social/`)

**Frameiea** 브랜드(`@frameiea`)의 **SNS·홍보 채널 계정 생성, 상태 관리, 규격 브랜드 에셋 생성, 다채널 콘텐츠 작성 및 자동/보조 발행**을 한곳에서 처리하는 로컬 퍼스트(Local-First) 운영 시스템입니다.

---

## 핵심 구성

| 영역 | 파일 | 역할 |
| :--- | :--- | :--- |
| **채널 레지스트리** | `social/registry/channels.json` | 17개 글로벌·국내 SNS/커뮤니티/런칭 채널 정의 (티어, 글자수 제한, 가입 URL, 체크리스트) |
| **브랜드 프로필 키트** | `social/brand/profile-kit.json` | EN/KO/JA 소개글(Bio), 태그라인, 해시태그 팩, 컬러 팔레트, 에셋 매니페스트 |
| **에셋 자동 생성기** | `social/scripts/generate-brand-assets.mjs` | Playwright 기반 9종 규격 PNG 자동 렌더링 (`social/brand/assets/`) |
| **핸들 가용성 점검기** | `social/lib/handleChecker.mjs` | 공개 API/엔드포인트 기반 `frameiea` 핸들 선점 가능 여부 점검 |
| **다채널 발행 엔진** | `social/lib/publishers/index.mjs` | **10개 공식 API 발행** (X, Bluesky, Threads, Instagram, LinkedIn, Discord, Dev.to, Hashnode, Mastodon, Reddit) + **7개 수동 보조 패킷 내보내기** |
| **캠페인 콘텐츠 큐** | `social/content/posts.json` | 런칭·웹툰·쇼츠·AI 영상·MCP 등 10개 다국어 캠페인 콘텐츠 (`#share=` 라이브 스토리보드 링크 자동 생성 지원) |
| **로컬 웹 대시보드** | `social/studio/` | `http://127.0.0.1:4174` 에서 계정·에셋·콘텐츠·API 키를 시각적으로 관리 |
| **사이트 SEO 동기화** | `social/scripts/sync-site.mjs` | 활성화된 SNS 계정을 `index.html`(`Organization.sameAs`)과 `public/links/index.html`(`frameiea.com/links`)에 자동 반영 |

---

## 빠른 시작

```bash
# 1. 로컬 웹 대시보드 실행 (http://127.0.0.1:4174)
npm run social:studio

# 2. 핸들 가용성 일괄 점검
npm run social:check-handles

# 3. 플랫폼별 프로필/배너 PNG 9종 생성
npm run social:assets

# 4. 전체 채널 및 콘텐츠 큐 현황 확인
npm run social:status

# 5. 특정 포스트 Dry-Run 미리보기 (실제 발행 안 됨)
npm run social:publish -- --post launch-global-x-bsky --channels x,bluesky

# 6. 실제 발행 (API 연동 채널 자동 발행 + 미연동/수동 채널은 복사 패킷 생성)
npm run social:publish -- --post launch-global-x-bsky --channels bluesky,discord --live

# 7. 예약 발행(status="scheduled") 도래 포스트 일괄 실행
npm run social:schedule-run

# 8. 활성 채널을 frameiea.com/links 및 index.html SEO sameAs에 동기화
npm run social:sync-site
```

---

## 보안 및 시크릿 격리 원칙

- 이 리포지토리는 **공개 MIT 오픈소스 프로젝트**입니다.
- 모든 API 키·토큰·App Password는 반드시 프로젝트 루트의 **`.env.social.local`**에만 저장하며, `.gitignore`에 의해 Git 추적에서 완전 제외됩니다. (템플릿: `.env.social.example`)
- 개인 계정 메모·가입 이메일·발행 이력·수동 발행 패킷은 **`social/.local/`**에만 저장되며 마찬가지로 `.gitignore`로 차단됩니다.
