# Frameiea Architecture & Evolution Roadmap

> **Open-Core, Local-First, Backend-Agnostic Director's Desk**
>
> 이 문서는 [`PHILOSOPHY.md`](../PHILOSOPHY.md) (*"Story First, Drawing Optional · Rhythm Before Render (`$0`) · Local-First Zero Lock-In"*)와 [`AUF_V3_SPEC.md`](AUF_V3_SPEC.md)를 기반으로, **Frameiea**가 명확한 니치(**AI 영상 디렉터 & 1인 웹툰·쇼츠 스토리텔러의 `$0` 프리프로덕션 데스크**)를 지키면서 점진적으로 진화하기 위한 아키텍처 결정(ADR)과 제품 규율을 정의합니다.

---

## 0. 니치 집중 & 제품 규율 (North Star Filter)

기능을 많이 추가하는 것보다 **핵심 가치와 철학을 선명하게 유지하는 것**이 Frameiea의 최우선 원칙입니다.

1. **핵심 니치 (Who We Serve First):** 그림을 못 그려도 이야기를 먼저 짜고 싶은 1인 창작자 — 특히 **AI 영상 크레딧을 태우기 전에 `$0` 애니매틱으로 리듬을 확정하고 싶은 AI 영상 디렉터**와 **대본·호흡 중심으로 콘티를 짜는 1인 웹툰·쇼츠 창작자**.
2. **60초 핵심 루프 (3-Beat Loop):** `1. 대본 붙여넣기/컷 작성 → 2. $0 애니매틱 재생 & 실시간 컷 길이 튜닝(TTS/BGM) → 3. 테이크(스케치/AI) 수집 & 오픈 파일(.otio·웹툰 PNG·.aufz) 소유`.
3. **점진적 공개 (Progressive Disclosure):** 첫 화면과 기본 인스펙터·내보내기 모달은 **이야기·리듬·추천 포맷**에만 집중합니다. BYOK AI 키, ComfyUI, 로컬 폴더 동기화, 11종 프로 어댑터, E2EE, 선택적 클라우드는 모두 필요할 때만 여는 접이식 드로어/탭 뒤에 배치합니다.
4. **의도적 배제 (Anti-Goals):** 강제 로그인 벽, 포토샵급 브러시 비대화, 단일 AI 벤더 종속, 클라우드 인질 구조는 어떤 단계에서도 도입하지 않습니다.

---

## 1. 확정된 핵심 아키텍처 결정 (ADR Summary)

