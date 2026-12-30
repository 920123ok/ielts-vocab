import { useRef, useState } from 'preact/hooks';
import { limitOf, lineOf, questionsOf, right, scoreOf, shownKey, toggle, type Group, type Question, type QuizAnswers } from '../listen/quiz';
import type { Line } from '../listen/transcript';
import { feel } from '../lib/feel';
import { Icon } from './dock-icon';
import { QuizMap } from './quiz-map';

const TASK = { gap: 'Complete the notes.', form: 'Complete the form.', table: 'Complete the table.', sentence: 'Complete the sentences.', short: 'Answer the questions.', flow: 'Complete the flow-chart.' } as const;
const letter = (at: number) => String.fromCharCode(65 + at);
const range = (from: number, count: number) => (count === 1 ? `${from}` : `${from}–${from + count - 1}`);

/** 作答說明，照官方樣題的寫法。 */
function Task({ group }: { group: Group }) {
  const { kind, options, questions } = group;
  if (kind === 'pick') return <>Choose the correct answer.</>;
  if (kind === 'two') return <>Choose <b>TWO</b> correct answers.</>;
  if (kind === 'map') return <>Label the map. Choose the correct letter, <b>A–{options.at(-1)}</b>, for each label.</>;
  if (kind === 'match') return <>Choose the correct letter, <b>A–{letter(options.length - 1)}</b>, for each question.{new Set(questions.map(({ key }) => key)).size < questions.length && ' You may choose any letter more than once.'}</>;
  if (options.length > 0) return <>{TASK[kind]} Choose the correct answer and move it into the gap.</>;
  return <>{TASK[kind]} Write <b>{limitOf(questions)}</b> for each answer.</>;
}

