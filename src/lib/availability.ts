export type Quota = 'read' | 'write';
const cooldowns = new WeakMap<D1Database, { read: number; write: number }>();

// 7500 is also returned for unrelated D1 errors. Only an explicit daily quota
// message may place public traffic on cooldown. Admin reads can check recovery.
export function quotaOf(error: unknown): Quota | null {
  const cause = error instanceof Error ? error.cause : undefined;
  const text = [error, cause].map(String).join(' ');
  if (/daily (?:row )?read(?:s| rows)? (?:quota|limit)|daily (?:limit|quota) (?:for |of )?(?:D1 )?rows read/i.test(text)) return 'read';
  if (/daily (?:row )?writ(?:e|es|ten)(?: rows)? (?:quota|limit)|daily (?:limit|quota) (?:for |of )?(?:D1 )?rows written/i.test(text)) return 'write';
  return null;
}

export function nextReset(now = Date.now()): number {
  return (Math.floor(now / 86_400_000) + 1) * 86_400_000;
}

export function recordLimit(db: D1Database, kind: Quota): void {
  const state = cooldowns.get(db) || { read: 0, write: 0 };
  state[kind] = Math.min(nextReset(), Date.now() + 90_000);
  cooldowns.set(db, state);
}

export function cooling(db: D1Database, write = false): Quota | null {
  const state = cooldowns.get(db);
  if (!state) return null;
  const now = Date.now();
  if (state.read <= now) state.read = 0;
  if (state.write <= now) state.write = 0;
  if (!state.read && !state.write) cooldowns.delete(db);
  if (state.read) return 'read';
  if (write && state.write) return 'write';
  return null;
}

export function failureInfo(kind: Quota | null) {
  if (!kind) return { error: '服务暂时不可用，请稍后重试。', code: 'SERVER_ERROR' };
  const reset = new Date(nextReset());
  const date = reset.toISOString().slice(0, 10);
  const error = kind === 'read' ? '今日读取额度已用完' : '今日写入额度已用完，请保留未提交的修改';
  return {
    error: `${error}，预计于北京时间 ${date} 08:00 恢复。`,
    code: kind === 'read' ? 'D1_READ_QUOTA' : 'D1_WRITE_QUOTA',
    retryAt: reset.toISOString(),
  };
}
