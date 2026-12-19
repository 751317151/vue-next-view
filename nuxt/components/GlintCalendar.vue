<script setup lang="ts">
import type { PublicGlint } from '../types/public';
import { glintCalendarMonths } from '../utils/glint-calendar';

const props = defineProps<{ glints: PublicGlint[] }>();

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const ACCENTS = ['var(--bs-peach)', 'var(--bs-mint)', 'var(--bs-lilac)', 'var(--bs-pink)'];
const TILTS = ['-.35deg', '.28deg', '-.18deg', '.4deg'];

/**
 * 把微光按年月摊成一页页手账月历。日期用 UTC 构造，避免不同时区
 * 在月初或月末把某一格算到隔壁月份。
 */
const months = computed(() => glintCalendarMonths(props.glints).map((month, index) => ({
  ...month, accent: ACCENTS[index % ACCENTS.length]!, tilt: TILTS[index % TILTS.length]!,
})));

/** 悬停日期贴纸或右侧纸条时，两边同时发亮，像在纸上把同一天圈起来。 */
const activeDate = ref('');

const lightUp = (date: string) => {
  activeDate.value = date;
};

const coolDown = (date: string) => {
  if (activeDate.value === date) activeDate.value = '';
};

// A colon cannot occur in a published slug, keeping daily and note links distinct.
const dayId = (date: string) => 'glint-day:' + date;
const focusDay = (event: MouseEvent, date: string) => {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  // The browser owns scrolling and history. Only pass keyboard focus into
  // the visible bundle so the next Tab reaches its first real destination.
  document.getElementById(dayId(date))?.focus({ preventScroll: true });
};

const glintLink = (glint: PublicGlint) =>
  glint.path || `/glints/${encodeURIComponent(glint.slug)}`;
</script>

<template>
  <div class="glint-calendar">
    <article
      v-for="month in months"
      :key="month.key"
      class="calendar-month"
      :style="{ '--month-accent': month.accent, '--month-tilt': month.tilt }"
    >
      <span class="calendar-month__tape" aria-hidden="true"></span>

      <header class="calendar-month__head">
        <p class="calendar-month__year">{{ month.year }}</p>
        <p class="calendar-month__title">
          <strong>{{ month.month }}</strong><span>月</span>
        </p>
        <p class="calendar-month__count">{{ month.count }} 条短记</p>
      </header>

      <div class="calendar-month__body">
        <div class="calendar-month__grid" :aria-label="`${month.year} 年 ${month.month} 月的短记日期`">
          <span v-for="weekday in WEEKDAYS" :key="weekday" class="calendar-month__weekday" aria-hidden="true">
            {{ weekday }}
          </span>

          <template v-for="(cell, index) in month.cells" :key="`${month.key}-${index}`">
            <span v-if="!cell" class="calendar-month__blank" aria-hidden="true"></span>
            <a
              v-else-if="cell.group && cell.group.glints.length > 1"
              :href="'#' + dayId(cell.group.date)"
              class="calendar-day is-lit calendar-day--stacked"
              :class="{ 'is-active': activeDate === cell.group.date }"
              :aria-label="`${month.month} 月 ${cell.day} 日 · ${cell.group.glints.length} 条短记，翻看这一天`"
              @pointerenter="lightUp(cell.group.date)"
              @pointerleave="coolDown(cell.group.date)"
              @focus="lightUp(cell.group.date)"
              @blur="coolDown(cell.group.date)"
              @click="focusDay($event, cell.group.date)"
            >
              <span class="calendar-day__number">{{ cell.day }}</span>
              <span class="calendar-day__stack-count" aria-hidden="true">{{ cell.group.glints.length }}</span>
            </a>
            <NuxtLink
              v-else-if="cell.group?.glints[0]"
              :to="glintLink(cell.group.glints[0])"
              class="calendar-day is-lit"
              :class="{ 'is-active': activeDate === cell.group.date }"
              :aria-label="`${month.month} 月 ${cell.day} 日 · ${cell.group.glints[0].title}`"
              @pointerenter="lightUp(cell.group.date)"
              @pointerleave="coolDown(cell.group.date)"
              @focus="lightUp(cell.group.date)"
              @blur="coolDown(cell.group.date)"
            >
              <span class="calendar-day__number">{{ cell.day }}</span>
              <span class="calendar-day__stamp" aria-hidden="true">{{ cell.group.glints[0].emoji }}</span>
            </NuxtLink>
            <span v-else class="calendar-day">
              <span class="calendar-day__number">{{ cell.day }}</span>
            </span>
          </template>
        </div>

        <ul class="calendar-month__slips" :aria-label="`${month.year} 年 ${month.month} 月的短记`">
          <li
            v-for="day in month.days"
            :id="dayId(day.date)"
            :key="day.date"
            class="calendar-notes"
            :class="{ 'calendar-notes--stacked': day.glints.length > 1, 'is-active': activeDate === day.date }"
            :aria-labelledby="dayId(day.date) + '-label'"
            tabindex="-1"
            @pointerenter="lightUp(day.date)"
            @pointerleave="coolDown(day.date)"
            @focusin="lightUp(day.date)"
            @focusout="coolDown(day.date)"
          >
            <p :id="dayId(day.date) + '-label'" class="calendar-notes__label">
              <time :datetime="day.date">{{ month.month }} 月 <b>{{ day.day }}</b> 日</time>
              <span v-if="day.glints.length > 1">同日短记 · {{ day.glints.length }} 条</span>
              <i v-else aria-hidden="true">✦</i>
            </p>
            <ul class="calendar-notes__bundle">
              <li v-for="(glint, index) in day.glints" :key="glint.id" :style="{ '--note-order': index }">
                <NuxtLink :to="glintLink(glint)" class="calendar-slip">
                  <span class="calendar-slip__stamp" aria-hidden="true">{{ glint.emoji }}</span>
                  <span class="calendar-slip__copy">
                    <strong>{{ glint.title }}</strong>
                    <small>{{ glint.summary || glint.text }}</small>
                  </span>
                  <span class="calendar-slip__arrow" aria-hidden="true">↗</span>
                </NuxtLink>
              </li>
            </ul>
          </li>
        </ul>
      </div>
    </article>
  </div>
