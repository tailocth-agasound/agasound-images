#!/usr/bin/env node
/**
 * scripts/split-data.mjs
 *
 * Tách toàn bộ các tệp JSON tổng hợp trong repo thành từng tệp riêng theo mục dưới content/**
 * (JSON thụt lề 2 dấu cách, UTF-8, gộp song ngữ VI + EN) để phục vụ Git-based CMS.
 * Không xóa hay sửa đổi bất kỳ ảnh hoặc tệp tổng hợp nào hiện có.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CONTENT_DIR = path.join(ROOT_DIR, 'content');

const NOI_DUNG_CATS = ['loa', 'cong-suat', 'xu-ly-tin-hieu', 'micro', 'mixer', 'phu-kien'];

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8'));
}

function writeJson(relPath, data) {
  const full = path.join(ROOT_DIR, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function mergeImageSlot(viSlot, enSlot) {
  if (!viSlot && !enSlot) return undefined;
  const base = viSlot || enSlot;
  const out = {
    src: base.src,
  };
  if (base.width !== undefined) out.width = base.width;
  if (base.height !== undefined) out.height = base.height;
  if (base.srcset !== undefined) out.srcset = base.srcset;

  const alt = {};
  if (viSlot?.alt !== undefined) alt.vi = viSlot.alt;
  if (enSlot?.alt !== undefined) alt.en = enSlot.alt;
  if (Object.keys(alt).length > 0) out.alt = alt;

  const title = {};
  if (viSlot?.title !== undefined) title.vi = viSlot.title;
  if (enSlot?.title !== undefined) title.en = enSlot.title;
  if (Object.keys(title).length > 0) out.title = title;

  return out;
}

function mergeBilingualOptional(viVal, enVal) {
  if (viVal === undefined && enVal === undefined) return undefined;
  const out = {};
  if (viVal !== undefined) out.vi = viVal;
  if (enVal !== undefined) out.en = enVal;
  return out;
}

function main() {
  const unmapped = [];
  const counts = {};

  // Clean existing content/ directory before fresh split
  fs.rmSync(CONTENT_DIR, { recursive: true, force: true });
  fs.mkdirSync(CONTENT_DIR, { recursive: true });

  // Load all source aggregated files
  const spVi = readJson('san-pham/san-pham.json');
  const spEn = readJson('en/products.json');
  const videoData = readJson('san-pham/video-san-pham.json');
  const catSeo = readJson('san-pham/danh-muc/seo-danh-muc.json');
  const catCards = readJson('san-pham/danh-muc/anh-the-danh-muc.json');
  const catMixer = readJson('san-pham/danh-muc/danh-muc-mixer.json');
  const duAnVi = readJson('du-an/du-an.json');
  const duAnEn = readJson('en/projects.json');
  const tinTucVi = readJson('tin-tuc/tin-tuc.json');
  const tinTucEn = readJson('en/news.json');
  const giaiPhapVi = readJson('giai-phap/giai-phap.json');
  const giaiPhapEn = readJson('en/solutions.json');
  const quyTrinhVi = readJson('quy-trinh/quy-trinh.json');
  const quyTrinhEn = readJson('en/process.json');
  const phanMem = readJson('phan-mem/phan-mem.json');
  const banner = readJson('banner/banner.json');
  const bannerTaiVe = readJson('tai-ve/banner-tai-ve.json');

  const noiDungFiles = {};
  const noiDungBySlug = new Map();
  for (const cat of NOI_DUNG_CATS) {
    const nd = readJson(`san-pham/noi-dung/${cat}.json`);
    noiDungFiles[cat] = nd;
    for (const [slug, entry] of Object.entries(nd.products || {})) {
      if (slug.startsWith('_')) continue;
      noiDungBySlug.set(slug, { cat, entry });
    }
  }

  // 1. content/san-pham/<slug>.json
  const enProdByViSlug = new Map();
  for (const ep of spEn.products || []) {
    enProdByViSlug.set(ep.viSlug || ep.slug, ep);
  }

  let prodCount = 0;
  for (let i = 0; i < (spVi.products || []).length; i += 1) {
    const vp = spVi.products[i];
    const ep = enProdByViSlug.get(vp.slug);
    if (!ep) {
      unmapped.push(`san-pham/${vp.slug}: không có bản tiếng Anh trong en/products.json`);
    }
    const ndInfo = noiDungBySlug.get(vp.slug);
    if (!ndInfo) {
      unmapped.push(
        `san-pham/${vp.slug}: không có mục trong san-pham/noi-dung/*.json${vp.isSeriesOverview ? ' (trang tổng quan dòng cục đẩy)' : ''}`
      );
    }

    const images = {};
    for (const slot of ['cover', 'feature', 'spec']) {
      const merged = mergeImageSlot(vp.images?.[slot], ep?.images?.[slot]);
      if (merged) images[slot] = merged;
    }

    const videos = Array.isArray(videoData.videos?.[vp.slug]) ? videoData.videos[vp.slug] : [];

    const item = {
      slug: vp.slug,
      ...(ep?.slug ? { enSlug: ep.slug } : {}),
      published: true,
      order: i + 1,
      category: vp.category,
      ...(ep?.category ? { enCategory: ep.category } : {}),
      series: vp.series,
      ...(ep?.series ? { enSeries: ep.series } : {}),
      seriesName: mergeBilingualOptional(vp.seriesName, ep?.seriesName),
      model: vp.model,
      name: mergeBilingualOptional(vp.name, ep?.name),
      ...(vp.type !== undefined || ep?.type !== undefined
        ? { type: mergeBilingualOptional(vp.type, ep?.type) }
        : {}),
      url: mergeBilingualOptional(vp.url, ep?.url),
      alternate: vp.alternate,
      ...(vp.productSeries !== undefined ? { productSeries: vp.productSeries } : {}),
      images,
      ...(ep?.imageTextLanguage !== undefined ? { imageTextLanguage: ep.imageTextLanguage } : {}),
      ...(ep?.shortDescription !== undefined ? { shortDescription: { en: ep.shortDescription } } : {}),
      video: videos,
      overview: ndInfo?.entry?.overview ?? { vi: '', en: '' },
      features: ndInfo?.entry?.features ?? [],
      specs: ndInfo?.entry?.specs ?? [],
      seo: {
        vi: vp.seo,
        ...(ep?.seo ? { en: ep.seo } : {}),
        ...(ndInfo?.entry?.seo ? { content: ndInfo.entry.seo } : {}),
      },
      ...(ndInfo ? { contentCategory: ndInfo.cat, hasContentEntry: true } : { hasContentEntry: false }),
      ...(ndInfo?.entry?.model !== undefined ? { contentModel: ndInfo.entry.model } : {}),
      ...(ndInfo?.entry?.source !== undefined ? { contentSource: ndInfo.entry.source } : {}),
      ...(vp.source !== undefined ? { source: vp.source } : {}),
      ...(vp.addedBy !== undefined ? { addedBy: vp.addedBy } : {}),
      ...(vp.isSeriesOverview !== undefined ? { isSeriesOverview: vp.isSeriesOverview } : {}),
      ...(vp.catalogPage !== undefined ? { catalogPage: vp.catalogPage } : {}),
      ...(vp.compatibleProductSlugs !== undefined || ep?.compatibleProductSlugs !== undefined
        ? {
            compatibleProductSlugs: mergeBilingualOptional(
              vp.compatibleProductSlugs,
              ep?.compatibleProductSlugs
            ),
          }
        : {}),
      ...(vp.highlights !== undefined || ep?.highlights !== undefined
        ? { highlights: mergeBilingualOptional(vp.highlights, ep?.highlights) }
        : {}),
      ...(vp.specs !== undefined || ep?.specs !== undefined
        ? { cardSpecs: mergeBilingualOptional(vp.specs, ep?.specs) }
        : {}),
      ...(vp.highlight !== undefined || ep?.highlight !== undefined
        ? { highlight: mergeBilingualOptional(vp.highlight, ep?.highlight) }
        : {}),
      ...(vp.seriesModels !== undefined || ep?.seriesModels !== undefined
        ? { seriesModels: mergeBilingualOptional(vp.seriesModels, ep?.seriesModels) }
        : {}),
    };

    writeJson(`content/san-pham/${vp.slug}.json`, item);
    prodCount += 1;
  }
  counts['content/san-pham'] = prodCount;

  // 2. content/danh-muc/<key>.json
  let catCount = 0;
  for (let i = 0; i < (catSeo.categories || []).length; i += 1) {
    const c = catSeo.categories[i];
    const item = {
      key: c.key,
      published: true,
      order: i + 1,
      parent: c.parent,
      vi: c.vi,
      en: c.en,
    };
    if (c.key === 'mixer') {
      item.cardImage = catCards.mixerCard;
      item.mixerCategory = {
        category: catMixer.category,
        vi: catMixer.vi,
        en: catMixer.en,
      };
    } else if (c.key === 'phu-kien') {
      item.cardImage = catCards.phuKienCard;
    }
    writeJson(`content/danh-muc/${c.key}.json`, item);
    catCount += 1;
  }
  counts['content/danh-muc'] = catCount;

  // 3. content/du-an/<slug>.json
  const enProjByViSlug = new Map();
  for (const ep of duAnEn.projects || []) {
    enProjByViSlug.set(ep.viSlug || ep.slug, ep);
  }
  let projCount = 0;
  for (let i = 0; i < (duAnVi.projects || []).length; i += 1) {
    const vp = duAnVi.projects[i];
    const ep = enProjByViSlug.get(vp.slug);
    if (!ep) {
      unmapped.push(`du-an/${vp.slug}: không có bản tiếng Anh trong en/projects.json`);
    }
    const item = {
      slug: vp.slug,
      ...(ep?.slug ? { enSlug: ep.slug } : {}),
      published: true,
      order: i + 1,
      category: vp.category,
      ...(ep?.category ? { enCategory: ep.category } : {}),
      ...(ep?.categoryName ? { enCategoryName: ep.categoryName } : {}),
      date: vp.date,
      title: mergeBilingualOptional(vp.title, ep?.title),
      h1: mergeBilingualOptional(vp.h1, ep?.h1),
      location: mergeBilingualOptional(vp.location, ep?.location),
      summary: mergeBilingualOptional(vp.summary, ep?.summary),
      summaryAuto: vp.summaryAuto,
      images: vp.images,
      sizes: vp.sizes,
      coverAlt: mergeBilingualOptional(vp.coverAlt, ep?.coverAlt),
      imageAlts: mergeBilingualOptional(vp.imageAlts, ep?.imageAlts),
      content: mergeBilingualOptional(vp.content, ep?.content),
      seo: mergeBilingualOptional(vp.seo, ep?.seo),
      alternate: vp.alternate,
      ...(ep?.source !== undefined ? { enSource: ep.source } : {}),
    };
    writeJson(`content/du-an/${vp.slug}.json`, item);
    projCount += 1;
  }
  counts['content/du-an'] = projCount;

  // 4. content/tin-tuc/<slug>.json
  const enNewsByViSlug = new Map();
  for (const ep of tinTucEn.posts || []) {
    enNewsByViSlug.set(ep.viSlug || ep.slug, ep);
  }
  let newsCount = 0;
  for (let i = 0; i < (tinTucVi.posts || []).length; i += 1) {
    const vp = tinTucVi.posts[i];
    const ep = enNewsByViSlug.get(vp.slug);
    if (!ep) {
      unmapped.push(`tin-tuc/${vp.slug}: không có bản tiếng Anh trong en/news.json`);
    }
    const item = {
      slug: vp.slug,
      ...(ep?.slug ? { enSlug: ep.slug } : {}),
      published: true,
      order: i + 1,
      category: vp.category,
      ...(ep?.category ? { enCategory: ep.category } : {}),
      categoryName: mergeBilingualOptional(vp.categoryName, ep?.categoryName),
      date: vp.date,
      author: mergeBilingualOptional(vp.author, ep?.author),
      title: mergeBilingualOptional(vp.title, ep?.title),
      h1: mergeBilingualOptional(vp.h1, ep?.h1),
      summary: mergeBilingualOptional(vp.summary, ep?.summary),
      tags: mergeBilingualOptional(vp.tags, ep?.tags),
      cover: mergeBilingualOptional(vp.cover, ep?.cover),
      headings: mergeBilingualOptional(vp.headings, ep?.headings),
      content: mergeBilingualOptional(vp.content, ep?.content),
      imageCount: vp.imageCount,
      wordCount: mergeBilingualOptional(vp.wordCount, ep?.wordCount),
      readingMinutes: mergeBilingualOptional(vp.readingMinutes, ep?.readingMinutes),
      seo: mergeBilingualOptional(vp.seo, ep?.seo),
      alternate: vp.alternate,
      source: vp.source,
    };
    writeJson(`content/tin-tuc/${vp.slug}.json`, item);
    newsCount += 1;
  }
  counts['content/tin-tuc'] = newsCount;

  // 5. content/giai-phap/<slug>.json
  const enSolByViSlug = new Map();
  for (const es of giaiPhapEn.solutions || []) {
    enSolByViSlug.set(es.viSlug || es.slug, es);
  }
  let solCount = 0;
  for (let i = 0; i < (giaiPhapVi.solutions || []).length; i += 1) {
    const vs = giaiPhapVi.solutions[i];
    const es = enSolByViSlug.get(vs.slug);
    if (!es) {
      unmapped.push(`giai-phap/${vs.slug}: không có bản tiếng Anh trong en/solutions.json`);
    }
    const item = {
      slug: vs.slug,
      ...(es?.slug ? { enSlug: es.slug } : {}),
      published: true,
      order: vs.order ?? i + 1,
      name: mergeBilingualOptional(vs.name, es?.name),
      title: mergeBilingualOptional(vs.title, es?.title),
      alt: mergeBilingualOptional(vs.alt, es?.alt),
      image: vs.image,
      width: vs.width,
      height: vs.height,
      srcset: vs.srcset,
      kb: vs.kb,
      sourceProject: mergeBilingualOptional(vs.sourceProject, es?.sourceProject),
      ...(es?.caption !== undefined ? { enCaption: es.caption } : {}),
      ...(es?.url !== undefined ? { enUrl: es.url } : {}),
    };
    writeJson(`content/giai-phap/${vs.slug}.json`, item);
    solCount += 1;
  }
  counts['content/giai-phap'] = solCount;

  // 6. content/quy-trinh/<slug>.json
  let procCount = 0;
  for (let i = 0; i < (quyTrinhVi.steps || []).length; i += 1) {
    const vs = quyTrinhVi.steps[i];
    const es = (quyTrinhEn.steps || []).find((s) => s.step === vs.step) || quyTrinhEn.steps?.[i];
    if (!es) {
      unmapped.push(`quy-trinh/${vs.slug}: không có bản tiếng Anh trong en/process.json`);
    }
    const item = {
      slug: vs.slug,
      ...(es?.slug ? { enSlug: es.slug } : {}),
      published: true,
      order: vs.step ?? i + 1,
      step: vs.step,
      number: vs.number,
      title: mergeBilingualOptional(vs.title, es?.title),
      description: mergeBilingualOptional(vs.description, es?.description),
      image: {
        src: vs.image.src,
        srcset: vs.image.srcset,
        sizes: vs.image.sizes,
        width: vs.image.width,
        height: vs.image.height,
        alt: mergeBilingualOptional(vs.image.alt, es?.image?.alt),
        title: mergeBilingualOptional(vs.image.title, es?.image?.title),
        ...(vs.image.fileSizeKB !== undefined ? { fileSizeKB: vs.image.fileSizeKB } : {}),
      },
    };
    writeJson(`content/quy-trinh/${vs.slug}.json`, item);
    procCount += 1;
  }
  counts['content/quy-trinh'] = procCount;

  // 7. content/phan-mem/<slug>.json
  let swCount = 0;
  for (let i = 0; i < (phanMem.files || []).length; i += 1) {
    const f = phanMem.files[i];
    const item = {
      published: true,
      order: i + 1,
      ...f,
    };
    writeJson(`content/phan-mem/${f.slug}.json`, item);
    swCount += 1;
  }
  counts['content/phan-mem'] = swCount;

  // 8. content/banner/<id>.json
  let bannerCount = 0;
  for (let i = 0; i < (banner.homeSlider?.slides || []).length; i += 1) {
    const slide = banner.homeSlider.slides[i];
    const id = `home-slide-${i + 1}`;
    writeJson(`content/banner/${id}.json`, {
      id,
      kind: 'homeSlider',
      published: true,
      order: i + 1,
      ...slide,
    });
    bannerCount += 1;
  }
  const pageBannerKeys = Object.keys(banner.pageBanners || {});
  for (let i = 0; i < pageBannerKeys.length; i += 1) {
    const key = pageBannerKeys[i];
    const id = `page-${key}`;
    if (key === 'tai-ve') {
      const { updated: _u, ...restTaiVe } = bannerTaiVe;
      writeJson(`content/banner/${id}.json`, {
        id,
        kind: 'downloadBanner',
        key,
        published: true,
        order: i + 1,
        bannerJsonEntry: banner.pageBanners[key],
        ...restTaiVe,
      });
    } else {
      writeJson(`content/banner/${id}.json`, {
        id,
        kind: 'pageBanner',
        key,
        published: true,
        order: i + 1,
        ...banner.pageBanners[key],
      });
    }
    bannerCount += 1;
  }
  counts['content/banner'] = bannerCount;

  // 9. content/_meta/containers.json (container-level headers & metadata for exact round-trip rebuild)
  const exampleVideos = {};
  for (const [k, v] of Object.entries(videoData.videos || {})) {
    if (k.startsWith('_')) exampleVideos[k] = v;
  }

  const meta = {
    products: {
      vi: {
        imageBase: spVi.imageBase,
        seriesFilterTemplate: (spVi.seriesFilter || []).map((g) => ({
          subcategory: g.subcategory,
          series: (g.series || []).map((s) => ({ slug: s.slug, name: s.name })),
        })),
      },
      en: {
        imageBase: spEn.imageBase,
        language: spEn.language,
        seriesFilterTemplate: (spEn.seriesFilter || []).map((g) => ({
          subcategory: g.subcategory,
          series: (g.series || []).map((s) => ({ slug: s.slug, name: s.name })),
        })),
      },
    },
    noiDung: Object.fromEntries(
      NOI_DUNG_CATS.map((cat) => [
        cat,
        {
          _huongDan: noiDungFiles[cat]._huongDan,
          category: noiDungFiles[cat].category,
        },
      ])
    ),
    videos: {
      huongDan: videoData.huongDan,
      examples: exampleVideos,
    },
    categorySeo: {
      _huongDan: catSeo._huongDan,
    },
    projects: {
      vi: {
        imageBase: duAnVi.imageBase,
        source: duAnVi.source,
        seoVersion: duAnVi.seoVersion,
        categories: (duAnVi.categories || []).map(({ slug, name }) => ({ slug, name })),
      },
      en: {
        imageBase: duAnEn.imageBase,
        source: duAnEn.source,
        seoVersion: duAnEn.seoVersion,
        language: duAnEn.language,
        categories: (duAnEn.categories || []).map(({ slug, name, viSlug }) => ({ slug, name, viSlug })),
      },
    },
    news: {
      vi: {
        imageBase: tinTucVi.imageBase,
        seoVersion: tinTucVi.seoVersion,
        categories: (tinTucVi.categories || []).map(({ slug, name }) => ({ slug, name })),
      },
      en: {
        imageBase: tinTucEn.imageBase,
        seoVersion: tinTucEn.seoVersion,
        language: tinTucEn.language,
        categories: (tinTucEn.categories || []).map(({ slug, name }) => ({ slug, name })),
      },
    },
    solutions: {
      vi: { imageBase: giaiPhapVi.imageBase },
      en: { imageBase: giaiPhapEn.imageBase, language: giaiPhapEn.language },
    },
    process: {
      vi: {
        imageBase: quyTrinhVi.imageBase,
        section: quyTrinhVi.section,
        note: quyTrinhVi.note,
      },
      en: {
        imageBase: quyTrinhEn.imageBase,
        section: quyTrinhEn.section,
        note: quyTrinhEn.note,
        language: quyTrinhEn.language,
      },
    },
    software: {
      category: phanMem.category,
    },
    banner: {
      homeSliderInterval: banner.homeSlider?.interval ?? 5000,
    },
  };
  writeJson('content/_meta/containers.json', meta);
  counts['content/_meta'] = 1;

  console.log('\n=== SPLIT DATA SUMMARY ===');
  let total = 0;
  for (const [dir, n] of Object.entries(counts)) {
    console.log(`  ${dir}: ${n} files`);
    total += n;
  }
  console.log(`  TOTAL: ${total} files`);
  if (unmapped.length > 0) {
    console.log(`\nUnmapped notes (${unmapped.length}):`);
    for (const msg of unmapped) console.log(`  - ${msg}`);
  } else {
    console.log('\nUnmapped notes: 0');
  }
}

main();
