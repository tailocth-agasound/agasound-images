#!/usr/bin/env node
/**
 * scripts/build-data.mjs
 *
 * Đọc toàn bộ các tệp nội dung dưới content/** và sinh lại các tệp JSON tổng hợp
 * đúng đường dẫn & cấu trúc hiện tại để website www.agasound.com.vn tải trong bước prebuild.
 *
 * - Tự động bỏ qua các mục có "published": false.
 * - Sắp xếp theo trường "order" tăng dần.
 * - Tự động tính lại các trường "count" và cập nhật trường "updated" (YYYY-MM-DD).
 *
 * Tùy chọn:
 *   node scripts/build-data.mjs           -> sinh lại tất cả tệp tổng hợp
 *   node scripts/build-data.mjs --verify  -> sinh lại và đối chiếu sâu (deep-compare, bỏ qua "updated") với git main
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CONTENT_DIR = path.join(ROOT_DIR, 'content');

const NOI_DUNG_CATS = ['loa', 'cong-suat', 'xu-ly-tin-hieu', 'micro', 'mixer', 'phu-kien'];
const TODAY = new Date().toISOString().slice(0, 10);

function readJson(fullPath) {
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

function writeJson(relPath, data) {
  const full = path.join(ROOT_DIR, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function loadCollection(subdir) {
  const dir = path.join(CONTENT_DIR, subdir);
  if (!fs.existsSync(dir)) return [];
  const items = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const data = readJson(path.join(dir, entry.name));
    if (data.published === false) continue;
    Object.defineProperty(data, '_fileStem', {
      value: entry.name.replace(/\.json$/i, ''),
      enumerable: false,
      configurable: true,
    });
    items.push(data);
  }
  items.sort((a, b) => {
    const oa = typeof a.order === 'number' ? a.order : Number.MAX_SAFE_INTEGER;
    const ob = typeof b.order === 'number' ? b.order : Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    const da = typeof a.date === 'string' ? a.date : '';
    const db = typeof b.date === 'string' ? b.date : '';
    if (da && db && da !== db) return db.localeCompare(da);
    return String(a.slug || a.key || a.id || '').localeCompare(String(b.slug || b.key || b.id || ''));
  });
  return items;
}

function buildImageSlot(slot, lang) {
  if (!slot || !slot.src) return undefined;
  const out = { src: slot.src };
  if (slot.alt?.[lang] !== undefined) out.alt = slot.alt[lang];
  if (slot.title?.[lang] !== undefined) out.title = slot.title[lang];
  if (slot.width !== undefined) out.width = slot.width;
  if (slot.height !== undefined) out.height = slot.height;
  if (Array.isArray(slot.srcset) && slot.srcset.length > 0) {
    const matchesCurrentSrc = slot.srcset.some((entry) => entry?.src === slot.src);
    if (matchesCurrentSrc) {
      out.srcset = slot.srcset;
    }
  }
  return out;
}

const VI_CAT_TO_EN = {
  loa: 'speakers',
  'cong-suat': 'amplifiers',
  'xu-ly-tin-hieu': 'signal-processing',
  micro: 'microphones',
  mixer: 'mixers',
  'phu-kien': 'accessories',
};

const VI_SERIES_TO_EN = {
  'line-array': 'line-array-speakers',
  matrix: 'matrix-speakers',
  'loa-full': 'full-range-speakers',
  sub: 'subwoofers',
  'loa-lien-cong-suat': 'active-speakers',
  'thuong-mai': 'commercial-speakers',
  'cong-suat': 'power-amplifiers',
  'vang-so-dsp': 'signal-processors',
  'xu-ly-ma-tran': 'matrix-processors',
  'chong-hu': 'feedback-suppressors',
  'quan-ly-nguon': 'power-management',
  'micro-khong-day': 'wireless-microphones',
  'micro-hoi-thao': 'conference-microphones',
  mixer: 'mixers',
  'phu-kien-treo-loa-line-array': 'line-array-rigging',
  'phu-kien-lap-dat': 'installation-accessories',
  'tai-nghe-kiem-am': 'in-ear-monitors',
};

const VI_SERIES_BASE_PATH = {
  'line-array': '/san-pham/loa/loa-line-array',
  matrix: '/san-pham/loa/loa-matrix',
  'loa-full': '/san-pham/loa/loa-full',
  sub: '/san-pham/loa/loa-sieu-tram',
  'loa-lien-cong-suat': '/san-pham/loa/loa-lien-cong-suat',
  'thuong-mai': '/san-pham/loa/loa-cot-treo-tuong-thuong-mai',
  'cong-suat': '/san-pham/cong-suat',
  'vang-so-dsp': '/san-pham/xu-ly-tin-hieu/vang-so-dsp',
  'xu-ly-ma-tran': '/san-pham/xu-ly-tin-hieu/xu-ly-ma-tran',
  'chong-hu': '/san-pham/xu-ly-tin-hieu/chong-hu',
  'quan-ly-nguon': '/san-pham/xu-ly-tin-hieu/quan-ly-nguon',
  'micro-khong-day': '/san-pham/micro/micro-khong-day',
  'micro-hoi-thao': '/san-pham/micro/micro-hoi-thao',
  mixer: '/san-pham/mixer',
  'phu-kien-treo-loa-line-array': '/san-pham/phu-kien/phu-kien-treo-loa-line-array',
  'phu-kien-lap-dat': '/san-pham/phu-kien/phu-kien-lap-dat',
  'tai-nghe-kiem-am': '/san-pham/phu-kien/tai-nghe-kiem-am',
};

const EN_SERIES_BASE_PATH = {
  'line-array-speakers': '/en/products/speakers/line-array-speakers',
  'matrix-speakers': '/en/products/speakers/matrix-speakers',
  'full-range-speakers': '/en/products/speakers/full-range-speakers',
  subwoofers: '/en/products/speakers/subwoofers',
  'active-speakers': '/en/products/speakers/active-speakers',
  'commercial-speakers': '/en/products/speakers/commercial-speakers',
  'power-amplifiers': '/en/products/amplifiers',
  'signal-processors': '/en/products/signal-processing/dsp-processors',
  'matrix-processors': '/en/products/signal-processing/matrix-processors',
  'feedback-suppressors': '/en/products/signal-processing/feedback-suppressors',
  'power-management': '/en/products/signal-processing/power-management',
  'wireless-microphones': '/en/products/microphones/wireless-microphones',
  'conference-microphones': '/en/products/microphones/conference-microphones',
  mixers: '/en/products/mixers',
  'line-array-rigging': '/en/products/accessories/line-array-rigging',
  'installation-accessories': '/en/products/accessories/installation-accessories',
  'in-ear-monitors': '/en/products/accessories/in-ear-monitors',
};

function extractYoutubeId(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const patterns = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube(?:-nocookie)?\.com\/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m?.[1]) return m[1];
  }
  return trimmed;
}

const NEWS_CAT_VI_TO_EN = {
  'tin-tuc-su-kien': 'news-events',
  'an-pham-truyen-thong': 'publications',
};

const NEWS_CAT_NAMES_VI = {
  'tin-tuc-su-kien': 'Tin tức & sự kiện',
  'an-pham-truyen-thong': 'Ấn phẩm truyền thông',
};

const NEWS_CAT_NAMES_EN = {
  'news-events': 'News & Events',
  publications: 'Publications',
};

const PROJ_CAT_VI_TO_EN = {
  bar: 'bars',
  ktv: 'ktv',
  'nha-hang-quan-bar': 'restaurant-bar',
  'van-hoa-du-lich': 'culture-tourism',
  'khach-san': 'hotels',
  'sanh-tiec': 'banquet-halls',
  'co-quan-doanh-nghiep': 'government-corporate',
};

const PROJ_CAT_EN_NAMES = {
  bars: 'Bar & Club',
  ktv: 'KTV',
  'restaurant-bar': 'Restaurants & Bars',
  'culture-tourism': 'Culture & Tourism',
  hotels: 'Hotels',
  'banquet-halls': 'Banquet Halls',
  'government-corporate': 'Government & Corporate',
};

function slugifyHeading(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'muc';
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readLocalImageDimensions(rawSrc) {
  if (!rawSrc || typeof rawSrc !== 'string' || /^https?:\/\//i.test(rawSrc)) return null;
  let rel = rawSrc.trim().replace(/^\/+/, '');
  if (rel.startsWith('img/')) rel = rel.slice(4);
  let decoded = rel;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    decoded = rel;
  }
  const full = path.join(ROOT_DIR, decoded);
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
  try {
    const buf = fs.readFileSync(full);
    // PNG: signature + IHDR
    if (buf.length >= 24 && buf.toString('ascii', 1, 4) === 'PNG') {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    // WebP: RIFF....WEBP
    if (buf.length >= 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X' && buf.length >= 30) {
        const w = 1 + buf.readUIntLE(24, 3);
        const h = 1 + buf.readUIntLE(27, 3);
        return { width: w, height: h };
      }
      if (chunk === 'VP8 ' && buf.length >= 30) {
        const w = buf.readUInt16LE(26) & 0x3fff;
        const h = buf.readUInt16LE(28) & 0x3fff;
        return { width: w, height: h };
      }
      if (chunk === 'VP8L' && buf.length >= 25) {
        const bits = buf.readUInt32LE(21);
        const w = (bits & 0x3fff) + 1;
        const h = ((bits >> 14) & 0x3fff) + 1;
        return { width: w, height: h };
      }
    }
    // JPEG: scan SOF0/SOF1/SOF2
    if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
      let offset = 2;
      while (offset + 9 < buf.length) {
        if (buf[offset] !== 0xff) break;
        const marker = buf[offset + 1];
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          return { width: buf.readUInt16BE(offset + 7), height: buf.readUInt16BE(offset + 5) };
        }
        const len = buf.readUInt16BE(offset + 2);
        if (len < 2) break;
        offset += 2 + len;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeHref(rawUrl) {
  const cleaned = String(rawUrl || '').trim();
  if (!cleaned) return '';
  if (/^(https?:\/\/|\/|#|mailto:|tel:)/i.test(cleaned)) {
    return cleaned;
  }
  return '';
}

function normalizeBodyImageSrc(rawUrl) {
  const cleaned = String(rawUrl || '').trim();
  if (!cleaned) return '';
  if (/^(javascript|data|vbscript):/i.test(cleaned)) return '';
  if (cleaned.startsWith('/uploads/')) return `/img${cleaned}`;
  if (cleaned.startsWith('/img/') || cleaned.startsWith('/images/')) return cleaned;
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  return `/img/${cleaned.replace(/^\/+/, '')}`;
}

function renderSafeImgTag(rawAlt, rawSrc, rawTitle) {
  const src = normalizeBodyImageSrc(rawSrc);
  if (!src) return '';
  const alt = escapeHtml(rawAlt || '');
  const titleAttr = rawTitle ? ` title="${escapeHtml(rawTitle)}"` : '';
  const dims = readLocalImageDimensions(rawSrc);
  const dimAttrs = dims ? ` width="${dims.width}" height="${dims.height}"` : '';
  return `<img src="${escapeHtml(src)}" alt="${alt}"${titleAttr}${dimAttrs} loading="lazy" decoding="async" />`;
}

function renderSafeYoutubeIframe(ytId) {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(ytId)) return '';
  return `<p class="cms-video-embed"><iframe src="https://www.youtube-nocookie.com/embed/${ytId}" title="Video YouTube" width="560" height="315" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></p>`;
}

function extractYoutubeEmbedFromLine(line) {
  const trimmed = line.trim();
  // {{youtube: URL or ID}}
  const shortcode = trimmed.match(/^\{\{\s*youtube\s*:\s*([^}]+)\}\}$/i);
  if (shortcode) {
    const id = extractYoutubeId(shortcode[1]);
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
  }
  // Raw <iframe ... src="...youtube..."></iframe>
  const iframeMatch = trimmed.match(/^<iframe\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*(?:<\/iframe>)?$/i);
  if (iframeMatch && /youtube(?:-nocookie)?\.com|youtu\.be/i.test(iframeMatch[1])) {
    const id = extractYoutubeId(iframeMatch[1]);
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
  }
  // Bare YouTube URL on its own line
  if (/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/\S+$/i.test(trimmed)) {
    const id = extractYoutubeId(trimmed);
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
  }
  return '';
}

function renderInlineMarkdown(rawText) {
  // Strip any raw dangerous blocks first
  let safe = String(rawText || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '');

  const placeholders = [];
  const stash = (html) => {
    const idx = placeholders.length;
    placeholders.push(html);
    return `\u0000PH${idx}\u0000`;
  };

  // 1. Inline images ![alt](url "title")
  safe = safe.replace(
    /!\[([^\]]*)\]\(\s*([^\s)]+)(?:\s+"([^"]*)")?\s*\)/g,
    (_, alt, url, title) => {
      const img = renderSafeImgTag(alt, url, title);
      return img ? stash(img) : '';
    }
  );

  // 2. Links [label](url)
  safe = safe.replace(
    /\[([^\]]+)\]\(\s*([^\s)]+)(?:\s+"([^"]*)")?\s*\)/g,
    (_, label, url, title) => {
      const href = sanitizeHref(url);
      if (!href) return escapeHtml(label);
      const isExt = /^https?:\/\//i.test(href);
      const extAttrs = isExt ? ' target="_blank" rel="noopener noreferrer"' : '';
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
      return stash(`<a href="${escapeHtml(href)}"${titleAttr}${extAttrs}>${escapeHtml(label)}</a>`);
    }
  );

  // Escape all remaining characters
  safe = escapeHtml(safe);

  // 3. Bold **text** or __text__
  safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  safe = safe.replace(/__([^_]+)__/g, '<strong>$1</strong>');

  // 4. Italic *text* or _text_
  safe = safe.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
  safe = safe.replace(/(^|[^_\w])_([^_]+)_(?![_\w])/g, '$1<em>$2</em>');

  // Restore stashed safe HTML tokens
  safe = safe.replace(/\u0000PH(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] ?? '');
  return safe;
}

/**
 * Strict build-time Markdown -> Sanitized HTML converter.
 * Allowed output tags ONLY: h2, h3, h4, p, ul, ol, li, a, strong, em, br, img, iframe (youtube-nocookie.com only).
 */
