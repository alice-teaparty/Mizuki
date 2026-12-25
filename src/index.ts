import { Hono } from "hono";
import { cooling, quotaOf, recordLimit } from "./lib/availability";
import { unavailable } from "./views/service";
import { getSiteSettings, syncBangumiToD1 } from "./lib/db";
import type { Env } from "./lib/types";
import { apiRoutes } from "./routes/api";
import { publicRoutes } from "./routes/public";

const app = new Hono<{ Bindings: Env }>();

app.onError((error, c) => {
  const kind = quotaOf(error);
  if (kind && c.env.DB && !c.req.path.startsWith("/api/v1/")) recordLimit(c.env.DB, kind);
  return unavailable(c.req.path.startsWith("/api/"), kind);
});

app.use("/api/public/*", async (c, next) => {
  const kind = cooling(c.env.DB, !["GET", "HEAD"].includes(c.req.method));
  if (kind) return unavailable(true, kind);
  await next();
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
  if (c.req.path.startsWith("/api/")) return c.json({ error: "接口不存在" }, 404);
  return c.text("Not found", 404);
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
