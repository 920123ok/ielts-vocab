import { topicArt } from '../lib/topic-art';
import type { Card } from '../types';
import { SpeakButton } from './speak-button';

/** 單字卡的內容：單字置中，open 時在下方展開答案。from 決定換張時從哪邊滑入。 */
export function Face({ card, open, from }: { card: Card; open: boolean; from: 'next' | 'previous' | null }) {
  const art = topicArt(card.topics);
  return (
    <div class="face" data-open={open} data-from={from}>
      {art && (
        <picture>
          <source srcset={art.still} media="(prefers-reduced-motion: reduce)" />
          <img class="art" src={art.moving} alt="" width="72" height="72" draggable={false} />
        </picture>
      )}
      <p class="headword" lang="en"><span>{card.word}</span></p>
      <p class="meta" lang="en">{card.ipa} {card.pos}</p>
      <SpeakButton text={card.word} label={`播放 ${card.word}`} />
      <p class="meta">{[card.band && `Band ${card.band}`, card.topics.join('、')].filter(Boolean).join('　')}</p>
      <div class="answer" inert={!open}>
        <div>
          <p class="zh">{card.zh}</p>
          <p lang="en">{card.en}</p>
          <div class="example">
            <p lang="en">{card.example}</p>
            <p class="gloss">{card.exampleZh}</p>
            <SpeakButton text={card.example} label="播放例句" />
          </div>
          <dl>
            {card.collocations.length > 0 && <><dt>搭配詞</dt><dd lang="en">{card.collocations.join(', ')}</dd></>}
            {card.synonyms.length > 0 && <><dt>同義詞</dt><dd lang="en">{card.synonyms.join(', ')}</dd></>}
          </dl>
        </div>
      </div>
    </div>
  );
}
