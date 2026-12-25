interface Collection {
  subject_id?: number;
  subject?: { id?: number; name?: string; name_cn?: string; images?: Record<string, string>; eps?: number; score?: number };
  type: number;
  ep_status?: number;
  rate?: number;
  comment?: string;
}
const states = ["", "planned", "completed", "watching", "on_hold", "dropped"];
const limit = 50;
const maxPages = 40;
const insert = `INSERT INTO anime_items(title,cover,status,progress,total_episodes,rating,comment,link)
  SELECT value->>'$[0]', value->>'$[1]', value->>'$[2]', value->>'$[3]', value->>'$[4]', value->>'$[5]', value->>'$[6]', value->>'$[7]' FROM json_each(?)`;

// Fetch and verify the entire new snapshot before a single transactional D1 batch.
export async function syncBangumiToD1(db: D1Database, userId: string): Promise<number> {
  if (!userId?.trim()) throw new Error("未设置 Bangumi 用户名");
  const items = new Map<number, (string | number)[]>();
  let total: number | undefined;
  for (let page = 0; page < maxPages; page++) {
    const url = new URL("https://api.bgm.tv/v0/users/" + encodeURIComponent(userId) + "/collections");
    url.search = new URLSearchParams({ subject_type: "2", limit: String(limit), offset: String(items.size) }).toString();
    const resp = await fetch(url, {
      signal: AbortSignal.timeout(9000),
      headers: { "User-Agent": "AliceTeaPartyBlog/3.0 (https://blog.aliceteaparty.top)" },
    });
    if (!resp.ok) throw new Error("Bangumi HTTP " + resp.status);
    const data = (await resp.json()) as { total?: number; data?: Collection[] };
    if (!Array.isArray(data.data) || !Number.isSafeInteger(data.total) || !data.total || data.total < 1 ||
        data.total > maxPages * limit || (total !== undefined && data.total !== total) || !data.data.length) {
      throw new Error("收藏为空、超出同步上限或分页不完整");
    }
    total = data.total;
    for (const it of data.data) {
      const subject = it.subject;
      const id = subject?.id || it.subject_id;
      const name = subject?.name_cn || subject?.name;
      if (!subject || !id || !name || !states[it.type] || items.has(id)) throw new Error("收藏记录缺失或重复");
      const img = subject.images;
      items.set(id, [name, img?.large || img?.common || img?.medium || "", states[it.type],
        Number(it.ep_status || 0), Number(subject.eps || 0), Number(it.rate || subject.score || 0),
        String(it.comment || "").slice(0, 300), "https://bgm.tv/subject/" + id]);
    }
    if (items.size === total) break;
    if (items.size > total) throw new Error("收藏总数不符");
  }
  if (!total || items.size !== total) throw new Error("未获取完整收藏");
  const batch = [db.prepare("DELETE FROM anime_items")];
  const rows = [...items.values()];
  for (let i = 0; i < rows.length; i += limit) batch.push(db.prepare(insert).bind(JSON.stringify(rows.slice(i, i + limit))));
  await db.batch(batch);
  return rows.length;
}
