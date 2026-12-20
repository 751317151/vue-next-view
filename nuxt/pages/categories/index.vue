<script setup lang="ts">
import { siteConfig } from '../../../src/config/site';
import type { PublicCategory } from '../../types/public';
const { data: categories, error } = await useAsyncData<PublicCategory[]>(
  'public-categories',
  () => $fetch<PublicCategory[]>('/api/categories'),
);
if (import.meta.server && error.value) setResponseStatus(503);
const entries = computed(() => error.value ? [] : (categories.value || []).map((category) => ({
  slug: category.slug,
  name: category.categoryName,
  count: category.articleCount || 0,
  description: category.description,
})));
useCollectionSeo({
  path: '/categories',
  title: `分类 | ${siteConfig.name}`,
  description: '按技术、生活与创意主题筛选生活倒影中的文章，找到适合此刻阅读的灵感。',
  items: () => entries.value.map((category) => ({
    articleTitle: category.name,
    slug: category.slug,
    path: `/categories/${encodeURIComponent(category.slug)}`,
  })),
});
</script>

<template>
  <MigrationPage class="topic-index-page" title="分类" description="">
    <TopicIndex kind="category" :items="entries" :unavailable="Boolean(error)" />
  </MigrationPage>
</template>

<style scoped>
.topic-index-page { max-width: 1040px; }
</style>
