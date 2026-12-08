/** One boundary for the desk, home, compass and article return bookmark. */
const validProgress = (progress: number) => Number.isFinite(progress) && progress >= 0 && progress <= 1;
const FINISHED_AT = .995;

export const canResumeReading = (progress: number): boolean => validProgress(progress) && progress >= .03 && progress < FINISHED_AT;
export const isReadingFinished = (progress: number): boolean => validProgress(progress) && progress >= FINISHED_AT;

/** A rounded unfinished bookmark must not accidentally say “100%”. */
export const readingPercent = (progress: number): number => {
  if (!Number.isFinite(progress)) return 0;
  const bounded = Math.min(1, Math.max(0, progress));
  return bounded >= FINISHED_AT ? 100 : Math.min(99, Math.round(bounded * 100));
};
