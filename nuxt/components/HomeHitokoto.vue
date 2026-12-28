<script setup lang="ts">
const props = defineProps<{ running: boolean }>();

// The complete first line is server rendered. Only an explicit refresh goes online.
const localQuotes = [
  { text: '星星发亮是为了让每一个人，有一天都能找到属于自己的星星。', from: '小王子' },
  { text: '慢慢来，比较快。', from: '生活倒影' },
  { text: '把每一个平凡的日子，过成想纪念的样子。', from: '生活倒影' },
  { text: '愿你有前进一寸的勇气，亦有后退一步的从容。', from: '生活倒影' },
  { text: '代码是写给人看的，只是顺便能在机器上运行。', from: 'SICP' },
];
const quote = ref(localQuotes[0]!);
const ready = ref(false);
const loading = ref(false);
const letters = computed(() => Array.from(quote.value.text));
const visible = ref(letters.value.length);
const typing = computed(() => visible.value < letters.value.length);
let request: AbortController | undefined;
let timer: number | undefined;
let index = 0;

function finish() {
  window.clearTimeout(timer);
  visible.value = letters.value.length;
}
function typeNext() {
  visible.value++;
  if (typing.value) timer = window.setTimeout(typeNext, 70);
}
async function nextQuote(signal: AbortSignal) {
  try {
    const response = await fetch('https://v1.hitokoto.cn/?c=a&c=b&c=d&c=i&c=k&max_len=36', {
      signal, referrerPolicy: 'no-referrer',
    });
    if (response.ok) {
      const data = await response.json() as { hitokoto?: unknown; from?: unknown };
      const text = typeof data.hitokoto === 'string' ? data.hitokoto.trim() : '';
      if (text && text !== quote.value.text && Array.from(text).length <= 36) {
        return { text, from: typeof data.from === 'string' ? data.from.trim() : '' };
      }
    }
  } catch {
    // A timeout or a disconnected visit can still show another line.
  }
  do { index = (index + 1) % localQuotes.length; } while (localQuotes[index]!.text === quote.value.text);
  return localQuotes[index]!;
}
async function refresh() {
  if (loading.value || typing.value) return;
  loading.value = true;
  const controller = new AbortController();
  request = controller;
  const timeout = window.setTimeout(() => controller.abort(), 3500);
  try {
    const next = await nextQuote(controller.signal);
    if (request !== controller) return;
    quote.value = next;
    visible.value = 0;
    if (props.running) typeNext();
    else finish();
  } finally {
    window.clearTimeout(timeout);
    request = undefined;
    loading.value = false;
  }
}
watch(() => props.running, active => { if (!active) finish(); });
onMounted(() => { ready.value = true; });
onBeforeUnmount(() => {
  request?.abort();
  request = undefined;
  window.clearTimeout(timer);
});
</script>

<template>
  <div class="home-hero__hitokoto">
    <p class="home-hero__hitokoto-text" aria-live="polite" aria-atomic="true" :aria-busy="loading || typing">
      <span>{{ letters.slice(0, visible).join('') }}<span v-if="typing" class="pending" aria-hidden="true">{{ letters.slice(visible).join('') }}</span></span>
      <small class="home-hero__hitokoto-from" :class="{ pending: typing }">{{ quote.from ? '——「' + quote.from + '」' : '' }}</small>
    </p>
    <button type="button" class="home-hero__hitokoto-refresh" aria-label="换一句一言" title="换一句一言"
      :disabled="!ready" :aria-disabled="loading || typing" :aria-busy="loading" @click="refresh">
      <span aria-hidden="true">↻</span>
    </button>
  </div>
</template>

<style scoped>
.home-hero__hitokoto { display: grid; grid-template-columns: minmax(0,1fr) 44px; align-items: start; gap: .55rem; max-width: 27rem; text-shadow: 0 1px 5px #10172c; }
.home-hero__hitokoto-text { display: grid; margin: 0; gap: .35rem; overflow-wrap: anywhere; }
.home-hero__hitokoto-text > span { min-height: 3.6em; font-size: 1.16rem; line-height: 1.8; letter-spacing: .025em; text-wrap: balance; }
.home-hero__hitokoto-from { min-height: 1.5em; color: #fff2c6; font-size: .88rem; line-height: 1.5; }
/* Reserve the full sentence during typing so the links beneath it never move. */
.pending, button:disabled { visibility: hidden; }
button { display: inline-grid; place-items: center; width: 44px; height: 44px; margin-top: -.35rem; padding: 0; border: 0; color: inherit; text-shadow: inherit; font: inherit; font-size: 1.4rem; background: none; cursor: pointer; }
button:focus-visible { outline: 2px solid #fff5da; outline-offset: 3px; }
button[aria-disabled=true] { cursor: progress; opacity: .7; }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) button span { transition: transform .4s ease; }
  html:not(.bs-reduced-motion,.bs-motion-paused) button:hover span { transform: rotate(.4turn); }
  html:not(.bs-reduced-motion,.bs-motion-paused) button[aria-busy=true] span { animation: hitokoto-spin 1s linear infinite; }
}
@keyframes hitokoto-spin { to { transform: rotate(1turn); } }
@media (max-width: 600px) {
  .home-hero__hitokoto { gap: .2rem; }
  .home-hero__hitokoto-text > span { font-size: 1.04rem; }
}
@media (max-height: 680px) {
  .home-hero__hitokoto-text > span { font-size: .98rem; line-height: 1.65; min-height: 3.3em; }
}
@media (max-width: 380px) and (max-height: 620px) {
  .home-hero__hitokoto-text > span { font-size: .92rem; }
}
@media (min-width: 520px) and (max-height: 510px) {
  .home-hero__hitokoto-text > span { font-size: .95rem; line-height: 1.6; min-height: 0; }
}
@media (min-width: 520px) and (max-width: 639px) and (max-height: 510px) {
  .home-hero__hitokoto-text { gap: .16rem; }
  .home-hero__hitokoto-text > span { font-size: .86rem; line-height: 1.4; }
  .home-hero__hitokoto-from { font-size: .78rem; }
}
</style>