/** 版面照官方機考：一邊聽一邊作答，對完答案可以重聽有答案的那一句。 */
export function Quiz({ part, groups, lines, saved, onSave, onHear }: { part?: number | undefined; groups: readonly Group[]; lines: readonly Line[]; saved: QuizAnswers | undefined; onSave: (next: QuizAnswers) => void; onHear: (line: number) => void }) {
  const form = useRef<HTMLFormElement>(null);
  const { answers, done } = saved ?? { answers: [], done: false };
  const all = questionsOf(groups);
  const total = all.length;
  /** 流程圖要填的那一格。 */
  const [gap, setGap] = useState(-1);
  const save = (changes: Record<number, string>) => onSave({ done, answers: Array.from({ length: total }, (_, at) => changes[at] ?? answers[at] ?? '') });
  const go = (index: number) => {
    const target = form.current?.querySelector<HTMLElement>(`[data-q='${index}']`);
    const stage = form.current?.closest('.stage-line');
    if (!target || !stage) return;
    // 只捲題目這一塊，不讓整個視窗跟著跑
    stage.scrollTop += target.getBoundingClientRect().top - stage.getBoundingClientRect().top - stage.clientHeight / 2;
    target.focus({ preventScroll: true });
  };
  const state = (index: number) => (done ? right(all[index]!, answers[index]) : undefined);

  const field = (question: Question, group: Group) => {
    const index = all.indexOf(question);
    const value = answers[index] ?? '';
    const name = `第 ${index + 1} 題`;
    if (group.options.length > 0) {
      return (
        <button
          type="button" class="slot" data-q={index} data-right={state(index)} data-empty={!value} aria-label={value ? `${name}：${value}` : name} aria-pressed={!done && gap === index} disabled={done}
          onClick={() => { if (value) save({ [index]: '' }); setGap(index); }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => { event.preventDefault(); const word = event.dataTransfer?.getData('text/plain') ?? ''; if (group.options.includes(word)) save({ [index]: word }); }}
        >
          {value || index + 1}
        </button>
      );
    }
    return <input type="text" data-q={index} data-right={state(index)} data-empty={!value} aria-label={name} placeholder={`${index + 1}`} lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck={false} enterkeyhint="next" readOnly={done} value={value} onInput={({ currentTarget }) => save({ [index]: currentTarget.value })} />;
  };
  const cell = ({ text, question }: Group['rows'][number]['cells'][number], group: Group) => (question ? <>{question.text}{field(question, group)}{question.after}</> : text);

  const fill = (group: Group) => {
    if (group.kind === 'table') {
      return (
        <div class="scroller">
          <table>
            <thead><tr>{group.heads.map((head) => <th key={head} scope="col">{head}</th>)}</tr></thead>
            <tbody>{group.rows.map(({ cells }, at) => <tr key={at}>{cells.map((one, col) => (col === 0 ? <th key={col} scope="row">{cell(one, group)}</th> : <td key={col}>{cell(one, group)}</td>))}</tr>)}</tbody>
          </table>
        </div>
      );
    }
    const rows = <div class="rows">{group.rows.map(({ head, cells }, at) => (head ? <h4 key={at}>{cells[0]!.text}</h4> : <p key={at}>{cell(cells[0]!, group)}</p>))}</div>;
    const words = group.options.filter((option) => !group.questions.some((question) => answers[all.indexOf(question)] === option));
    if (group.options.length === 0 || done) return rows;
    const slots = group.questions.map((question) => all.indexOf(question));
    return (
      <div class="with-bank">
        {rows}
        <div class="bank" role="group" aria-label="選項">
          {words.map((word) => (
            <button
              key={word} type="button" draggable onDragStart={(event) => event.dataTransfer?.setData('text/plain', word)}
              onClick={() => {
                const empty = slots.filter((slot) => !answers[slot]);
                const slot = empty.includes(gap) ? gap : empty[0];
                if (slot === undefined) return;
                save({ [slot]: word });
                setGap(empty.find((one) => one > slot) ?? -1);
              }}
            >
              {word}
            </button>
          ))}
        </div>
      </div>
    );
  };

  /** 配對和地圖：一題一列，字母一格一格點。 */
  const grid = ({ map, options, questions }: Group) => (
    <div class={map ? 'map-task' : ''}>
      {map ? <QuizMap name={map} /> : <ol class="letters">{options.map((option, at) => <li key={option}><b>{letter(at)}</b>{option}</li>)}</ol>}
      <div class="grid" style={{ '--n': options.length }}>
        <div class="grid-head" aria-hidden="true"><span />{options.map((_, at) => <b key={at}>{letter(at)}</b>)}</div>
        {questions.map((question) => {
          const index = all.indexOf(question);
          return (
            <fieldset key={index} disabled={done} data-right={state(index)}>
              <legend class="hidden">第 {index + 1} 題　{question.text}</legend>
              <span class="ask" aria-hidden="true"><b>{index + 1}</b>{question.text}</span>
              {options.map((option, at) => (
                <label key={option} data-key={done && option === question.key}>
                  <input type="radio" name={`quiz-${index}`} data-q={at === 0 ? index : undefined} aria-label={map ? option : `${letter(at)} ${option}`} checked={answers[index] === option} onChange={() => save({ [index]: option })} />
                  <span aria-hidden="true">{letter(at)}</span>
                </label>
              ))}
            </fieldset>
          );
        })}
      </div>
    </div>
  );

  const choices = (questions: readonly Question[], type: 'radio' | 'checkbox') => {
    const [first] = questions as [Question];
    const index = all.indexOf(first);
    const slots = questions.map((_, at) => index + at);
    const chosen = slots.map((slot) => answers[slot] ?? '');
    const keys = questions.map(({ key }) => key);
    const full = type === 'checkbox' && chosen.every(Boolean);
    return (
      <fieldset key={index} class="option-list" disabled={done}>
        <legend><b>{range(index + 1, questions.length)}</b>{type === 'checkbox' ? first.text.split('TWO').flatMap((text, at) => (at ? [<strong>TWO</strong>, text] : [text])) : first.text}</legend>
        {first.options!.map((option, at) => (
          <label key={option} data-key={done && keys.includes(option)}>
            <input
              type={type} name={`quiz-${index}`} data-q={at === 0 ? index : undefined} checked={chosen.includes(option)} disabled={full && !chosen.includes(option)}
              onChange={() => save(type === 'radio' ? { [index]: option } : Object.fromEntries(toggle(keys, chosen, option).map((value, slot) => [index + slot, value])))}
            />
            {option}
          </label>
        ))}
      </fieldset>
    );
  };

  return (
    <form
      ref={form}
      class="quiz"
      onKeyDown={(event) => {
        // Enter 跳下一格，亂按不會提早交卷
        if (event.key !== 'Enter' || event.isComposing || event.target instanceof HTMLButtonElement) return;
        event.preventDefault();
        const fields = [...form.current!.querySelectorAll<HTMLElement>('input[type=text]')];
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
      <div class="exam-sheet" lang="en">
        <p class="banner">{part && <b>Part {part}</b>}Listen and answer questions 1–{total}.</p>
        {groups.map((group, at) => (
          <section key={at} data-kind={group.kind}>
            <h3>Questions {range(all.indexOf(group.questions[0]!) + 1, group.questions.length)}</h3>
            <p class="task"><Task group={group} /></p>
            {group.title && group.kind !== 'two' && <h4 class="heading">{group.title}</h4>}
            {group.kind === 'pick' ? group.questions.map((question) => choices([question], 'radio')) : group.kind === 'two' ? choices(group.questions, 'checkbox') : group.kind === 'match' || group.kind === 'map' ? grid(group) : fill(group)}
            {done && (
              <ol class="keys">
                {group.questions.map((question) => {
                  const index = all.indexOf(question);
                  const line = lineOf(question, lines);
                  return (
                    <li key={index} data-right={state(index)}>
                      <b>{index + 1}</b>
                      <div>
                        <strong>{group.kind === 'match' ? `${letter(group.options.indexOf(question.key))}　${question.key}` : shownKey(question)}</strong>
                        {question.traps?.map((trap) => <s key={trap}>{trap}</s>)}
                        {line >= 0 && <button type="button" class="evidence" aria-label={`重聽第 ${index + 1} 題的答案`} onClick={() => onHear(line)}><Icon name="play" /><span>{lines[line]!.text}</span></button>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        ))}
      </div>
      <button type="submit" class={done ? 'second' : ''} disabled={!done && !answers.some((one) => one.trim())}>{done ? '再做一次' : '對答案'}</button>
      <nav aria-label="題號">
        {part && <b lang="en">Part {part}</b>}
        {groups.flatMap((group) => (group.kind === 'two' ? [group.questions] : group.questions.map((question) => [question]))).map((questions) => {
          const index = all.indexOf(questions[0]!);
          const slots = questions.map((_, at) => index + at);
          return <button key={index} type="button" aria-label={`到第 ${range(index + 1, questions.length)} 題`} data-filled={slots.every((slot) => answers[slot]?.trim())} data-right={done ? slots.every((slot) => state(slot)) : undefined} onClick={() => go(index)}>{range(index + 1, questions.length)}</button>;
        })}
      </nav>
    </form>
  );
}
