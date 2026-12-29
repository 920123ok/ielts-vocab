import { expect, it } from 'vitest';
import { resolveSwipe } from '../src/lib/swipe';

it('往左滑夠遠是下一張', () => expect(resolveSwipe(-150, 900, 400)).toBe('next'));
it('往右滑夠遠是上一張', () => expect(resolveSwipe(150, 900, 400)).toBe('previous'));
it('短而快也算', () => expect(resolveSwipe(-60, 80, 400)).toBe('next'));
it('短而慢會彈回去', () => expect(resolveSwipe(-60, 900, 400)).toBe('stay'));
it('手指抖動不算', () => expect(resolveSwipe(-12, 5, 400)).toBe('stay'));
