<script setup lang="ts">
import { siteConfig } from '../../../src/config/site';
import { articleArt, formatDate, readingMinutes } from '../../utils/article-art';
import type { PublicArticle } from '../../types/public';
import { prefersReducedMotion } from '../../utils/motion';
import { getContentPageError } from '../../utils/content-page-error';
import { canResumeReading } from '../../../src/utils/reading-progress';
import { readingTypography } from '../../../src/utils/reading-typography';
import { findExcerptRange } from '../../utils/excerpt-range';
import { excerptJumpMatchesPath, type ExcerptJumpTarget } from '../../../src/utils/excerpt-jump';
import { useRemovedFocusRecovery } from '../../composables/useRemovedFocusRecovery';

const route = useRoute();
const slug = String(route.params.slug || '');

if (!slug) {
  throw createError(getContentPageError(undefined, { resource: 'article' }));
}

const { data: article, error } = await useAsyncData<PublicArticle>(
  `article-${slug}`,
  () => $fetch<PublicArticle>(`/api/articles/${encodeURIComponent(slug)}`),
);
if (error.value || !article.value) {
  throw createError(getContentPageError(error.value, { resource: 'article' }));
}

const articleData = article.value;
// Keep the phrase before a Chinese pause together when the full title wraps.
const titleParts = articleData.articleTitle.match(/^(.{4,18}[，：、。？！])(.{5,})$/u);

if (/^\d+$/.test(slug) && articleData.slug) {
  await navigateTo(`/article/${articleData.slug}`, { redirectCode: 301 });
}

// Resolve the real category slug instead of encoding the display name: names
// like "Spring Boot" or "创意实验" do not survive a round-trip through the URL,
// and the category page only matches on its own slug.
const { data: categoryIndex } = await useAsyncData<Array<{ slug: string; categoryName: string }>>(
  'article-category-index',
  () => $fetch<Array<{ slug: string; categoryName: string }>>('/api/categories'),
);
const categoryHref = computed(() => {
  const match = (categoryIndex.value || []).find((entry) => entry.categoryName === articleData.category);
  return match ? `/categories/${encodeURIComponent(match.slug)}` : null;
});
const { data: tagIndex } = await useAsyncData<Array<{ slug: string; tagName: string }>>(
  'article-tag-index',
  () => $fetch<Array<{ slug: string; tagName: string }>>('/api/tags'),
);
const articleTags = computed(() => (articleData.tags || []).map((name) => ({
  name,
  slug: (tagIndex.value || []).find((entry) => entry.tagName === name)?.slug || '',
})));

/**
 * 上一篇 / 下一篇。列表按发布时间从新到旧，所以"上一篇"是更早的那篇。
 * 用整份文章列表算，而不是详情接口里的推荐：推荐会随分类权重变化，
 * 翻页链接应该像书页一样稳定。数据已经在文章接口里带回来，不额外请求。
 */
const articleNeighbours = computed(() => {
  const pair = articleData.neighbours;
  return pair && (pair.previous || pair.next) ? pair : null;
});

/** Only show a revision badge when the author actually recorded a change. */
const articleRevisions = computed(() => articleData.revisions || []);
const latestRevision = computed(() => articleRevisions.value[0] || null);
const wasRevised = computed(() => Boolean(latestRevision.value));
const revisionAnchorId = computed(() => latestRevision.value ? 'revision-' + latestRevision.value.date : 'article-revisions');

const articleSeo = {
  title: articleData.articleTitle,
  // 优先用后端统一算好的摘要；没有才退回正文，交给下游截断。
  description: articleData.summary || articleData.articleContent,
  url: `/article/${encodeURIComponent(articleData.slug || slug)}`,
  image: articleData.articleCover,
  publishedAt: articleData.createTime,
  updatedAt: articleData.updateTime,
  revisions: articleData.revisions,
  category: articleData.category,
  categoryUrl: categoryHref.value || undefined,
  tags: articleData.tags,
  author: siteConfig.author,
};
const seo = useArticleSeo(articleSeo);
const heroEmoji = articleArt(articleData).emoji;
const coverFailed = ref(false);

/** 自动记录阅读足迹：进入文章 4 秒或滚动后开始更新，读到结尾记满进度。 */
const { items: readingTrailItems, received: readingTrailReceived, track: trackReading, find: findReadingTrail } = useReadingTrail();
const { fontSize: readingSize, leading: readingLeading, init: initReadingPrefs } = useReadingPrefs();
const bodyEl = ref<HTMLElement | null>(null);
const titleEl = ref<HTMLElement | null>(null);
const finaleEl = ref<HTMLElement | null>(null);
const commentsGate = ref<HTMLElement | null>(null);
const commentsInReach = ref(false);
const resume = ref<{ progress: number; headingId?: string; headingText?: string } | null>(null);
const resumeDismissed = ref(false);
const resumeChapter = computed(() => {
  const index = tocItems.value.findIndex((item) => item.id === resume.value?.headingId);
  return index < 0 ? undefined : index + 1;
});
let restoreReadingFocus: (() => void) | undefined;
let readingTrailReady = false;
let readingTrailTimer = 0;
let lastTrackedProgress = 0;
let finaleObserver: IntersectionObserver | null = null;
let commentsObserver: IntersectionObserver | null = null;
let hadCurrentFootprint = false;
let readingRecordingSuspended = false;

