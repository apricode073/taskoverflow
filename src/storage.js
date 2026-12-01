const storageKey = 'task-overflow:v1';
const emptyState = () => ({schemaVersion:1,tasks:[],intervals:[]});
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const stamp = Date.parse(value+'T00:00:00Z');
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0,10) === value;
}
function validate(state) {
  if (state?.schemaVersion !== 1) throw Error('Неизвестная версия данных');
  for (const list of [state.tasks,state.intervals]) {
    if (!Array.isArray(list) || list.some(x=>typeof x?.id !== 'string') ||
        new Set(list.map(x=>x.id)).size !== list.length) throw Error('Некорректные записи');
  }
  if (state.demoStart !== undefined && !validDate(state.demoStart)) throw Error('Некорректная дата Д1');
  let sum = 0;
  for (const t of state.tasks) {
    if (typeof t.title !== 'string' || !t.title.trim()) throw Error('Введите название');
    if (!Number.isSafeInteger(t.durationMinutes) || t.durationMinutes <= 0 ||
        !Number.isSafeInteger(sum += t.durationMinutes)) throw Error('Введите допустимое целое число минут больше нуля');
    if (!validDate(t.deadline) || ![1,2,3].includes(t.priority)) throw Error('Проверьте срок и приоритет');
  }
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  for (const w of state.intervals) {
    if (!validDate(w.date)) throw Error('Укажите существующую дату');
    if (typeof w.start !== 'string' || typeof w.end !== 'string' || !time.test(w.start) ||
        !(time.test(w.end) || w.end==='24:00') || w.start>=w.end)
      throw Error('Введите окно в формате ЧЧ:ММ. Конец должен быть позже начала. Разделите ночное окно на две даты.');
  }
  // Version 1 files may contain category metadata from the previous editor.
  const {categories, ...plan} = state;
  return {...plan, tasks:state.tasks.map(({category, ...task})=>task)};
}
