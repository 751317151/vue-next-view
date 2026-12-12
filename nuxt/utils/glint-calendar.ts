export interface GlintCalendarDay<T> {
  date: string;
  day: number;
  glints: T[];
}

export interface GlintCalendarMonth<T> {
  key: string;
  year: number;
  month: number;
  days: GlintCalendarDay<T>[];
  count: number;
  cells: Array<{ day: number; group?: GlintCalendarDay<T> } | null>;
}

/** Calendar dates are UTC civil dates; keep every record in its original daily order. */
export const glintCalendarMonths = <T extends { date: string }>(glints: readonly T[]): GlintCalendarMonth<T>[] => {
  const dates = new Map<string, T[]>();
  for (const glint of glints) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(glint.date)) continue;
    const parsed = new Date(glint.date + 'T00:00:00Z');
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== glint.date) continue;
    const group = dates.get(glint.date);
    if (group) group.push(glint);
    else dates.set(glint.date, [glint]);
  }

  const months = new Map<string, GlintCalendarDay<T>[]>();
  for (const [date, records] of dates) {
    const key = date.slice(0, 7);
    const day = { date, day: Number(date.slice(8)), glints: records };
    const group = months.get(key);
    if (group) group.push(day);
    else months.set(key, [day]);
  }

  return [...months].sort(([left], [right]) => right.localeCompare(left)).map(([key, records]) => {
    const days = records.sort((left, right) => right.date.localeCompare(left.date));
    const byDay = new Map(days.map((day) => [day.day, day]));
    const first = new Date(key + '-01T00:00:00Z');
    const last = new Date(first);
    last.setUTCMonth(first.getUTCMonth() + 1, 0);
    const offset = (first.getUTCDay() + 6) % 7;
    const cells: GlintCalendarMonth<T>['cells'] = Array.from({ length: offset }, () => null);
    for (let day = 1; day <= last.getUTCDate(); day += 1) cells.push({ day, group: byDay.get(day) });
    while (cells.length % 7) cells.push(null);
    return {
      key, year: first.getUTCFullYear(), month: first.getUTCMonth() + 1, days,
      count: days.reduce((total, day) => total + day.glints.length, 0), cells,
    };
  });
};
