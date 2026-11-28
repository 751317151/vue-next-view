<script setup lang="ts">
import { splitSearchHighlights } from '../../src/utils/search';

const props = defineProps<{ text: string; query: string }>();
const parts = computed(() => splitSearchHighlights(props.text, props.query));
</script>

<template>
  <span class="search-highlight"><template v-for="(part, index) in parts" :key="index"><mark v-if="part.matched">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></span>
</template>

<style scoped>
.search-highlight mark { padding: .02em .04em; border-radius: .18em; background: var(--bs-tint-yellow); color: inherit; box-shadow: inset 0 -.25em 0 var(--bs-tint-yellow); box-decoration-break: clone; -webkit-box-decoration-break: clone; }
</style>
