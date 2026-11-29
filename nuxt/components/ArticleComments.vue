<script setup lang="ts">
import type { PublicComment } from '../../server/utils/comment-store';
import { prefersReducedMotion } from '../utils/motion';

const props = defineProps<{ slug: string }>();
const slug = props.slug;
const { comments, loading, loadingMore, nextCursor, pageError, submitting, shared, removingIds, error, load, loadMore, submit, remove, owns } = useArticleComments(props.slug);
const hasTurnedPage = ref(false);
const pageNotice = ref('');
const name = ref('');
const text = ref('');
const replyTo = ref<PublicComment | null>(null);
const notice = ref('');
const textEl = ref<HTMLTextAreaElement | null>(null);
const headingEl = ref<HTMLElement | null>(null);
let noticeTimer = 0;
let disposed = false;

const roots = computed(() => comments.value.filter((comment) => !comment.parentId));
const replies = (id: string) => comments.value.filter((comment) => comment.parentId === id);
const dateLabel = (value: string) => new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(new Date(value));

const clearNotice = () => {
  window.clearTimeout(noticeTimer);
  notice.value = '';
};
const showNotice = (message: string) => {
  if (disposed) return;
  clearNotice();
  notice.value = message;
  noticeTimer = window.setTimeout(() => { notice.value = ''; }, 2600);
};
const selectReply = async (comment: PublicComment) => {
  if (comment.canReply === false || removingIds.value.includes(comment.id)) return;
  replyTo.value = comment;
  await nextTick();
  if (disposed) return;
  textEl.value?.focus({ preventScroll: true });
  textEl.value?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
};
const cancelReply = () => {
  replyTo.value = null;
  textEl.value?.focus({ preventScroll: true });
};

const send = async () => {
  if (submitting.value || loading.value || !shared.value) return;
  clearNotice();
  if (!text.value.trim()) { showNotice('先写下一点想说的话吧 ✦'); return; }
  const draft = text.value;
  const parentId = replyTo.value?.id ?? null;
  const created = await submit(name.value, draft, parentId);
  if (disposed || !created) return;
  // Readers can keep writing while the previous letter is on its way.
  if (text.value === draft && (replyTo.value?.id ?? null) === parentId) {
    text.value = '';
    replyTo.value = null;
  }
  showNotice(parentId ? '回复已经飘过去啦 ✧' : '评论已经贴好啦 ✧');
};

const askRemove = async (comment: PublicComment, event: MouseEvent) => {
  if (removingIds.value.includes(comment.id)) return;
  if (!window.confirm('把这张小纸条收回来吗？')) return;
  const trigger = event.currentTarget as HTMLButtonElement;
  const replyCount = replies(comment.id).length;
  clearNotice();
  const removed = await remove(comment.id);
  if (disposed) return;
  if (removed) {
    if (replyTo.value?.id === comment.id) replyTo.value = null;
    showNotice(replyCount
      ? '原评论已收回，大家的回复留在评论角落。'
      : '这张小纸条已经收回来啦。');
  }
  // Do not pull focus away from a new draft or another pending operation.
  if (document.activeElement === trigger || document.activeElement === document.body) {
    await nextTick();
    if (!disposed) (removed ? headingEl.value : trigger)?.focus({ preventScroll: true });
  }
};
const prepareLeave = (element: Element) => {
  const note = element as HTMLElement;
  const { offsetTop, offsetLeft, offsetWidth } = note;
  note.style.top = `${offsetTop}px`;
  note.style.left = `${offsetLeft}px`;
  note.style.width = `${offsetWidth}px`;
};
const retry = () => { clearNotice(); void load(); };
const turnPage = async () => {
  if (loadingMore.value || !nextCursor.value) return;
  hasTurnedPage.value = true;
  pageNotice.value = '';
  const loaded = await loadMore();
  if (disposed || !loaded) return;
  pageNotice.value = loaded.added ? `又展开了 ${loaded.added} 张纸条，回信仍和原评论放在一起。` : '这一叠已经在这里啦，继续向前翻翻吧。';
};

onMounted(() => { void load(); });
onBeforeUnmount(() => { disposed = true; window.clearTimeout(noticeTimer); });
</script>