</template>

<style scoped>
.glint-calendar { display: grid; gap: 1rem; }

/* 一页月历：边缘微翘、顶部贴一条胶带，像从手账里抽出来的一页。 */
.calendar-month {
  position: relative;
  padding: 1.1rem 1.15rem 1.15rem;
  border: 1px solid var(--bs-border);
  border-radius: 1.1rem 1.35rem 1.2rem 1.05rem;
  background:
    linear-gradient(90deg, transparent 2.45rem, rgba(255, 189, 138, .13) 2.45rem, rgba(255, 189, 138, .13) 2.52rem, transparent 2.52rem),
    var(--bs-paper-strong);
  box-shadow: var(--bs-shadow-soft);
  transform: rotate(var(--month-tilt));
  transition: transform var(--bs-dur-base) var(--bs-ease-pop), box-shadow var(--bs-dur-base) ease;
}
.calendar-month:hover { transform: rotate(0); box-shadow: var(--bs-shadow); }
:root.bs-dark .calendar-month {
  background:
    linear-gradient(90deg, transparent 2.45rem, rgba(255, 201, 155, .08) 2.45rem, rgba(255, 201, 155, .08) 2.52rem, transparent 2.52rem),
    var(--bs-paper-strong);
}

.calendar-month__tape {
  position: absolute;
  top: -.5rem;
  left: 1.6rem;
  width: 4.3rem;
  height: 1rem;
  background: color-mix(in srgb, var(--month-accent) 62%, transparent);
  box-shadow: 0 2px 5px rgba(95, 66, 118, .1);
  transform: rotate(-2deg);
  clip-path: polygon(3% 12%, 97% 0, 100% 87%, 2% 100%);
}

.calendar-month__head {
  display: flex;
  align-items: baseline;
  gap: .55rem;
  padding-bottom: .55rem;
  border-bottom: 1px dashed var(--bs-border-accent);
}
.calendar-month__year { margin: 0; color: var(--bs-ink-muted); font-size: .7rem; letter-spacing: .16em; }
.calendar-month__title { display: flex; align-items: baseline; gap: .15rem; margin: 0; color: var(--bs-ink); }
.calendar-month__title strong { font-size: 1.75rem; font-weight: 700; line-height: 1; }
.calendar-month__title span { color: var(--bs-ink-soft); font-size: .78rem; }
.calendar-month__count {
  margin: 0 0 0 auto;
  padding: .1rem .5rem;
  border: 1px dashed var(--bs-border-accent);
  border-radius: 999px;
  color: var(--bs-accent-ink);
  font-size: .65rem;
}

.calendar-month__body {
  display: grid;
  grid-template-columns: minmax(0, 14.5rem) minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
  margin-top: .8rem;
}

