/** Apple 的 Podcast 目錄：不用金鑰，只收到搜尋的字。 */
const HOME = 'https://itunes.apple.com';

export interface Show { id: number; name: string; by: string; art: string }
export interface Episode { id: number; name: string; date: Date; minutes: number; link: string }

interface Result { kind?: string; wrapperType?: string; collectionId: number; collectionName: string; artistName?: string; artworkUrl100?: string; trackId: number; trackName: string; releaseDate: string; trackTimeMillis?: number; episodeUrl?: string }
async function ask(path: string, query: Record<string, string>): Promise<Result[]> {
  const response = await fetch(`${HOME}/${path}?${new URLSearchParams(query)}`);
  if (!response.ok) throw new Error(`podcasts ${response.status}`);
  return ((await response.json()) as { results: Result[] }).results;
}

/** Apple Podcasts 的節目網址裡有節目代號。 */
export const showId = (link: string): number | null => Number(/^https?:\/\/podcasts\.apple\.com\/.*\/id(\d+)/.exec(link.trim())?.[1]) || null;

export const findShows = async (term: string): Promise<Show[]> =>
  (await ask('search', { media: 'podcast', limit: '12', term })).map((one) => ({ id: one.collectionId, name: one.collectionName, by: one.artistName ?? '', art: one.artworkUrl100 ?? '' }));

export const episodesOf = async (id: number): Promise<Episode[]> =>
  (await ask('lookup', { id: String(id), entity: 'podcastEpisode', limit: '40' })).flatMap((one) => one.episodeUrl
    // BBC 的網址裡寫死要轉到 http，瀏覽器會擋
    ? [{ id: one.trackId, name: one.trackName, date: new Date(one.releaseDate), minutes: Math.round((one.trackTimeMillis ?? 0) / 60_000), link: one.episodeUrl.replace(/^http:/, 'https:').replace('/proto/http/', '/proto/https/') }]
    : []);
