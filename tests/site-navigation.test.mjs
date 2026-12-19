import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawerDestinations, navigationGroups, siteDestinations } from '../src/config/navigation.ts';
import { navigationLocation } from '../src/utils/navigation-location.ts';

test('every public destination has one local route and one place on the walking map', () => {
  const routes = siteDestinations.map((item) => item.to);
  assert.equal(new Set(routes).size, routes.length);
  assert.deepEqual([...routes].sort(), ['/', '/about', '/archive', '/categories', '/colophon', '/community-guidelines', '/desk', '/explore', '/friend', '/glints', '/message', '/now', '/search', '/subscribe', '/tags'].sort());
  const grouped = navigationGroups.flatMap((group) => siteDestinations.filter((item) => item.group === group.id));
  assert.equal(grouped.length, siteDestinations.length);
  assert.equal(new Set(grouped.map((item) => item.id)).size, siteDestinations.length);
  for (const item of siteDestinations) {
    assert.ok(item.to.startsWith('/') && !item.to.startsWith('//'));
    assert.ok(item.label && item.hint && item.emoji && item.keywords);
  }
  assert.ok(drawerDestinations.some((item) => item.to === '/subscribe'));
  assert.ok(drawerDestinations.some((item) => item.to === '/friend'));
  assert.ok(!drawerDestinations.some((item) => item.to === '/'));
});

test('exact stops normalize trailing slashes, queries and fragments', () => {
  for (const destination of siteDestinations) {
    for (const suffix of ['', '/', '?q=Nuxt#results']) {
      const location = navigationLocation(destination.to + suffix);
      assert.deepEqual(location, { label: destination.label, destinationId: destination.id, exact: true });
    }
  }
});

test('nested topic and glint pages identify the area without claiming the index is this page', () => {
  for (const [path, id] of [['/categories/frontend', 'categories'], ['/tags/vue/', 'tags'], ['/glints/a-small-light', 'glints']]) {
    assert.deepEqual(navigationLocation(path), { label: siteDestinations.find((item) => item.id === id).label, destinationId: id, exact: false });
  }
});

test('article pages and unknown locations do not mark unrelated navigation links current', () => {
  assert.deepEqual(navigationLocation('/article/nuxt4-seo-checklist'), { label: '故事书页', destinationId: null, exact: false });
  for (const path of ['/friendship', '/glints-other', '/article', '/unknown', '/categories-old/a']) {
    assert.deepEqual(navigationLocation(path), { label: '散步途中', destinationId: null, exact: false });
  }
});
