import { Hono } from "hono";
import { getSiteSettings, syncBangumiToD1 } from "./lib/db";
import type { Env } from "./lib/types";
import { apiRoutes } from "./routes/api";
import { publicRoutes } from "./routes/public";

const app = new Hono<{ Bindings: Env }>();

// 全局优雅降级：避免 D1 偶发配额超限或网络抖动时裸露白板 500
app.onError((err, c) => {
  const msg = String(err?.message || err || "");
  const isQuota = /7500|daily row read limit|exceeded/i.test(msg);
  if (c.req.path.startsWith("/api/")) {
    return c.json(
      {
        error: isQuota
          ? "Cloudflare D1 免费版今日读取配额已满，将在明日 08:00 (UTC 00:00) 自动重置"
          : "服务端临时异常，请稍后再试",
      },
      isQuota ? 503 : 500
    );
  }
  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>爱丽丝的茶会 · 暂时休整中</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#141320;color:#eceefa;font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;padding:20px}.box{max-width:460px;text-align:center;background:#1d1c2e;border:1px solid #323050;border-radius:20px;padding:38px 28px;box-shadow:0 16px 48px rgba(0,0,0,.45)}h1{margin:10px 0 8px;font-size:1.35rem}p{color:#a1a0bd;font-size:.92rem;line-height:1.7;margin:0 0 20px}a{display:inline-block;padding:9px 20px;border-radius:10px;background:#8b7cff;color:#fff;text-decoration:none;font-weight:700}</style></head><body><div class="box"><div style="font-size:3rem">🍵</div><h1>${isQuota ? "今天的红茶喝光啦" : "茶会稍微打了个盹"}</h1><p>${isQuota ? "由于今天访客/数据迁移非常热情，Cloudflare D1 免费版每日读取额度已用完。爱丽丝已经加装了强力边缘缓存，额度将于 <b>明天早上 08:00（UTC 00:00）</b> 自动恢复！" : "服务器遇到了一点小波动，请稍后刷新页面重试。"}</p><a href="javascript:location.reload()">刷新看看</a></div></body></html>`;
  return c.html(html, isQuota ? 503 : 500);
});

// 静态资源直通（Pages / Workers Assets 均兼容）
app.get("/assets/*", async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.notFound();
});

app.route("/api", apiRoutes);
app.route("/", publicRoutes);

app.notFound(async (c) => {
  if (c.env.ASSETS) {
    const assetRes = await c.env.ASSETS.fetch(c.req.raw);
    if (assetRes.status !== 404) return assetRes;
  }
  return c.redirect("/", 302);
});

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      (async () => {
        const settings = await getSiteSettings(env.DB);
        await syncBangumiToD1(env.DB, settings.bangumi_user_id);
      })()
    );
  },
};