| # | 설계 축 | 확정 결정 | 핵심 근거 |
| :-: | :--- | :--- | :--- |
| **1** | **제품·운영 모델** | **Open-Core (Excalidraw / Obsidian 모델)** | 로컬·무로그인 MIT 오픈소스 코어는 영구 무료 유지. 클라우드 동기화·영구 공유·팀 리뷰는 선택적(Opt-in) 확장 레이어로 분리 |
| **2** | **백엔드 벤더 선택** | **유보 (Backend-Agnostic 우선)** | 오픈소스 친화 구조와 포트/어댑터 경계를 먼저 확립. 실제 트래픽·수요 확인 후 Firebase 또는 Supabase + R2 등 최적 스택을 교체·연결 |
| **3** | **로컬 저장·동기화 기반** | **`StorageAdapter` + `AssetStore` + File System Access API + 오프라인 PWA** | 자체 서버 비용 `$0` 상태에서 iCloud / Dropbox / Git 폴더 자동저장과 완전 오프라인 PWA로 즉시 멀티 디바이스·백업 편의성 제공 |
| **4** | **로컬 디스크 패키징** | **듀얼 모드 (Unpacked 폴더 + 단일 `.aufz`)** | 로컬 폴더 바인딩 시 `board.auf.json` + `assets/` 분리 저장(Git Diff·AI 에이전트 친화, 이미지 중복 동기화 방지). 파일 교환·백업은 [`archive.ts`](../src/core/archive.ts)의 단일 `.aufz` ZIP 사용 |
| **5** | **미디어 에셋 최적화** | **스마트 최적화 기본 + 원본 무손실 토글** | 일반 PNG/JPG는 기본 `max 2048px WebP (q=0.88)` 자동 경량화(알파 유지, GIF/SVG 제외)로 IndexedDB·`.aufz`·향후 클라우드 비용 70% 이상 절감. 설정에서 무손실 원본 저장 옵션 제공 |
| **6** | **공유 전략** | **2단계 공유 (`ShareAdapter` 추상화)** | 1단계(무서버): Remixable PNG + `.aufz` + 텍스트/외부URL `#share=` UX 개선. 2단계(클라우드 1호): 로그인 없이도 이미지를 포함하는 **E2EE 단축 링크 (`frameiea.com/s/<id>#key=...`)** |
| **7** | **향후 클라우드 프라이버시** | **하이브리드 프라이버시 모델** | 개인 클라우드 동기화·비공개 공유 링크는 **E2EE(영지식 암호화)** 기본으로 미공개 원고 IP 보호. 게스트 핀 댓글·팀 권한이 필요한 보드만 명시적으로 **협업/리뷰 모드(TLS + ACL)** 전환 |
| **8** | **충돌 해결·동시성** | **`revision`/해시 기반 Safe LWW + 충돌 사본 자동 생성** | 로컬 동기화(Dropbox/iCloud)와 초기 클라우드에서 절대 덮어쓰지 않는 100% 데이터 무손실 보장. 실시간 CRDT(Yjs)는 동시 편집 수요 검증 후 별도 레이어로 추가 |
| **9** | **P1 창작 기능 1순위** | **애니매틱 영상/오디오 + NLE 편집 파이프라인** | AUF v3의 `audioTracks` + 가이드 보이스(TTS) + 클라이언트 WebM/MP4 영상 Export + 기존 [`otio.ts`](../src/core/adapters/otio.ts) UI 연결로 프리프로덕션 완성도 극대화 |
| **10** | **P2~P3 창작·AI 전략** | **시리즈 라이브러리(P2) + MCP-Native AI 영상 허브 & A/B 테이크 리뷰(P3)** | P2(시리즈·에피소드·라이브러리·멀티포맷 오버라이드·오픈 어댑터) 완료. P3는 모든 벤더의 BYOK API 키를 브라우저에 직접 구현하는 대신 **Claude + Runway/Veo/Kling MCP 폐루프 허브 & 나란히 A/B 비디오 테이크 리뷰**에 집중 후, P4에서 선택적 클라우드로 확장 |

---

## 2. 핵심 불변 원칙 (Non-Negotiable Guardrails)

1. **진입 장벽 제로 (No Login Wall):** 앱을 열자마자 로그인이나 회원가입을 요구하지 않습니다. 로컬 모드는 영구적으로 100% 기능을 제공합니다.
2. **순수 코어 분리 유지:** `src/core/`는 DOM·브라우저·네트워크·클라우드 SDK 의존성 `0`을 유지하며 Node(`vitest`)에서 단독 검증 가능해야 합니다.
3. **문서 JSON과 바이너리 미디어의 완전 분리:** Base64 이미지를 문서 JSON 안에 영구 저장하거나 클라우드 DB 문서에 직접 넣지 않습니다. 모든 미디어는 Content-Addressed URI(`auf-asset://assets/<sha256>`)로 참조합니다.
4. **무손실 데이터 이동성:** 로컬 IndexedDB, 로컬 폴더, `.aufz`, `.auf.json`, 향후 클라우드 어디에 저장하든 동일한 **AUF v3 (`auf/3.0`)** 스키마([`src/types/storyboard.ts`](../src/types/storyboard.ts))로 100% 왕복 호환됩니다.

---

## 3. 목표 계층 아키텍처 & 어댑터 인터페이스 계약

현재 `useFrameieaStore.ts`는 [`browserStorage.ts`](../src/adapters/browserStorage.ts)의 IndexedDB 구현에 직접 결합되어 있고, 캔버스 좌표는 `localStorage`에 분리 저장되며, Base64 이미지가 문서 JSON 내부에 인라인으로 들어가 있습니다.

아래와 같이 **포트(Interface)와 어댑터(Implementation)** 계층을 정립하면, 오픈소스 로컬 모드를 최우선으로 완성하면서도 추후 어떤 백엔드(Firebase, Supabase, S3/R2, 자체 호스팅)든 코어 수정 없이 연결할 수 있습니다.

