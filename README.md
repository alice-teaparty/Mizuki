# 爱丽丝的茶会 · 3.3.1

![林中茶会](./public/assets/sen-art00.webp)

[博客首页](https://blog.aliceteaparty.top/) · [配套 AstrBot 插件](https://github.com/alice-teaparty/astrbot_plugin_alice_blog)

这是一个基于 Hono、Cloudflare Pages Advanced Mode 和 D1 的动态博客。文章、留言、分类、独立页面和挂件保存在数据库中，发布内容不需要重新构建前端。

## 博客评论与爱丽丝的回信

配套插件 2.2.0 能按新评论编号增量检查留言。无需数据库迁移，博客端不会自行调用模型。三个新接口均使用原有管理认证。

- GET /api/v1/comments/inbox 首次只返回最新位置，带 after 时按主键向后读取一小批编号。
- GET /api/v1/comments/:id/context 返回已发布文章的开头和当前留言向上的公开对话，depth 可设为 0 到 12，不返回邮箱和 IP。
- POST /api/v1/comments/:id/reply-once 在同一批事务中检查并回复。已处理、被隐藏、被删除或不允许回信时返回 409。原手动补充回复接口仍可用。

## 阅读和管理

- 点击首页的台词框与爱丽丝对话，点击「窥视镜中」切换 SEN 100 与 SEN 000。按 Esc 退出。系统的减少动态效果偏好和页面上的演出开关都能关闭动态过渡。
- 用 Ctrl / Cmd + K 搜索，支持键盘选择、图片灯箱、阅读位置恢复、单栏阅读与日夜切换。文章支持 Markdown、目录、提示块、图注和 `#meme` 表情样式。
- `/admin` 提供概览、文章、留言、页面、挂件、友链和设置。支持关键词、分类与发布状态组合筛选。草稿不会进入公开列表、索引摘要或相邻文章导航。并发冲突时保留编辑器中的输入。
- 首页和侧栏可配置自定义挂件，独立页面地址为 `/p/<slug>`。HTML、CSS 和站点页头设置应仅交给可信管理员。群聊记忆、表情联动和通知管理在配套插件内。

### 日夜主题和轮播

白天的站点轮播配有茶杯题字、蒸汽、星芒、扑克牌微粒和打字机台词。夜间默认播放三组绘本插画。关闭调色板内的「夜间绘本」即可继续使用站点配置的轮播图。两种模式各自记住色相，支持五种预设、手动滑块、恢复默认和跟随系统。调色板中的站点默认色相供尚未保存个人偏好的白天访客使用。后台外观与前台相互独立。

- 首页保留双侧栏和分类筛选，文章正文居中，最大宽度 860 像素。目录在正文内折叠。手机端可从调色板展开更多工具。
- 右上角调色板里的「夜间自动入镜」「全页乱码」「慢速演出」「夜间绘本」「阅读乱码」默认全开，各项选择保存在当前浏览器中。白天沿用站点轮播，每张至少停留 15 秒，长台词会延长停留时间。白天手动翻页会暂停轮播，夜间绘本独立播放。
- 夜间绘本就绪约 4 秒后入镜。按默认慢速，约第 8 秒客人消失，台词和题字开始出错。约第 15 秒，画面短暂错位后，黑脸、红眼、血色花饰、头像与全页乱码一起切换。约第 23 秒文字恢复，显出「奈亚的茶会」。约第 29 秒短暂错位后回到原画，再翻到下一页。
- 主故障持续 300–420 毫秒，前后两次较短。每轮的错位方向、横纹位置和断续节奏有细微差异。慢速每轮约 32 秒，普通速度约 25 秒。滚到文章列表和页脚仍会继续，回到顶部接着当前一幕。乱码期间保留长标题和摘要的原有高度。所有变化都在浏览器里完成，循环只使用本地计时和站点静态资源。
- 要只在点击时入镜，关闭「夜间自动入镜」。要保留首页原文，关闭「全页乱码」，在文章页这个开关叫「首页乱码」。绘本左下角可以暂停演出。按 Esc、点「返回茶会」或「恢复文字」只跳过本轮。已升级的浏览器保留原有选择，3.1.0 曾把临时跳过存成关闭记录，首次迁移时只清除此旧记录一次。
- 夜间文章有独立的「阅读乱码」开关。默认约 6 秒后边缘浮现墨迹，约第 8 秒正文逐行变化，停留片刻后反向退墨。原文完整显示约 22 秒后再开始下一轮。按 Esc 或点「恢复文字」可跳过当轮。需要单次体验整页变化，可点调色板中的「预览本页全屏乱码」。
- 阅读乱码使用贴合每行原文的装饰层。滚动时只绘制视口附近的文字，保留原稿、换行和复制内容，避开链接、代码、表格和输入框。选中文字、写留言、打开搜索或灯箱时还原正文。白天、专注阅读、关闭动态演出或系统要求减少动态效果时暂停自动演出。
- 进入 `/admin`，在概览点击「首页轮播图」，或在「设置」顶部编辑。选择桌面或手机，添加、替换、移动、移除图片，再保存该端。支持 `/assets/` 路径和完整图片直链，建议使用 HTTPS。手机端对应 ≤768 像素。每端最多 40 张，地址最长 2048 个字符。清空后仍显示台词和主题背景，选「恢复原图」可取回最初的四张图片。
- 插件 WebUI 还可以通过已配置的图床选取本机静态图。爱丽丝用 `blog_manage_banner` 管理同一组数据。三处都检查当前端的版本号，409 时保留本地输入，核对最新顺序后再保存。

## 安装和迁移

从 3.0 或 3.1 升级到 3.2 仅需发布代码和静态资源，无需执行任何数据库脚本。

1. 升级现有站点前保存 D1 导出、可恢复的代码版本及 Pages 部署 ID。确认当前数据库名和绑定，先在副本演练。不要将数据库、密钥或本地配置提交到仓库。
2. **已有 2.x 数据库只运行 [0002 增量迁移](./db/0002-reading-room.sql)**。全新空库先运行 [0001 初始化](./db/0001-initial.sql)，再运行 0002。完整执行 SQL 文件，保留触发器的 BEGIN / END 语句块。
3. 比对下方核验查询的两个结果，确认分类、标签和留言计数，检查外键。通过后发布 3.x，再更新 AstrBot 插件。升级不会重写历史稿件或站点配置。
4. 若需要降级，先回退调用新接口的插件与 Pages 部署。旧版仍可用增量迁移后的业务表。确需移除派生数据时再运行 [回滚脚本](./db/rollback/0002.sql)，它保留发布凭据表以便安全重试。回滚前再次备份，避免覆盖期间的新数据。

```sql
SELECT published, words, views, comments FROM site_state WHERE id=1;
SELECT COUNT(*), COALESCE(SUM(word_count),0), COALESCE(SUM(views),0),
       (SELECT COUNT(*) FROM comments WHERE status='approved') FROM posts WHERE draft=0;
SELECT kind, COUNT(*) AS labels, SUM(n) AS associations FROM label_counts GROUP BY kind;
PRAGMA foreign_key_check;
```

### 构建与测试

建议使用 Node 24。测试使用 Node 内置 SQLite 和合成数据，无需生产凭据。单独构建可用 `npm run build`。

```sh
npm ci
npm test
node tests/fixture.mjs --serve
```

本地演示监听 `http://127.0.0.1:41783`。测试数据保存在内存中，进程退出后清空。演示服务禁止外部资源和真实追番同步。可与插件测试环境联合运行。安装 Python Playwright 和 Chromium 后，另开终端依次执行以下测试。

- `python tests/browser_theme.py` 验证导航、配色、轮播、动效偏好、多种屏宽及正文中心线。
- `python tests/browser_loop.py` 验证三轮绘本、滚动到横幅下方、日夜切换、旧设置兼容、暂停恢复和跨页清理。
- `python tests/browser_reading.py` 验证正文多轮变化、滚动和重排、选字与留言、独立开关、字体加载失败和跨页清理。

### Cloudflare Pages

- 构建命令为 `npm ci && npm run build`，发布目录为 `dist`。`scripts/build-pages.mjs` 将 Hono 入口打包成 `dist/_worker.js` 并复制 `public` 中的资源。
- 在 Pages 中配置名为 `DB` 的 D1 绑定和加密变量 `API_KEY`。插件配置中的 `api_key` 与该变量一致。独立部署时请调整站点地址、个人信息、素材和服务配置。
- `wrangler.jsonc` 提供独立 Worker 的设置。Pages 的 Git 部署与独立 Worker 各自管理绑定和触发方式。后台可手动同步 Bangumi，仅在取得完整、无重复且非空的收藏列表后才用批处理替换旧数据。

## 缓存、写入和扩展

- `site_state` 记录统计和内容版本，`post_labels`、`label_counts` 用于精确筛选及计数。触发器随内容写入更新派生表。阅读数变化独立累计，不重建全文索引。手工批量导入后可再次执行 0002 进行派生数据重建。
- 页面使用构建号和内容版本区分缓存。边缘副本有效期为 1 小时，浏览器重新验证。访问新版本时不会误用旧一代页面。发布前端资源时同步更新 `src/lib/version.ts` 和包版本。
- `POST /api/v1/posts` 支持 `Idempotency-Key` 请求头或 `request_id` 字段。显式标识有效期为 7 天，省略时以内容摘要防重 10 分钟。同标识更换正文返回 409。首次创建返回 201，重复请求返回 200 并标明 `duplicate`。
- 更新文章传入读取时的 `expected_updated_at`。发生 409 时重新获取原稿，比对后再保存。`GET /api/v1/posts` 支持 `q`、`category`、`tag`、`status=draft|published`、`include_draft=1` 和分页参数。
- 新页面在 `src/views` 编写视图，在 `src/routes/public.ts` 注册路由。数据访问集中在 `src/lib/db.ts`，外部收藏同步在 `src/lib/bangumi.ts`。新增影响页面的数据源时，为对应业务表添加版本触发器和迁移回滚测试。
- 首页绘本由 `src/views/storybook.ts` 输出，演出、题字与乱码使用 `public/assets/storybook.js`、`storybook.css` 和 `tea-room.css`。阅读页的独立计时和逐行绘制在 `public/assets/reading-ink.js` 中。演出全部在浏览器内完成，不轮询数据库。其余页面和后台场景逻辑在 `public/assets/scene.css`、`mirror.js`。配套插件的 `pages/dashboard` 有对应资源。题字使用 Ma Shan Zheng、ZCOOL XiaoWei 和 Berkshire Swash 的本地字体子集，许可见 `public/assets/OFL-*.txt`。

### D1 用量与故障恢复

- 公开页面通过一条索引查询读取内容版本，再复用缓存。文章上下篇使用发布时间及 ID 联合索引。高频分类和标签走派生表，空路径、未知资源、静态文件、登录页与管理健康检查不会查询 D1。
- 新的中文子串搜索仍有扫描成本。相同内容版本、关键词与条数的检索在同一实例内合并并缓存两分钟。不要在生产站反复遍历全部文章或标签做回归测试。
- 达到日读写上限会返回 HTTP 503、`Retry-After` 与明确的 `D1_READ_QUOTA` 或 `D1_WRITE_QUOTA`，预计重置时间为 UTC 零点，即北京时间 08:00。写入受限时允许阅读并暂停非必要计数。读取受限时短暂抑制重复请求。不会自动回放旧版页面，以免显示已经撤下的内容。
- 需要临时只读副本时，独立核验公开快照、隐藏写入口并设置失效时间。不要将数据库导出或整站快照提交到仓库。恢复时依次核验数据结构、版本行、后台统计与少量公开页面，再恢复写入口。仅检查 `health` 无法确认数据库已恢复。
- 场景、管理面板配色和轮播编辑器分别使用 `mirror.js`、`appearance.js`、`carousel.js` 及配套样式。配套插件部署独立的资源副本。变更时一起测试并同步。

## 管理接口

管理请求使用 `Authorization: Bearer <API_KEY>`。

- `GET /api/v1/health` / `GET /api/v1/stats` — 健康检查与全站统计
- `GET|POST /api/v1/posts`、`GET|PUT|DELETE /api/v1/posts/:slug`、`GET /api/v1/posts/search` — 文章全量管理
- `GET /api/v1/comments`、`POST /api/v1/comments/:id/reply`、`DELETE /api/v1/comments/:id` — 评论巡查与博主回复
- `GET|POST /api/v1/pages`、`DELETE /api/v1/pages/:slug` — 自定义页面管理
- `GET|POST /api/v1/widgets`、`DELETE /api/v1/widgets/:key` — 自定义模块管理
- `GET|PUT /api/v1/settings` — 站点设置热更新。为兼容原有客户端，旧接口提交空轮播数组仍恢复默认图
- `GET /api/v1/banners` — 获取桌面和手机的 `items`、`defaults`、`version` 和 `limit`
- `PUT /api/v1/banners/:device` — 设备为 `desktop` 或 `mobile`。传当前 `version` 和 `action`。`add` 与 `replace` 接受 `url`，编号 `index` 从 1 开始。`move` 使用目标位置 `to`，`delete` 移除指定项，`reset` 恢复默认，`save` 以 `items` 保存整组。只有此接口的空数组代表禁用该端图片。版本过期返回 409
- `GET|POST /api/v1/friends`、`DELETE /api/v1/friends/:id` — 友链管理
- `POST /api/v1/anime/sync` — 同步 Bangumi 追番

配套 AstrBot 插件：[alice-teaparty/astrbot_plugin_alice_blog](https://github.com/alice-teaparty/astrbot_plugin_alice_blog)
