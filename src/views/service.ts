import { failureInfo, nextReset, type Quota } from "../lib/availability";
import { ASSET_VERSION as BUILD } from '../lib/version';
import { escapeHtml } from '../lib/markdown';

// This page deliberately has no dependency on D1 or custom settings. Without a
// confirmed content revision we must not resurrect removed or unpublished posts.
export function servicePage(message: string, missing = false) {
  const title = missing ? '404 · 走错了房间' : '茶会暂歇';
  const action = missing ? '<a href="/random">随缘品茶</a>' : '<a href="">重新尝试</a>';
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
    <meta name="theme-color" content="#160f17"><link rel="icon" href="/assets/watch.png">
    <title>${title} · 爱丽丝的茶会</title><style>
    *{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;padding:24px;background:#100b12;color:#ecd9c6;font:16px/1.85 system-ui,sans-serif}
    main{width:min(100%,44rem);background:#1b121b;border:1px solid #ab784d;outline:1px solid #682433;outline-offset:5px;text-align:center;box-shadow:0 18px 65px #05030888}
    .night{height:clamp(138px,31vw,265px);background:linear-gradient(0deg,#1b121b,transparent 28%),url(/assets/banner-d1.webp?v=${BUILD}) 50% 24%/cover}
    img{image-rendering:pixelated;margin-top:-27px}section{padding:0 clamp(18px,6vw,70px) 34px}h1{margin:.2em 0;font:normal clamp(22px,4vw,32px)/1.5 SimSun,serif;letter-spacing:.15em;color:#f8dca8}
    p{margin:1em auto 1.6em;max-width:30em;text-wrap:pretty}nav{display:flex;flex-wrap:wrap;justify-content:center;gap:12px}
    a{padding:7px 16px;border:1px solid #ac7351;color:#ffebce;text-decoration:none}a:first-child{background:#722437}a:hover,a:focus-visible{outline:2px solid #f8dca8;outline-offset:3px}
    </style></head><body><main><div class="night"></div><section>
    <img src="/assets/little-alice.png" width="46" height="66" alt=""><h1>${title}</h1><p>${escapeHtml(message)}</p>
    <nav>${action}<a href="/">回到茶会首页</a></nav></section></main></body></html>`;
}

export function unavailable(api: boolean, kind: Quota | null) {
  const info = failureInfo(kind);
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (kind) {
    headers.set("Retry-After", String(Math.max(1, Math.ceil((nextReset() - Date.now()) / 1000))));
    headers.set("X-Tea-Mode", kind === "write" ? "read-only" : "unavailable");
  }
  const status = kind ? 503 : 500;
  if (api) return Response.json(info, { status, headers });
  headers.set("Content-Type", "text/html; charset=utf-8");
  return new Response(servicePage(info.error), { status, headers });
}
