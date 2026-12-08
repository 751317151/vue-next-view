/** Keep the reading controls and article preview on the same typography scale. */
export const readingSizes = [
  { value: 'sm', label: '小', size: '.94rem' },
  { value: 'md', label: '中', size: '1rem' },
  { value: 'lg', label: '大', size: '1.12rem' },
] as const;

export const readingLeadings = [
  { value: 'snug', label: '紧', leading: '1.7' },
  { value: 'cozy', label: '适中', leading: '1.9' },
  { value: 'loose', label: '松', leading: '2.15' },
] as const;

export type ReadingFontSize = (typeof readingSizes)[number]['value'];
export type ReadingLeading = (typeof readingLeadings)[number]['value'];

export const readingTypography = (size: unknown, leading: unknown) => ({
  '--bs-read-size': readingSizes.find((choice) => choice.value === size)?.size ?? readingSizes[1].size,
  '--bs-read-leading': readingLeadings.find((choice) => choice.value === leading)?.leading ?? readingLeadings[1].leading,
});
