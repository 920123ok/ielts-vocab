import { useEffect } from 'preact/hooks';
import { youglish } from '../lib/outside';
import { getPrefs } from '../lib/prefs';
import { speak } from '../speech/speak';
import type { Card } from '../types';
import { Dictionary } from './dictionary';
import { ChainPreview } from './chain-lazy';
import { PatternFace } from './pattern-face';
import { CardPicture } from './picture';
import { SpeakButton } from './speak-button';

interface Props {
  card: Card;
  open: boolean;
  from: 'next' | 'previous' | null;
}

export const Face = (props: Props) => (props.card.pattern ? <PatternFace {...props} pattern={props.card.pattern} /> : <WordFace {...props} />);

/** 單字卡的內容：單字置中，open 時在下方展開答案。from 決定換張時從哪邊滑入。 */
function WordFace({ card, open, from }: Props) {
  useEffect(() => {
    if (getPrefs().autoSpeak) void speak(card.word);
  }, []);
  return (
    <div class="face" data-open={open} data-from={from}>
      <CardPicture card={card} />
      <p class="headword" lang="en"><span>{card.word}</span></p>
      <p class="meta" lang="en">{card.ipa} {card.pos}</p>
      <SpeakButton text={card.word} label={`播放 ${card.word}`} />
      <p class="meta tags">{[card.band && `Band ${card.band}`, card.topics.join('、')].filter(Boolean).join('　')}</p>
      <div class="answer" inert={!open}>
        <div>
          <p class="zh">{card.zh}</p>
          {card.en && <p lang="en">{card.en}</p>}
          {card.example && <div class="example">
            <p lang="en">{card.example}</p>
            <p class="gloss">{card.exampleZh}</p>
            <SpeakButton text={card.example} label="播放例句" />
          </div>}
          {card.collocations.length + card.synonyms.length > 0 && <dl>
            {card.collocations.length > 0 && <><dt>搭配詞</dt><dd lang="en">{card.collocations.join(', ')}</dd></>}
            {card.synonyms.length > 0 && <><dt>同義詞</dt><dd lang="en">{card.synonyms.join(', ')}</dd></>}
          </dl>}
          <p><a class="quiet-link" href={youglish(card.word)} target="_blank" rel="noreferrer">聽真人在影片裡說</a></p>
          <Dictionary word={card.word} />
          <ChainPreview card={card} />
        </div>
      </div>
    </div>
  );
}
