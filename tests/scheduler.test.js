const test = require('node:test');
const assert = require('node:assert/strict');
const {analyzeSchedule} = require('../src/scheduler');

const date = day => '2030-01-' + String(6 + day).padStart(2, '0');
const now = date(1) + 'T00:00:00.000';
const task = (id, durationMinutes, day = 1, priority = 2) =>
  ({id, title: id, durationMinutes, deadline: date(day), priority});
const row = (day, requiredMinutes, availableMinutes, deficitMinutes) =>
  ({date: date(day), requiredMinutes, availableMinutes, deficitMinutes});
const window = (day, start, end) => ({date: date(day), start, end});
const block = (taskId, day, start, end, durationMinutes) =>
  ({taskId, date: date(day), start, end, durationMinutes});
const rest = (taskId, remainingMinutes) => ({taskId, remainingMinutes});

function scenario(name, tasks, windows, deadlines, blocks, unscheduled = [], overdue = [], time = now) {
  test(name, () => {
    const intervals = windows.map((w, i) => ({...w, id: String(i)}));
    const original = structuredClone({tasks, intervals});
    const result = analyzeSchedule(tasks, intervals, time);
    assert.deepEqual(result, {deadlines, blocks, unscheduled, overdue,
      totalRequiredMinutes: deadlines.at(-1)?.requiredMinutes ?? 0,
      totalAvailableMinutes: deadlines.at(-1)?.availableMinutes ?? 0,
      maxDeficitMinutes: Math.max(0, ...deadlines.map(r => r.deficitMinutes)),
      firstConflictDate: deadlines.find(r => r.deficitMinutes > 0)?.date ?? null});
    assert.deepEqual({tasks, intervals}, original);
    assert.deepEqual(analyzeSchedule(tasks, intervals, time), result);
    for (const t of tasks) {
      const entries = [...result.blocks, ...result.unscheduled, ...result.overdue];
      const sum = entries.filter(e => e.taskId === t.id)
        .reduce((n, e) => n + (e.durationMinutes ?? e.remainingMinutes), 0);
      assert.equal(sum, t.durationMinutes);
    }
  });
}

const demo = [task('M',240,1,3), task('L',240,3,3), task('K',180,3), task('D',120,5,1)];
const windows = [window(1,'16:00','18:00'), window(1,'19:00','21:00'),
  window(2,'17:00','20:00'), window(3,'16:00','18:00'),
  window(4,'17:00','20:00'), window(5,'16:00','19:00')];
const first = [block('M',1,'16:00','18:00',120), block('M',1,'19:00','21:00',120)];
const last = block('D',4,'17:00','19:00',120);
const base = [...first, block('L',2,'17:00','20:00',180), block('L',3,'16:00','17:00',60),
  block('K',3,'17:00','18:00',60), last];
const day1 = row(1,240,240,0);
const conflict = row(3,660,540,120);
scenario('demo', demo, windows, [day1, conflict, row(5,780,900,0)], base, [rest('K',120)]);
scenario('late hours', demo, [...windows, window(4,'20:00','22:00')],
  [day1, conflict, row(5,780,1020,0)], base, [rest('K',120)]);
scenario('early hours', demo, [...windows, window(2,'20:00','22:00')],
  [day1, row(3,660,660,0), row(5,780,1020,0)], [...first, block('L',2,'17:00','21:00',240),
    block('K',2,'21:00','22:00',60), block('K',3,'16:00','18:00',120), last]);

const minute = [task('X',1)];
const midnight = [window(1,'23:59','24:00')];
scenario('last minute', minute, midnight, [row(1,1,1,0)], [block('X',1,'23:59','24:00',1)],
  [], [], date(1)+'T23:59:00.000');
for (const clock of ['23:59:00.001','23:59:30.000']) {
  scenario(clock, minute, midnight, [row(1,1,0,1)], [], [rest('X',1)], [], date(1)+'T'+clock);
}
const tomorrow = date(2)+'T00:00:00.000';
scenario('only overdue', minute, midnight, [], [], [], [rest('X',1)], tomorrow);
const hour = window(1,'16:00','17:00');
const next = window(2,'16:00','17:00');
const single = [task('X',60)];
scenario('empty', [], [hour], [], []);
scenario('duplicate', single, [hour,hour], [row(1,60,60,0)], [block('X',1,'16:00','17:00',60)]);
scenario('two deficits', [task('X',120),task('Y',90,2)], [hour,next],
  [row(1,120,60,60),row(2,210,120,90)], [block('X',1,'16:00','17:00',60),
    block('Y',2,'16:00','17:00',60)], [rest('X',60),rest('Y',30)]);
scenario('mixed', [task('X',30),task('Y',60,2)], [next], [row(2,60,60,0)],
  [block('Y',2,'16:00','17:00',60)], [], [rest('X',30)], tomorrow);
scenario('two halves', single, [window(1,'12:00','12:30'),window(1,'15:00','15:30')],
  [row(1,60,60,0)], [block('X',1,'12:00','12:30',30),block('X',1,'15:00','15:30',30)]);
const twoHours = window(1,'16:00','18:00');
scenario('overlap', [task('X',180)], [twoHours,window(1,'17:00','19:00')],
  [row(1,180,180,0)], [block('X',1,'16:00','19:00',180)]);
scenario('clip today', single, [twoHours], [row(1,60,60,0)], [block('X',1,'17:00','18:00',60)],
  [], [], date(1)+'T17:00:00.000');
scenario('break', [task('X',180)], [twoHours,window(1,'19:00','20:00')], [row(1,180,180,0)],
  [block('X',1,'16:00','18:00',120),block('X',1,'19:00','20:00',60)]);
for (const [name, tasks, winner, loser] of [
  ['priority',[task('X',60,1,1),task('Y',60,1,3)],'Y','X'],
  ['text order',[task('Y',60),task('X',60)],'X','Y'],
  ['numeric strings',[task('2',60),task('10',60)],'10','2']
]) {
  scenario(name, tasks, [hour], [row(1,120,60,60)], [block(winner,1,'16:00','17:00',60)], [rest(loser,60)]);
}
scenario('no windows', [task('X',90)], [], [row(1,90,0,90)], [], [rest('X',90)]);
scenario('outside horizon', single, [next], [row(1,60,0,60)], [], [rest('X',60)]);
