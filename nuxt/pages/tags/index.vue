<script setup lang="ts">
import { siteConfig } from '../../../src/config/site';
import type { PublicTag } from '../../types/public';
const { data: tags, error } = await useAsyncData<PublicTag[]>(
  'public-tags',
  () => $fetch<PublicTag[]>('/api/tags'),
);
if (import.meta.server && error.value) setResponseStatus(503);
const entries = computed(() => error.value ? [] : (tags.value || []).map((tag) => ({
  slug: tag.slug,
  name: tag.tagName,
  count: tag.articleCount || 0,
})));
useCollectionSeo({
  path: '/tags',
  title: `标签 | ${siteConfig.name}`,
  description: '沿着主题标签漫游，发现彼此关联的技术文章、生活记录与创意灵感。',
  items: () => entries.value.map((tag) => ({
    articleTitle: `#${tag.name}`,
    slug: tag.slug,
    path: `/tags/${encodeURIComponent(tag.slug)}`,
  })),
});
</script>

<template>
  <MigrationPage class="topic-index-page" title="标签" description="">
    <TopicIndex kind="tag" :items="entries" :unavailable="Boolean(error)" />
  </MigrationPage>
</template>

<style scoped>
.topic-index-page { max-width: 1040px; }
</style>
