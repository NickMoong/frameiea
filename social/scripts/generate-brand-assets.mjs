/**
 * Generates pixel-perfect Frameiea SNS profile avatars, banners, and promo cards
 * using Frameiea's brand SVG + live studio preview screenshots via Playwright (zero extra deps).
 */
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { PATHS } from '../lib/paths.mjs'

function readDataUri(absPath, mime) {
  if (!fs.existsSync(absPath)) return ''
  const b64 = fs.readFileSync(absPath).toString('base64')
  return `data:${mime};base64,${b64}`
}

const SHARED_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #09090b;
    color: #f4f4f5;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", "Noto Sans KR", Roboto, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .grid-bg {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(to right, rgba(56, 189, 248, 0.06) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(56, 189, 248, 0.06) 1px, transparent 1px);
    background-size: 48px 48px;
    mask-image: radial-gradient(ellipse 85% 85% at 50% 45%, #000 40%, transparent 100%);
  }
  .glow-a {
    position: absolute;
    border-radius: 9999px;
    filter: blur(110px);
    background: radial-gradient(circle, rgba(56, 189, 248, 0.34), rgba(37, 99, 235, 0.06) 70%);
  }
  .glow-b {
    position: absolute;
    border-radius: 9999px;
    filter: blur(130px);
    background: radial-gradient(circle, rgba(37, 99, 235, 0.32), rgba(14, 165, 233, 0.04) 70%);
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    border-radius: 9999px;
    border: 1px solid rgba(56, 189, 248, 0.3);
    background: rgba(15, 23, 42, 0.72);
    color: #7dd3fc;
    font-weight: 600;
    letter-spacing: 0.02em;
  }
  .grad-text {
    background: linear-gradient(135deg, #ffffff 10%, #bae6fd 58%, #38bdf8 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }
`

function buildSpecs({ logoSvg, boardImg, koBoardImg, canvasImg, scrollImg, shortsHudImg }) {
  return [
    {
      file: 'avatar-square-1024.png',
      width: 1024,
      height: 1024,
      html: `<!doctype html><html><head><style>${SHARED_CSS}
        .wrap {
          position: relative; width: 1024px; height: 1024px;
          display: flex; align-items: center; justify-content: center;
          background: radial-gradient(circle at 30% 24%, #111827 0%, #09090b 72%);
        }
        .ring {
          position: absolute; inset: 48px; border-radius: 180px;
          border: 3px solid rgba(56, 189, 248, 0.22);
          background: linear-gradient(145deg, rgba(56, 189, 248, 0.08), rgba(37, 99, 235, 0.02));
        }
        .logo { position: relative; width: 620px; height: 620px; filter: drop-shadow(0 28px 64px rgba(37, 99, 235, 0.4)); }
        .logo svg { width: 100%; height: 100%; }
      </style></head><body>
        <div class="wrap">
          <div class="glow-a" style="width:620px;height:620px;top:-120px;left:-100px;"></div>
          <div class="glow-b" style="width:640px;height:640px;bottom:-140px;right:-120px;"></div>
          <div class="ring"></div>
          <div class="logo">${logoSvg}</div>
        </div>
      </body></html>`,
    },
    {
      file: 'avatar-circle-safe-1024.png',
      width: 1024,
      height: 1024,
      html: `<!doctype html><html><head><style>${SHARED_CSS}
        .wrap {
          position: relative; width: 1024px; height: 1024px;
          display: flex; align-items: center; justify-content: center;
          background: radial-gradient(circle at 32% 24%, #131c31 0%, #09090b 70%);
        }
        .circle-guide {
          position: absolute; width: 880px; height: 880px; border-radius: 9999px;
          border: 3px solid rgba(56, 189, 248, 0.22);
          background: radial-gradient(circle at 35% 30%, rgba(56, 189, 248, 0.14), rgba(9, 9, 11, 0.05) 70%);
        }
        .logo { position: relative; width: 520px; height: 520px; filter: drop-shadow(0 24px 54px rgba(37, 99, 235, 0.45)); }
        .logo svg { width: 100%; height: 100%; }
      </style></head><body>
        <div class="wrap">
          <div class="glow-a" style="width:620px;height:620px;top:-80px;left:-80px;"></div>
          <div class="glow-b" style="width:600px;height:600px;bottom:-100px;right:-80px;"></div>
          <div class="circle-guide"></div>
          <div class="logo">${logoSvg}</div>
        </div>
      </body></html>`,
    },
    {
      file: 'banner-x-1500x500.png',
      width: 1500,
      height: 500,
      html: `<!doctype html><html><head><style>${SHARED_CSS}
        .wrap {
          position: relative; width: 1500px; height: 500px;
          display: flex; align-items: center; justify-content: space-between;
          padding: 48px 72px 48px 92px;
          background: linear-gradient(125deg, #09090b 0%, #0c1222 55%, #09090b 100%);
        }
        .left { position: relative; z-index: 2; max-width: 720px; display: flex; flex-direction: column; gap: 18px; }
        .brand-row { display: flex; align-items: center; gap: 16px; }
        .logo-sm { width: 56px; height: 56px; }
        .logo-sm svg { width: 100%; height: 100%; }
        .brand-name { font-size: 32px; font-weight: 800; letter-spacing: -0.02em; }
        .headline { font-size: 56px; font-weight: 850; line-height: 1.06; letter-spacing: -0.03em; }
        .sub { font-size: 22px; color: #a1a1aa; line-height: 1.45; }
        .chips { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 4px; }
        .chip {
          padding: 7px 14px; border-radius: 9999px; font-size: 15px; font-weight: 600;
          background: rgba(24, 24, 27, 0.9); border: 1px solid rgba(63, 63, 70, 0.9); color: #e4e4e7;
        }
        .right {
          position: relative; z-index: 2; width: 570px; height: 376px;
          border-radius: 20px; overflow: hidden;
          border: 1px solid rgba(56, 189, 248, 0.35);
          box-shadow: 0 28px 80px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255,255,255,0.06) inset;
          transform: perspective(1100px) rotateY(-6deg) rotateX(2deg);
        }
        .right img { width: 100%; height: 100%; object-fit: cover; object-position: left top; }
        .url-badge {
          position: absolute; right: 20px; bottom: 16px;
          padding: 8px 16px; border-radius: 9999px; font-size: 16px; font-weight: 700;
          background: rgba(9, 9, 11, 0.88); border: 1px solid rgba(56, 189, 248, 0.45); color: #7dd3fc;
        }
      </style></head><body>
        <div class="wrap">
          <div class="grid-bg"></div>
          <div class="glow-a" style="width:520px;height:520px;top:-160px;left:180px;"></div>
          <div class="glow-b" style="width:520px;height:520px;bottom:-180px;right:120px;"></div>
          <div class="left">
            <div class="brand-row">
              <div class="logo-sm">${logoSvg}</div>
              <div class="brand-name">Frameiea</div>
              <span class="pill" style="font-size:14px;padding:6px 12px;">MIT Open Source · No Login</span>
            </div>
            <div class="headline grad-text">Story First.<br/>Drawing Optional.</div>
            <div class="sub">Free local-first storyboard, webtoon &amp; AI video prompt studio in your browser.</div>
            <div class="chips">
              <span class="chip">Webtoon 3:4</span>
              <span class="chip">Shorts 9:16</span>
              <span class="chip">Film 16:9</span>
              <span class="chip">Kling · Veo · Runway</span>
            </div>
          </div>
          <div class="right">
            ${boardImg ? `<img src="${boardImg}" alt="Frameiea Board" />` : ''}
            <div class="url-badge">frameiea.com</div>
          </div>
        </div>
      </body></html>`,
    },
    {
      file: 'banner-youtube-2560x1440.png',
      width: 2560,
      height: 1440,
      html: `<!doctype html><html><head><style>${SHARED_CSS}
        .wrap {
          position: relative; width: 2560px; height: 1440px;
          display: flex; align-items: center; justify-content: center;
          background: radial-gradient(ellipse at 50% 45%, #0f172a 0%, #09090b 75%);
        }
        /* YouTube safe zone for all devices: centered 1546x423 */
        .safe {
          position: relative; z-index: 2; width: 1480px; height: 390px;
          display: flex; align-items: center; justify-content: space-between; gap: 48px;
          padding: 36px 56px; border-radius: 36px;
          background: rgba(9, 9, 11, 0.72);
          border: 1.5px solid rgba(56, 189, 248, 0.28);
          box-shadow: 0 32px 120px rgba(0, 0, 0, 0.75);
        }
        .brand { display: flex; align-items: center; gap: 36px; }
        .logo { width: 180px; height: 180px; flex-shrink: 0; filter: drop-shadow(0 16px 40px rgba(37,99,235,0.45)); }
        .logo svg { width: 100%; height: 100%; }
        .text { display: flex; flex-direction: column; gap: 12px; }
        .title { font-size: 92px; font-weight: 850; letter-spacing: -0.03em; line-height: 1; }
        .tagline { font-size: 36px; font-weight: 600; color: #bae6fd; }
        .desc { font-size: 26px; color: #a1a1aa; }
        .cta {
          display: flex; flex-direction: column; align-items: flex-end; gap: 14px;
        }
        .url {
          padding: 16px 32px; border-radius: 9999px; font-size: 32px; font-weight: 800;
          background: linear-gradient(135deg, #38bdf8, #2563eb); color: #ffffff;
          box-shadow: 0 14px 40px rgba(37, 99, 235, 0.45);
        }
        .meta { font-size: 22px; color: #94a3b8; font-weight: 600; }
      </style></head><body>
        <div class="wrap">
          <div class="grid-bg" style="background-size:64px 64px;"></div>
          <div class="glow-a" style="width:1100px;height:1100px;top:-240px;left:180px;"></div>
          <div class="glow-b" style="width:1100px;height:1100px;bottom:-260px;right:180px;"></div>
          <div class="safe">
            <div class="brand">
              <div class="logo">${logoSvg}</div>
              <div class="text">
                <div class="title grad-text">Frameiea</div>
                <div class="tagline">Story First, Drawing Optional.</div>
                <div class="desc">Webtoon · Shorts 9:16 · Film · AI Video Storyboard Studio</div>
              </div>
            </div>
            <div class="cta">
              <div class="url">frameiea.com</div>
              <div class="meta">Free · No Login · Open Source</div>
            </div>
          </div>
        </div>
      </body></html>`,
    },
    {
      file: 'banner-linkedin-1128x191.png',
      width: 1128,
      height: 191,
      html: `<!doctype html><html><head><style>${SHARED_CSS}
        .wrap {
          position: relative; width: 1128px; height: 191px;
          display: flex; align-items: center; justify-content: space-between;
          padding: 0 56px 0 180px;
          background: linear-gradient(110deg, #09090b 0%, #0f172a 60%, #09090b 100%);
        }
        .left { position: relative; z-index: 2; display: flex; flex-direction: column; gap: 8px; }
        .top { display: flex; align-items: center; gap: 14px; }
        .logo { width: 42px; height: 42px; }
        .logo svg { width: 100%; height: 100%; }
        .title { font-size: 32px; font-weight: 850; letter-spacing: -0.02em; }
        .sub { font-size: 17px; color: #a1a1aa; }
        .right {
          position: relative; z-index: 2; display: flex; align-items: center; gap: 12px;
        }
        .badge {
          padding: 10px 20px; border-radius: 9999px; font-size: 15px; font-weight: 700;
          background: rgba(56, 189, 248, 0.14); border: 1px solid rgba(56, 189, 248, 0.4); color: #7dd3fc;
        }
      </style></head><body>
        <div class="wrap">
          <div class="grid-bg" style="background-size:32px 32px;"></div>
          <div class="glow-a" style="width:420px;height:420px;top:-160px;left:260px;"></div>
          <div class="left">
            <div class="top">
              <div class="logo">${logoSvg}</div>
              <div class="title grad-text">Frameiea — Story First, Drawing Optional.</div>
            </div>
            <div class="sub">Open-source, local-first storyboard, webtoon &amp; AI video prompt studio · Zero backend · MIT</div>
          </div>
          <div class="right">
            <div class="badge">frameiea.com</div>
          </div>
        </div>
      </body></html>`,
    },
    {
      file: 'banner-discord-960x540.png',
      width: 960,
      height: 540,
      html: `<!doctype html><html><head><style>${SHARED_CSS}
        .wrap {
          position: relative; width: 960px; height: 540px;
          display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px;
          text-align: center;
          background: radial-gradient(circle at 50% 35%, #111c33 0%, #09090b 74%);
        }
        .logo { width: 112px; height: 112px; filter: drop-shadow(0 16px 36px rgba(37,99,235,0.5)); }
        .logo svg { width: 100%; height: 100%; }
        .title { font-size: 54px; font-weight: 850; letter-spacing: -0.03em; }
        .sub { font-size: 22px; color: #a1a1aa; max-width: 680px; line-height: 1.45; }
        .row { display: flex; gap: 12px; margin-top: 8px; }
      </style></head><body>
        <div class="wrap">
          <div class="grid-bg"></div>
          <div class="glow-a" style="width:520px;height:520px;top:-140px;left:220px;"></div>
          <div class="logo">${logoSvg}</div>
          <div class="title grad-text">Frameiea Community</div>
          <div class="sub">Share Remixable Storyboard PNGs, #share= Animatics, Webtoon Conti &amp; AI Video Prompts</div>
          <div class="row">
            <span class="pill" style="font-size:16px;">frameiea.com</span>
            <span class="pill" style="font-size:16px;">Open Source (MIT)</span>
          </div>
        </div>
      </body></html>`,
    },
    {
      file: 'card-og-promo-1200x630.png',
      width: 1200,
      height: 630,
      html: `<!doctype html><html><head><style>${SHARED_CSS}
        .wrap {
          position: relative; width: 1200px; height: 630px;
          display: flex; align-items: center; justify-content: space-between;
          padding: 52px 56px;
          background: linear-gradient(130deg, #09090b 0%, #0f172a 58%, #09090b 100%);
        }
        .left { position: relative; z-index: 2; width: 510px; display: flex; flex-direction: column; gap: 20px; }
        .brand { display: flex; align-items: center; gap: 14px; }
        .logo { width: 52px; height: 52px; }
        .logo svg { width: 100%; height: 100%; }
        .name { font-size: 28px; font-weight: 800; }
        .h1 { font-size: 54px; font-weight: 850; line-height: 1.08; letter-spacing: -0.03em; }
        .p { font-size: 20px; color: #a1a1aa; line-height: 1.5; }
        .stats { display: flex; gap: 12px; flex-wrap: wrap; }
        .stat {
          padding: 8px 14px; border-radius: 12px; font-size: 14px; font-weight: 700;
          background: rgba(24, 24, 27, 0.9); border: 1px solid rgba(56, 189, 248, 0.25); color: #bae6fd;
        }
        .right {
          position: relative; z-index: 2; width: 545px; height: 470px;
        }
        .shot-main {
          position: absolute; top: 0; left: 0; width: 470px; height: 340px;
          border-radius: 18px; overflow: hidden;
          border: 1px solid rgba(56, 189, 248, 0.35);
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.75);
        }
        .shot-sub {
          position: absolute; bottom: 0; right: 0; width: 320px; height: 225px;
          border-radius: 16px; overflow: hidden;
          border: 1.5px solid rgba(125, 211, 252, 0.45);
          box-shadow: 0 20px 56px rgba(0, 0, 0, 0.85);
        }
        .shot-main img, .shot-sub img { width: 100%; height: 100%; object-fit: cover; object-position: left top; }
      </style></head><body>
        <div class="wrap">
          <div class="grid-bg"></div>
          <div class="glow-a" style="width:520px;height:520px;top:-120px;left:120px;"></div>
          <div class="glow-b" style="width:520px;height:520px;bottom:-140px;right:60px;"></div>
          <div class="left">
            <div class="brand">
              <div class="logo">${logoSvg}</div>
              <div class="name">Frameiea</div>
            </div>
            <div class="h1 grad-text">Turn any script into a visual storyboard.</div>
            <div class="p">100% free, local-first studio in your browser. Export Webtoon PNGs, PDF, .srt &amp; Kling/Veo/Runway prompts.</div>
            <div class="stats">
              <span class="stat">No Login</span>
              <span class="stat">5 Formats</span>
              <span class="stat">Remixable PNG</span>
              <span class="stat">frameiea.com</span>
            </div>
          </div>
          <div class="right">
            <div class="shot-main">${boardImg ? `<img src="${boardImg}" alt="Board" />` : ''}</div>
            <div class="shot-sub">${canvasImg ? `<img src="${canvasImg}" alt="Canvas" />` : ''}</div>
          </div>
        </div>
      </body></html>`,
    },
    {
      file: 'card-square-1080x1080.png',
      width: 1080,
      height: 1080,
      html: `<!doctype html><html><head><style>${SHARED_CSS}
        .wrap {
          position: relative; width: 1080px; height: 1080px;
          display: flex; flex-direction: column; justify-content: space-between;
          padding: 68px;
          background: linear-gradient(155deg, #09090b 0%, #0f172a 55%, #09090b 100%);
        }
        .top { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; }
        .brand { display: flex; align-items: center; gap: 16px; }
        .logo { width: 64px; height: 64px; }
        .logo svg { width: 100%; height: 100%; }
        .name { font-size: 34px; font-weight: 850; }
        .hero { position: relative; z-index: 2; display: flex; flex-direction: column; gap: 18px; margin-top: 12px; }
        .h1 { font-size: 74px; font-weight: 850; line-height: 1.05; letter-spacing: -0.03em; }
        .sub { font-size: 28px; color: #a1a1aa; line-height: 1.45; }
        .preview {
          position: relative; z-index: 2; width: 100%; height: 470px;
          border-radius: 24px; overflow: hidden;
          border: 1.5px solid rgba(56, 189, 248, 0.35);
          box-shadow: 0 32px 84px rgba(0, 0, 0, 0.78);
        }
        .preview img { width: 100%; height: 100%; object-fit: cover; object-position: left top; }
        .footer { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; }
        .url { font-size: 28px; font-weight: 800; color: #7dd3fc; }
        .tags { font-size: 20px; color: #a1a1aa; font-weight: 600; }
      </style></head><body>
        <div class="wrap">
          <div class="grid-bg"></div>
          <div class="glow-a" style="width:600px;height:600px;top:-120px;right:-100px;"></div>
          <div class="glow-b" style="width:540px;height:540px;bottom:-120px;left:-100px;"></div>
          <div class="top">
            <div class="brand">
              <div class="logo">${logoSvg}</div>
              <div class="name">Frameiea</div>
            </div>
            <span class="pill" style="font-size:18px;padding:10px 20px;">Free · No Login · Open Source</span>
          </div>
          <div class="hero">
            <div class="h1 grad-text">Story First.<br/>Drawing Optional.</div>
            <div class="sub">그림 없이 브라우저에서 바로 만드는 웹툰·쇼츠·AI 영상 스토리보드</div>
          </div>
          <div class="preview">${koBoardImg || boardImg ? `<img src="${koBoardImg || boardImg}" alt="Frameiea Preview" />` : ''}</div>
          <div class="footer">
            <div class="url">frameiea.com</div>
            <div class="tags">Webtoon 3:4 · Shorts 9:16 · Kling · Veo</div>
          </div>
        </div>
      </body></html>`,
    },
    {
      file: 'card-vertical-1080x1920.png',
      width: 1080,
      height: 1920,
      html: `<!doctype html><html><head><style>${SHARED_CSS}
        .wrap {
          position: relative; width: 1080px; height: 1920px;
          display: flex; flex-direction: column; justify-content: space-between;
          padding: 130px 72px 220px;
          background: linear-gradient(170deg, #09090b 0%, #0f172a 52%, #09090b 100%);
        }
        .top { position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 24px; }
        .logo { width: 120px; height: 120px; filter: drop-shadow(0 18px 40px rgba(37,99,235,0.45)); }
        .logo svg { width: 100%; height: 100%; }
        .h1 { font-size: 86px; font-weight: 850; line-height: 1.06; letter-spacing: -0.03em; }
        .sub { font-size: 32px; color: #a1a1aa; line-height: 1.45; max-width: 860px; }
        .preview {
          position: relative; z-index: 2; width: 100%; height: 760px;
          border-radius: 32px; overflow: hidden;
          border: 2px solid rgba(56, 189, 248, 0.38);
          box-shadow: 0 36px 100px rgba(0, 0, 0, 0.85);
        }
        .preview img { width: 100%; height: 100%; object-fit: cover; object-position: center top; }
        .bottom { position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; gap: 18px; }
        .cta {
          padding: 22px 48px; border-radius: 9999px; font-size: 36px; font-weight: 850;
          background: linear-gradient(135deg, #38bdf8, #2563eb); color: #fff;
          box-shadow: 0 18px 50px rgba(37, 99, 235, 0.45);
        }
        .micro { font-size: 24px; color: #94a3b8; font-weight: 600; }
      </style></head><body>
        <div class="wrap">
          <div class="grid-bg" style="background-size:56px 56px;"></div>
          <div class="glow-a" style="width:700px;height:700px;top:60px;left:190px;"></div>
          <div class="glow-b" style="width:700px;height:700px;bottom:140px;right:-80px;"></div>
          <div class="top">
            <div class="logo">${logoSvg}</div>
            <span class="pill" style="font-size:22px;padding:10px 24px;">100% Free · No Sign-up</span>
            <div class="h1 grad-text">Story First.<br/>Drawing Optional.</div>
            <div class="sub">Paste a script → auto-split cuts → export Webtoon, Shorts &amp; AI Video prompts</div>
          </div>
          <div class="preview">${shortsHudImg || scrollImg ? `<img src="${shortsHudImg || scrollImg}" alt="Shorts HUD & Scroll Preview" />` : ''}</div>
          <div class="bottom">
            <div class="cta">Try Free at frameiea.com</div>
            <div class="micro">Webtoon 3:4 · Shorts 9:16 · Kling · Veo · Runway</div>
          </div>
        </div>
      </body></html>`,
    },
  ]
}

export async function generateAllBrandAssets() {
  fs.mkdirSync(PATHS.brandAssetsDir, { recursive: true })

  const logoSvg = fs.readFileSync(PATHS.faviconSvg, 'utf8')
  const boardImg = readDataUri(path.join(PATHS.root, 'public', 'previews', 'en', 'board.png'), 'image/png')
  const koBoardImg = readDataUri(path.join(PATHS.root, 'public', 'previews', 'ko', 'board.png'), 'image/png')
  const canvasImg = readDataUri(path.join(PATHS.root, 'public', 'previews', 'en', 'canvas.png'), 'image/png')
  const scrollImg = readDataUri(path.join(PATHS.root, 'public', 'previews', 'en', 'scroll.png'), 'image/png')
  const shortsHudImg = readDataUri(path.join(PATHS.root, 'social', 'showcase', 'shorts-hud-safezone.png'), 'image/png')

  const specs = buildSpecs({ logoSvg, boardImg, koBoardImg, canvasImg, scrollImg, shortsHudImg })
  const browser = await chromium.launch()
  const generated = []

  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 })
    for (const spec of specs) {
      await page.setViewportSize({ width: spec.width, height: spec.height })
      await page.setContent(spec.html, { waitUntil: 'load' })
      const outPath = path.join(PATHS.brandAssetsDir, spec.file)
      await page.screenshot({ path: outPath, type: 'png' })
      const stat = fs.statSync(outPath)
      generated.push({
        file: spec.file,
        path: outPath,
        width: spec.width,
        height: spec.height,
        bytes: stat.size,
      })
    }
  } finally {
    await browser.close()
  }

  return generated
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('generate-brand-assets.mjs')) {
  generateAllBrandAssets()
    .then((items) => {
      console.log(`Generated ${items.length} Frameiea brand assets in ${PATHS.brandAssetsDir}:`)
      for (const item of items) {
        console.log(`  - ${item.file} (${item.width}x${item.height}, ${(item.bytes / 1024).toFixed(1)} KB)`)
      }
    })
    .catch((err) => {
      console.error('Brand asset generation failed:', err)
      process.exit(1)
    })
}
