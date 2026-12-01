function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function minutes(time) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

function clockTime(value) {
  return [Math.floor(value / 60), value % 60]
    .map(part => String(part).padStart(2, '0')).join(':');
}

function normalize(tasks, intervals, now) {
  const today = now.slice(0, 10);
  const cutoff = minutes(now.slice(11)) + Number(now.slice(17) !== '00.000');
  const sorted = [...tasks].sort((a, b) => compareText(a.deadline, b.deadline)
    || b.priority - a.priority || compareText(a.id, b.id));
  const active = sorted.filter(task => task.deadline >= today);
  const overdue = sorted.filter(task => task.deadline < today)
    .map(task => ({taskId: task.id, remainingMinutes: task.durationMinutes}));
  const horizon = active.at(-1)?.deadline;
  const windows = intervals.filter(w => w.date >= today && w.date <= horizon)
    .map(w => ({date: w.date, start: Math.max(minutes(w.start), w.date === today ? cutoff : 0),
      end: minutes(w.end)}))
    .filter(w => w.start < w.end)
    .sort((a, b) => compareText(a.date, b.date) || a.start - b.start);
  const merged = [];
  for (const window of windows) {
    const last = merged.at(-1);
    if (last?.date === window.date && last.end >= window.start) {
      last.end = Math.max(last.end, window.end);
    } else {
      merged.push(window);
    }
  }
  return {active, windows: merged, overdue};
}

function diagnose({active, windows}) {
  const deadlines = [];
  let requiredMinutes = 0;
  let availableMinutes = 0;
  let index = 0;
  for (const [i, task] of active.entries()) {
    requiredMinutes += task.durationMinutes;
    const date = task.deadline;
    if (active[i + 1]?.deadline === date) continue;
    while (index < windows.length && windows[index].date <= date) {
      const window = windows[index++];
      availableMinutes += window.end - window.start;
    }
    deadlines.push({date, requiredMinutes, availableMinutes,
      deficitMinutes: Math.max(0, requiredMinutes - availableMinutes)});
  }
  return {deadlines, totalRequiredMinutes: requiredMinutes, totalAvailableMinutes: availableMinutes,
    firstConflictDate: deadlines.find(row => row.deficitMinutes > 0)?.date ?? null,
    maxDeficitMinutes: deadlines.reduce((max, row) => Math.max(max, row.deficitMinutes), 0)};
}

function plan({active, windows}) {
  const blocks = [];
  const remaining = active.map(task => ({taskId: task.id, remainingMinutes: task.durationMinutes}));
  let index = 0;
  for (const {date, start, end} of windows) {
    let cursor = start;
    while (cursor < end && index < active.length) {
      if (active[index].deadline < date) {
        index++;
        continue;
      }
      const work = remaining[index];
      const durationMinutes = Math.min(end - cursor, work.remainingMinutes);
      blocks.push({taskId: work.taskId, date, start: clockTime(cursor),
        end: clockTime(cursor + durationMinutes), durationMinutes});
      cursor += durationMinutes;
      work.remainingMinutes -= durationMinutes;
      if (!work.remainingMinutes) index++;
    }
  }
  return {blocks, unscheduled: remaining.filter(work => work.remainingMinutes > 0)};
}

// Inputs have already passed the editor or storage validation.
function analyzeSchedule(tasks, intervals, now) {
  const input = normalize(tasks, intervals, now);
  return {...diagnose(input), ...plan(input), overdue: input.overdue};
}

if (typeof module !== 'undefined') module.exports = {analyzeSchedule};
