import { expect, type Locator } from '@playwright/test';

/** 點畫面上某個字的正中央。 */
export async function tapWord(reader: Locator, word: string) {
  await expect(reader.locator('article')).toContainText(word);
  const at = await reader.locator('article').evaluate((article, target) => {
    const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const start = walker.currentNode.textContent!.indexOf(target);
      if (start < 0) continue;
      const range = document.createRange();
      range.setStart(walker.currentNode, start);
      range.setEnd(walker.currentNode, start + target.length);
      const box = range.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    }
    throw new Error(`找不到 ${target}`);
  }, word);
  await reader.page().mouse.click(at.x, at.y);
}
