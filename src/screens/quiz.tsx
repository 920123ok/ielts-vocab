import { useRef } from 'preact/hooks';
import { lineOf, questionsOf, right, scoreOf, shownKey, type Group, type Question, type QuizAnswers } from '../listen/quiz';
import type { Line } from '../listen/transcript';
import { feel } from '../lib/feel';
import { Icon } from './dock-icon';

const RULE = { gap: '每格最多兩個字，或一個數字', pick: '選一個答案', match: '選出符合的一項，可以重複' } as const;

/** 一邊聽一邊作答，對完答案可以重聽有答案的那一句。 */
export function Quiz({ groups, lines, saved, onSave, onHear }: { groups: readonly Group[]; lines: readonly Line[]; saved: QuizAnswers | undefined; onSave: (next: QuizAnswers) => void; onHear: (line: number) => void }) {
  const form = useRef<HTMLFormElement>(null);
  const { answers, done } = saved ?? { answers: [], done: false };
  const total = questionsOf(groups).length;
  const answer = (index: number, value: string) => onSave({ done, answers: Array.from({ length: total }, (_, at) => (at === index ? value : answers[at] ?? '')) });
  let number = 0;

  const input = (question: Question, index: number) => {
    const value = answers[index] ?? '';
    const name = `第 ${index + 1} 題`;
    if (question.options && question.options === groups.find(({ questions }) => questions.includes(question))?.options) {
      return (
        <select aria-label={name} disabled={done} value={value} onChange={({ currentTarget }) => answer(index, currentTarget.value)}>
          <option value="" />
          {question.options.map((option) => <option key={option}>{option}</option>)}
        </select>
      );
    }
    return <input type="text" aria-label={name} lang="en" size={12} autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck={false} enterkeyhint="next" readOnly={done} value={value} onInput={({ currentTarget }) => answer(index, currentTarget.value)} />;
  };

  return (
    <form
      ref={form}
      class="quiz"
      onKeyDown={(event) => {
        // Enter 跳下一格，亂按不會提早交卷
        if (event.key !== 'Enter' || event.isComposing || event.target instanceof HTMLButtonElement) return;
        event.preventDefault();
        const fields = [...form.current!.querySelectorAll<HTMLElement>('input[type=text], select')];
        fields[fields.indexOf(event.target as HTMLElement) + 1]?.focus();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (done) onSave({ answers: [], done: false });
        else {
          onSave({ answers, done: true });
          feel(scoreOf(groups, answers) > total / 2 ? 'right' : 'wrong');
        }
        form.current?.closest('.stage-line')?.scrollTo({ top: 0 });
      }}
    >
      {done && <p class="score" role="status">{scoreOf(groups, answers)} / {total} 答對</p>}
      {groups.map((group, at) => (
        <section key={at}>
          <p class="gloss">{RULE[group.kind]}</p>
          {group.title && <h3 lang="en">{group.title}</h3>}
          <ol start={number + 1}>
            {group.questions.map((question) => {
              const index = number++;
              const good = right(question, answers[index]);
              const line = lineOf(question, lines);
              return (
                <li key={index} data-right={done ? good : undefined}>
                  <b>{index + 1}</b>
                  <div>
                    {group.kind === 'pick' ? (
                      <fieldset disabled={done}>
                        <legend lang="en">{question.text}</legend>
                        {question.options!.map((option) => (
                          <label key={option} lang="en" data-key={done && option === question.key}>
                            <input type="radio" name={`quiz-${index}`} class="hidden" checked={answers[index] === option} onChange={() => answer(index, option)} />
                            {option}
                          </label>
                        ))}
                      </fieldset>
                    ) : (
                      <p lang="en">{question.text} {input(question, index)}{question.after}{done && !good && <strong>{shownKey(question)}</strong>}</p>
                    )}
                    {done && line >= 0 && <button type="button" class="evidence" aria-label={`重聽第 ${index + 1} 題的答案`} onClick={() => onHear(line)}><Icon name="play" /><span lang="en">{lines[line]!.text}</span></button>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      <button type="submit" class={done ? 'second' : ''} disabled={!done && !answers.some((one) => one.trim())}>{done ? '再做一次' : '對答案'}</button>
    </form>
  );
}
