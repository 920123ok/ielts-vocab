const TOPIC_EN: Record<string, string> = { 教育: 'education', 環境: 'environment', 科技: 'technology', 健康: 'health', 社會: 'society', 經濟: 'economy', 文化: 'culture' };
export const topicInEnglish = (topic: string) => TOPIC_EN[topic] ?? '';

const link = (base: string, query: Record<string, string>) => `${base}?${new URLSearchParams(query)}`;

/** YouTube 自己會找相近的影片；sp 是「有字幕」的篩選。 */
export const youtubeSearch = (words: readonly string[], topic: string) =>
  link('https://www.youtube.com/results', { search_query: [...words, topicInEnglish(topic), 'explained'].filter(Boolean).join(' '), sp: 'EgIoAQ==' });

/** 照 Google 進階搜尋的欄位：任一個字、一定要有主題、英文、一年內。 */
export const googleSearch = (words: readonly string[], topic: string) =>
  link('https://www.google.com/search', { as_q: topicInEnglish(topic), as_oq: words.map((word) => (word.includes(' ') ? `"${word}"` : word)).join(' '), lr: 'lang_en', as_qdr: 'y' });

/** 整句加引號，找到這段文字原本登在哪裡。 */
export const sourceSearch = (sentence: string) => link('https://www.google.com/search', { q: `"${sentence.replace(/["“”…]/g, ' ').trim()}"` });

/** YouGlish：直接跳到 YouTube 影片裡講到這個字的那一秒，英國口音。 */
export const youglish = (word: string) => `https://youglish.com/pronounce/${encodeURIComponent(word)}/english/uk`;
