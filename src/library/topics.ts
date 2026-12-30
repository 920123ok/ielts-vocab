import type { Topic } from '../types.ts';

const WORDS: Record<Topic, RegExp> = {
  教育: /\b(schools?|students?|teach(?:ers?|ing)|classrooms?|class(?:es)?|educat\w+|universit\w+|colleges?|grammar|vocabulary|exams?|homework|lessons?|pronouns?|verbs?|nouns?)\b/g,
  環境: /\b(climate|oceans?|seas?|forests?|trees?|animals?|species|birds?|fish\w*|plants?|rivers?|lakes?|soils?|pollut\w+|carbon|emissions?|recycl\w+|biodivers\w+|wildlife|wildfires?|floods?|storms?|droughts?|corals?|insects?|bees?|ecosystems?|environment\w*|farm\w*|water|plastics?|warming|nature|conservation)\b/g,
  科技: /\b(robots?|computers?|software|internet|online|phones?|smartphones?|artificial intelligence|ai|algorithms?|engineers?|spacecraft|space|planets?|stars?|galax\w+|telescopes?|satellites?|lasers?|batter(?:y|ies)|chips?|quantum|physic\w+|particles?|atoms?|technolog\w+|electric\w*|materials?|digital|data|sensors?|nasa|mars|moon)\b/g,
  健康: /\b(health\w*|diseases?|illness\w*|doctors?|patients?|hospitals?|virus\w*|bacteria\w*|vaccin\w+|cancers?|tumou?rs?|brains?|sleep\w*|diets?|medic\w+|drugs?|infect\w+|exercise|mental|blood|hearts?|immune|pains?|surger\w+|neurons?|stress|anxiety|depress\w+|nutrit\w+|obes\w+)\b/g,
  社會: /\b(governments?|laws?|legal|courts?|rights|women|gender|refugees?|migra\w+|immigra\w+|communit\w+|citizens?|war|politic\w+|elections?|vot(?:e|ers|ing)|police|crimes?|housing|protests?|justice|equal\w*|violence|president|minorit\w+|indigenous|discriminat\w+)\b/g,
  經濟: /\b(econom\w+|business\w*|compan(?:y|ies)|markets?|money|trade|jobs?|workers?|employ\w+|banks?|prices?|industr\w+|invest\w+|tax\w*|poverty|financ\w+|costs?|customers?|sales|wages?|dollars?)\b/g,
  文化: /\b(music\w*|songs?|art|arts|artists?|films?|movies?|books?|novels?|poems?|poet\w*|histor\w+|cultur\w+|museums?|festivals?|holidays?|tradition\w*|religio\w+|sports?|dance\w*|ancient|archaeolog\w+|expressions?|idioms?|theat\w+|paintings?|stories)\b/g,
};

/** 來源自己的欄目名稱已經說明主題的，直接採用。 */
const SECTIONS: [RegExp, Topic][] = [
  [/grammar|ask a teacher|education/i, '教育'],
  [/words and their stories|arts|american stories|u\.?s\.? history|presidents|national parks/i, '文化'],
  [/ecology|plant biology|evolution/i, '環境'],
  [/health|biology|neuroscience|medicine|immunology|disease|genetic/i, '健康'],
];

export function topicOf(title: string, body: string, hint = ''): Topic {
  return SECTIONS.find(([pattern]) => pattern.test(hint))?.[1] ?? ranked(title, body)[0]?.[0] ?? '科技';
}

/** 自己匯入的文章沒有欄目可以參考：分數太低或兩個主題差不多，就不亂猜。 */
export function guessTopic(title: string, body: string): Topic | null {
  const [first, second] = ranked(title, body);
  return first && first[1] >= 5 && first[1] >= (second?.[1] ?? 0) * 1.2 ? first[0] : null;
}

function ranked(title: string, body: string): [Topic, number][] {
  const scores: [Topic, number][] = [];
  for (const [topic, pattern] of Object.entries(WORDS) as [Topic, RegExp][]) {
    const inTitle = title.toLowerCase().match(pattern)?.length ?? 0;
    const inBody = body.toLowerCase().match(pattern) ?? [];
    // 同一個字一直重複只能加到 5 分，標題出現一次抵內文五次
    const counts = new Map<string, number>();
    for (const word of inBody) counts.set(word, (counts.get(word) ?? 0) + 1);
    const score = inTitle * 5 + [...counts.values()].reduce((sum, count) => sum + Math.min(count, 5), 0);
    if (score > 0) scores.push([topic, score]);
  }
  return scores.sort((a, b) => b[1] - a[1]);
}
