import { describe, expect, it } from 'vitest';
import { difficulty, tierOf } from '../../src/library/difficulty';

const EASY = `Tom has a small dog. The dog is brown and it likes to run in the park. Every morning Tom gets up at six and takes the dog for a walk.
They walk to the river and look at the ducks. Then they go home and eat breakfast. Tom has eggs and bread. The dog has meat.
After breakfast Tom goes to school by bus. The dog sleeps on the sofa until he comes home.`;
const HARD = `Although proponents of the reform maintain that decentralised governance fosters accountability, empirical evidence remains equivocal: jurisdictions that devolved fiscal authority exhibited, on average, marginally higher expenditure, yet outcomes in deprived constituencies stagnated.
Critics therefore contend that, absent robust oversight, devolution merely entrenches existing disparities, a predicament compounded by chronic understaffing, opaque procurement and the erosion of institutional expertise.`;

describe('文章難度', () => {
  it('淺的文章分在入門，難的分在挑戰', () => {
    expect(tierOf(difficulty(EASY).score)).toBe(1);
    expect(tierOf(difficulty(HARD).score)).toBe(3);
  });

  it('分數不受文章長短影響', () => {
    const once = difficulty(EASY.repeat(3)).score;
    const long = difficulty(EASY.repeat(12)).score;
    expect(Math.abs(long - once)).toBeLessThan(0.1);
  });

  it('專有名詞不算生字', () => {
    const plain = difficulty('Her mother lives in a town near the sea. She likes the town very much.').score;
    const named = difficulty('Marguerite lives in Reykjavik near the sea. She likes Reykjavik very much.').score;
    expect(named).toBeLessThanOrEqual(plain + 0.1);
  });

  it('算出英文字數，數字不算字', () => {
    expect(difficulty('In 1992, more than 400 people came.').words).toBe(5);
  });

  it('沒有英文字也不會壞掉', () => {
    expect(difficulty('').words).toBe(0);
    expect(Number.isFinite(difficulty('123 456').score)).toBe(true);
  });
});