// A received deletion also withdraws this visit's pending automatic records.
// Keep the page and comment draft alive; a fresh reading action can begin anew.
watch(readingTrailReceived, () => {
  const present = readingTrailItems.value.some((item) => item.slug === (articleData.slug || slug));
  if (hadCurrentFootprint && !present) {
    readingRecordingSuspended = true;
    readingTrailReady = false;
    window.clearTimeout(readingTrailTimer);
    readingTrailTimer = 0;
    resume.value = null;
    resumeDismissed.value = true;
  }
  hadCurrentFootprint = present;
});

/** Read the same offset used by native heading anchors, including the bookmark. */
const readingLine = () => {
  const heading = bodyEl.value?.querySelector<HTMLElement>('h2[id], h3[id], h4[id]');
  const offset = heading ? Number.parseFloat(getComputedStyle(heading).scrollMarginTop) : NaN;
  return Number.isFinite(offset) && offset > 0 ? offset + 2 : 160;
};

/** 当前读到的小节和书签共用判定线，恢复阅读也落在相同的留白处。 */
const currentHeading = () => {
  const body = bodyEl.value;
  if (!body) return null;
  const line = readingLine();
  let current: { id: string; text: string } | null = null;
  for (const heading of body.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]')) {
    if (heading.getBoundingClientRect().top > line) continue;
    current = {
      id: heading.id,
      text: (heading.textContent || '').trim().slice(0, 48),
    };
  }
  return current;
};

const recordProgress = (force = false) => {
  if (readingRecordingSuspended) return;
  if (!readingTrailReady && !force) return;
  const body = bodyEl.value;
  if (!body) return;
  const rect = body.getBoundingClientRect();
  // 以正文底边进入视口的位置估算进度；正文离开视口时才是真正读完，
  // 短文章也不会一打开就被误判成“读完”。
  const progress = rect.height > 0
    ? Math.min(1, Math.max(0, (window.innerHeight - rect.top - window.innerHeight * 0.2) / rect.height))
    : 1;
  // 每 10% 才落一次盘，避免滚动时反复写 localStorage。
  if (!force && Math.abs(progress - lastTrackedProgress) < 0.1) return;
  lastTrackedProgress = progress;
  trackAt(Math.min(1, progress), currentHeading());
};

const trackAt = (progress: number, heading: { id: string; text: string } | null) => {
  if (readingRecordingSuspended) return;
  trackReading({
    slug: articleData.slug || slug,
    title: articleData.articleTitle,
    category: articleData.category,
    emoji: heroEmoji,
    progress,
    headingId: heading?.id,
    headingText: heading?.text,
  });
  hadCurrentFootprint = true;
};

const onReadingScroll = () => {
  if (readingRecordingSuspended) return;
  if (!readingTrailReady) readingTrailReady = true;
  recordProgress();
};

const resumeRecording = () => {
  if (!readingRecordingSuspended) return;
  readingRecordingSuspended = false;
  readingTrailReady = true;
  recordProgress(true);
};

