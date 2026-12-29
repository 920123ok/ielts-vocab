import { useState } from 'preact/hooks';

type Calendar = typeof import('./exam-calendar').ExamCalendar;

/** 月曆用到時才載入。 */
export function CalendarButton() {
  const [Open, setOpen] = useState<{ Calendar: Calendar } | null>(null);
  return (
    <>
      <button type="button" class="quiet" onClick={() => void import('./exam-calendar').then(({ ExamCalendar }) => setOpen({ Calendar: ExamCalendar }), console.error)}>看考試月曆</button>
      {Open && <Open.Calendar onClose={() => setOpen(null)} />}
    </>
  );
}
