/** Keep Markdown publishing and the optional D1 export on the same draft rule. */
export const parseArticleDraft = (value: string | undefined, label: string): boolean => {
  if (value === undefined) return false;
  if (!/^(true|false)$/i.test(value)) {
    throw new Error('[content] ' + label + ': draft "' + value + '" 必须是 true 或 false');
  }
  return value.toLowerCase() === 'true';
};