const readingInputTarget = (event: Event) => {
  const target = event.target;
  if (!(target instanceof Element) || target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="slider"], [role="spinbutton"], [aria-modal="true"], .article-comments')) return null;
  const articleRoot = bodyEl.value?.closest('.reading');
  return target === document.body || target.id === 'main-content' || articleRoot?.contains(target) ? target : null;
};
const onReadingGesture = (event: WheelEvent | TouchEvent) => {
  if (!readingRecordingSuspended || !event.isTrusted || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !readingInputTarget(event)) return;
  if (event instanceof WheelEvent && !event.deltaX && !event.deltaY) return;
  resumeRecording();
};
const onReadingKeydown = (event: KeyboardEvent) => {
  if (!readingRecordingSuspended || !event.isTrusted || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  if (!['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) return;
  const target = readingInputTarget(event);
  if (!target || target.closest('a, button, summary, [role="button"]')) return;
  resumeRecording();
};
const onReadingChapter = (event: MouseEvent) => {
  if (!readingRecordingSuspended || !event.isTrusted || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  const target = readingInputTarget(event);
  const link = target?.closest<HTMLAnchorElement>('a[href]');
  if (!link) return;
  try {
    const destination = new URL(link.href, window.location.href);
    if (destination.origin !== window.location.origin || destination.pathname !== window.location.pathname || !destination.hash) return;
    const id = decodeURIComponent(destination.hash.slice(1));
    if (Array.from(bodyEl.value?.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]') || []).some((heading) => heading.id === id)) resumeRecording();
  } catch { /* An invalid anchor still keeps its native browser behavior. */ }
};

// Re-create the page per article path so switching between stories never shows stale content.
// Hash/query changes stay in this instance so anchor jumps keep comment drafts and native :target.
definePageMeta({ key: (route) => route.path });

const tocItems = computed(() => {
  const items: Array<{ id: string; text: string; level: number }> = [];
  const pattern = /<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>/g;
  for (const match of articleData.contentHtml?.matchAll(pattern) ?? []) {
    items.push({ id: match[2]!, level: Number(match[1]!), text: match[3]!.replace(/<[^>]+>/g, '') });
  }
  return items;
});

const activeHeadingId = ref('');
const anchorOffset = ref<number | null>(null);
let spyFrame = 0;
let bodyObserver: ResizeObserver | null = null;

const runSpy = () => {
  let current = '';
  const line = readingLine();
  for (const item of tocItems.value) {
    const heading = document.getElementById(item.id);
    if (heading && heading.getBoundingClientRect().top <= line) current = item.id;
  }
  activeHeadingId.value = current;
};

const onSpyScroll = () => {
  if (spyFrame) return;
  spyFrame = window.requestAnimationFrame(() => {
    runSpy();
    spyFrame = 0;
  });
};
const updateAnchorOffset = (offset: number | null) => {
  anchorOffset.value = offset;
  onSpyScroll();
};

/** The sharing island owns clipboard, native sharing and local card previews. */
const articleUrl = computed(() => seo.canonical);
useArticleBodyActions(bodyEl);

const backToTop = () => {
  resumeRecording();
  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
};

/** 摘抄本跳回原文时，把"要找的那句话"暂存一次，避免把长句塞进 URL。 */
const excerptJump = useExcerptJump();
let stopExcerptJump: (() => void) | undefined;
let excerptJumpTimer = 0;
let excerptGlanceTimer = 0;
let removeExcerptGlance: (() => void) | undefined;

const clearExcerptGlance = () => {
  window.clearTimeout(excerptGlanceTimer);
  excerptGlanceTimer = 0;
  removeExcerptGlance?.();
  removeExcerptGlance = undefined;
};

/**
 * 从摘抄本跳回来时，把原文里那句话轻轻点亮一次。
 *
 * 正文由 markdown 渲染，一句话可能被 <strong>/<code> 拆开，所以按纯文本
 * 查找比按 HTML 结构更稳。找不到就只停在对应小节，不影响阅读。
 */
const flashExcerptTarget = (text: string, headingId?: string) => {
  clearExcerptGlance();
  const body = bodyEl.value;
  if (!body || !text) return;
  const range = findExcerptRange(body, text, headingId);
  if (!range) return;
  const block = (range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement)
    ?.closest<HTMLElement>('p, li, blockquote, td, pre, h2, h3, h4');
  if (block) focusReadingTarget(block);
  const top = range.getBoundingClientRect().top + window.scrollY - readingLine();
  window.scrollTo({ top: Math.max(0, top), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  // CSS Custom Highlight 直接给文字上色，不需要插节点，也不会被正文背景盖住。
  const highlightCtor = (window as unknown as { Highlight?: new (r: Range) => unknown }).Highlight;
  const highlights = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
  if (highlightCtor && highlights) {
    const name = 'excerpt-jump';
    const highlight = new highlightCtor(range);
    highlights.set(name, highlight);
    removeExcerptGlance = () => {
      // 页面切换时只移除自己的高亮，不能擦掉新文章刚点亮的句子。
      if (highlights.get(name) === highlight) highlights.delete(name);
    };
    excerptGlanceTimer = window.setTimeout(clearExcerptGlance, 2600);
    return;
  }
  // 老浏览器退化为给所在段落加一层淡黄底，同样两秒多后撤掉。
  if (!block) return;
  block.classList.add('is-excerpt-glance');
  removeExcerptGlance = () => block.classList.remove('is-excerpt-glance');
  excerptGlanceTimer = window.setTimeout(clearExcerptGlance, 2600);
};

/** Only explicit navigation moves focus; remove our temporary tab stop on blur. */
const focusReadingTarget = (target: HTMLElement) => {
  restoreReadingFocus?.();
  if (!target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1');
    const restore = () => {
      target.removeEventListener('blur', restore);
      if (target.getAttribute('tabindex') === '-1') target.removeAttribute('tabindex');
      if (restoreReadingFocus === restore) restoreReadingFocus = undefined;
    };
    restoreReadingFocus = restore;
    target.addEventListener('blur', restore, { once: true });
  }
  target.focus({ preventScroll: true });
};

useRemovedFocusRecovery(resume,
  () => bodyEl.value?.closest<HTMLElement>('.reading') || null,
  () => { if (titleEl.value) focusReadingTarget(titleEl.value); });

/** Remove the paper before measuring, so a disappearing card cannot shift the landing. */
const resumeReading = async () => {
  const mark = resume.value;
  if (!mark) return;
  resumeRecording();
  resumeDismissed.value = true;
  await nextTick();
  const reduce = prefersReducedMotion();
  const target = Array.from(bodyEl.value?.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]') || [])
    .find((heading) => heading.id === mark.headingId);
  if (target) {
    focusReadingTarget(target);
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    return;
  }
  const body = bodyEl.value;
  if (!body) return;
  focusReadingTarget(body);
  const top = body.getBoundingClientRect().top + window.scrollY + body.offsetHeight * mark.progress - readingLine();
  window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
};
const startReading = async () => {
  resumeRecording();
  resumeDismissed.value = true;
  await nextTick();
  if (titleEl.value) {
    focusReadingTarget(titleEl.value);
    titleEl.value.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }
};
const returnToExcerpt = (target: ExcerptJumpTarget) => {
  resumeRecording();
  resumeDismissed.value = true;
  window.clearTimeout(excerptJumpTimer);
  clearExcerptGlance();
  // Let the native chapter link land and the pocket release its scroll lock.
  excerptJumpTimer = window.setTimeout(() => {
    excerptJumpTimer = 0;
    if (!excerptJumpMatchesPath(target, window.location.pathname)) return;
    try {
      // A newer chapter choice owns the destination, even within this page.
      if (decodeURIComponent(window.location.hash.slice(1)) !== (target.headingId || '')) return;
    } catch { return; }
    flashExcerptTarget(target.text, target.headingId);
  }, 700);
};

onMounted(() => {
  initReadingPrefs();
  stopExcerptJump = excerptJump.listen(() => route.path, returnToExcerpt);
  const pending = excerptJump.consume(route.path);
  if (pending) returnToExcerpt(pending);
  // 只在"读到一半"时提示；读完的、刚打开的文章不打扰。
  const saved = findReadingTrail(articleData.slug || slug);
  hadCurrentFootprint = Boolean(saved);
  if (saved && canResumeReading(saved.progress) && !window.location.hash) {
    resume.value = { progress: saved.progress, headingId: saved.headingId, headingText: saved.headingText };
  }
  readingTrailTimer = window.setTimeout(() => {
    if (readingRecordingSuspended) return;
    readingTrailReady = true;
    recordProgress(true);
  }, 4000);
  if (finaleEl.value) {
    finaleObserver = new IntersectionObserver((entries) => {
      if (readingRecordingSuspended) return;
      if (!entries.some((entry) => entry.isIntersecting)) return;
      readingTrailReady = true;
      lastTrackedProgress = 1;
      trackAt(1, currentHeading());
      finaleObserver?.disconnect();
      finaleObserver = null;
    }, { threshold: 0.4 });
    finaleObserver.observe(finaleEl.value);
  }
  if (commentsGate.value) {
    if (!('IntersectionObserver' in window)) {
      commentsInReach.value = true;
    } else {
      commentsObserver = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        commentsInReach.value = true;
        commentsObserver?.disconnect();
        commentsObserver = null;
      }, { rootMargin: '960px 0px' });
      commentsObserver.observe(commentsGate.value);
    }
  }
  window.addEventListener('scroll', onSpyScroll, { passive: true });
  window.addEventListener('resize', onSpyScroll, { passive: true });
  window.addEventListener('scroll', onReadingScroll, { passive: true });
  window.addEventListener('wheel', onReadingGesture, { passive: true });
  window.addEventListener('touchmove', onReadingGesture, { passive: true });
  window.addEventListener('keydown', onReadingKeydown);
  window.addEventListener('click', onReadingChapter);
  if (bodyEl.value) {
    bodyObserver = new ResizeObserver(onSpyScroll);
    bodyObserver.observe(bodyEl.value);
  }
  runSpy();
});

onBeforeUnmount(() => {
  finaleObserver?.disconnect();
  finaleObserver = null;
  commentsObserver?.disconnect();
  commentsObserver = null;
  window.removeEventListener('scroll', onSpyScroll);
  window.removeEventListener('resize', onSpyScroll);
  window.removeEventListener('scroll', onReadingScroll);
  window.removeEventListener('wheel', onReadingGesture);
  window.removeEventListener('touchmove', onReadingGesture);
  window.removeEventListener('keydown', onReadingKeydown);
  window.removeEventListener('click', onReadingChapter);
  bodyObserver?.disconnect();
  window.clearTimeout(readingTrailTimer);
  window.clearTimeout(excerptJumpTimer);
  stopExcerptJump?.();
  clearExcerptGlance();
  restoreReadingFocus?.();
  if (spyFrame) window.cancelAnimationFrame(spyFrame);
});
</script>

<template>
  <article class="reading">
    <!-- The progress bar is rendered once by the layout, so every page has it. -->

    <ExcerptToolbar :body="bodyEl" :slug="articleData.slug || slug" :title="articleData.articleTitle" />

    <nav class="reading__crumbs" aria-label="面包屑">
      <NuxtLink to="/">首页</NuxtLink>
      <template v-if="articleData.category">
        <span aria-hidden="true">/</span>
        <NuxtLink v-if="categoryHref" :to="categoryHref">{{ articleData.category }}</NuxtLink>
        <span v-else>{{ articleData.category }}</span>
      </template>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{{ articleData.articleTitle }}</span>
    </nav>

    <img
      v-if="articleData.articleCover && !coverFailed"
      class="reading__cover"
      :src="articleData.articleCover"
      alt=""
      decoding="async"
      fetchpriority="high"
      @error="coverFailed = true"
    />

    <h1 ref="titleEl"><template v-if="titleParts"><span>{{ titleParts[1] }}</span><span>{{ titleParts[2] }}</span></template><template v-else>{{ articleData.articleTitle }}</template></h1>
    <div class="reading__meta">
      <span><time :datetime="articleData.createTime">{{ formatDate(articleData.createTime) }}</time></span>
      <a v-if="wasRevised" class="reading__revision-jump" :href="'#' + revisionAnchorId">{{ formatDate(latestRevision!.date) }} 有修订</a>
      <span>约 {{ readingMinutes(articleData.articleContent) }} 分钟</span>
      <StarToggle
        class="reading__star"
        :item="{
          slug: articleData.slug || slug,
          title: articleData.articleTitle,
          emoji: heroEmoji,
          category: articleData.category,
        }"
      />
    </div>

    <ReadingReturnTicket v-if="resume && !resumeDismissed" :progress="resume.progress" :heading-text="resume.headingText" :chapter="resumeChapter" :chapters="tocItems.length" @resume="resumeReading" @start="startReading" />

    <aside v-if="wasRevised" id="article-revisions" class="reading__revisions" aria-labelledby="article-revisions-title">
      <div class="reading__revisions-head">
        <svg class="reading__revisions-pencil" viewBox="0 0 36 28" aria-hidden="true">
          <path d="M2 24q11-4 30 0" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" />
          <path d="m6 21 4-7L27 2l4 5-18 12z" fill="#ffcc72" stroke="var(--bs-ink)" stroke-width="1.4"/>
          <path d="m22 6 5-4 4 5-5 4z" fill="#df8153"/><path d="m6 21 4-7 3 5z" fill="var(--bs-ink)"/>
        </svg>
        <h2 id="article-revisions-title">这篇文章最近这样长大</h2>
        <span v-if="articleRevisions.length > 1" class="reading__revisions-count">{{ articleRevisions.length }} 次记录</span>
      </div>
      <ol class="reading__revisions-list">
        <li v-for="(revision, index) in articleRevisions" :id="'revision-' + revision.date" :key="revision.date" :class="{ 'is-latest': index === 0 }">
          <a class="reading__revision-permalink" :href="'#revision-' + revision.date" :aria-label="revision.date + ' 的修订记录'">
            <time :datetime="revision.date">{{ revision.date }}</time>
            <span aria-hidden="true">↗</span>
          </a>
          <p>{{ revision.note }}</p>
        </li>
      </ol>
    </aside>

    <ReadingStudio />

    <div class="reading__journey" :class="{ 'reading__journey--charted': tocItems.length >= 2 }" :style="anchorOffset ? { '--reading-anchor-offset': `${anchorOffset}px` } : undefined">
      <ReadingWaypoint v-if="tocItems.length >= 2" :items="tocItems" :active-id="activeHeadingId" :body="bodyEl" @offset="updateAnchorOffset" />
      <div
        ref="bodyEl"
        class="reading__body"
        :style="readingTypography(readingSize, readingLeading)"
        v-html="articleData.contentHtml"
      ></div>
    </div>

    <ul v-if="articleData.tags?.length" class="reading__tags" aria-label="文章标签">
      <li v-for="tag in articleTags" :key="tag.name">
        <NuxtLink v-if="tag.slug" :to="`/tags/${encodeURIComponent(tag.slug)}`">#{{ tag.name }}</NuxtLink>
        <span v-else>#{{ tag.name }}</span>
      </li>
    </ul>

    <!-- 上一篇 / 下一篇：按发布时间给出确定性的内部链接，比随机推荐更好翻。 -->
    <nav v-if="articleNeighbours" class="reading__step" aria-label="相邻文章">
      <NuxtLink v-if="articleNeighbours.previous" :to="`/article/${articleNeighbours.previous.slug}`" class="reading__step-link">
        <small>读上一篇</small>
        <strong>{{ articleNeighbours.previous.articleTitle }}</strong>
        <span class="reading__step-meta">{{ articleNeighbours.previous.category || '文章' }} · {{ formatDate(articleNeighbours.previous.createTime) }}</span>
      </NuxtLink>
      <span v-else class="reading__step-link is-empty" aria-hidden="true"></span>
      <NuxtLink v-if="articleNeighbours.next" :to="`/article/${articleNeighbours.next.slug}`" class="reading__step-link is-next">
        <small>读下一篇</small>
        <strong>{{ articleNeighbours.next.articleTitle }}</strong>
        <span class="reading__step-meta">{{ articleNeighbours.next.category || '文章' }} · {{ formatDate(articleNeighbours.next.createTime) }}</span>
      </NuxtLink>
    </nav>

    <section ref="finaleEl" class="reading__finale" aria-label="读完啦">
      <p class="reading__finale-mark">✧･ﾟ</p>
      <strong>读到这里啦</strong>
      <p class="reading__finale-text">如果这篇文章帮你理清了一件事，欢迎收藏、摘抄或留下评论；想回到刚才的内容，也可以用上方的阅读书签。</p>
      <div class="reading__finale-actions">
        <button type="button" @click="backToTop">回到顶部 ☝</button>
        <NuxtLink to="/desk" class="reading__finale-ghost">回书桌看看 ✦</NuxtLink>
        <NuxtLink to="/archive" class="reading__finale-ghost">再读一篇</NuxtLink>
        <NuxtLink to="/subscribe" class="reading__finale-ghost">订阅新文章和短记 ✉</NuxtLink>
      </div>

      <ArticleShareNote
        :title="articleData.articleTitle"
        :description="seo.description"
        :url="articleUrl"
        :slug="articleData.slug || slug"
        :category="articleData.category"
        :date-label="formatDate(articleData.createTime)"
      />
    </section>

    <!-- 评论仍是客户端小岛；等读者走近页尾再唤醒，初始文章依赖图不必携带它。 -->
    <div ref="commentsGate" id="article-comments" class="reading__comments-gate">
      <LazyArticleComments v-if="commentsInReach" :slug="articleData.slug || slug" />
      <section v-else class="reading__comments-fallback" aria-label="评论角落">
        <span class="reading__comments-spark" aria-hidden="true">✉</span>
        <span>评论角落的信笺在纸页尽头等你，走近一点就会醒来 ✦</span>
      </section>
    </div>

    <ArticleNextBooks :current="articleData" :recommendations="articleData.recommendations" />
  </article>
</template>

<style scoped>
.reading { max-width: 820px; margin: 0 auto; padding: 1.5rem 0 5rem; }
@media (max-width: 560px) { .reading { padding-inline: .55rem; } }
.reading__comments-gate { scroll-margin-top: 5rem; }
.reading__comments-fallback { display: flex; align-items: center; justify-content: center; gap: .5rem; margin-top: 3.5rem; padding: 1.1rem .8rem 1.8rem; border-top: 1px dashed rgba(185,167,255,.45); color: var(--bs-ink-muted); text-align: center; }
.reading__comments-spark { display: inline-block; color: var(--bs-accent-strong); animation: comments-letter-wake 2.8s var(--bs-ease-soft) infinite; }
@keyframes comments-letter-wake { 0%, 100% { opacity: .68; transform: translateY(0) rotate(-8deg); } 50% { opacity: 1; transform: translateY(-3px) rotate(8deg); } }
:root.bs-reduced-motion .reading__comments-spark { animation: none; }
:root.bs-motion-paused .reading__comments-spark { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) { .reading__comments-spark { animation: none; } }
.reading__crumbs { display: flex; gap: .6rem; align-items: center; color: var(--bs-ink-muted); font-size: .88rem; }
.reading__crumbs a { color: var(--bs-link); text-decoration: none; flex: none; max-width: 45%; overflow-wrap: anywhere; }
.reading__crumbs a:hover { text-decoration: underline; text-underline-offset: .25em; }
.reading__crumbs [aria-current] { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.reading__cover { display: block; width: 100%; aspect-ratio: 16/7; max-height: 26rem; margin-top: 1.3rem; border-radius: .28rem; object-fit: cover; }
.reading h1 { margin: clamp(1.25rem,3vw,1.85rem) 0 .6rem; color: var(--bs-ink); font: 600 clamp(1.68rem, 3.6vw, 2.55rem)/1.38 var(--bs-font-hand); text-wrap: balance; overflow-wrap: anywhere; scroll-margin-top: 7rem; }
.reading h1 > span { display: inline-block; max-width: 100%; vertical-align: top; }
.reading__meta { display: flex; align-items: center; flex-wrap: wrap; gap: 0 clamp(.85rem,2vw,1.5rem); padding-bottom: .8rem; border-bottom: 1px solid var(--home-rule); color: var(--bs-ink-soft); font-size: .92rem; font-variant-numeric: tabular-nums; }
.reading__star { margin-left: auto; }
.reading__revision-jump { display: inline-flex; align-items: center; min-height: 44px; color: var(--bs-accent-ink); text-decoration: underline dotted; text-underline-offset: .26em; }
.reading__revision-jump:hover, .reading__revision-permalink:hover { text-decoration-style: solid; }
.reading__revisions { margin: 1.5rem 0; padding-left: 1rem; border-left: .18rem solid var(--home-pen); }
.reading__revisions-head { display: flex; align-items: center; flex-wrap: wrap; gap: .6rem; color: var(--bs-accent-ink); }
.reading__revisions-pencil { width: 1.6rem; flex: none; }
.reading__revisions-head h2 { margin: 0; color: var(--bs-ink); font-size: 1rem; line-height: 1.45; font-weight: 600; }
.reading__revisions-count { margin-left: auto; color: var(--bs-ink-soft); font-size: .82rem; }
.reading__revisions-list { display: grid; gap: .5rem; margin: .35rem 0 0; padding: 0; list-style: none; }
.reading__revisions-list li { display: grid; grid-template-columns: max-content minmax(0,1fr); align-items: baseline; gap: .75rem; padding: .15rem 0; color: var(--bs-ink-soft); font-size: .95rem; line-height: 1.8; scroll-margin-top: 6.5rem; }
.reading__revisions-list li:target { outline: 2px dashed var(--home-pen); outline-offset: .35rem; }
.reading__revision-permalink { display: inline-flex; align-items: baseline; gap: .2rem; color: var(--bs-link); text-decoration: underline dotted; text-underline-offset: .24em; white-space: nowrap; }
.reading__revision-permalink span { font-size: .8rem; }
.reading__revision-permalink:focus-visible, .reading__revision-jump:focus-visible { outline: 2px solid var(--bs-link); outline-offset: 3px; }
.reading__revisions-list time { font-variant-numeric: tabular-nums; }
.reading__revisions-list p { margin: 0; overflow-wrap: anywhere; }
@media (max-width: 560px) {
  .reading__meta { font-size: .83rem; gap: .15rem 1rem; }
  .reading__meta > span { min-height: 36px; display: inline-flex; align-items: center; }
  .reading__revision-jump { order: 1; flex-basis: 100%; width: fit-content; min-height: 32px; }
  .reading__revisions { margin-block: 1.15rem; padding-left: .85rem; }
  .reading__revisions-list li { grid-template-columns: minmax(0,1fr); gap: .15rem; font-size: .92rem; }
  .reading__revisions-count { margin-left: 0; }
  .reading__revision-permalink { justify-self: start; }
}
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .reading__revisions-list li:target { animation: revision-note-arrive .38s ease-out; }
}
@keyframes revision-note-arrive { from { transform: translateY(5px); background: var(--home-highlight); } }
.reading__journey { display: flow-root; --reading-anchor-offset: 6rem; }
.reading__journey--charted { --reading-anchor-offset: 11rem; }
.reading__journey--charted .reading__body { margin-top: 1.1rem; }
@media (max-height: 479px) { .reading__journey--charted { --reading-anchor-offset: 6rem; } }
.reading__body { max-width: 46rem; margin: 2rem auto 0; padding: .35rem clamp(.25rem,1.2vw,1rem) 0; color: var(--bs-ink-body); line-height: 1.9; overflow-wrap: anywhere; }
.reading__body :deep(:is(h2,h3,h4)) { margin: 1.85em 0 .75em; font-weight: 600; line-height: 1.5; color: var(--bs-ink); text-wrap: balance; }
.reading__body :deep(h2) { font-size: 1.55em; }
.reading__body :deep(h3) { font-size: 1.26em; }
.reading__body :deep(p) { margin: 1em 0; text-wrap: pretty; }
.reading__body :deep(a) { color: var(--bs-link-strong); text-decoration-color: var(--bs-border-accent); text-underline-offset: .21em; }
.reading__body :deep(code) { padding: .12rem .34rem; border-radius: .25rem; background: var(--bs-tint-lilac); }
.reading__body :deep(pre) { overflow-x: auto; padding: 1.1rem; border-radius: .4rem; background: var(--bs-code-bg); color: var(--bs-code-ink); }
.reading__body :deep(pre code) { padding: 0; background: transparent; }
.reading__body :deep(img) { max-width: 100%; height: auto; border-radius: .28rem; }
.reading__body :deep(blockquote) { margin: 1.7rem 0; padding: .1rem 1.2rem; border-left: .2rem solid var(--home-pen); background: var(--home-blush); color: var(--bs-ink-body); }
.reading__tags { display: flex; flex-wrap: wrap; gap: .2rem 1.25rem; margin: 2.25rem 0 0; padding: 0; list-style: none; }
.reading__tags li { max-width: 100%; color: var(--bs-link); font-size: .95rem; overflow-wrap: anywhere; }
.reading__tags a { display: inline-flex; align-items: center; min-height: 44px; color: inherit; text-decoration: none; }
.reading__tags a:hover { text-decoration: underline; text-underline-offset: .3em; }
.reading__tags a:focus-visible { outline: 2px solid var(--bs-link); outline-offset: 3px; }

/* Code copy buttons and heading anchors (progressive enhancement over v-html). */
.reading__body :deep(pre) { position: relative; }
.reading__body :deep(pre) { padding-top: 3.8rem; }
.reading__body :deep(.code-copy) { position: absolute; top: .6rem; right: .6rem; min-height: 2.75rem; padding: .35rem .7rem; border: 1px solid rgba(255,250,245,.4); border-radius: 999px; background: rgba(255,250,245,.16); color: var(--bs-code-ink); font: inherit; font-size: .75rem; cursor: pointer; opacity: 0; transition: var(--bs-dur-quick) ease; }
.reading__body :deep(pre:hover .code-copy), .reading__body :deep(.code-copy:focus-visible) { opacity: 1; }
.reading__body :deep(.code-copy:hover:not([aria-disabled="true"])) { background: rgba(255,143,179,.42); transform: translateY(-1px); }
.reading__body :deep(.code-copy[aria-disabled="true"]) { opacity: 1; cursor: wait; }
.reading__body :deep(.code-copy:focus-visible), .reading__body :deep(pre:focus-visible) { outline: 2px solid var(--bs-pink); outline-offset: 2px; }
.reading__body :deep(.code-receipt) { margin: .35rem 0 1rem; color: var(--bs-ink-soft); font-size: .78rem; }
.reading__body :deep(.code-receipt:empty) { display: none; }
@media (hover: none) { .reading__body :deep(.code-copy) { opacity: 1; } }
.reading__body :deep(h2), .reading__body :deep(h3), .reading__body :deep(h4) { position: relative; scroll-margin-top: var(--reading-anchor-offset); }
.reading__body :deep(:is(h2, h3, h4):focus-visible) { outline: 2px dashed var(--bs-link-strong); outline-offset: .35rem; border-radius: .2rem; }
.reading__body :deep(.heading-permalink) { position: absolute; inset: 0 auto auto -1.4rem; display: grid; place-items: center; width: 1.4rem; min-height: 2rem; border-radius: .3rem; color: var(--bs-accent-ink); text-decoration: none; opacity: 0; transition: opacity var(--bs-dur-base) ease; }
.reading__body :deep(.heading-permalink)::before { content: '✦'; font-size: .8rem; }
.reading__body :deep(h2:hover .heading-permalink), .reading__body :deep(h3:hover .heading-permalink), .reading__body :deep(h4:hover .heading-permalink), .reading__body :deep(.heading-permalink:focus-visible) { opacity: 1; }
.reading__body :deep(.heading-permalink:focus-visible) { outline: 2px solid var(--bs-link-strong); outline-offset: 1px; }
@media (hover: none) { .reading__body :deep(.heading-permalink) { opacity: .8; } }
.reading__body :deep(.is-flashing) { animation: heading-flash var(--bs-dur-slow) ease; }
@keyframes heading-flash { 0% { text-shadow: none; } 40% { text-shadow: 0 0 18px rgba(255,143,179,.8); } 100% { text-shadow: none; } }

/* End-of-article thank-you card. */
.reading__finale { margin-top: 2.4rem; padding: 1.5rem 1.4rem; border-block: 1px solid var(--home-rule); text-align: center; }
.reading__finale-mark { margin: 0; color: var(--bs-accent-ink); letter-spacing: .3em; }
.reading__finale strong { display: block; margin-top: .4rem; color: var(--bs-ink); font-size: 1.15rem; }
.reading__finale-text { max-width: 30rem; margin: .45rem auto 0; color: var(--bs-ink-soft); font-size: .92rem; line-height: 1.8; }
.reading__finale-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: .7rem; margin-top: 1.1rem; }
.reading__finale-actions button, .reading__finale-actions a { display: inline-flex; align-items: center; min-height: 44px; box-sizing: border-box; padding: .4rem 1rem; border: 0; border-radius: .3rem; background: var(--bs-link-strong); color: var(--bs-paper); font: inherit; font-weight: 600; text-decoration: none; cursor: pointer; }
.reading__finale-actions .reading__finale-ghost { background: transparent; color: var(--bs-link-strong); }
.reading__finale-actions :is(button,a):hover { text-decoration: underline; text-underline-offset: .25em; }

/* Apply typography immediately; only the studio decoration animates. */
.reading__body { font-size: var(--bs-read-size, 1rem); }
.reading__body :deep(p), .reading__body :deep(li) { line-height: var(--bs-read-leading, 1.9); }

/* 从摘抄本跳回来时的一句话高亮：淡黄荧光笔，2.6 秒后退场。
   用 Custom Highlight 直接染文字，所以颜色要走 ::highlight() 伪元素。 */
::highlight(excerpt-jump) {
  background-color: rgba(255, 228, 138, .85);
  color: var(--bs-ink-on-accent);
  text-decoration: underline;
  text-decoration-color: rgba(255, 143, 179, .9);
  text-decoration-thickness: 2px;
  text-underline-offset: .18em;
}
/* 老浏览器的退化方案：整段轻轻亮一下，读者至少知道停在哪。 */
.reading__body :deep(.is-excerpt-glance) {
  border-radius: .5rem;
  box-shadow: 0 0 0 .35rem rgba(255, 228, 138, .45);
  background: rgba(255, 228, 138, .22);
  transition: background .4s ease, box-shadow .4s ease;
}

/* 上一篇 / 下一篇：两页并排，像翻开下一页的手账。 */
.reading__step { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .7rem; margin-top: 1.6rem; }
.reading__step-link { display: grid; gap: .38rem; padding: .95rem 0; border-top: 1px solid var(--home-rule); color: var(--bs-ink-body); text-decoration: none; }
.reading__step-link small { color: var(--bs-accent-ink); font-size: .88rem; }
.reading__step-link strong { color: var(--bs-ink); font-size: 1.1rem; line-height: 1.55; text-wrap: balance; overflow-wrap: anywhere; }
.reading__step-meta { color: var(--bs-ink-muted); font-size: .85rem; line-height: 1.5; overflow-wrap: anywhere; }
.reading__step-link:hover strong { color: var(--bs-link-strong); text-decoration: underline; text-underline-offset: .2em; }
.reading__step-link.is-next { text-align: right; }
.reading__step-link.is-empty { border: 0; }
.reading__step-link:focus-visible { outline: 2px solid var(--bs-link); outline-offset: 3px; }
@media (max-width: 560px) { .reading__step { grid-template-columns: 1fr; } .reading__step-link.is-empty { display: none; } }

</style>