function markdownToSafeHtml(rawMarkdown) {
  if (!rawMarkdown || typeof rawMarkdown !== 'string') {
    return { html: '', headings: [], wordCount: 0, readingMinutes: 1 };
  }
  const normalized = rawMarkdown
    .replace(/\r\n?/g, '\n')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');

  const lines = normalized.split('\n');
  const blocks = [];
  const headings = [];
  const usedHeadingIds = new Set();

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // YouTube embed on its own line
    const ytId = extractYoutubeEmbedFromLine(trimmed);
    if (ytId) {
      blocks.push(renderSafeYoutubeIframe(ytId));
      i += 1;
      continue;
    }

    // Headings (# / ## -> h2, ### -> h3, #### -> h4)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const rawLevel = headingMatch[1].length;
      const level = rawLevel <= 2 ? 2 : rawLevel;
      const cleanText = headingMatch[2].replace(/\s+#+$/, '').trim();
      const rendered = renderInlineMarkdown(cleanText);
      if (level === 2) {
        let id = slugifyHeading(cleanText);
        let suffix = 2;
        while (usedHeadingIds.has(id)) {
          id = `${slugifyHeading(cleanText)}-${suffix}`;
          suffix += 1;
        }
        usedHeadingIds.add(id);
        headings.push({ id, text: cleanText });
        blocks.push(`<h2 id="${id}">${rendered}</h2>`);
      } else {
        blocks.push(`<h${level}>${rendered}</h${level}>`);
      }
      i += 1;
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(lines[i].trim().replace(/^[-*+]\s+/, ''))}</li>`);
        i += 1;
      }
      blocks.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
        i += 1;
      }
      blocks.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Standalone image line
    const standaloneImg = trimmed.match(/^!\[([^\]]*)\]\(\s*([^\s)]+)(?:\s+"([^"]*)")?\s*\)$/);
    if (standaloneImg) {
      const imgTag = renderSafeImgTag(standaloneImg[1], standaloneImg[2], standaloneImg[3]);
      if (imgTag) blocks.push(`<p>${imgTag}</p>`);
      i += 1;
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        /^#{1,4}\s+/.test(cur) ||
        /^[-*+]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        extractYoutubeEmbedFromLine(cur) ||
        /^!\[([^\]]*)\]\(\s*([^\s)]+)(?:\s+"([^"]*)")?\s*\)$/.test(cur)
      ) {
        break;
      }
      paraLines.push(renderInlineMarkdown(cur));
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push(`<p>${paraLines.join('<br />')}</p>`);
    }
  }

  // Final allowlist verification pass
  const ALLOWED_TAGS = new Set(['h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'a', 'strong', 'em', 'br', 'img', 'iframe']);
  const sanitizedHtml = blocks.join('\n').replace(/<\/?([a-zA-Z0-9-]+)\b([^>]*)>/g, (full, tag, attrs) => {
    const lower = tag.toLowerCase();
    if (!ALLOWED_TAGS.has(lower)) return '';
    if (lower === 'iframe' && !full.startsWith('</')) {
      const srcMatch = attrs.match(/\bsrc="([^"]+)"/i);
      if (!srcMatch || !/^https:\/\/www\.youtube-nocookie\.com\/embed\/[a-zA-Z0-9_-]{11}$/.test(srcMatch[1])) {
        return '';
      }
    }
    return full;
  });

  const plainText = sanitizedHtml
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const wordCount = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;
  const readingMinutes = Math.max(1, Math.round(wordCount / 220));

  return { html: sanitizedHtml, headings, wordCount, readingMinutes };
}

function readJsonIfExists(relPath) {
  const full = path.join(ROOT_DIR, relPath);
  if (!fs.existsSync(full)) return null;
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch {
    return null;
  }
}

function normalizeUrlPath(p) {
  if (!p || typeof p !== 'string') return '';
  const clean = p.split('#')[0].split('?')[0].trim();
  if (!clean) return '';
  const withSlash = clean.startsWith('/') ? clean : `/${clean}`;
  return withSlash === '/' ? '/' : withSlash.replace(/\/+$/, '').toLowerCase();
}

function mergeAutoRedirects(newPairs) {
  const redirectsContentPath = path.join(CONTENT_DIR, 'cai-dat', 'chuyen-huong.json');
  let doc = { redirects: [] };
  if (fs.existsSync(redirectsContentPath)) {
    try {
      const parsed = readJson(redirectsContentPath);
      if (parsed && Array.isArray(parsed.redirects)) doc = parsed;
    } catch {
      doc = { redirects: [] };
    }
  }
  if (!newPairs || newPairs.length === 0) return doc;

  let changed = false;
  const list = [...doc.redirects];

  for (const { from, to } of newPairs) {
    const cleanFrom = normalizeUrlPath(from);
    const cleanTo = normalizeUrlPath(to);
    if (!cleanFrom || !cleanTo || cleanFrom === cleanTo) continue;

    // Prevent loops: remove any existing redirect starting from cleanTo -> cleanFrom
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (normalizeUrlPath(list[i].from) === cleanTo && normalizeUrlPath(list[i].to) === cleanFrom) {
        list.splice(i, 1);
        changed = true;
      }
    }

    // Collapse redirect chains: any existing A -> cleanFrom becomes A -> cleanTo (max 1 hop)
    for (const entry of list) {
      if (normalizeUrlPath(entry.to) === cleanFrom && normalizeUrlPath(entry.from) !== cleanTo) {
        entry.to = cleanTo;
        changed = true;
      }
    }

    const existing = list.find((entry) => normalizeUrlPath(entry.from) === cleanFrom);
    if (existing) {
      if (normalizeUrlPath(existing.to) !== cleanTo) {
        existing.to = cleanTo;
        changed = true;
      }
    } else {
      list.push({
        from: cleanFrom,
        to: cleanTo,
        status: 301,
        reason: 'auto-url-change',
        createdAt: TODAY,
      });
      changed = true;
    }
  }

  const nextDoc = { redirects: list };
  if (changed) {
    fs.mkdirSync(path.dirname(redirectsContentPath), { recursive: true });
    fs.writeFileSync(redirectsContentPath, `${JSON.stringify(nextDoc, null, 2)}\n`, 'utf8');
    console.log(`[build-data] Auto-appended ${newPairs.length} 301 redirect(s) to content/cai-dat/chuyen-huong.json.`);
  }
  return nextDoc;
}

function buildSeriesFilter(products, template, isEn) {
  const activeModels = products.filter((p) => !p.isSeriesOverview);
  const subOrder = [];
  const subMap = new Map();

  for (const grp of template || []) {
    const entry = {
      subcategory: grp.subcategory,
      seriesOrder: (grp.series || []).map((s) => s.slug),
      seriesNames: new Map((grp.series || []).map((s) => [s.slug, s.name])),
      counts: new Map(),
    };
    subOrder.push(grp.subcategory);
    subMap.set(grp.subcategory, entry);
  }

  for (const p of activeModels) {
    const sub = p.series;
    const ps = p.productSeries;
    if (!sub || !ps?.slug) continue;
    if (!subMap.has(sub)) {
      const entry = {
        subcategory: sub,
        seriesOrder: [],
        seriesNames: new Map(),
        counts: new Map(),
      };
      subOrder.push(sub);
      subMap.set(sub, entry);
    }
    const grp = subMap.get(sub);
    if (!grp.seriesNames.has(ps.slug)) {
      grp.seriesOrder.push(ps.slug);
      grp.seriesNames.set(ps.slug, ps.name || ps.slug);
    }
    grp.counts.set(ps.slug, (grp.counts.get(ps.slug) ?? 0) + 1);
  }

  const result = [];
  for (const sub of subOrder) {
    const grp = subMap.get(sub);
    const series = [];
    for (const sSlug of grp.seriesOrder) {
      const cnt = grp.counts.get(sSlug) ?? 0;
      if (cnt > 0) {
        series.push({
          slug: sSlug,
          name: grp.seriesNames.get(sSlug) || sSlug,
          count: cnt,
        });
      }
    }
    if (series.length > 0 || !isEn) {
      if (series.length > 0) {
        result.push({ subcategory: sub, series });
      }
    }
  }
  return result;
}

function stripUpdatedDeep(val) {
  if (Array.isArray(val)) return val.map(stripUpdatedDeep);
  if (val && typeof val === 'object') {
    const out = {};
    for (const k of Object.keys(val).sort()) {
      if (k === 'updated') continue;
      out[k] = stripUpdatedDeep(val[k]);
    }
    return out;
  }
  return val;
}

function findFirstDiff(a, b, trail = '$') {
  if (a === b) return null;
  if (typeof a !== typeof b || a === null || b === null) {
    return `${trail}: expected ${JSON.stringify(a)?.slice(0, 120)} vs actual ${JSON.stringify(b)?.slice(0, 120)}`;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    return `${trail}: array mismatch`;
  }
  if (Array.isArray(a)) {
    if (a.length !== b.length) {
      return `${trail}: length ${a.length} vs ${b.length}`;
    }
    for (let i = 0; i < a.length; i += 1) {
      const d = findFirstDiff(a[i], b[i], `${trail}[${i}]`);
      if (d) return d;
    }
    return null;
  }
  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  if (JSON.stringify(keysA) !== JSON.stringify(keysB)) {
    const missing = keysA.filter((k) => !keysB.includes(k));
    const extra = keysB.filter((k) => !keysA.includes(k));
    return `${trail}: keys mismatch (missing=[${missing.join(',')}], extra=[${extra.join(',')}])`;
  }
  for (const k of keysA) {
    const d = findFirstDiff(a[k], b[k], `${trail}.${k}`);
    if (d) return d;
  }
  return null;
}

function buildAll() {
  const meta = readJson(path.join(CONTENT_DIR, '_meta', 'containers.json'));
  const outputs = new Map();

  // Snapshot previous URLs on disk to auto-detect URL changes -> 301 redirects
  const prevViProducts = readJsonIfExists('san-pham/san-pham.json')?.products ?? [];
  const prevEnProducts = readJsonIfExists('en/products.json')?.products ?? [];
  const prevCategories = readJsonIfExists('san-pham/danh-muc/seo-danh-muc.json')?.categories ?? [];
  const prevViProjects = readJsonIfExists('du-an/du-an.json')?.projects ?? [];
  const prevEnProjects = readJsonIfExists('en/projects.json')?.projects ?? [];
  const prevViNews = readJsonIfExists('tin-tuc/tin-tuc.json')?.posts ?? [];
  const prevEnNews = readJsonIfExists('en/news.json')?.posts ?? [];

  const prevProdViUrl = new Map(prevViProducts.map((p) => [p.slug, p.url]));
  const prevProdEnUrl = new Map(prevEnProducts.map((p) => [p.viSlug || p.slug, p.url]));
  const prevCatViPath = new Map(prevCategories.map((c) => [c.key, c.vi?.path]));
  const prevCatEnPath = new Map(prevCategories.map((c) => [c.key, c.en?.path]));
  const prevProjViUrl = new Map(
    prevViProjects.map((p) => [p.slug, p.seo?.canonicalPath || `/du-an/${p.category}/${p.slug}`])
  );
  const prevProjEnUrl = new Map(
    prevEnProjects.map((p) => [p.viSlug || p.slug, p.seo?.canonicalPath || `/en/projects/${p.category}/${p.slug}`])
  );
  const prevNewsViUrl = new Map(
    prevViNews.map((p) => [p.slug, p.seo?.canonicalPath || `/tin-tuc/${p.category}/${p.slug}`])
  );
  const prevNewsEnUrl = new Map(
    prevEnNews.map((p) => [p.viSlug || p.slug, p.seo?.canonicalPath || `/en/news/${p.category}/${p.slug}`])
  );
  const detectedRedirects = [];

  // 1. Products -> san-pham/san-pham.json, en/products.json, san-pham/noi-dung/*.json, san-pham/video-san-pham.json
  const productItems = loadCollection('san-pham');
  const slugToEnSlug = new Map(productItems.map((p) => [p.slug, p.enSlug || p.slug]));
  const viProducts = [];
  const enProducts = [];
  const noiDungBuckets = Object.fromEntries(NOI_DUNG_CATS.map((c) => [c, {}]));
  const videosOut = { ...(meta.videos?.examples || {}) };

  for (const item of productItems) {
    const resolvedEnCategory = item.enCategory || VI_CAT_TO_EN[item.category] || item.category;
    const resolvedEnSeries = item.enSeries || VI_SERIES_TO_EN[item.series] || item.series;
    const viBasePath = VI_SERIES_BASE_PATH[item.series] || `/san-pham/${item.category}`;
    const enBasePath = EN_SERIES_BASE_PATH[resolvedEnSeries] || `/en/products/${resolvedEnCategory}`;
    const resolvedEnSlug = item.enSlug || item.slug;

    const resolvedViUrl = item.url?.vi?.trim() || `${viBasePath}/${item.slug}`;
    const resolvedEnUrl = item.url?.en?.trim() || `${enBasePath}/${resolvedEnSlug}`;
    const resolvedAlternate =
      item.alternate?.vi && item.alternate?.en
        ? item.alternate
        : { vi: resolvedViUrl, en: resolvedEnUrl };

    const oldViUrl = prevProdViUrl.get(item.slug);
    if (oldViUrl && normalizeUrlPath(oldViUrl) !== normalizeUrlPath(resolvedViUrl)) {
      detectedRedirects.push({ from: oldViUrl, to: resolvedViUrl });
    }
    const oldEnUrl = prevProdEnUrl.get(item.slug);
    if (oldEnUrl && normalizeUrlPath(oldEnUrl) !== normalizeUrlPath(resolvedEnUrl)) {
      detectedRedirects.push({ from: oldEnUrl, to: resolvedEnUrl });
    }

    const viImages = {};
    const enImages = {};
    for (const slot of ['cover', 'feature', 'spec']) {
      if (item.images?.[slot]) {
        const viS = buildImageSlot(item.images[slot], 'vi');
        const enS = buildImageSlot(item.images[slot], 'en');
        if (viS) viImages[slot] = viS;
        if (enS) enImages[slot] = enS;
      }
    }
    if (Array.isArray(item.images?.gallery) && item.images.gallery.length > 0) {
      viImages.gallery = item.images.gallery
        .map((g) => buildImageSlot(g, 'vi'))
        .filter(Boolean);
      enImages.gallery = item.images.gallery
        .map((g) => buildImageSlot(g, 'en'))
        .filter(Boolean);
    }

    const viCompat = Array.isArray(item.compatibleProductSlugs)
      ? item.compatibleProductSlugs
      : item.compatibleProductSlugs?.vi;
    const enCompat = Array.isArray(item.compatibleProductSlugs)
      ? item.compatibleProductSlugs.map((s) => slugToEnSlug.get(s) || s)
      : item.compatibleProductSlugs?.en ??
        (Array.isArray(viCompat) && viCompat.length > 0
          ? viCompat.map((s) => slugToEnSlug.get(s) || s)
          : undefined);

    const viSeo = item.seo?.vi
      ? {
          ...item.seo.vi,
          ...(item.seo.vi.canonicalPath ? {} : { canonicalPath: resolvedViUrl }),
        }
      : undefined;
    const enSeo = item.seo?.en
      ? {
          ...item.seo.en,
          ...(item.seo.en.canonicalPath ? {} : { canonicalPath: resolvedEnUrl }),
        }
      : undefined;

    const viProd = {
      slug: item.slug,
      name: item.name?.vi,
      model: item.model,
      category: item.category,
      series: item.series,
      ...(item.seriesName?.vi !== undefined ? { seriesName: item.seriesName.vi } : {}),
      ...(item.type?.vi !== undefined ? { type: item.type.vi } : {}),
      url: resolvedViUrl,
      images: viImages,
      seo: viSeo,
      ...(item.source !== undefined ? { source: item.source } : {}),
      alternate: resolvedAlternate,
      ...(item.productSeries !== undefined ? { productSeries: item.productSeries } : {}),
      ...(item.featured === true ? { featured: true } : {}),
      ...(item.highlights?.vi !== undefined ? { highlights: item.highlights.vi } : {}),
      ...(item.cardSpecs?.vi !== undefined ? { specs: item.cardSpecs.vi } : {}),
      ...(item.addedBy !== undefined ? { addedBy: item.addedBy } : {}),
      ...(item.isSeriesOverview !== undefined ? { isSeriesOverview: item.isSeriesOverview } : {}),
      ...(item.seriesModels?.vi !== undefined ? { seriesModels: item.seriesModels.vi } : {}),
      ...(item.highlight?.vi !== undefined ? { highlight: item.highlight.vi } : {}),
      ...(item.catalogPage !== undefined ? { catalogPage: item.catalogPage } : {}),
      ...(viCompat !== undefined ? { compatibleProductSlugs: viCompat } : {}),
    };
    viProducts.push(viProd);

    if (item.enSlug || item.name?.en) {
      const enProd = {
        slug: resolvedEnSlug,
        viSlug: item.slug,
        name: item.name?.en,
        model: item.model,
        category: resolvedEnCategory,
        series: resolvedEnSeries,
        ...(item.seriesName?.en !== undefined ? { seriesName: item.seriesName.en } : {}),
        ...(item.type?.en !== undefined ? { type: item.type.en } : {}),
        url: resolvedEnUrl,
        alternate: resolvedAlternate,
        images: enImages,
        ...(item.imageTextLanguage !== undefined ? { imageTextLanguage: item.imageTextLanguage } : {}),
        seo: enSeo,
        ...(item.shortDescription?.en !== undefined ? { shortDescription: item.shortDescription.en } : {}),
        ...(item.productSeries !== undefined ? { productSeries: item.productSeries } : {}),
        ...(item.featured === true ? { featured: true } : {}),
        ...(item.highlights?.en !== undefined ? { highlights: item.highlights.en } : {}),
        ...(item.cardSpecs?.en !== undefined ? { specs: item.cardSpecs.en } : {}),
        ...(item.isSeriesOverview !== undefined ? { isSeriesOverview: item.isSeriesOverview } : {}),
        ...(item.seriesModels?.en !== undefined ? { seriesModels: item.seriesModels.en } : {}),
        ...(item.highlight?.en !== undefined ? { highlight: item.highlight.en } : {}),
        ...(item.catalogPage !== undefined ? { catalogPage: item.catalogPage } : {}),
        ...(enCompat !== undefined ? { compatibleProductSlugs: enCompat } : {}),
      };
      enProducts.push(enProd);
    }

    const hasRealContent =
      item.hasContentEntry === true ||
      Boolean(
        item.overview?.vi?.trim() ||
          item.overview?.en?.trim() ||
          (Array.isArray(item.features) && item.features.length > 0) ||
          (Array.isArray(item.specs) && item.specs.length > 0)
      );
    if (hasRealContent) {
      const ndCat = item.contentCategory || item.category;
      if (!noiDungBuckets[ndCat]) noiDungBuckets[ndCat] = {};
      const ndEntry = {
        model: item.contentModel ?? item.model,
        overview: item.overview,
        features: item.features,
        specs: item.specs,
        ...(item.seo?.content !== undefined ? { seo: item.seo.content } : {}),
        ...(item.contentSource !== undefined ? { source: item.contentSource } : {}),
      };
      noiDungBuckets[ndCat][item.slug] = ndEntry;
    }

    if (Array.isArray(item.video) && item.video.length > 0) {
      const normalizedVideos = item.video
        .map((v) => {
          if (typeof v === 'string') {
            const id = extractYoutubeId(v);
            return id ? { youtubeId: id } : null;
          }
          if (!v || typeof v !== 'object') return null;
          const id = extractYoutubeId(v.youtubeId || v.url || '');
          if (!id) return null;
          return {
            ...v,
            youtubeId: id,
          };
        })
        .filter(Boolean);
      if (normalizedVideos.length > 0) {
        videosOut[item.slug] = normalizedVideos;
      }
    }
  }

  const viProductsCount = viProducts.length;
  const enProductsCount = enProducts.length;

  outputs.set('san-pham/san-pham.json', {
    imageBase: meta.products.vi.imageBase,
    updated: TODAY,
    count: viProductsCount,
    products: viProducts,
    seriesFilter: buildSeriesFilter(viProducts, meta.products.vi.seriesFilterTemplate, false),
  });

  outputs.set('en/products.json', {
    imageBase: meta.products.en.imageBase,
    updated: TODAY,
    language: meta.products.en.language,
    count: enProductsCount,
    products: enProducts,
    seriesFilter: buildSeriesFilter(enProducts, meta.products.en.seriesFilterTemplate, true),
  });

  for (const cat of NOI_DUNG_CATS) {
    const bucket = noiDungBuckets[cat] || {};
    outputs.set(`san-pham/noi-dung/${cat}.json`, {
      _huongDan: meta.noiDung[cat]._huongDan,
      category: meta.noiDung[cat].category,
      count: Object.keys(bucket).length,
      products: bucket,
    });
  }

  outputs.set('san-pham/video-san-pham.json', {
    updated: TODAY,
    huongDan: meta.videos.huongDan,
    videos: videosOut,
  });

  // 2. Categories -> seo-danh-muc.json, anh-the-danh-muc.json, danh-muc-mixer.json
  const categoryItems = loadCollection('danh-muc');
  for (const c of categoryItems) {
    const oldVi = prevCatViPath.get(c.key);
    if (oldVi && c.vi?.path && normalizeUrlPath(oldVi) !== normalizeUrlPath(c.vi.path)) {
      detectedRedirects.push({ from: oldVi, to: c.vi.path });
    }
    const oldEn = prevCatEnPath.get(c.key);
    if (oldEn && c.en?.path && normalizeUrlPath(oldEn) !== normalizeUrlPath(c.en.path)) {
      detectedRedirects.push({ from: oldEn, to: c.en.path });
    }
  }
  const seoCategories = categoryItems.map((c) => ({
    key: c.key,
    parent: c.parent,
    vi: c.vi,
    en: c.en,
    ...(c.banner ? { banner: c.banner } : {}),
  }));
  outputs.set('san-pham/danh-muc/seo-danh-muc.json', {
    _huongDan: meta.categorySeo._huongDan,
    updated: TODAY,
    count: seoCategories.length,
    categories: seoCategories,
  });

  const phuKienCat = categoryItems.find((c) => c.key === 'phu-kien');
  const mixerCat = categoryItems.find((c) => c.key === 'mixer');
  outputs.set('san-pham/danh-muc/anh-the-danh-muc.json', {
    updated: TODAY,
    phuKienCard: phuKienCat?.cardImage,
    mixerCard: mixerCat?.cardImage,
  });

  const mixerModelCount = viProducts.filter((p) => p.category === 'mixer').length;
  outputs.set('san-pham/danh-muc/danh-muc-mixer.json', {
    updated: TODAY,
    category: mixerCat?.mixerCategory?.category || 'mixer',
    count: mixerModelCount,
    vi: mixerCat?.mixerCategory?.vi,
    en: mixerCat?.mixerCategory?.en,
  });

  // 3. Projects -> du-an/du-an.json, en/projects.json
  const projectItems = loadCollection('du-an');
  const viProjects = [];
  const enProjects = [];
  const viProjCatCounts = new Map();
  const enProjCatCounts = new Map();

  for (const item of projectItems) {
    const slug = (item.slug || item._fileStem || '').trim();
    const enCat = item.enCategory || PROJ_CAT_VI_TO_EN[item.category] || item.category;
    const hasEn = Boolean(item.title?.en?.trim() || item.enSlug?.trim());
    const enSlug = hasEn ? (item.enSlug?.trim() || slug) : '';
    const viCanonicalPath = `/du-an/${item.category}/${slug}`;
    const enCanonicalPath = hasEn ? `/en/projects/${enCat}/${enSlug}` : undefined;

    const oldProjVi = prevProjViUrl.get(item._fileStem) || prevProjViUrl.get(slug);
    if (oldProjVi && normalizeUrlPath(oldProjVi) !== normalizeUrlPath(viCanonicalPath)) {
      detectedRedirects.push({ from: oldProjVi, to: viCanonicalPath });
    }
    if (hasEn && enCanonicalPath) {
      const oldProjEn = prevProjEnUrl.get(item._fileStem) || prevProjEnUrl.get(slug);
      if (oldProjEn && normalizeUrlPath(oldProjEn) !== normalizeUrlPath(enCanonicalPath)) {
        detectedRedirects.push({ from: oldProjEn, to: enCanonicalPath });
      }
    }

    const resolvedAlternate = hasEn ? { vi: viCanonicalPath, en: enCanonicalPath } : undefined;

    // Support gallery items (src + alt) for CMS-created projects while keeping existing images/imageAlts untouched
    let images = item.images;
    let sizes = item.sizes;
    let imageAltsVi = item.imageAlts?.vi;
    let imageAltsEn = item.imageAlts?.en;
    if ((!Array.isArray(images) || images.length === 0) && Array.isArray(item.gallery) && item.gallery.length > 0) {
      images = item.gallery.map((g) => g?.src).filter(Boolean);
      sizes = item.gallery
        .filter((g) => g?.src)
        .map((g) => {
          const dims = readLocalImageDimensions(g.src);
          return dims ? [dims.width, dims.height] : [1280, 960];
        });
      imageAltsVi = item.gallery.filter((g) => g?.src).map((g) => g?.alt?.vi || item.title?.vi || '');
      imageAltsEn = item.gallery.filter((g) => g?.src).map((g) => g?.alt?.en || item.title?.en || '');
    }

    const viRich = item.body?.vi?.trim() ? markdownToSafeHtml(item.body.vi) : null;
    const enRich = hasEn && item.body?.en?.trim() ? markdownToSafeHtml(item.body.en) : null;
    const productsUsed = Array.isArray(item.productsUsed) && item.productsUsed.length > 0 ? item.productsUsed : undefined;

    const viSeo = item.seo?.vi
      ? {
          ...item.seo.vi,
          canonicalPath: viCanonicalPath,
        }
      : {
          title: item.title?.vi,
          metaDescription: item.summary?.vi,
          canonicalPath: viCanonicalPath,
        };

    viProjCatCounts.set(item.category, (viProjCatCounts.get(item.category) ?? 0) + 1);
    viProjects.push({
      slug,
      title: item.title?.vi,
      location: item.location?.vi,
      category: item.category,
      date: item.date ?? '',
      summary: item.summary?.vi,
      images: images || [],
      sizes,
      seo: viSeo,
      h1: item.h1?.vi || item.title?.vi,
      summaryAuto: item.summaryAuto,
      imageAlts: imageAltsVi,
      coverAlt: item.coverAlt?.vi || imageAltsVi?.[0] || item.title?.vi,
      content: item.content?.vi,
      ...(viRich?.html ? { bodyHtml: viRich.html } : {}),
      ...(productsUsed ? { productsUsed } : {}),
      ...(resolvedAlternate ? { alternate: resolvedAlternate } : {}),
    });

    if (hasEn) {
      const enSeo = item.seo?.en
        ? {
            ...item.seo.en,
            canonicalPath: enCanonicalPath,
          }
        : {
            title: item.title?.en,
            metaDescription: item.summary?.en,
            canonicalPath: enCanonicalPath,
          };
      enProjCatCounts.set(enCat, (enProjCatCounts.get(enCat) ?? 0) + 1);
      enProjects.push({
        slug: enSlug,
        title: item.title?.en,
        location: item.location?.en,
        category: enCat,
        date: item.date ?? '',
        summary: item.summary?.en,
        images: images || [],
        sizes,
        seo: enSeo,
        h1: item.h1?.en || item.title?.en,
        summaryAuto: item.summaryAuto,
        imageAlts: imageAltsEn,
        coverAlt: item.coverAlt?.en || imageAltsEn?.[0] || item.title?.en,
        content: item.content?.en,
        ...(enRich?.html ? { bodyHtml: enRich.html } : {}),
        ...(productsUsed ? { productsUsed } : {}),
        alternate: resolvedAlternate,
        viSlug: slug,
        ...(item.enCategoryName !== undefined
          ? { categoryName: item.enCategoryName }
          : { categoryName: PROJ_CAT_EN_NAMES[enCat] || enCat }),
        ...(item.enSource !== undefined ? { source: item.enSource } : {}),
      });
    }
  }

  outputs.set('du-an/du-an.json', {
    imageBase: meta.projects.vi.imageBase,
    updated: TODAY,
    source: meta.projects.vi.source,
    categories: meta.projects.vi.categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      count: viProjCatCounts.get(c.slug) ?? 0,
    })),
    projects: viProjects,
    seoVersion: meta.projects.vi.seoVersion,
  });

  outputs.set('en/projects.json', {
    imageBase: meta.projects.en.imageBase,
    updated: TODAY,
    source: meta.projects.en.source,
    categories: meta.projects.en.categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      count: enProjCatCounts.get(c.slug) ?? 0,
      viSlug: c.viSlug,
    })),
    projects: enProjects,
    seoVersion: meta.projects.en.seoVersion,
    language: meta.projects.en.language,
  });

  // 4. News -> tin-tuc/tin-tuc.json, en/news.json
  const newsItems = loadCollection('tin-tuc');
  const viPosts = [];
  const enPosts = [];
  const viNewsCatCounts = new Map();
  const enNewsCatCounts = new Map();

  for (const item of newsItems) {
    const slug = (item.slug || item._fileStem || '').trim();
    const enCat = item.enCategory || NEWS_CAT_VI_TO_EN[item.category] || item.category;
    const hasEn = Boolean(item.title?.en?.trim() || item.enSlug?.trim());
    const enSlug = hasEn ? (item.enSlug?.trim() || slug) : '';
    const viCanonicalPath = `/tin-tuc/${item.category}/${slug}`;
    const enCanonicalPath = hasEn ? `/en/news/${enCat}/${enSlug}` : undefined;

    const oldNewsVi = prevNewsViUrl.get(item._fileStem) || prevNewsViUrl.get(slug);
    if (oldNewsVi && normalizeUrlPath(oldNewsVi) !== normalizeUrlPath(viCanonicalPath)) {
      detectedRedirects.push({ from: oldNewsVi, to: viCanonicalPath });
    }
    if (hasEn && enCanonicalPath) {
      const oldNewsEn = prevNewsEnUrl.get(item._fileStem) || prevNewsEnUrl.get(slug);
      if (oldNewsEn && normalizeUrlPath(oldNewsEn) !== normalizeUrlPath(enCanonicalPath)) {
        detectedRedirects.push({ from: oldNewsEn, to: enCanonicalPath });
      }
    }

    const resolvedAlternate = hasEn ? { vi: viCanonicalPath, en: enCanonicalPath } : undefined;

    const viRich = item.body?.vi?.trim() ? markdownToSafeHtml(item.body.vi) : null;
    const enRich = hasEn && item.body?.en?.trim() ? markdownToSafeHtml(item.body.en) : null;

    const viGallery =
      Array.isArray(item.gallery) && item.gallery.length > 0
        ? item.gallery
            .filter((g) => g?.src)
            .map((g) => {
              const dims = readLocalImageDimensions(g.src);
              return {
                src: g.src,
                alt: g.alt?.vi || item.title?.vi || '',
                width: g.width || dims?.width || 960,
                height: g.height || dims?.height || 640,
              };
            })
        : undefined;
    const enGallery =
      hasEn && Array.isArray(item.gallery) && item.gallery.length > 0
        ? item.gallery
            .filter((g) => g?.src)
            .map((g) => {
              const dims = readLocalImageDimensions(g.src);
              return {
                src: g.src,
                alt: g.alt?.en || g.alt?.vi || item.title?.en || '',
                width: g.width || dims?.width || 960,
                height: g.height || dims?.height || 640,
              };
            })
        : undefined;

    const relatedProducts =
      Array.isArray(item.relatedProducts) && item.relatedProducts.length > 0
        ? item.relatedProducts
        : undefined;

    const viCover = item.cover?.vi
      ? item.cover.vi
      : item.cover?.src
        ? {
            src: item.cover.src,
            alt: item.cover.alt?.vi || item.title?.vi || '',
            title: item.title?.vi || '',
            caption: item.cover.alt?.vi || '',
            width: readLocalImageDimensions(item.cover.src)?.width || 1200,
            height: readLocalImageDimensions(item.cover.src)?.height || 675,
          }
        : undefined;

    const viSeo = item.seo?.vi
      ? {
          ...item.seo.vi,
          canonicalPath: viCanonicalPath,
          ...(item.seo.vi.ogImage || !viCover?.src ? {} : { ogImage: viCover.src }),
          ...(item.seo.vi.ogImageAlt || !viCover?.alt ? {} : { ogImageAlt: viCover.alt }),
        }
      : {
          title: item.title?.vi,
          metaDescription: item.summary?.vi,
          canonicalPath: viCanonicalPath,
          ...(viCover?.src ? { ogImage: viCover.src, ogImageAlt: viCover.alt } : {}),
        };

    const viHeadings =
      Array.isArray(item.headings?.vi) && item.headings.vi.length > 0
        ? item.headings.vi
        : viRich?.headings ?? item.headings?.vi ?? [];

    const viWordCount =
      typeof item.wordCount?.vi === 'number' && item.wordCount.vi > 0
        ? item.wordCount.vi
        : viRich?.wordCount ?? item.wordCount?.vi ?? 0;

    const viReadingMinutes =
      typeof item.readingMinutes?.vi === 'number' && item.readingMinutes.vi > 0
        ? item.readingMinutes.vi
        : viRich?.readingMinutes ?? item.readingMinutes?.vi ?? 1;

    viNewsCatCounts.set(item.category, (viNewsCatCounts.get(item.category) ?? 0) + 1);
    viPosts.push({
      slug,
      category: item.category,
      categoryName: item.categoryName?.vi || NEWS_CAT_NAMES_VI[item.category] || item.category,
      title: item.title?.vi,
      summary: item.summary?.vi,
      date: item.date,
      author: item.author?.vi || 'Agasound Việt Nam',
      tags: item.tags?.vi ?? [],
      cover: viCover,
      content: item.content?.vi ?? [],
      ...(viRich?.html ? { bodyHtml: viRich.html } : {}),
      ...(viGallery ? { gallery: viGallery } : {}),
      ...(relatedProducts ? { relatedProducts } : {}),
      imageCount: item.imageCount ?? (viGallery ? viGallery.length : 0),
      source: item.source ?? { name: 'Agasound Việt Nam', url: '' },
      h1: item.h1?.vi || item.title?.vi,
      headings: viHeadings,
      seo: viSeo,
      wordCount: viWordCount,
      readingMinutes: viReadingMinutes,
      ...(resolvedAlternate ? { alternate: resolvedAlternate } : {}),
    });

    if (hasEn) {
      const enCover = item.cover?.en?.src
        ? item.cover.en
        : viCover
          ? {
              ...viCover,
              alt: item.cover?.en?.alt || item.cover?.alt?.en || item.title?.en || viCover.alt,
              title: item.cover?.en?.title || item.title?.en || viCover.title,
              caption: item.cover?.en?.caption || item.cover?.alt?.en || '',
            }
          : undefined;

      const enSeo = item.seo?.en
        ? {
            ...item.seo.en,
            canonicalPath: enCanonicalPath,
            ...(item.seo.en.ogImage || !enCover?.src ? {} : { ogImage: enCover.src }),
            ...(item.seo.en.ogImageAlt || !enCover?.alt ? {} : { ogImageAlt: enCover.alt }),
          }
        : {
            title: item.title?.en,
            metaDescription: item.summary?.en,
            canonicalPath: enCanonicalPath,
            ...(enCover?.src ? { ogImage: enCover.src, ogImageAlt: enCover.alt } : {}),
          };

      const enHeadings =
        Array.isArray(item.headings?.en) && item.headings.en.length > 0
          ? item.headings.en
          : enRich?.headings ?? item.headings?.en ?? [];

      const enWordCount =
        typeof item.wordCount?.en === 'number' && item.wordCount.en > 0
          ? item.wordCount.en
          : enRich?.wordCount ?? item.wordCount?.en ?? 0;

      const enReadingMinutes =
        typeof item.readingMinutes?.en === 'number' && item.readingMinutes.en > 0
          ? item.readingMinutes.en
          : enRich?.readingMinutes ?? item.readingMinutes?.en ?? 1;

      enNewsCatCounts.set(enCat, (enNewsCatCounts.get(enCat) ?? 0) + 1);
      enPosts.push({
        slug: enSlug,
        category: enCat,
        categoryName: item.categoryName?.en || NEWS_CAT_NAMES_EN[enCat] || enCat,
        title: item.title?.en,
        summary: item.summary?.en,
        date: item.date,
        author: item.author?.en || 'Agasound Vietnam',
        tags: item.tags?.en ?? [],
        cover: enCover,
        content: item.content?.en ?? [],
        ...(enRich?.html ? { bodyHtml: enRich.html } : {}),
        ...(enGallery ? { gallery: enGallery } : {}),
        ...(relatedProducts ? { relatedProducts } : {}),
        imageCount: item.imageCount ?? (enGallery ? enGallery.length : 0),
        source: item.source ?? { name: 'Agasound Vietnam', url: '' },
        h1: item.h1?.en || item.title?.en,
        headings: enHeadings,
        seo: enSeo,
        wordCount: enWordCount,
        readingMinutes: enReadingMinutes,
        viSlug: slug,
        alternate: resolvedAlternate,
      });
    }
  }

  outputs.set('tin-tuc/tin-tuc.json', {
    imageBase: meta.news.vi.imageBase,
    updated: TODAY,
    categories: meta.news.vi.categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      count: viNewsCatCounts.get(c.slug) ?? 0,
    })),
    posts: viPosts,
    seoVersion: meta.news.vi.seoVersion,
  });

  outputs.set('en/news.json', {
    imageBase: meta.news.en.imageBase,
    updated: TODAY,
    categories: meta.news.en.categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      count: enNewsCatCounts.get(c.slug) ?? 0,
    })),
    posts: enPosts,
    seoVersion: meta.news.en.seoVersion,
    language: meta.news.en.language,
  });

  // 5. Solutions -> giai-phap/giai-phap.json, en/solutions.json
  const solutionItems = loadCollection('giai-phap');
  const viSolutions = [];
  const enSolutions = [];
  for (const item of solutionItems) {
    viSolutions.push({
      order: item.order,
      slug: item.slug,
      name: item.name?.vi,
      title: item.title?.vi,
      alt: item.alt?.vi,
      image: item.image,
      width: item.width,
      height: item.height,
      srcset: item.srcset,
      sourceProject: item.sourceProject?.vi,
      kb: item.kb,
    });
    if (item.enSlug || item.name?.en) {
      enSolutions.push({
        order: item.order,
        slug: item.enSlug || item.slug,
        name: item.name?.en,
        title: item.title?.en,
        alt: item.alt?.en,
        image: item.image,
        width: item.width,
        height: item.height,
        srcset: item.srcset,
        sourceProject: item.sourceProject?.en,
        kb: item.kb,
        viSlug: item.slug,
        ...(item.enCaption !== undefined ? { caption: item.enCaption } : {}),
        ...(item.enUrl !== undefined ? { url: item.enUrl } : {}),
      });
    }
  }
  outputs.set('giai-phap/giai-phap.json', {
    imageBase: meta.solutions.vi.imageBase,
    updated: TODAY,
    solutions: viSolutions,
  });
  outputs.set('en/solutions.json', {
    imageBase: meta.solutions.en.imageBase,
    updated: TODAY,
    solutions: enSolutions,
    language: meta.solutions.en.language,
  });

  // 6. Process -> quy-trinh/quy-trinh.json, en/process.json
  const processItems = loadCollection('quy-trinh');
  const viSteps = [];
  const enSteps = [];
  for (const item of processItems) {
    viSteps.push({
      step: item.step,
      number: item.number,
      slug: item.slug,
      title: item.title?.vi,
      description: item.description?.vi,
      image: {
        src: item.image.src,
        srcset: item.image.srcset,
        sizes: item.image.sizes,
        width: item.image.width,
        height: item.image.height,
        alt: item.image.alt?.vi,
        title: item.image.title?.vi,
        ...(item.image.fileSizeKB !== undefined ? { fileSizeKB: item.image.fileSizeKB } : {}),
      },
    });
    if (item.enSlug || item.title?.en) {
      enSteps.push({
        step: item.step,
        number: item.number,
        slug: item.enSlug || item.slug,
        title: item.title?.en,
        description: item.description?.en,
        image: {
          src: item.image.src,
          srcset: item.image.srcset,
          sizes: item.image.sizes,
          width: item.image.width,
          height: item.image.height,
          alt: item.image.alt?.en,
          title: item.image.title?.en,
          ...(item.image.fileSizeKB !== undefined ? { fileSizeKB: item.image.fileSizeKB } : {}),
        },
      });
    }
  }
  outputs.set('quy-trinh/quy-trinh.json', {
    imageBase: meta.process.vi.imageBase,
    updated: TODAY,
    section: meta.process.vi.section,
    steps: viSteps,
    note: meta.process.vi.note,
  });
  outputs.set('en/process.json', {
    imageBase: meta.process.en.imageBase,
    updated: TODAY,
    section: meta.process.en.section,
    steps: enSteps,
    note: meta.process.en.note,
    language: meta.process.en.language,
  });

  // 7. Software -> phan-mem/phan-mem.json
  const swItems = loadCollection('phan-mem');
  outputs.set('phan-mem/phan-mem.json', {
    updated: TODAY,
    category: meta.software.category,
    files: swItems.map(({ published: _p, order: _o, ...rest }) => rest),
  });

  // 8. Banners -> banner/banner.json, tai-ve/banner-tai-ve.json
  const cleanBannerVariant = (variant) => {
    if (!variant || typeof variant !== 'object') return variant;
    const out = { ...variant };
    if (Array.isArray(out.srcset) && out.src) {
      const hasMatch = out.srcset.some((entry) => entry?.src === out.src);
      if (!hasMatch) {
        delete out.srcset;
      }
    }
    return out;
  };

  const bannerItems = loadCollection('banner');
  const homeSlides = [];
  const pageBanners = {};
  let taiVeBanner = null;

  for (const b of bannerItems) {
    const resolvedKind =
      b.kind ||
      (b.page === 'trang-chu'
        ? 'homeSlider'
        : b.page === 'tai-ve'
          ? 'downloadBanner'
          : 'pageBanner');
    const resolvedKey = b.key || (b.page && b.page !== 'trang-chu' ? b.page : undefined);
    const {
      id: _id,
      page: _page,
      kind: _k,
      key: _key,
      published: _p,
      order: _o,
      bannerJsonEntry,
      ...rest
    } = b;
    const normalizedRest = {
      ...rest,
      ...(rest.desktop ? { desktop: cleanBannerVariant(rest.desktop) } : {}),
      ...(rest.mobile ? { mobile: cleanBannerVariant(rest.mobile) } : {}),
    };

    if (resolvedKind === 'homeSlider') {
      homeSlides.push(normalizedRest);
    } else if (resolvedKind === 'pageBanner' && resolvedKey) {
      pageBanners[resolvedKey] = normalizedRest;
    } else if (resolvedKind === 'downloadBanner') {
      const targetKey = resolvedKey || 'tai-ve';
      pageBanners[targetKey] = bannerJsonEntry || { see: 'tai-ve/banner-tai-ve.json' };
      taiVeBanner = {
        updated: TODAY,
        ...normalizedRest,
      };
    }
  }

  outputs.set('banner/banner.json', {
    updated: TODAY,
    homeSlider: {
      interval: meta.banner.homeSliderInterval,
      slides: homeSlides,
    },
    pageBanners,
  });

  if (taiVeBanner) {
    outputs.set('tai-ve/banner-tai-ve.json', taiVeBanner);
  }

  // 9. Site settings (content/cai-dat/*.json -> settings/*.json)
  // First merge any auto-detected URL change 301 redirects into content/cai-dat/chuyen-huong.json
  if (detectedRedirects.length > 0) {
    mergeAutoRedirects(detectedRedirects);
  }
  const settingsDir = path.join(CONTENT_DIR, 'cai-dat');
  if (fs.existsSync(settingsDir)) {
    for (const entry of fs.readdirSync(settingsDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const data = readJson(path.join(settingsDir, entry.name));
      if (entry.name === 'nut-va-nhan.json' && Array.isArray(data.items)) {
        const stringsMap = {};
        for (const row of data.items) {
          if (row?.key) {
            stringsMap[row.key] = { vi: row.vi ?? '', en: row.en ?? '' };
          }
        }
        outputs.set(`settings/${entry.name}`, {
          updated: TODAY,
          languages: data.languages || ['vi', 'en'],
          default: data.default || 'vi',
          items: data.items,
          strings: stringsMap,
        });
      } else {
        outputs.set(`settings/${entry.name}`, {
          updated: TODAY,
          ...data,
        });
      }
    }
  }

  // 10. Static pages content (content/trang/*.json -> pages/*.json)
  const HOME_SECTION_IDS = [
    'slider',
    'stats',
    'about',
    'categories',
    'featuredProducts',
    'solutions',
    'whyChoose',
    'projects',
    'news',
    'cta',
  ];
  const pagesDir = path.join(CONTENT_DIR, 'trang');
  if (fs.existsSync(pagesDir)) {
    for (const entry of fs.readdirSync(pagesDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const data = readJson(path.join(pagesDir, entry.name));
      if (entry.name === 'trang-chu.json' && !Array.isArray(data.sections)) {
        const sections = [];
        for (const secId of HOME_SECTION_IDS) {
          const sec = data[secId];
          if (!sec || typeof sec !== 'object') continue;
          if (secId === 'stats') {
            const items = Array.isArray(sec.items) ? sec.items : [];
            const numAt = (idx, fb) => {
              const parsed = Number.parseInt(String(items[idx]?.number ?? ''), 10);
              return Number.isFinite(parsed) ? parsed : fb;
            };
            sections.push({
              id: 'stats',
              ...sec,
              stats: {
                foundedYear: numAt(0, 2012),
                isoCount: numAt(1, 3),
                europeanBrandsCount: numAt(2, 3),
                vietnamProjectsCount: String(items[3]?.number || '219+'),
              },
            });
          } else {
            sections.push({ id: secId, ...sec });
          }
        }
        sections.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
        outputs.set(`pages/${entry.name}`, {
          updated: TODAY,
          ...data,
          sections,
        });
      } else {
        outputs.set(`pages/${entry.name}`, {
          updated: TODAY,
          ...data,
        });
      }
    }
  }

  return outputs;
}

function validateOutputsBeforeWrite(outputs) {
  const errors = [];

  const checkDupSlugs = (label, items, keyFn) => {
    const seen = new Set();
    for (const item of items) {
      const k = keyFn(item);
      if (!k) {
        errors.push(`[${label}] Thiếu slug/key bắt buộc trên một mục đang hiển thị.`);
        continue;
      }
      if (seen.has(k)) {
        errors.push(`[${label}] Trùng slug/key "${k}".`);
      }
      seen.add(k);
    }
  };

  // Validate products
  const viProds = outputs.get('san-pham/san-pham.json');
  const enProds = outputs.get('en/products.json');
  if (!viProds || !Array.isArray(viProds.products) || viProds.products.length === 0) {
    errors.push('[san-pham] Danh sách sản phẩm VI rỗng.');
  } else {
    if (viProds.count !== viProds.products.length) {
      errors.push(`[san-pham] count (${viProds.count}) != products.length (${viProds.products.length}).`);
    }
    checkDupSlugs('san-pham VI', viProds.products, (p) => p.slug);
    for (const p of viProds.products) {
      if (!p.name || !p.category || !p.series) {
        errors.push(`[san-pham] "${p.slug}" thiếu name/category/series.`);
      }
    }
  }
  if (enProds && enProds.count !== enProds.products.length) {
    errors.push(`[en/products] count (${enProds.count}) != products.length (${enProds.products.length}).`);
  }

  // Validate categories
  const cats = outputs.get('san-pham/danh-muc/seo-danh-muc.json');
  if (!cats || !Array.isArray(cats.categories) || cats.categories.length === 0) {
    errors.push('[danh-muc] Danh mục sản phẩm rỗng.');
  } else if (cats.count !== cats.categories.length) {
    errors.push(`[danh-muc] count (${cats.count}) != categories.length (${cats.categories.length}).`);
  }

  // Validate news & projects
  const viNews = outputs.get('tin-tuc/tin-tuc.json');
  if (viNews && Array.isArray(viNews.posts)) {
    checkDupSlugs('tin-tuc VI', viNews.posts, (p) => p.slug);
    for (const p of viNews.posts) {
      if (!p.title || !p.category) {
        errors.push(`[tin-tuc] "${p.slug}" thiếu title hoặc category.`);
      }
    }
  }
  const viProjects = outputs.get('du-an/du-an.json');
  if (viProjects && Array.isArray(viProjects.projects)) {
    checkDupSlugs('du-an VI', viProjects.projects, (p) => p.slug);
    for (const p of viProjects.projects) {
      if (!p.title || !p.category) {
        errors.push(`[du-an] "${p.slug}" thiếu title hoặc category.`);
      }
    }
  }

  // Validate banners (both desktop and mobile required)
  const banners = outputs.get('banner/banner.json');
  if (banners?.homeSlider?.slides) {
    banners.homeSlider.slides.forEach((s, idx) => {
      if (!s?.desktop?.src || !s?.mobile?.src) {
        errors.push(`[banner] Home slide #${idx + 1} thiếu ảnh desktop hoặc mobile.`);
      }
    });
  }

  // Validate company settings
  const company = outputs.get('settings/cong-ty.json');
  if (!company?.brandName?.vi || !Array.isArray(company?.hotlines) || company.hotlines.length === 0) {
    errors.push('[cai-dat/cong-ty] Thiếu tên thương hiệu hoặc danh sách hotline.');
  }

  if (errors.length > 0) {
    console.error('\n[build-data] VALIDATION FAILED — KHÔNG ghi đè tệp tổng hợp để bảo vệ website live:');
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
}

