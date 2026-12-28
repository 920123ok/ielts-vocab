import { describe, expect, it } from 'vitest';
import { tabFromHash } from '../src/lib/tabs';

describe('tabFromHash', () => {
  it('讀出分頁', () => expect(tabFromHash('#/stats')).toBe('stats'));
  it.each(['', '#', '#/', '#/nope'])('%j 回到今日', (hash) => expect(tabFromHash(hash)).toBe('today'));
});