<template>
  <section class="article-comments" aria-labelledby="article-comments-title">
    <div class="article-comments__heading">
      <div>
        <p class="article-comments__kicker">读完以后，留一颗小星星</p>
        <h2 id="article-comments-title" ref="headingEl" tabindex="-1">评论角落 <span>{{ nextCursor || hasTurnedPage ? '已展开 ' : '' }}{{ comments.length }}</span></h2>
      </div>
      <span class="article-comments__spark" aria-hidden="true">✧･ﾟ</span>
    </div>

    <form class="article-comments__form" @submit.prevent="send()">
      <Transition name="comment-envelope">
        <div v-if="replyTo" class="article-comments__reply">
          <span aria-hidden="true">↳ ✉</span>
          <div><strong>回信给 @{{ replyTo.name }}</strong><p>{{ replyTo.text }}</p></div>
          <button type="button" aria-label="取消回复" @click="cancelReply">×</button>
        </div>
      </Transition>
      <label class="sr-only" :for="'comment-name-' + slug">昵称</label>
      <input :id="'comment-name-' + slug" v-model="name" maxlength="28" placeholder="你的名字（可留空）" autocomplete="nickname">
      <label class="sr-only" :for="'comment-text-' + slug">评论内容</label>
      <textarea :id="'comment-text-' + slug" ref="textEl" v-model="text" maxlength="800" rows="3" :placeholder="replyTo ? '回复 @' + replyTo.name + '…' : '写一句温柔的回声…'"></textarea>
      <div class="article-comments__form-foot">
        <span>{{ loading ? '正在接通评论角落…' : shared ? '评论会和路过这里的人相遇。' : '共享评论区还在准备中。' }} <NuxtLink to="/community-guidelines">社区小约定</NuxtLink></span>
        <button type="submit" :disabled="submitting || loading || !shared" :aria-busy="submitting">{{ submitting ? '正在贴上…' : replyTo ? '递出回复 ✦' : '贴上评论 ✦' }}</button>
      </div>
    </form>
    <div class="article-comments__feedback">
      <p class="article-comments__notice" :class="{ 'is-error': error }" role="status">{{ error || notice }}</p>
      <button v-if="!shared && !loading && error" type="button" class="article-comments__retry" @click="retry">重新接通</button>
    </div>

    <p v-if="loading" class="article-comments__empty">正在把小纸条捞上来…</p>
    <p v-else-if="shared && !roots.length" class="article-comments__empty">{{ nextCursor ? '还有更早的小纸条，往前翻翻吧 ✧' : '还没有回声，写下第一句吧 ✧' }}</p>
    <div v-if="nextCursor || hasTurnedPage" class="comment-pages" :class="{ 'is-turning': loadingMore, 'is-complete': !nextCursor && !loadingMore }">
      <div class="comment-pages__caption"><span aria-hidden="true">✧</span><span>先读最近的回声，旧纸条也好好收着。</span></div>
      <button type="button" class="comment-pages__turn" :aria-busy="loadingMore" :aria-disabled="loadingMore || !nextCursor" aria-describedby="comment-pages-status" @click="turnPage">
        <span class="comment-pages__papers" aria-hidden="true"><i></i><i></i><i>✦</i></span>
        <span>{{ loadingMore ? '正在翻找小纸条…' : !nextCursor ? '已经翻到第一张啦' : pageError ? '再翻一次 ✧' : '往前翻一叠 ✧' }}</span>
        <span class="comment-pages__arrow" aria-hidden="true">↶</span>
      </button>
      <p id="comment-pages-status" class="comment-pages__status" :class="{ 'is-error': pageError }" aria-live="polite" aria-atomic="true">{{ loadingMore ? '正在打开更早的回声，写好的草稿会留在这里。' : pageError || (!nextCursor ? '这一页的回声，已经全部展开。' : pageNotice || '每次展开一叠，原评论会陪着回复一起出现。') }}</p>
    </div>
    <TransitionGroup name="comment-thread" tag="ol" class="article-comments__list" @before-leave="prepareLeave">
      <li v-for="comment in roots" :key="comment.id" class="comment-note" :class="{ 'is-removing': removingIds.includes(comment.id) }">
        <div class="comment-note__pin" aria-hidden="true">✦</div>
        <div class="comment-note__body">
          <header><strong>{{ comment.name }}</strong><time :datetime="comment.createdAt">{{ dateLabel(comment.createdAt) }}</time></header>
          <p>{{ comment.text }}</p>
          <footer>
            <button v-if="comment.canReply !== false" type="button" :disabled="removingIds.includes(comment.id)" @click="selectReply(comment)">回复</button>
            <button v-if="owns(comment.id)" type="button" :disabled="removingIds.includes(comment.id)" :aria-busy="removingIds.includes(comment.id)" @click="askRemove(comment, $event)">{{ removingIds.includes(comment.id) ? '正在收回…' : '收回' }}</button>
            <CommunityReport target-kind="comment" :target-id="comment.id" :article-slug="comment.articleSlug" />
          </footer>
          <TransitionGroup name="comment-thread" tag="ol" class="comment-note__replies" @before-leave="prepareLeave">
            <li v-for="reply in replies(comment.id)" :key="reply.id" :class="{ 'is-removing': removingIds.includes(reply.id) }">
              <div><strong>{{ reply.name }}</strong><time :datetime="reply.createdAt">{{ dateLabel(reply.createdAt) }}</time></div>
              <p>{{ reply.text }}</p>
              <footer><button v-if="owns(reply.id)" type="button" :disabled="removingIds.includes(reply.id)" :aria-busy="removingIds.includes(reply.id)" @click="askRemove(reply, $event)">{{ removingIds.includes(reply.id) ? '正在收回…' : '收回' }}</button><CommunityReport target-kind="comment" :target-id="reply.id" :article-slug="reply.articleSlug" /></footer>
            </li>
          </TransitionGroup>
        </div>
      </li>
    </TransitionGroup>
  </section>
