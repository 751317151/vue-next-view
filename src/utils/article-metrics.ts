/** Keep the existing CJK reading estimate consistent across API and detail UI. */
export const articleWordCount = (text?: string): number => (text || '').replace(/\s+/g, '').length;

export const articleReadingMinutes = (text?: string): number =>
  Math.max(1, Math.round(articleWordCount(text) / 400));