.calendar-month__grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: .16rem;
}
.calendar-month__weekday {
  padding-bottom: .18rem;
  color: var(--bs-ink-subtle);
  font-size: .62rem;
  text-align: center;
}

.calendar-month__blank { aspect-ratio: 1; }

.calendar-day {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border-radius: 45% 55% 48% 52%;
  color: var(--bs-ink-muted);
  font-size: .7rem;
  text-decoration: none;
}
.calendar-day__number { position: relative; z-index: 1; }
.calendar-day.is-lit {
  border: 1px dashed var(--bs-border-accent);
  background: var(--bs-tint-yellow);
  box-shadow: 1.5px 1.5px 0 var(--bs-ink-line);
  color: var(--bs-ink);
  transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick) ease, background var(--bs-dur-quick) ease;
}
.calendar-day.is-lit:nth-child(3n + 1) { transform: rotate(-3deg); }
.calendar-day.is-lit:nth-child(3n + 2) { transform: rotate(2deg); }
.calendar-day.is-lit:hover,
.calendar-day.is-lit:focus-visible,
.calendar-day.is-lit.is-active {
  z-index: 2;
  background: var(--bs-tint-pink);
  box-shadow: 2.5px 3px 0 var(--bs-ink-line);
  transform: translateY(-2px) rotate(0) scale(1.08);
  outline: none;
}
.calendar-day.is-lit:focus-visible { outline: 3px solid rgba(185, 167, 255, .72); outline-offset: 1px; }
.calendar-day__stamp {
  position: absolute;
  right: -.2rem;
  bottom: -.15rem;
  display: grid;
  place-items: center;
  width: 1.15rem;
  height: 1.15rem;
  border: 1px solid var(--bs-hairline);
  border-radius: 50%;
  background: var(--bs-paper-strong);
  font-size: .66rem;
  line-height: 1;
}