```mermaid
flowchart TD
    UI["Studio UI (Canvas · Board · Scroll · Animatic · Stage)"] --> Store["Zustand Store (useFrameieaStore)"]
    Store --> Core["src/core/ (100% Pure Domain)<br/>AUF v3 Schema · Ops · Formats · Archive(.aufz) · OTIO · Share"]
    Store --> StoragePort["WorkspaceStorageAdapter (Port)"]
    Store --> AssetPort["AssetStore (Port)"]
    Store --> SharePort["ShareAdapter (Port)"]

    StoragePort --> IDB["IndexedDBWorkspaceAdapter<br/>(기본 무설치 로컬 저장)"]
    StoragePort --> FS["FileSystemWorkspaceAdapter<br/>(Unpacked 폴더: board.auf.json + assets/)"]
    StoragePort -.->|"P4 Opt-in"| CloudSync["CloudSyncWorkspaceAdapter<br/>(Safe LWW + Conflict Copy · E2EE/Hybrid)"]

    AssetPort --> LocalBlob["IndexedDB / OPFS Blob Store<br/>(SHA-256 + WebP 2048px 최적화)"]
    AssetPort --> FolderBlob["Local Folder assets/ Store"]
    AssetPort -.->|"P4 Opt-in"| RemoteBlob["Content-Addressed Object Store<br/>(R2 / Cloud Storage)"]

    SharePort --> HashShare["ZeroServerShareAdapter<br/>(#share=v1 · Remixable PNG · .aufz)"]
    SharePort -.->|"P4 Cloud #1"| E2EEShare["E2EEShortLinkShareAdapter<br/>(frameiea.com/s/id#key=...)"]
```

### 3-1. `AssetStore` 인터페이스 (`src/adapters/ports/assetStore.ts`)

```ts
export interface AssetPutOptions {
  /** 기본값 true: PNG/JPG 등을 max 2048px WebP(0.88)로 경량화 (GIF/SVG/오디오 제외) */
  optimizeRaster?: boolean
  maxDimensionPx?: number
  webpQuality?: number
  label?: string
  origin?: AufAssetOrigin
}

export interface StoredAssetHandle {
  asset: AufAsset // id, kind, mime, uri: 'auf-asset://assets/...', sha256, bytes, width, height, durationMs
  objectUrl: string // 브라우저 렌더링용 캐시된 blob: URL
}

export interface AssetStore {
  /** Blob/File 저장 (SHA-256 중복 제거 + 선택적 WebP 최적화) */
  putBlob(input: Blob | File, options?: AssetPutOptions): Promise<StoredAssetHandle>
  /** `auf-asset://...` URI를 렌더링 가능한 Blob 또는 Object URL로 해석 */
  getBlob(uriOrSha256: string): Promise<Blob | null>
  resolveObjectUrl(uri: string): Promise<string | null>
  has(sha256: string): Promise<boolean>
  /** 프로젝트 어디에서도 참조되지 않는 고아(orphan) Blob 정리 */
  gcUnreferenced(referencedUris: Set<string>): Promise<number>
}
```

### 3-2. `WorkspaceStorageAdapter` 인터페이스 (`src/adapters/ports/storageAdapter.ts`)

```ts
export type StorageBackendKind = 'indexeddb' | 'filesystem' | 'cloud'

export interface DocumentRevision {
  /** 단조 증가 버전 또는 콘텐츠 해시 (Safe LWW 충돌 감지용) */
  rev: string
  updatedAt: number
  deviceId?: string
}

export type SaveDocumentResult =
  | { status: 'saved'; revision: DocumentRevision; projects: ProjectSummary[] }
  | {
      /** 원격/외부 동기화(Dropbox/iCloud/Cloud)에서 먼저 수정된 경우 덮어쓰지 않고 사본 생성 */
      status: 'conflict_copied'
      conflictDocId: string
      conflictTitle: string
      latestRemoteDoc: StoryboardDocument
      projects: ProjectSummary[]
    }

export interface WorkspaceStorageAdapter {
  readonly kind: StorageBackendKind
  listProjects(): Promise<ProjectSummary[]>
  loadProject(id: string): Promise<{ doc: StoryboardDocument; revision: DocumentRevision } | null>
  saveProject(
    doc: StoryboardDocument,
    expectedBaseRev?: string,
  ): Promise<SaveDocumentResult>
  deleteProject(id: string): Promise<ProjectSummary[]>
}
```

### 3-3. `ShareAdapter` & 향후 `AuthAdapter` 계약 (`src/adapters/ports/`)

```ts
export type SharePrivacyMode = 'url_hash' | 'e2ee_link' | 'collab_review'

