import { useLayoutEffect, useRef } from 'preact/hooks';
import { pictureOf } from '../lib/pics';
import { speak } from '../speech/speak';
import type { Card } from '../types';
import { Picture } from './picture';
import { SpeakButton } from './speak-button';

export const SPELLING_FORM = 'spelling';

/** 看中文拼英文。 */
export function Spelling({ card, onAnswer }: { card: Card; onAnswer: (input: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const pic = pictureOf(card);
  useLayoutEffect(() => input.current?.focus(), []);
  return (
    <form
      id={SPELLING_FORM}
      class="face question"
      onSubmit={(event) => {
        event.preventDefault();
        if (input.current?.value.trim()) onAnswer(input.current.value);
      }}
    >
      {pic && <Picture name={pic} size={72} />}
      <p class="zh">{card.zh}</p>
      <p class="meta" lang="en">{[card.pos, card.en].filter(Boolean).join(' ')}</p>
      <input ref={input} type="text" lang="en" aria-label="拼出英文" placeholder="拼出英文" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck={false} enterkeyhint="done" />
    </form>
  );
}

/** 聽發音選字，一出現就唸一次。 */
export function Listening({ card, choices, onAnswer }: { card: Card; choices: readonly string[]; onAnswer: (input: string) => void }) {
  useLayoutEffect(() => void speak(card.word), []);
  return (
    <div class="face question">
      <SpeakButton text={card.word} label="再聽一次" />
      <p class="meta">你聽到哪個字？</p>
      <div class="options" data-feel="own">
        {choices.map((word, index) => (
          <button key={word} type="button" lang="en" onClick={() => onAnswer(word)}>{word}<kbd aria-hidden="true">{index + 1}</kbd></button>
        ))}
      </div>
    </div>
  );
}
