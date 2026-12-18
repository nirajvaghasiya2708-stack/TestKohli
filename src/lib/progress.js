import { addDays, todayIso, weekday } from './format.js';

/** Daily-task progress for one student. tasks: [{id, task_date}], doneIds: Set of task ids. */
export function progressFor(tasks, doneIds) {
  const today = todayIso();
  const byDay = {};
  tasks.forEach((t) => { (byDay[t.task_date] = byDay[t.task_date] || []).push(t); });
  const due = tasks.filter((t) => t.task_date <= today);
  const done = due.filter((t) => doneIds.has(t.id)).length;
  const todays = byDay[today] || [];
  const monday = addDays(today, -((weekday(today) + 6) % 7));
  const week = due.filter((t) => t.task_date >= monday);
  let streak = 0;
  for (let i = 0, d = today; i < 120; i++, d = addDays(d, -1)) {
    const list = byDay[d];
    if (!list) continue;
    const all = list.every((t) => doneIds.has(t.id));
    if (all) streak += 1; else if (d === today) continue; else break;
  }
  const strip = [];
  for (let i = 13; i >= 0; i--) {
    const d = addDays(today, -i);
    const list = byDay[d] || [];
    const c = list.filter((t) => doneIds.has(t.id)).length;
    strip.push({ d, title: `${d}: ${c}/${list.length}`, color: !list.length ? '#F1F4F9' : c === list.length ? '#1E8E3E' : c ? '#8FD1A4' : '#E2E6EE' });
  }
  const pct = due.length ? Math.round((done / due.length) * 100) : 0;
  return {
    pct, done, due: due.length, today: `${todays.filter((t) => doneIds.has(t.id)).length}/${todays.length}`,
    week: `${week.filter((t) => doneIds.has(t.id)).length}/${week.length}`, streak, strip,
    flag: !due.length ? ['No tasks yet', 'grey'] : pct >= 75 ? ['On track', 'green'] : pct >= 40 ? ['Keep going', 'blue'] : ['Needs a nudge', 'red'],
  };
}