export interface SharePublishResult {
  mode: SharePrivacyMode
  url: string
  expiresAt?: number
  strippedAssetsCount: number
}

export interface ShareAdapter {
  publish(doc: StoryboardDocument, assets: AssetStore, mode: SharePrivacyMode): Promise<SharePublishResult>
  resolve(locationOrToken: string): Promise<{ doc: StoryboardDocument; readOnly: boolean } | null>
}

/** P4(선택적 클라우드)에서 활성화되는 Progressive Auth 계약 — 앱 진입 시 강제하지 않음 */
export interface AuthAdapter {
  getSession(): Promise<{ uid: string; email?: string; displayName?: string } | null>
  signIn(provider: 'google' | 'github' | 'magic_link' | 'passkey'): Promise<void>
  signOut(): Promise<void>
  /** 게스트 로컬 프로젝트를 클라우드로 비파괴 병합(로컬 사본 유지) */
  migrateLocalProjects(projectIds: string[]): Promise<{ migrated: number; skipped: number }>
}
```

---

## 4. 듀얼 디스크 패키징 & AUF v3 런타임 규칙

### 4-1. Unpacked 로컬 폴더 구조 (File System Access API 바인딩 시)

사용자가 로컬 폴더(또는 iCloud Drive / Dropbox / Google Drive 데스크톱 / Git 저장소 폴더)를 연결하면 아래 구조로 자동 저장합니다.

```text
my-webtoon-ep01/
├── board.auf.json              # 경량 AUF v3 JSON (auf-asset://assets/<sha256>.<ext> 참조, Git Diff 가능)
├── assets/
│   ├── e3b0c44298fc.webp       # SHA-256 중복 제거된 이미지 (1회 기록 후 불변)
│   ├── 9f86d081884c.mp3        # 오디오 클립(BGM / 대사 / 효과음)
│   └── ...
└── .frameiea/
    └── sync-state.json         # 마지막 저장 rev/해시 기록 (외부 기기 충돌 감지용, .gitignore 권장)
```

- **충돌 처리 규칙 (Safe LWW + Conflict Copy):** 저장 직전 디스크의 `board.auf.json` 해시가 `sync-state.json`의 마지막 기록과 다르면(다른 기기에서 Dropbox/iCloud로 먼저 수정된 경우), 기존 파일을 덮어쓰지 않고 `board.conflict-<YYYYMMDD-HHmm>.auf.json` 사본을 생성한 뒤 사용자에게 알림 토스트를 띄웁니다. 디스크의 파일을 읽을 수 없으면(손상되었거나 더 새로운 버전) 원본 바이트를 `board.unreadable-<YYYYMMDD-HHmmss>.auf.json`으로 먼저 보존하고, 보존에 실패하면 저장하지 않습니다.
- **브라우저 호환성 폴백:** File System Access API를 지원하지 않는 브라우저(Firefox/Safari 일부)에서는 기본 IndexedDB + OPFS 어댑터로 매끄럽게 동작하며, 단일 `.aufz` 파일 열기/내보내기를 통해 동일한 데이터 이동성을 제공합니다.

### 4-2. 단일 `.aufz` 휴대 패키지 (`src/core/archive.ts`)

- 이미 구현된 [`src/core/archive.ts`](../src/core/archive.ts)의 `packAufArchive()` / `unpackAufArchive()`를 그대로 UI에 연결합니다.
- 백업, 이메일/메신저 전달, 다른 PC 이동, 커뮤니티 배포 시 `.aufz` 단일 파일로 내보내고 드래그 앤 드롭으로 즉시 복원합니다.

### 4-3. `localStorage` 잔여 상태의 AUF v3 통합

- 현재 [`useFrameieaStore.ts`](../src/store/useFrameieaStore.ts#L280-L295)에서 `localStorage`의 `frameiea_canvas_pos_${docId}`로 따로 보관 중인 캔버스 좌표를 AUF v3의 `doc.views.canvas` (`schema: 'jsoncanvas/1.0'`, [`storyboard.ts`](../src/types/storyboard.ts#L119-L146))로 통합합니다.
- 기존 `localStorage` 키가 존재하는 사용자는 첫 로드 시 `doc.views.canvas`로 1회 자동 마이그레이션합니다.

---

## 5. 단계별 실행 로드맵 (P0 → P4)

### Phase 0: 로컬-퍼스트 저장소 리팩토링, AUF v3 연결 & 오프라인 PWA *(완료)*

**목표:** 향후 어떤 클라우드·기능을 올려도 흔들리지 않는 저장소 경계와 오프라인 완성도 확보 (`인프라 비용 $0`)

- [x] **에셋 분리 저장소 (`src/adapters/assetStore.ts`, `src/adapters/ports/assetStore.ts`) 구축**
  - 이미지 붙여넣기/업로드 시 `max 2048px WebP (q=0.88)` 자동 최적화 파이프라인 + TopBar 메뉴의 "원본 무손실 저장" 토글 구현
  - IndexedDB Blob 스토어에 SHA-256 키로 저장하고 `doc.assets` 및 `CutVisualCandidate.assetId` / `auf-asset://` 참조 + `<AssetImg>` / `useAssetUrl` 연결
  - 기존 인라인 `data:` URL 문서를 로드/저장 시 자동으로 `AssetStore`로 점진 마이그레이션하고 `LEGACY_DOC_KEY` 이중 쓰기 제거
