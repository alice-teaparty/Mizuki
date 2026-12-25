export const bannerKeys = ["desktop_banners", "mobile_banners"] as const;
export type BannerKey = (typeof bannerKeys)[number];
export const MAX_SLIDES = 40;
export const NO_SLIDES = '{"disabled":true}';
export const EMPTY_ART = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export function defaultSlides(key: BannerKey): string[] {
  const variant = key === "mobile_banners" ? "m" : "d";
  return [1, 2, 3, 4].map(n => `/assets/banner-${variant}${n}.webp`);
}

export function isImagePath(item: unknown): item is string {
  if (typeof item !== "string" || item.length > 2048 || /[\s\\\u0000-\u001f\u007f]/.test(item)) return false;
  const local = /^\/(?!\/).+/.test(item);
  if (!local && !/^https?:\/\/[^/]/i.test(item)) return false;
  try {
    const url = new URL(item, "https://blog.invalid");
    if (local) return url.pathname.startsWith("/assets/") && url.pathname.length > 8;
    return !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}

// Legacy /settings accepts a JSON string and treats [] as "restore". The
// carousel API can also explicitly remove the last image, independently per device.
export function parseSlides(input: unknown): string[] | null {
  if (typeof input === "string") {
    try { input = JSON.parse(input); } catch { return null; }
  }
  if (!Array.isArray(input) || input.length > MAX_SLIDES) return null;
  const list = input.map(item => typeof item === "string" ? item.trim() : item);
  return list.every(isImagePath) ? list : null;
}

export function configuredSlides(raw: string | undefined, key: BannerKey): string[] {
  if (raw === NO_SLIDES) return [];
  const usable = parseSlides(raw);
  return usable?.length ? usable : defaultSlides(key);
}

type Edit = Record<string, unknown>;

// Positions in both the UI and the model's tool are one-based.
export function editSlides(key: BannerKey, current: string[], edit: Edit):
  { items: string[] } | { error: string } {
  const next = [...current];
  const { action, index, to, url } = edit;
  const valid = (n: unknown, max = current.length): n is number =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= 1 && n <= max;
  const positionError = { error: "请先查看轮播列表，图片编号从 1 开始。" };
  const urlError = { error: "请填写有效的 /assets/ 站内图片路径或完整的图片网址。" };
  const sizeError = { error: `每端最多可设置 ${MAX_SLIDES} 张轮播图。` };
  if (action === "reset") return { items: defaultSlides(key) };
  if (action === "save") {
    if (!Array.isArray(edit.items)) return urlError;
    if (edit.items.length > MAX_SLIDES) return sizeError;
    const items = parseSlides(edit.items);
    return items ? { items } : urlError;
  }
  if (action === "add" || action === "replace") {
    if (typeof url !== "string" || !isImagePath(url.trim())) return urlError;
    if (action === "add") {
      if (next.length >= MAX_SLIDES) return sizeError;
      const at = index ?? next.length + 1;
      if (!valid(at, next.length + 1)) return positionError;
      next.splice(at - 1, 0, url.trim());
    } else {
      if (!valid(index)) return positionError;
      next[index - 1] = url.trim();
    }
  } else if (action === "delete") {
    if (!valid(index)) return positionError;
    next.splice(index - 1, 1);
  } else if (action === "move") {
    if (!valid(index) || !valid(to)) return positionError;
    next.splice(to - 1, 0, ...next.splice(index - 1, 1));
  } else {
    return { error: "请选择有效的轮播操作。" };
  }
  return { items: next };
}