function main() {
  const verify = process.argv.includes('--verify');
  const dryRun = process.argv.includes('--dry-run');
  let outputs;
  try {
    outputs = buildAll();
  } catch (err) {
    console.error('\n[build-data] LỖI ĐỌC / XỬ LÝ DỮ LIỆU — KHÔNG ghi đè tệp tổng hợp:');
    console.error(`  ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  validateOutputsBeforeWrite(outputs);

  if (!dryRun) {
    for (const [relPath, data] of outputs.entries()) {
      writeJson(relPath, data);
    }
  }

  console.log(`[build-data] Regenerated ${outputs.size} aggregated JSON files (updated=${TODAY}).`);

  if (verify) {
    console.log('\n=== DEEP-COMPARE VERIFICATION AGAINST main (ignoring "updated") ===');
    let failures = 0;
    let verifiedCount = 0;
    let newCount = 0;
    for (const [relPath, regenerated] of outputs.entries()) {
      let originalRaw = '';
      try {
        originalRaw = execFileSync('git', ['-C', ROOT_DIR, 'show', `main:${relPath}`], {
          encoding: 'utf8',
          maxBuffer: 50 * 1024 * 1024,
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch {
        console.log(`  [NEW]  ${relPath}`);
        newCount += 1;
        continue;
      }
      const original = JSON.parse(originalRaw);
      const diff = findFirstDiff(stripUpdatedDeep(original), stripUpdatedDeep(regenerated));
      if (diff) {
        console.error(`  [FAIL] ${relPath}: ${diff}`);
        failures += 1;
      } else {
        console.log(`  [PASS] ${relPath} (IDENTICAL)`);
        verifiedCount += 1;
      }
    }
    if (failures > 0) {
      console.error(`\n[build-data] VERIFICATION FAILED: ${failures} files differ.`);
      process.exit(1);
    }
    console.log(
      `\n[build-data] VERIFICATION PASSED: ${verifiedCount}/${verifiedCount} existing files IDENTICAL, ${newCount} new CMS files generated.`
    );
  }
}

main();