- [x] **`WorkspaceStorageAdapter` 추상화 & Safe LWW 충돌 보호 (`src/adapters/indexedDbWorkspace.ts`, `src/adapters/ports/storageAdapter.ts`)**
  - `IndexedDBWorkspaceAdapter` 구현 및 `useFrameieaStore.ts` 저장 레이어 교체 (직렬화된 저장 큐 포함)
  - `revision`/해시 기반 충돌 감지 및 충돌 사본 자동 생성 유틸 구현
- [x] **듀얼 로컬 파일 워크플로 (`src/adapters/fileSystemWorkspace.ts` + `.aufz` UI)**
  - Unpacked 폴더 열기/연결 (`board.auf.json` + `assets/` + `.frameiea/sync-state.json`) 및 외부 편집 충돌 사본(`board.conflict-*.auf.json`) 보호 + TopBar/ProjectSwitcher UI
  - [`ExportModal.tsx`](../src/components/ExportModal.tsx) 및 [`ProjectSwitcherModal.tsx`](../src/components/ProjectSwitcherModal.tsx)에 `.aufz` 내보내기·불러오기·드래그앤드롭 연결 (`AssetStore` 바이너리 직접 패킹/언패킹)
- [x] **Canvas 좌표 AUF v3 편입 (`src/core/canvasView.ts` → `doc.views.canvas`)**
  - `frameiea_canvas_pos_*`를 `jsoncanvas/1.0` 스키마로 1회 자동 마이그레이션 및 양방향 통합 → `.auf.json` / `.aufz` / 공유 / 동기화 시 캔버스 레이아웃 100% 보존
- [x] **완전 오프라인 PWA (`vite.config.ts`, `src/adapters/pwa.ts`, `firebase.json`)**
  - 빌드 해시 기반 `dist/sw.js` 프리캐싱 Service Worker 구성으로 비행기 모드/오프라인 재진입 100% 지원
- [x] **`ShareAdapter` 추상화 (`src/adapters/zeroServerShare.ts`) & 무서버 공유 UX 다듬기**
  - `sanitizeDocumentForShare()`가 `data:`와 `auf-asset://` 로컬 미디어를 모두 정리하며, `ExportModal`에서 로컬 미디어 포함 시 **Remixable PNG** 및 **`.aufz` 다운로드** 원클릭 대안 안내

---

### Phase 1: 애니매틱 영상/오디오 & NLE 편집 파이프라인 팩 *(1순위 킬러 기능 · 완료)*

**목표:** "대본 → 콘티 → 소리·리듬이 살아 있는 애니매틱 영상 → 편집기 넘기기"까지 브라우저 안에서 완결 (`인프라 비용 $0`)

- [x] **AUF v3 `audioTracks` UI 및 타임라인 재생 연결**
  - [`AnimaticModal.tsx`](../src/components/AnimaticModal.tsx)와 `src/core/ops.ts`에 BGM 1트랙 + 컷별 SFX/나레이션 오디오 클립(`auf-asset://`) 업로드·음소거·삭제·싱크 재생 추가
- [x] **가이드 보이스 (TTS) 자동 리딩**
  - 녹음 파일 없이도 컷별 `dialogue` / `narration`을 Web Speech API로 5개 언어 로캘에 맞춰 자동 재생해 대사 호흡과 60초 쇼츠 페이싱 즉시 검증
