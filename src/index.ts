import { Hono } from "hono";
import { getSiteSettings, syncBangumiToD1 } from "./lib/db";
import type { Env } from "./lib/types";
import { apiRoutes } from "./routes/api";
import { publicRoutes } from "./routes/public";

const app = new Hono<{ Bindings: Env }>();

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
