import type { Page } from '@playwright/test';

// Native touch input also tests gesture cancellation when the page scrolls.
export async function swipeHero(page: Page, dx: number, dy = 2, x = 185, y = 185) {
  const client = await page.context().newCDPSession(page);
  try {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 6; i++) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x: x + dx * i / 6, y: y + dy * i / 6 }],
      });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await client.detach();
  }
}