- [x] **클라이언트 애니매틱 영상 내보내기 (WebM + Web Audio 믹싱)**
  - `Canvas` 프레임 렌더 + Web Audio API(`AudioContext` + `MediaStreamAudioDestinationNode`) 믹싱 + `MediaRecorder`로 자막·컷 전환·오디오가 합쳐진 애니매틱 비디오 파일 1-click Export
- [x] **OpenTimelineIO (`.otio` / `.otioz`) UI 연결**
  - [`src/core/adapters/otio.ts`](../src/core/adapters/otio.ts)를 `ExportModal`과 `ProjectSwitcherModal`에 연결하여 DaVinci Resolve / Premiere Pro / Blender 비파괴 Conform(리타이밍 복원) 지원

---

### Phase 2: 시리즈·에피소드 계층 & 공용 에셋 라이브러리 *(장기 리텐션 · 완료)*

**목표:** 단발성 콘티 도구를 넘어 웹툰 연재·유튜브 시리즈 제작의 메인 작업실로 안착

- [x] **시리즈(Series) → 에피소드(Episode) & 씬(Scene) 계층 UI**
  - [`ProjectSwitcherModal.tsx`](../src/components/ProjectSwitcherModal.tsx)에 시리즈별 에피소드 그룹·원클릭 `+ New Episode`(Style Bible·캐릭터 앵커 자동 상속) 및 [`StoryRail.tsx`](../src/components/StoryRail.tsx)에 접이식 씬 트리(`doc.scenes` · `opAddScene` / `opAssignCutToScene`) 구현
- [x] **프로젝트 공용 에셋 라이브러리 (`src/adapters/libraryStore.ts`, `CutVisualSource: 'library'`)**
  - 여러 화(Episode)에서 공유하는 **시각 레퍼런스, 캐릭터 앵커, Style Bible 프리셋, 커스텀 벡터 스탬프** 저장·적용 팔레트를 [`CutInspector.tsx`](../src/components/CutInspector.tsx) `Library` 탭에 구현 (고아 Blob GC 보호 포함)
- [x] **멀티포맷 비파괴 오버라이드 UI (`formatOverrides`)**
  - [`CutInspector.tsx`](../src/components/CutInspector.tsx), [`CutVisualMedia.tsx`](../src/components/CutVisualMedia.tsx), [`formats.ts`](../src/core/formats.ts), [`browserExport.ts`](../src/adapters/browserExport.ts)에 포맷별 초점(`focalPoint`), 크롭 줌(`cropZoom`), 개별 타이밍, 말풍선/오버레이 가시성 토글(`hiddenOverlayIds`) 편집 및 실렌더링 연결
- [x] **오픈 포맷 생태계 확장**
  - [`AUF_V3_SPEC.md`](AUF_V3_SPEC.md)의 `.fountain` / `.fdx` 대본 입출력, `.canvas`(Obsidian JSON Canvas) 입출력, `.psd`/`.ora` 레이어드 내보내기, `.storyboarder`, CapCut Draft ZIP, Readium DiViNa 어댑터 연결 완료

---

### Phase 3: MCP-Native AI 영상 허브 & 감독용 A/B 테이크 리뷰 *(핵심 차별화 · 완료)*

**목표:** *"Claude + Runway/Veo/Kling MCP가 개별 클립을 생성하는 시대"*에 Frameiea를 **생성기 경쟁자가 아닌 앞단(0원 애니매틱 검증)과 뒷단(로컬 에셋 회수 · 나란히 A/B 비디오 테이크 비교 · NLE 출고)을 맡는 Director's Desk**로 확립

> **전략 전환 메모 (Why MCP-First over Heavy In-Browser BYOK):**
> Runway Creative MCP 등 공식 에이전트 프로토콜이 보편화되면서, Frameiea가 6개 벤더의 결제·인증·CORS 프록시·API 변경을 브라우저 안에 직접 떠안는 대신 **생성 실행은 외부 MCP / CLI / 로컬 ComfyUI에 위임**하고 Frameiea는 **설계도(AUF v3) · 리듬 검증 · 로컬 영구 회수 · 테이크 비교 · NLE 출고**에 집중합니다.