</template>

<style scoped>
.article-comments { margin-top: 3.5rem; padding-top: 2.1rem; border-top: 1px dashed rgba(185,167,255,.45); }
.article-comments__heading { display:flex; justify-content:space-between; align-items:flex-start; gap:1rem; }
.article-comments__kicker { margin:0 0 .25rem; color:var(--bs-accent-strong); font-size:.76rem; letter-spacing:.08em; }
.article-comments h2 { margin:0; color:var(--bs-ink); font-size:1.35rem; }
.article-comments h2:focus { outline:none; }
.article-comments h2:focus-visible { outline:2px dashed var(--bs-lilac); outline-offset:5px; border-radius:.3rem; }
.article-comments h2 span { color:var(--bs-ink-muted); font-size:.85rem; font-weight:400; }
.article-comments__spark { color:var(--bs-pink); font-size:1.35rem; animation: comment-float 3s ease-in-out infinite; }
.article-comments__form { display:grid; gap:.65rem; margin:1.15rem 0 1.2rem; padding:1rem; border:1px solid var(--bs-border); border-radius:1rem; background:var(--bs-surface-strong); box-shadow:var(--bs-shadow-soft); }
.article-comments__reply { display:flex; align-items:center; gap:.6rem; min-width:0; padding:.55rem .65rem; border-left:2px solid var(--bs-pink); border-radius:.25rem .7rem .7rem .25rem; background:var(--bs-tint-pink); color:var(--bs-accent-strong); transform-origin:left bottom; }
.article-comments__reply > span { font-size:1.1rem; }
.article-comments__reply > div { min-width:0; flex:1; }
.article-comments__reply strong { font-size:.78rem; overflow-wrap:anywhere; }
.article-comments__reply p { margin:.15rem 0 0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--bs-ink-muted); font-size:.76rem; }
.article-comments__reply button { flex:none; width:2.75rem; height:2.75rem; padding:0; border:0; border-radius:50%; background:transparent; color:var(--bs-link); font:inherit; font-size:1.1rem; cursor:pointer; }
.article-comments__reply button:hover { background:var(--bs-surface-soft); }
.article-comments button:focus-visible { outline:2px solid var(--bs-lilac); outline-offset:3px; }
.article-comments input, .article-comments textarea { box-sizing:border-box; min-width:0; width:100%; border:1px solid rgba(185,167,255,.38); border-radius:.7rem; padding:.65rem .75rem; background:var(--bs-surface-solid); color:var(--bs-ink-body); font:inherit; outline:none; }
.article-comments textarea { resize:vertical; line-height:1.65; }
.article-comments input:focus, .article-comments textarea:focus { border-color:var(--bs-pink); box-shadow:0 0 0 3px rgba(255,143,179,.14); }
.article-comments__form-foot { display:flex; align-items:center; justify-content:space-between; gap:.8rem; color:var(--bs-ink-muted); font-size:.76rem; }
.article-comments__form-foot a { color:var(--bs-link); text-decoration:underline; text-decoration-style:dotted; text-underline-offset:3px; }
.article-comments__form-foot button { border:0; border-radius:999px; padding:.58rem .95rem; background:linear-gradient(135deg,var(--bs-yellow),var(--bs-pink)); color:var(--bs-ink-on-accent); font:inherit; font-weight:600; cursor:pointer; transition:transform var(--bs-dur-quick) ease; }
.article-comments__form-foot button:hover:not(:disabled) { transform:translateY(-2px) rotate(-1deg); }
.article-comments__form-foot button:disabled { opacity:.48; cursor:not-allowed; }
.article-comments__feedback { display:flex; align-items:baseline; gap:.6rem; min-height:2.5rem; }
.article-comments__notice { margin:0 0 .8rem; color:var(--bs-accent-strong); font-size:.82rem; overflow-wrap:anywhere; }
.article-comments__notice.is-error { padding-left:.5rem; border-left:2px solid var(--bs-pink); }
.article-comments__retry { flex:none; min-height:2.75rem; padding:.2rem .4rem; border:0; border-radius:.5rem; background:var(--bs-tint-pink); color:var(--bs-link); font:inherit; font-size:.8rem; cursor:pointer; }
.article-comments__empty { padding:1.2rem; color:var(--bs-ink-muted); text-align:center; }
.comment-pages { display:grid; justify-items:center; gap:.65rem; margin:0 0 1.25rem; padding:1rem .65rem .6rem; border-block:1px dashed var(--bs-border); }
.comment-pages__caption { display:flex; align-items:center; justify-content:center; gap:.45rem; color:var(--bs-ink-muted); font-size:.76rem; text-align:center; }
.comment-pages__caption > span:first-child { color:var(--bs-accent-strong); font-size:1rem; }
.comment-pages__turn { display:flex; align-items:center; gap:.8rem; min-height:3.4rem; max-width:100%; padding:.45rem .9rem .45rem .6rem; border:1px solid var(--bs-border); border-radius:.8rem 1.1rem 1.1rem .8rem; background:var(--bs-surface-strong); color:var(--bs-link); box-shadow:0 3px 0 var(--bs-tint-pink); font:inherit; font-size:.85rem; cursor:pointer; transition:background var(--bs-dur-quick) ease, box-shadow var(--bs-dur-quick) ease; }
.comment-pages__turn:hover:not([aria-disabled="true"]) { background:var(--bs-tint-pink); box-shadow:0 4px 0 var(--bs-border); }
.comment-pages__turn[aria-disabled="true"] { cursor:default; }
.is-turning .comment-pages__turn { cursor:progress; }
.comment-pages__papers { position:relative; display:block; flex:none; width:2.1rem; height:2.25rem; }
.comment-pages__papers i { position:absolute; inset:.2rem .25rem; display:grid; place-items:center; border:1px solid var(--bs-border); border-radius:.2rem; background:var(--bs-surface-solid); color:var(--bs-accent-strong); font-size:.9rem; font-style:normal; transform-origin:50% 100%; transition:transform var(--bs-dur-base) var(--bs-ease-soft); }
.comment-pages__papers i:first-child { transform:rotate(-13deg) translateX(-2px); }
.comment-pages__papers i:nth-child(2) { transform:rotate(9deg) translateX(2px); }
.comment-pages__turn:hover:not([aria-disabled="true"]) .comment-pages__papers i:last-child { transform:rotate(-9deg) translateY(-2px); }
.is-turning .comment-pages__papers i:last-child { animation:comment-page-turn 1.2s var(--bs-ease-soft) infinite; }
.comment-pages__arrow { font-size:1.2rem; color:var(--bs-accent-strong); }
.is-complete .comment-pages__papers i:last-child { color:var(--bs-ink-muted); }
.comment-pages__status { min-height:2.5em; margin:0; color:var(--bs-ink-muted); font-size:.75rem; line-height:1.55; text-align:center; overflow-wrap:anywhere; }
.comment-pages__status.is-error { color:var(--bs-link); }
@keyframes comment-page-turn { 0%,100% { transform:rotate(0) translateY(0); } 45% { transform:rotate(-18deg) translate(-3px,-4px); } }
.article-comments__list, .comment-note__replies { display:grid; gap:.8rem; margin:0; padding:0; list-style:none; }
.article-comments__list, .comment-note__replies { position:relative; }
.comment-note { position:relative; box-sizing:border-box; display:grid; grid-template-columns:auto minmax(0,1fr); gap:.7rem; padding:.9rem; border:1px solid var(--bs-border); border-radius:1rem; background:var(--bs-surface-strong); box-shadow:var(--bs-shadow-soft); transform:rotate(-.2deg); transition:transform var(--bs-dur-quick) ease; }
.comment-note:focus-within { z-index:2; }
.comment-note:nth-child(even) { transform:rotate(.2deg); }
.comment-note:hover { transform:translateY(-2px) rotate(0); }
.comment-note__pin { display:grid; place-items:center; width:1.75rem; height:1.75rem; border-radius:50%; background:rgba(255,228,138,.48); color:var(--bs-accent-strong); }
.comment-note__body header, .comment-note__replies li > div { display:flex; flex-wrap:wrap; align-items:baseline; gap:.25rem .55rem; overflow-wrap:anywhere; }
.comment-note__body header strong, .comment-note__replies strong { color:var(--bs-ink); font-size:.84rem; }
.comment-note time { color:var(--bs-ink-subtle); font-size:.74rem; }
.comment-note p { margin:.4rem 0; color:var(--bs-ink-body); line-height:1.75; white-space:pre-wrap; overflow-wrap:anywhere; }
.comment-note footer { display:flex; gap:.7rem; }
.comment-note footer > .community-report { margin-left:auto; }
.comment-note footer button { min-height:2rem; padding:0 .2rem; border:0; border-radius:.3rem; background:transparent; color:var(--bs-link); font:inherit; font-size:.76rem; cursor:pointer; }
.comment-note footer button:hover:not(:disabled) { color:var(--bs-accent-strong); }
.comment-note footer button:disabled { cursor:wait; color:var(--bs-ink-muted); }
.comment-note.is-removing { border-style:dashed; transform:none; }
.comment-note.is-removing .comment-note__pin { animation:comment-unpin 1.1s ease-in-out infinite; }
.comment-note__replies { margin-top:.75rem; padding-left:.8rem; border-left:2px solid rgba(185,167,255,.38); }
.comment-note__replies:empty { display:none; }
.comment-note__replies li { box-sizing:border-box; padding:.65rem .7rem; border:1px solid transparent; border-radius:.7rem; background:var(--bs-tint-pink); }
.comment-note__replies li.is-removing { border-color:var(--bs-pink); border-style:dashed; }
.comment-thread-enter-active, .comment-thread-leave-active, .comment-thread-move { transition:opacity var(--bs-dur-base) ease, transform var(--bs-dur-base) var(--bs-ease-soft); }
.comment-thread-enter-from { opacity:0; transform:translateY(.6rem) rotate(-1deg); }
.comment-thread-leave-active { position:absolute; box-sizing:border-box; pointer-events:none; }
.comment-thread-leave-to { opacity:0; transform:translateY(-.5rem) scale(.98); }
.comment-thread-leave-active .comment-note__replies { visibility:hidden; }
.comment-envelope-enter-active, .comment-envelope-leave-active { transition:opacity var(--bs-dur-quick) ease, transform var(--bs-dur-quick) var(--bs-ease-pop); }
.comment-envelope-enter-from, .comment-envelope-leave-to { opacity:0; transform:translateY(.3rem) rotate(-1deg); }
@keyframes comment-unpin { 0%,100% { transform:rotate(-10deg); } 50% { transform:rotate(12deg) translateY(-2px); } }
@keyframes comment-float { 0%,100% { transform:translateY(0) rotate(-4deg); } 50% { transform:translateY(-4px) rotate(4deg); } }
@media (max-width:560px) { .article-comments__form-foot { align-items:stretch; flex-direction:column; } .article-comments__form-foot button { width:100%; min-height:2.75rem; } .article-comments__feedback { min-height:3.3rem; } .comment-note footer button { min-height:2.75rem; } }
@media (prefers-reduced-motion:reduce) { .article-comments__spark, .comment-note, .comment-note__pin, .article-comments__form-foot button, .comment-thread-enter-active, .comment-thread-leave-active, .comment-thread-move, .comment-envelope-enter-active, .comment-envelope-leave-active { animation:none; transition:none; } }
@media (prefers-reduced-motion:reduce) { .comment-pages__papers i { animation:none !important; transition:none; } }
html.bs-reduced-motion .comment-note__pin, html.bs-reduced-motion .article-comments__spark { animation:none; }
</style>
