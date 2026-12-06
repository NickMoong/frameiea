# Security Policy

## Local-First Privacy Architecture

Frameiea is a **100% client-side, local-first** web application designed to keep creators' stories private by default:

- **No Backend Server or Accounts:** Frameiea runs entirely in your browser as a static bundle. There are no user accounts, login gates, remote databases, or analytics/telemetry endpoints.
- **Local Browser Storage:** Projects and storyboards are saved locally in your browser's **IndexedDB** (via `idb-keyval`), and lightweight UI preferences (language and theme) are stored in `localStorage`.
- **User-Controlled Exports:** `.auf.json` project files, PNG/ZIP packs, PDFs, `.srt` subtitles, CSV/Markdown shotlists, and AI prompt packs are generated locally in the browser and leave your device only when you explicitly export or share them.
- **Strict Import Validation:** Imported `.auf.json` files are parsed and validated locally against the AUF v2 Zod schema (`src/core/schema.ts`) before entering application state.

> **Note on External Media URLs:** While Frameiea does not transmit your work to any server, an `.auf.json` file received from an untrusted third party may reference external `url` strings inside `CutVisualCandidate` objects. Only open `.auf.json` files from sources you trust.

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

Instead, report security issues privately using GitHub Security Advisories:

- **Report Privately:** [https://github.com/NickMoong/frameiea/security/advisories/new](https://github.com/NickMoong/frameiea/security/advisories/new)

When submitting a report, please include:

1. A clear description of the vulnerability and potential impact.
2. Step-by-step reproduction instructions (or a minimal proof-of-concept `.auf.json` / script).
3. Browser, OS, and Frameiea version or commit hash.

We aim to acknowledge reports promptly and coordinate a fix before public disclosure.

---

## Supported Versions

Security updates are applied to the latest release and the `main` branch:

| Version | Supported |
| :--- | :---: |
| `0.1.x` / `main` | Yes |
| `< 0.1.0` | No |
