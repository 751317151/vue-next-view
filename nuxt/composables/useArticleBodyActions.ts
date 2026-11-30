import { writeClipboardText } from '../utils/clipboard';

/** Enhance only this article's rendered Markdown, and own every listener,
 * permission wait and visual receipt for the lifetime of that page. */
export const useArticleBodyActions = (body: Ref<HTMLElement | null>) => {
  const dispose: Array<() => void> = [];
  let active = false;

  onMounted(() => {
    active = true;
    for (const pre of body.value?.querySelectorAll<HTMLPreElement>('pre') || []) {
      const code = pre.querySelector('code');
      if (!code) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'code-copy';
      button.textContent = '复制 ✧';
      button.setAttribute('aria-label', '复制代码');
      const status = document.createElement('p');
      status.className = 'code-receipt';
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      let controller: AbortController | null = null;
      let receiptTimer = 0;
      const previousTabindex = pre.getAttribute('tabindex');
      const copy = async () => {
        if (!active || controller) return;
        window.clearTimeout(receiptTimer);
        status.textContent = '';
        button.setAttribute('aria-disabled', 'true');
        button.textContent = '正在抄写…';
        controller = new AbortController();
        const result = await writeClipboardText(code.innerText, { signal: controller.signal });
        if (!active) return;
        controller = null;
        button.removeAttribute('aria-disabled');
        if (result === 'copied') {
          button.textContent = '复制好啦 ✨';
          status.textContent = '代码已复制，可以带回自己的编辑器啦。';
          receiptTimer = window.setTimeout(() => {
            button.textContent = '复制 ✧';
            status.textContent = '';
          }, 2200);
        } else if (result !== 'cancelled') {
          button.textContent = '再试一次 ✧';
          status.textContent = '未能自动复制，已选中代码。请长按复制，或按 Ctrl+C / ⌘C。';
          pre.setAttribute('tabindex', previousTabindex || '-1');
          pre.focus({ preventScroll: true });
          const range = document.createRange();
          range.selectNodeContents(code);
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
        }
      };
      button.addEventListener('click', copy);
      pre.appendChild(button);
      pre.insertAdjacentElement('afterend', status);
      dispose.push(() => {
        controller?.abort();
        window.clearTimeout(receiptTimer);
        button.removeEventListener('click', copy);
        if (previousTabindex === null) pre.removeAttribute('tabindex');
        else pre.setAttribute('tabindex', previousTabindex);
        button.remove();
        status.remove();
      });
    }

    for (const heading of body.value?.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]') || []) {
      const previousLabel = heading.getAttribute('aria-label');
      const headingText = heading.textContent?.trim() || '';
      // Keep the heading's accessible name equal to its visible title even
      // when its separately labelled permalink is focused by keyboard.
      if (previousLabel === null) heading.setAttribute('aria-label', headingText);
      const link = document.createElement('a');
      link.className = 'heading-permalink';
      link.href = `#${encodeURIComponent(heading.id)}`;
      link.setAttribute('aria-label', `链接到小节：${headingText}`);
      let timer = 0;
      const flash = () => {
        window.clearTimeout(timer);
        heading.classList.remove('is-flashing');
        heading.classList.add('is-flashing');
        timer = window.setTimeout(() => heading.classList.remove('is-flashing'), 900);
      };
      link.addEventListener('click', flash);
      heading.prepend(link);
      dispose.push(() => {
        window.clearTimeout(timer);
        link.removeEventListener('click', flash);
        heading.classList.remove('is-flashing');
        if (previousLabel === null) heading.removeAttribute('aria-label');
        link.remove();
      });
    }
  });

  onBeforeUnmount(() => { active = false; for (const cleanup of dispose) cleanup(); });
};