/* 同一天的几束光叠成一枚小贴纸，日期通向完整纸夹而非其中一条。 */
.calendar-day.is-lit.calendar-day--stacked { isolation: isolate; border-style: solid; }
.calendar-day--stacked::before { position: absolute; inset: -2px 1px 1px -1px; z-index: -1; border: 1px solid var(--bs-border-accent); border-radius: inherit; background: var(--bs-paper-strong); content: ''; transform: rotate(-9deg); transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.calendar-day--stacked:is(:hover, :focus-visible, .is-active)::before { transform: translate(-2px, -1px) rotate(-14deg); }
.calendar-day__stack-count { position: absolute; right: -.24rem; bottom: -.18rem; z-index: 2; display: grid; place-items: center; min-width: 1.05rem; height: 1.05rem; padding-inline: .1rem; box-sizing: border-box; border: 1px solid var(--bs-ink-line); border-radius: .25rem; background: var(--bs-mint); color: var(--bs-ink-on-accent); font: 700 .6rem/1 ui-monospace, monospace; transform: rotate(7deg); }

.calendar-month__slips { display: grid; gap: .7rem; min-width: 0; margin: 0; padding: 0; list-style: none; }
.calendar-notes { position: relative; min-width: 0; padding: .3rem; border: 1px solid transparent; border-radius: .3rem .8rem .7rem .3rem; scroll-margin-block: 7rem; transition: background var(--bs-dur-base) ease, border-color var(--bs-dur-base) ease; }
.calendar-notes--stacked { border-color: var(--bs-border); background: var(--bs-surface); box-shadow: 2px 3px 0 var(--bs-hairline); }
.calendar-notes--stacked::after { position: absolute; top: -.35rem; right: .6rem; width: .4rem; height: 1.1rem; border: 1.5px solid var(--bs-ink-muted); border-radius: .3rem .3rem .2rem .2rem; content: ''; transform: rotate(12deg); pointer-events: none; }
.calendar-notes:is(:target, .is-active, :focus-within) { border-color: var(--bs-border-accent); background: var(--bs-tint-yellow); }
.calendar-notes:focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; }
.calendar-notes__label { position: relative; display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: .3rem .65rem; margin: 0 .4rem .2rem; padding: .15rem 0 .35rem; color: var(--bs-ink-muted); font-size: .63rem; line-height: 1.7; }
.calendar-notes__label::after { position: absolute; inset: auto 0 0; height: 1px; background: var(--month-accent); content: ''; transform: scaleX(.18); transform-origin: left; transition: transform var(--bs-dur-mid) var(--bs-ease-glide); }
.calendar-notes:is(:target, .is-active, :focus-within) .calendar-notes__label::after { transform: scaleX(1); }
.calendar-notes__label b { color: var(--bs-accent-ink); font-size: .78rem; font-variant-numeric: tabular-nums; }
.calendar-notes__label > span { color: var(--bs-accent-ink); }
.calendar-notes__label i { color: var(--month-accent); font-size: .7rem; font-style: normal; }
.calendar-notes__bundle { display: grid; gap: .2rem; margin: 0; padding: 0; list-style: none; }
.calendar-notes--stacked .calendar-notes__bundle > li + li { border-top: 1px dashed var(--bs-border); }
.calendar-notes:target .calendar-notes__bundle > li { animation: calendar-note-arrive 420ms var(--bs-ease-glide) both; animation-delay: calc(min(var(--note-order, 0), 4) * 45ms); }
@keyframes calendar-note-arrive { from { opacity: .4; transform: translateY(.35rem) rotate(-.4deg); } to { opacity: 1; transform: none; } }
.calendar-slip {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: .55rem;
  align-items: center;
  min-height: 44px;
  box-sizing: border-box;
  padding: .42rem .55rem;
  border: 1px dashed transparent;
  border-radius: .75rem;
  color: var(--bs-ink-body);
  text-decoration: none;
  transition: transform var(--bs-dur-quick) var(--bs-ease-pop), background var(--bs-dur-quick) ease, border-color var(--bs-dur-quick) ease;
}
.calendar-slip:hover,
.calendar-slip:focus-visible,
.calendar-notes.is-active .calendar-slip {
  border-color: var(--bs-border-accent);
  background: var(--bs-surface-strong);
  transform: translateX(3px) rotate(-.3deg);
  outline: none;
}
.calendar-slip:focus-visible { outline: 3px solid rgba(185, 167, 255, .72); outline-offset: 1px; }
.calendar-slip__stamp {
  display: grid;
  place-items: center;
  width: 1.55rem;
  height: 1.55rem;
  border: 1px dashed var(--bs-border-accent);
  border-radius: 50%;
  background: var(--bs-paper-strong);
  font-size: .78rem;
}
.calendar-slip__copy { display: grid; gap: .02rem; min-width: 0; }
.calendar-slip__copy strong { overflow: hidden; color: var(--bs-ink); font-size: .82rem; font-weight: 600; line-height: 1.45; text-overflow: ellipsis; white-space: nowrap; }
.calendar-slip__copy small { overflow: hidden; color: var(--bs-ink-soft); font-size: .7rem; line-height: 1.55; text-overflow: ellipsis; white-space: nowrap; }
.calendar-slip__arrow { color: var(--bs-ink-faint); font-size: .7rem; transition: transform var(--bs-dur-quick) ease, color var(--bs-dur-quick) ease; }
.calendar-slip:hover .calendar-slip__arrow,
.calendar-slip:focus-visible .calendar-slip__arrow { color: var(--bs-accent-ink); transform: translate(2px, -2px); }

@media (max-width: 720px) {
  .calendar-month { padding: .9rem .8rem 1rem; }
  .calendar-month__body { grid-template-columns: minmax(0, 1fr); }
  .calendar-month__grid { max-width: 19rem; }
  .calendar-slip__copy small { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
}

@media (prefers-reduced-motion: reduce) {
  .calendar-month, .calendar-day.is-lit, .calendar-slip, .calendar-slip__arrow { transition: none; }
  .calendar-month:hover { transform: none; }
  .calendar-day.is-lit:nth-child(3n + 1), .calendar-day.is-lit:nth-child(3n + 2) { transform: none; }
  .calendar-notes, .calendar-notes__label::after, .calendar-day--stacked::before { transition: none; }
  .calendar-notes:target .calendar-notes__bundle > li { animation: none; }
}
html.bs-reduced-motion .calendar-month,
html.bs-reduced-motion .calendar-day.is-lit,
html.bs-reduced-motion .calendar-slip,
html.bs-reduced-motion .calendar-slip__arrow { transition: none; }
html.bs-reduced-motion .calendar-month:hover { transform: none; }
html.bs-reduced-motion .calendar-day.is-lit:nth-child(3n + 1),
html.bs-reduced-motion .calendar-day.is-lit:nth-child(3n + 2) { transform: none; }
html:is(.bs-reduced-motion, .bs-motion-paused) :is(.calendar-notes, .calendar-notes__label::after, .calendar-day--stacked::before) { transition: none; }
html:is(.bs-reduced-motion, .bs-motion-paused) .calendar-notes:target .calendar-notes__bundle > li { animation: none; }
</style>
