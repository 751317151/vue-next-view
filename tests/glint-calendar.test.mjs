import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { glintCalendarMonths } from '../nuxt/utils/glint-calendar.ts';

test('every record survives day grouping in stable published order without mutating the source', () => {
  const input = Object.freeze([
    Object.freeze({ date: '2026-11-06', slug: 'first', path: '/glints/first' }),
    Object.freeze({ date: '2026-10-31', slug: 'older' }),
    Object.freeze({ date: '2026-11-07', slug: 'newer' }),
    Object.freeze({ date: '2026-11-06', slug: 'second', path: '/glints/custom-path' }),
    Object.freeze({ date: '2026-11-06', slug: 'third' }),
  ]);
  const months = glintCalendarMonths(input);
  assert.deepEqual(months.map((month) => month.key), ['2026-11', '2026-10']);
  assert.equal(months[0].count, 4);
  assert.deepEqual(months[0].days.map((day) => day.date), ['2026-11-07', '2026-11-06']);
  const sameDay = months[0].days[1];
  assert.deepEqual(sameDay.glints.map((glint) => glint.slug), ['first', 'second', 'third']);
  assert.equal(sameDay.glints[1], input[3]);
  assert.equal(sameDay.glints[1].path, '/glints/custom-path');
  assert.equal(months[0].cells.find((cell) => cell?.day === 6)?.group, sameDay);
  assert.equal(months.reduce((sum, month) => sum + month.count, 0), input.length);
});

test('a leap month keeps February 29 and complete Monday-first weeks', () => {
  const [month] = glintCalendarMonths([{ date: '2024-02-29' }]);
  assert.deepEqual(month.cells.slice(0, 3), [null, null, null]);
  assert.equal(month.cells[3].day, 1); // February 1, 2024 was Thursday.
  assert.equal(month.cells.filter(Boolean).length, 29);
  assert.equal(month.cells.length, 35);
  assert.equal(month.cells[31].group.glints[0].date, '2024-02-29');
});

test('six-week months do not lose the last day and invalid dates do not create phantom months', () => {
  const [month] = glintCalendarMonths([
    { date: '2026-08-31' }, { date: '2023-02-29' }, { date: '2026-11-31' },
    { date: '2026-00-10' }, { date: '2026-13-01' }, { date: '2026-1-01' }, { date: '' },
  ]);
  assert.equal(month.key, '2026-08');
  assert.equal(month.count, 1);
  assert.equal(month.cells.length, 42);
  assert.equal(month.cells[35].group.glints[0].date, '2026-08-31');
  assert.deepEqual(glintCalendarMonths([]), []);
});

test('calendar boundaries agree in UTC, New York and Kiritimati', () => {
  const moduleUrl = new URL('../nuxt/utils/glint-calendar.ts', import.meta.url).href;
  const source = 'import { glintCalendarMonths } from ' + JSON.stringify(moduleUrl) + ';'
    + 'console.log(JSON.stringify(glintCalendarMonths([{date:"2026-01-01"},{date:"2025-12-31"}])));';
  const results = ['UTC', 'America/New_York', 'Pacific/Kiritimati'].map((TZ) => JSON.parse(execFileSync(
    process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', source],
    { encoding: 'utf8', env: { ...process.env, TZ } },
  )));
  assert.deepEqual(results[0], results[1]);
  assert.deepEqual(results[1], results[2]);
  assert.equal(results[0][0].cells[3].day, 1);
  assert.equal(results[0][1].cells[30].day, 31);
});
