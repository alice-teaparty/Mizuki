import { Marked, type Tokens } from "marked";

export interface TocItem {
  depth: number;
  id: string;
  text: string;
}

export function escapeHtml(str: string): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function stripHtml(str: string): string {
  return String(str ?? "").replace(/<[^>]+>/g, "").trim();
}

export function countWords(md: string): { words: number; minutes: number } {
  const clean = md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*`_~\-|]/g, " ");
  const cjk = (clean.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
  const latin = (clean.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, " ").match(/[A-Za-z0-9]+/g) || []).length;
  const words = cjk + latin;
  const minutes = Math.max(1, Math.ceil(words / 380));
  return { words, minutes };
}

export function makeHeadingId(text: string, idx: number): string {
  const base = stripHtml(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 48);
  return base ? `${base}-${idx}` : `sec-${idx}`;
}

/**
 * 预处理 GitHub 风格 Callouts (> [!NOTE] / [!TIP] / [!IMPORTANT] / [!WARNING] / [!CAUTION])
 * 以及 :::note / :::tip 等 Mizuki 指令块，转换为结构化 HTML 提示框。
 */
function preprocessAdmonitions(md: string): string {
  // 1) :::type [title]\n...\n:::
  let out = md.replace(
    /^:::(note|tip|important|warning|caution|info)(?:[ \t]+([^\r\n]+))?\r?\n([\s\S]*?)^:::[ \t]*$/gm,
    (_m, type: string, title: string, body: string) => {
      const t = type.toLowerCase();
      const label = (title || t.toUpperCase()).trim();
      return `<div class="callout callout-${t}"><div class="callout-title">${escapeHtml(label)}</div><div class="callout-body">\n\n${body.trim()}\n\n</div></div>\n`;
    }
  );
  // 2) > [!TYPE]
  out = out.replace(
    /^>[ \t]*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*([^\r\n]*)\r?\n((?:>[^\r\n]*(?:\r?\n|$))*)/gm,
    (_m, type: string, customTitle: string, bodyLines: string) => {
      const t = type.toLowerCase();
      const label = (customTitle || type).trim();
      const body = bodyLines.replace(/^>[ \t]?/gm, "").trim();
      return `<div class="callout callout-${t}"><div class="callout-title">${escapeHtml(label)}</div><div class="callout-body">\n\n${body}\n\n</div></div>\n`;
    }
  );
  return out;
}

/**
 * 渲染 Markdown 为 HTML，支持：
 * - 自动提取目录 TOC
 * - 图注卡片 figure + figcaption（仿 atri.ren 沉浸图文体验：![alt](url "图注") 或 ![图注](url) 均自动渲染为精致图卡 + 灯箱）
 * - 自动识别表情包小图（带 #meme / #sticker 或 alt 含 表情/meme/sticker 时采用轻巧表情卡片样式）
 * - Callouts 提示框
 * - 代码块语言标签 + 一键复制按钮
 */
export function renderMarkdown(rawMd: string): { html: string; toc: TocItem[] } {
  const toc: TocItem[] = [];
  let headingCounter = 0;

  const marked = new Marked({
    gfm: true,
    breaks: true,
  });

  const renderer = new marked.Renderer();

  renderer.heading = function ({ tokens, depth }: Tokens.Heading) {
    const inner = this.parser.parseInline(tokens);
    const plain = stripHtml(inner);
    headingCounter += 1;
    const id = makeHeadingId(plain, headingCounter);
    if (depth >= 2 && depth <= 3) {
      toc.push({ depth, id, text: plain });
    }
    return `<h${depth} id="${escapeHtml(id)}" class="md-heading"><a class="heading-anchor" href="#${escapeHtml(id)}" aria-hidden="true">#</a>${inner}</h${depth}>\n`;
  };

  renderer.image = function ({ href, title, text }: Tokens.Image) {
    const safeHref = escapeHtml(href || "");
    const safeAlt = escapeHtml(text || "");
    const caption = (title || text || "").trim();
    const isMeme =
      /#(meme|sticker|emoji)\b/i.test(href || "") ||
      /^(表情|meme|sticker|emoji)[:：\s]/i.test(caption);
    const cleanCaption = caption.replace(/^(表情|meme|sticker|emoji)[:：\s]*/i, "");
    const cls = isMeme ? "post-figure post-figure-meme" : "post-figure";
    const capHtml = cleanCaption
      ? `<figcaption class="post-figcaption">${escapeHtml(cleanCaption)}</figcaption>`
      : "";
    return `<figure class="${cls}"><img src="${safeHref}" alt="${safeAlt}" loading="lazy" decoding="async" class="post-img" data-lightbox="true" />${capHtml}</figure>`;
  };

  renderer.paragraph = function ({ tokens }: Tokens.Paragraph) {
    const inner = this.parser.parseInline(tokens);
    // 如果段落里只有单个 figure，直接拆出 <p> 避免非法嵌套 <p><figure>
    if (/^\s*<figure class="post-figure[\s\S]*<\/figure>\s*$/.test(inner)) {
      return `${inner}\n`;
    }
    return `<p>${inner}</p>\n`;
  };

  renderer.code = function ({ text, lang }: Tokens.Code) {
    const language = (lang || "text").trim().split(/\s+/)[0];
    const safeLang = escapeHtml(language);
    const safeCode = escapeHtml(text);
    return `<div class="code-block"><div class="code-header"><span class="code-lang">${safeLang}</span><button type="button" class="code-copy-btn" data-copy-code>复制</button></div><pre><code class="language-${safeLang}">${safeCode}</code></pre></div>\n`;
  };

  renderer.link = function ({ href, title, tokens }: Tokens.Link) {
    const inner = this.parser.parseInline(tokens);
    const safeHref = escapeHtml(href || "#");
    const safeTitle = title ? ` title="${escapeHtml(title)}"` : "";
    const isExt = /^https?:\/\//i.test(href || "");
    const extAttrs = isExt ? ` target="_blank" rel="noopener noreferrer nofollow"` : "";
    return `<a href="${safeHref}"${safeTitle}${extAttrs}>${inner}</a>`;
  };

  renderer.table = function (token: Tokens.Table) {
    let header = "";
    for (const cell of token.header) {
      const align = cell.align ? ` style="text-align:${cell.align}"` : "";
      header += `<th${align}>${this.parser.parseInline(cell.tokens)}</th>`;
    }
    let body = "";
    for (const row of token.rows) {
      body += "<tr>";
      for (const cell of row) {
        const align = cell.align ? ` style="text-align:${cell.align}"` : "";
        body += `<td${align}>${this.parser.parseInline(cell.tokens)}</td>`;
      }
      body += "</tr>";
    }
    return `<div class="table-wrap"><table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>\n`;
  };

  const preprocessed = preprocessAdmonitions(rawMd || "");
  const html = marked.parse(preprocessed, { renderer }) as string;
  return { html, toc };
}
