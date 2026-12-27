#!/usr/bin/env node
/**
 * scripts/build-data.mjs
 *
 * Đọc toàn bộ các tệp nội dung dưới content/** và sinh lại các tệp JSON tổng hợp
 * đúng đường dẫn & cấu trúc hiện tại để website agasound.vn tải trong bước prebuild.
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
    items.push(data);
  }
  items.sort((a, b) => {
    const oa = typeof a.order === 'number' ? a.order : Number.MAX_SAFE_INTEGER;
    const ob = typeof b.order === 'number' ? b.order : Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    return String(a.slug || a.key || a.id || '').localeCompare(String(b.slug || b.key || b.id || ''));
  });
  return items;
}

function buildImageSlot(slot, lang) {
  if (!slot) return undefined;
  const out = { src: slot.src };
  if (slot.alt?.[lang] !== undefined) out.alt = slot.alt[lang];
  if (slot.title?.[lang] !== undefined) out.title = slot.title[lang];
  if (slot.width !== undefined) out.width = slot.width;
  if (slot.height !== undefined) out.height = slot.height;
  if (slot.srcset !== undefined) out.srcset = slot.srcset;
  return out;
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

  // 1. Products -> san-pham/san-pham.json, en/products.json, san-pham/noi-dung/*.json, san-pham/video-san-pham.json
  const productItems = loadCollection('san-pham');
  const viProducts = [];
  const enProducts = [];
  const noiDungBuckets = Object.fromEntries(NOI_DUNG_CATS.map((c) => [c, {}]));
  const videosOut = { ...(meta.videos?.examples || {}) };

  for (const item of productItems) {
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

    const viProd = {
      slug: item.slug,
      name: item.name?.vi,
      model: item.model,
      category: item.category,
      series: item.series,
      ...(item.seriesName?.vi !== undefined ? { seriesName: item.seriesName.vi } : {}),
      ...(item.type?.vi !== undefined ? { type: item.type.vi } : {}),
      url: item.url?.vi,
      images: viImages,
      seo: item.seo?.vi,
      ...(item.source !== undefined ? { source: item.source } : {}),
      alternate: item.alternate,
      ...(item.productSeries !== undefined ? { productSeries: item.productSeries } : {}),
      ...(item.highlights?.vi !== undefined ? { highlights: item.highlights.vi } : {}),
      ...(item.cardSpecs?.vi !== undefined ? { specs: item.cardSpecs.vi } : {}),
      ...(item.addedBy !== undefined ? { addedBy: item.addedBy } : {}),
      ...(item.isSeriesOverview !== undefined ? { isSeriesOverview: item.isSeriesOverview } : {}),
      ...(item.seriesModels?.vi !== undefined ? { seriesModels: item.seriesModels.vi } : {}),
      ...(item.highlight?.vi !== undefined ? { highlight: item.highlight.vi } : {}),
      ...(item.catalogPage !== undefined ? { catalogPage: item.catalogPage } : {}),
      ...(item.compatibleProductSlugs?.vi !== undefined
        ? { compatibleProductSlugs: item.compatibleProductSlugs.vi }
        : {}),
    };
    viProducts.push(viProd);

    if (item.enSlug || item.name?.en) {
      const enProd = {
        slug: item.enSlug || item.slug,
        viSlug: item.slug,
        name: item.name?.en,
        model: item.model,
        category: item.enCategory || item.category,
        series: item.enSeries || item.series,
        ...(item.seriesName?.en !== undefined ? { seriesName: item.seriesName.en } : {}),
        ...(item.type?.en !== undefined ? { type: item.type.en } : {}),
        url: item.url?.en,
        alternate: item.alternate,
        images: enImages,
        ...(item.imageTextLanguage !== undefined ? { imageTextLanguage: item.imageTextLanguage } : {}),
        seo: item.seo?.en,
        ...(item.shortDescription?.en !== undefined ? { shortDescription: item.shortDescription.en } : {}),
        ...(item.productSeries !== undefined ? { productSeries: item.productSeries } : {}),
        ...(item.highlights?.en !== undefined ? { highlights: item.highlights.en } : {}),
        ...(item.cardSpecs?.en !== undefined ? { specs: item.cardSpecs.en } : {}),
        ...(item.isSeriesOverview !== undefined ? { isSeriesOverview: item.isSeriesOverview } : {}),
        ...(item.seriesModels?.en !== undefined ? { seriesModels: item.seriesModels.en } : {}),
        ...(item.highlight?.en !== undefined ? { highlight: item.highlight.en } : {}),
        ...(item.catalogPage !== undefined ? { catalogPage: item.catalogPage } : {}),
        ...(item.compatibleProductSlugs?.en !== undefined
          ? { compatibleProductSlugs: item.compatibleProductSlugs.en }
          : {}),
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
      videosOut[item.slug] = item.video;
    }
  }

  const activeViModelCount = viProducts.filter((p) => !p.isSeriesOverview).length;
  const activeEnModelCount = enProducts.filter((p) => !p.isSeriesOverview).length;

  outputs.set('san-pham/san-pham.json', {
    imageBase: meta.products.vi.imageBase,
    updated: TODAY,
    count: activeViModelCount,
    products: viProducts,
    seriesFilter: buildSeriesFilter(viProducts, meta.products.vi.seriesFilterTemplate, false),
  });

  outputs.set('en/products.json', {
    imageBase: meta.products.en.imageBase,
    updated: TODAY,
    language: meta.products.en.language,
    count: activeEnModelCount,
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
  const seoCategories = categoryItems.map((c) => ({
    key: c.key,
    parent: c.parent,
    vi: c.vi,
    en: c.en,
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

  const mixerModelCount = viProducts.filter((p) => !p.isSeriesOverview && p.category === 'mixer').length;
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
    viProjCatCounts.set(item.category, (viProjCatCounts.get(item.category) ?? 0) + 1);
    viProjects.push({
      slug: item.slug,
      title: item.title?.vi,
      location: item.location?.vi,
      category: item.category,
      date: item.date,
      summary: item.summary?.vi,
      images: item.images,
      sizes: item.sizes,
      seo: item.seo?.vi,
      h1: item.h1?.vi,
      summaryAuto: item.summaryAuto,
      imageAlts: item.imageAlts?.vi,
      coverAlt: item.coverAlt?.vi,
      content: item.content?.vi,
      alternate: item.alternate,
    });

    if (item.enSlug || item.title?.en) {
      const enCat = item.enCategory || item.category;
      enProjCatCounts.set(enCat, (enProjCatCounts.get(enCat) ?? 0) + 1);
      enProjects.push({
        slug: item.enSlug || item.slug,
        title: item.title?.en,
        location: item.location?.en,
        category: enCat,
        date: item.date,
        summary: item.summary?.en,
        images: item.images,
        sizes: item.sizes,
        seo: item.seo?.en,
        h1: item.h1?.en,
        summaryAuto: item.summaryAuto,
        imageAlts: item.imageAlts?.en,
        coverAlt: item.coverAlt?.en,
        content: item.content?.en,
        alternate: item.alternate,
        viSlug: item.slug,
        ...(item.enCategoryName !== undefined ? { categoryName: item.enCategoryName } : {}),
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
    viNewsCatCounts.set(item.category, (viNewsCatCounts.get(item.category) ?? 0) + 1);
    viPosts.push({
      slug: item.slug,
      category: item.category,
      categoryName: item.categoryName?.vi,
      title: item.title?.vi,
      summary: item.summary?.vi,
      date: item.date,
      author: item.author?.vi,
      tags: item.tags?.vi,
      cover: item.cover?.vi,
      content: item.content?.vi,
      imageCount: item.imageCount,
      source: item.source,
      h1: item.h1?.vi,
      headings: item.headings?.vi,
      seo: item.seo?.vi,
      wordCount: item.wordCount?.vi,
      readingMinutes: item.readingMinutes?.vi,
      alternate: item.alternate,
    });

    if (item.enSlug || item.title?.en) {
      const enCat = item.enCategory || item.category;
      enNewsCatCounts.set(enCat, (enNewsCatCounts.get(enCat) ?? 0) + 1);
      enPosts.push({
        slug: item.enSlug || item.slug,
        category: enCat,
        categoryName: item.categoryName?.en,
        title: item.title?.en,
        summary: item.summary?.en,
        date: item.date,
        author: item.author?.en,
        tags: item.tags?.en,
        cover: item.cover?.en,
        content: item.content?.en,
        imageCount: item.imageCount,
        source: item.source,
        h1: item.h1?.en,
        headings: item.headings?.en,
        seo: item.seo?.en,
        wordCount: item.wordCount?.en,
        readingMinutes: item.readingMinutes?.en,
        viSlug: item.slug,
        alternate: item.alternate,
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

function main() {
  const verify = process.argv.includes('--verify');
  const dryRun = process.argv.includes('--dry-run');
  const outputs = buildAll();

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