- [x] **멀티-MCP 폐루프 & 6대 AI 영상 엔진 매니페스트 (`mcp/server.mjs`, `mcp/lib.mjs`)**
  - 로컬 보드 R/W (`read_storyboard_file`, `write_storyboard_file`, `patch_storyboard_cut`), 6대 엔진(`Veo 3.1`, `Kling 3.0`, `Seedance 2.5`, `Hailuo`, `Runway Gen-4.5`, `Sora`) 매니페스트 컴파일, Claude Code / Antigravity 플러그인 & 스킬 패키징
- [x] **만료되는 클라우드 영상 URL 영구 로컬 회수 (`attach_cut_media` `mediaUrl`)**
  - Runway MCP 등이 반환하는 24시간 만료 HTTPS URL을 로컬 `<workspace>/assets/<sha256>.<ext>`로 직접 다운로드·SHA-256 중복 제거·C2PA provenance 기록까지 원스텝 처리 (셸 없는 Claude Desktop에서도 폐루프 완성)
- [x] **감독용 비디오 테이크 리뷰 & A/B 비교 UX (`CutStageModal`, `AnimaticModal`, `CutInspector`)**
  - 집중 스테이지 **나란히 A/B 테이크 비교 모드**(동기화 재생·정지·처음부터·원클릭 채택), **애니매틱 플레이어 내 실시간 테이크 전환 & 클립 오디오 토글**, 컷별 엔진·시드·사용 프롬프트 provenance 확인
- [x] **로컬 ComfyUI 원클릭 실행 브리지 (`http://127.0.0.1:8188`)**
  - [`comfyuiBridge.ts`](../src/adapters/comfyuiBridge.ts)와 [`AiSettingsModal.tsx`](../src/components/AiSettingsModal.tsx)로 연결 테스트·체크포인트 자동 탐지·[`comfyui.ts`](../src/core/adapters/comfyui.ts) 워크플로 직접 실행(`/prompt` → `/history` → `/view`) 및 생성 PNG의 C2PA `provenance`(프롬프트·시드·모델) 자동 회수 연결
- [x] **애니매틱 WebM Export의 실비디오 프레임 합성**
  - [`browserExport.ts`](../src/adapters/browserExport.ts)의 `exportAnimaticWebm`이 비디오 테이크 컷에서 실시간 `<video>` 프레임 + `formatOverrides`(초점·크롭 줌) + 투명 스케치/말풍선 오버레이 + 내장 클립 오디오 믹싱까지 합성해 내보내도록 고도화
- [x] **오픈 커뮤니티 스탬프 & 스토리 템플릿 허브**
  - [`communityHub.ts`](../src/core/communityHub.ts), [`communityHubStore.ts`](../src/adapters/communityHubStore.ts), [`CommunityHubModal.tsx`](../src/components/CommunityHubModal.tsx)로 `frameiea-pack/1.0` 스펙 기반 기본 큐레이션 팩(액션·웹툰 대화·영화 블로킹 스탬프 12종 + 장르 템플릿 3종) 1-click 설치, GitHub/URL·JSON 설치 및 현재 보드의 커뮤니티 팩 내보내기 구현
- [x] *(Opt-in)* **경량 BYOK 브라우저 생성 어댑터 (`byokAiAdapter.ts`, `aiSettingsStore.ts`, `aiGeneration.ts`)**
  - MCP/에이전트 없이 브라우저 단독으로 키프레임·영상 테이크를 생성하려는 사용자를 위해 브라우저 로컬 전용 키(Gemini/Imagen, OpenAI Images, Fal.ai 이미지/영상, Custom OpenAI 호환) 기반 Opt-in 생성기와 C2PA provenance 자동 기록 제공

---

### Phase 4: 선택적 클라우드, Progressive Auth & 협업 리뷰 *(Open-Core 클라이언트 프로토콜 완료 · 운영 백엔드 연결 대기)*

**목표:** P0~P3으로 검증된 사용자 기반 위에, 로컬 철학을 훼손하지 않는 **선택적 클라우드 편의성**과 지속 가능한 Open-Core 모델 구축

> **백엔드-독립 설계 완료:** 클라이언트의 E2EE 암호화(`AES-256-GCM`), 단축 링크 어댑터, Progressive Auth, 하이브리드 동기화(Safe LWW + 오프라인 큐), 핀 댓글 리뷰, 버전 스냅샷 & 컷 Diff 레이어가 모두 표준 HTTP 포트 + 로컬 E2EE 샌드박스로 구현 완료되었습니다. 추후 **Firebase**, **Supabase + R2**, 또는 **자체 호스팅 Open-Core 서버** 중 원하는 스택의 엔드포인트 URL만 연결하면 코어·UI 수정 없이 즉시 상용화됩니다.

