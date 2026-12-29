// 模擬：每天學 20 個新字學 60 天，停一陣子再回來，每天只能複習固定張數。比較先複習哪些卡，30 天後記得比較多。
// 用法：node scripts/backlog.mjs
import { loadScheduler } from '../src/study/schedule.ts';

const DAY = 86_400_000;
const scheduler = await loadScheduler();
const at = (day) => new Date(2027, 0, 1 + day, 9);

function random(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
/** 1 是和排程預測的一樣；越大表示實際上比預測容易忘。 */
let forgetful = 1;
function review(deck, id, day, chance) {
  const progress = deck.get(id);
  const rating = progress && chance() > scheduler.recall(progress, at(day)) ** forgetful ? 1 : 3;
  let next = scheduler.rate({ cardId: id, progress, rating, mode: 'meaning', now: at(day) }).progress;
  // 忘了的字當天再考到記得
  for (let minutes = 10; next.srs.state !== 'review' && minutes < 60; minutes += 10) next = scheduler.rate({ cardId: id, progress: next, rating: 3, mode: 'meaning', now: new Date(at(day).getTime() + minutes * 60_000) }).progress;
  deck.set(id, next);
}
const due = (deck, day) => [...deck.values()].filter(({ srs }) => srs.dueAt.getTime() < at(day).getTime() + DAY * 0.8);
const recall = (day) => (progress) => scheduler.recall(progress, at(day));

const ORDERS = {
  照到期日: () => (a, b) => a.srs.dueAt - b.srs.dueAt,
  最快忘光的先: (day) => (a, b) => recall(day)(a) - recall(day)(b),
  記得機率高的先: (day) => (a, b) => recall(day)(b) - recall(day)(a),
  簡單的先: () => (a, b) => a.srs.difficulty - b.srs.difficulty,
};

for (const [away, cap, harder] of [[14, 40, 1], [30, 40, 1], [30, 15, 1], [30, 15, 4], [90, 20, 4]]) {
  forgetful = harder;
  const totals = Object.fromEntries(Object.keys(ORDERS).map((name) => [name, []]));
  let backlog = 0;
  const SEEDS = 5;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const start = new Map();
    const chance = random(seed);
    for (let day = 0; day < 60; day++) {
      for (const { cardId } of due(start, day)) review(start, cardId, day, chance);
      for (let index = 0; index < 20; index++) review(start, `${day}-${index}`, day, chance);
    }
    const back = 60 + away;
    backlog += due(start, back).length / SEEDS;
    for (const [name, order] of Object.entries(ORDERS)) {
      const deck = new Map(start);
      const luck = random(seed + 100);
      for (let day = back; day < back + 30; day++) for (const { cardId } of due(deck, day).sort(order(day)).slice(0, cap)) review(deck, cardId, day, luck);
      totals[name].push([...deck.values()].map(recall(back + 30)).reduce((sum, value) => sum + value ** forgetful, 0));
    }
  }
  console.log(`停 ${away} 天、每天 ${cap} 張${harder > 1 ? '、容易忘' : ''}（回來時積 ${Math.round(backlog)} 張，共 1200 張）`);
  for (const [name, values] of Object.entries(totals)) console.log(`  ${name}：30 天後記得 ${Math.round(values.reduce((a, b) => a + b) / values.length)} 張（${Math.round(Math.min(...values))}–${Math.round(Math.max(...values))}）`);
}