- [x] **클라우드 1호 기능 (무로그인): 영지식 E2EE 이미지 포함 공유 (`e2ee.ts`, `e2eeShareAdapter.ts`, `ExportModal.tsx`, `firebase.json`)**
  - Web Crypto `AES-256-GCM` (`FAUF_E2EE_V1`)로 이미지·영상·오디오가 포함된 `.aufz`를 브라우저에서 암호화 → `E2EEShortLinkShareAdapter`로 `frameiea.com/s/<id>#key=<복호화키>` 발급·복호화 (서버는 암호문만 수신, 30일 만료·25MB 가드) + 무서버 오프라인 암호화 번들(`.aufz.enc`) 내보내기·복호화 지원
- [x] **Progressive Auth (비강제 선택 로그인 · `cloudSyncAdapter.ts`, `CloudWorkspaceModal.tsx`)**
  - Google / GitHub / Magic Link / Passkey 선택 로그인을 앱 첫 진입에서 완전히 배제하고, 사용자가 “클라우드 동기화 & E2EE (선택)”를 열 때만 노출
  - 로그인 시 기존 로컬 IndexedDB 보드 감지 → 비파괴 1-click 클라우드 병합(로컬 사본 영구 유지)
- [x] **하이브리드 프라이버시 클라우드 워크스페이스 & 비동기 팀 리뷰 (`review.ts`, `snapshots.ts`, `ReviewPinsLayer.tsx`, `ReviewAndHistoryModal.tsx`)**
  - **개인 동기화 모드 (기본 E2EE):** `e2ee_private` 모드에서 보드 JSON과 `auf-asset://` Blob을 클라이언트에서 암호화 분리 동기화 + Safe LWW 충돌 사본 보호 + 오프라인 편집 큐(`online` 이벤트 자동 전송)
  - **협업/리뷰 모드 (`collab_review`):** 로그인 없이 닉네임만으로 특정 컷의 `(x%, y%)` 좌표에 **핀 댓글** 배치·스레드 답글·Resolve/Reopen 처리 (AUF v3 `extras.reviewComments`로 무손실 이동)
  - **버전 스냅샷 & 컷 단위 Diff (`snapshotStore.ts`):** 마일스톤 스냅샷 저장, 컷별 추가/삭제/수정 필드 및 런타임 변화량(Δ) 실시간 비교, Ctrl+Z 가능한 1-click 복원
- [ ] **상용 배포 및 장기 선택 과제 (실트래픽·수요 검증 후)**
  - 운영 서버 배포: Cloudflare R2 / Firebase / Supabase 중 1곳에 `/shares` · `/projects` · `/assets` 경량 엔드포인트 배포 후 `VITE_FRAMEIEA_CLOUD_API` / `VITE_FRAMEIEA_SHARE_API` 연결
  - 실시간 멀티플레이어 동시 편집 & 발표자 추적(Follow Mode) (Yjs CRDT 레이어)
  - **Open-Core 티어 분리:** Free(로컬 무제한·오픈 포맷·BYO·BYOK 영구 무료) / Pro·Team(대용량 클라우드 스토리지, 영구 공유 링크, 무제한 버전 히스토리, 팀 리뷰·승인 워크플로)

---

## 6. 의도적으로 하지 않을 것 (Anti-Patterns & Non-Goals)

- **앱 첫 화면 로그인 게이트 금지:** 가입을 강제하는 순간 Frameiea의 핵심 차별점(*Zero Friction*)이 무너집니다.
- **클라우드 DB에 Base64 이미지 저장 금지:** 반드시 Content-Addressed Object Storage(`auf-asset://assets/<sha256>`)로 분리합니다.
- **조용한 데이터 덮어쓰기 금지:** 기기 간 충돌 시 사용자 모르게 최신 타임스탬프로 덮어쓰지 않고 항상 충돌 사본을 보존합니다.
- **초기 단계의 과도한 실시간 CRDT·자체 AI 크레딧 결제 서버 금지:** 핵심 창작 루프(P0~P2)와 비동기 공유·리뷰 검증 전까지 유지보수 복잡도와 고정비를 최소화합니다.
