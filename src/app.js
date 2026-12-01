(()=>{
const el = id => document.getElementById(id);
function append(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
function duration(n) {
  return [n>=60 && Math.floor(n/60)+' ч', (n%60 || !n) && n%60+' мин'].filter(Boolean).join(' ');
}
const dayLabel = d => new Date(d+'T12:00:00').toLocaleDateString('ru',{day:'numeric',month:'long'});
function summaryDate(date) {
  const label = dayLabel(date);
  if (!validDate(state.demoStart)) return label;
  // UTC midnights measure calendar days without local DST offsets.
  const day = 1 + (Date.parse(date) - Date.parse(state.demoStart)) / 86400000;
  return label+' (Д'+day+')';
}
let state = emptyState();
let protectedData = false;
try {
  const raw = localStorage.getItem(storageKey);
  if (raw !== null) state = validate(JSON.parse(raw));
} catch {
  protectedData = true;
  el('notice').textContent = 'Не удалось прочитать данные. Для замены используйте сброс или демо.';
}
function commit(next, replace=false) {
  validate(next);
  state = next;
  if (replace) protectedData = false;
  try {
    if (protectedData) throw Error();
    localStorage.setItem(storageKey,JSON.stringify(state));
    el('notice').textContent = '';
  } catch {
    el('notice').textContent = 'Изменения не сохранены в этом браузере.'+(protectedData?' Для замены прежних данных подтвердите сброс или демо.':'');
  }
  render();
}
function renderSplits(tasks, blocks) {
  const panel = el('splits');
  panel.replaceChildren();
  const lengths = new Map();
  for (const block of blocks) {
    if (!lengths.has(block.taskId)) lengths.set(block.taskId, []);
    lengths.get(block.taskId).push(block.durationMinutes);
  }
  const nouns = {one:'блок', few:'блока', many:'блоков'};
  const plural = new Intl.PluralRules('ru');
  for (const task of tasks) {
    const parts = lengths.get(task.id);
    if (!parts || parts.length < 2) continue;
    const sizes = parts.every(n => n === parts[0])
      ? ' по '+duration(parts[0]) : ': '+parts.map(duration).join(', ');
    const required = task.durationMinutes === 60 ? 'нужен час' : 'нужно '+duration(task.durationMinutes);
    append(panel, 'p', task.title+' — '+parts.length+' '+nouns[plural.select(parts.length)]+sizes+
      '. Для выполнения без перерыва '+required+' подряд');
  }
}
function render() {
  const d = new Date();
  const greetings = ['Доброй ночи', 'Доброе утро', 'Добрый день', 'Добрый вечер'];
  el('greeting').textContent = greetings[Math.floor(d.getHours()/6)];
  const relativeDays = ['сегодня', 'завтра', 'послезавтра'];
  function windowDate(date) {
    const days = (Date.parse(date) - Date.parse(localDate(d))) / 86400000;
    return relativeDays[days] ?? dayLabel(date);
  }
  const now = localDate(d)+'T'+d.toTimeString().slice(0,8)+'.'+String(d.getMilliseconds()).padStart(3,'0');
  const r = analyzeSchedule(state.tasks,state.intervals,now);
  const title = id => state.tasks.find(t=>t.id===id).title;
  const residual = x => title(x.taskId)+' — '+duration(x.remainingMinutes);
  renderSplits(state.tasks, r.blocks);
  const conflict = r.deadlines.find(x=>x.date===r.firstConflictDate);
  el('status').textContent = conflict ? 'Первый конфликт — '+summaryDate(conflict.date) :
    !state.tasks.length ? 'План пока пуст. Добавьте первую задачу.' :
    !r.deadlines.length ? 'Актуальных задач нет.' : 'Все актуальные работы помещаются до своих сроков';
  const affected = r.unscheduled.filter(x=>state.tasks.find(t=>t.id===x.taskId).deadline===r.firstConflictDate);
  el('reason').textContent = conflict ? 'К этому сроку требуется '+duration(conflict.requiredMinutes)+', доступно '+duration(conflict.availableMinutes)+'. Не помещается: '+affected.map(residual).join('; ')+'. Более позднее свободное время не поможет сдать эту работу в срок.' : '';
  if (conflict && !r.totalAvailableMinutes) el('reason').textContent += ' До сроков нет доступных окон. Добавьте свободное время.';
  el('late').textContent = r.overdue.length?'Есть задачи с прошедшим сроком: '+r.overdue.map(x=>residual(x)+' ('+dayLabel(state.tasks.find(t=>t.id===x.taskId).deadline)+')').join('; '):'';
  const used = blocks => blocks.reduce((sum,b)=>sum+b.durationMinutes,0);
  el('metrics').textContent = r.deadlines.length ? 'До '+summaryDate(r.deadlines.at(-1).date)+': требуется '+duration(r.totalRequiredMinutes)+' · доступно '+duration(r.totalAvailableMinutes)+' · запланировано '+duration(used(r.blocks))+'. Максимальная нехватка: '+duration(r.maxDeficitMinutes) : '';
  el('dates').replaceChildren();
  for (const x of r.deadlines) {
    const spare = !conflict || x.date < conflict.date;
    append(el('dates'),'p',dayLabel(x.date)+' · требуется '+duration(x.requiredMinutes)+' · доступно '+duration(x.availableMinutes)+(x.deficitMinutes?' · не хватает '+duration(x.deficitMinutes):' · времени хватает')+(spare?' · запас к '+dayLabel(x.date)+': '+duration(x.availableMinutes-x.requiredMinutes):''));
  }
  const normalized = normalize(state.tasks,state.intervals,now).windows;
  const days = new Set([...normalized,...r.deadlines].map(x=>x.date));
  el('plan').replaceChildren();
  for (const day of [...days].sort()) {
    const blocks = r.blocks.filter(b=>b.date===day);
    const capacity = normalized.filter(w=>w.date===day).reduce((s,w)=>s+w.end-w.start,0);
    const line=append(el('plan'),'section','');
    line.className='day';
    append(line,'strong',summaryDate(day)+' · '+duration(used(blocks))+' / '+duration(capacity));
    const track=append(line,'div','');
    track.className='track';
    const details=append(line,'details','');
    append(details,'summary','Время и длительности');
    function segment(start,end,label,work) {
      const bar=append(track,'span',work?label:'');
      bar.className=work?'segment work':'segment';
      bar.style.left=(100*start/1440)+'%';
      bar.style.width=(100*(end-start)/1440)+'%';
      const text=clockTime(start)+'–'+clockTime(end)+' · '+duration(end-start)+' · '+label;
      bar.title=text;
      append(details,'p',text);
    }
    for(const w of normalized.filter(w=>w.date===day)) segment(w.start,w.end,'Свободное окно',false);
    for(const b of blocks) segment(minutes(b.start),minutes(b.end),title(b.taskId),true);
    const due = state.tasks.filter(t=>t.deadline===day);
    if(due.length) append(line,'p','⚑ Дедлайн: '+due.map(t=>t.title).join(', '));
    for(const t of due) {
      const rest=r.unscheduled.find(x=>x.taskId===t.id);
      if(rest) append(line,'p','Не помещается: '+residual(rest));
    }
  }
  if (!days.size) append(el('plan'),'p','Нет дней для планирования.');
  for (const key of ['tasks','intervals']) {
    el(key).replaceChildren();
    const records = [...state[key]];
    if (key==='intervals') records.sort((a,b)=>compareText(a.date+a.start,b.date+b.start));
    for (const x of records) {
      const row = append(el(key),'div','');
      row.className='row';
      const task=key==='tasks';
      const left=append(row,'div','');
      append(left,'strong',task?x.title:x.start+'–'+x.end);
      append(left,'span',task?'Еще '+duration(x.durationMinutes)+' работы':duration(minutes(x.end)-minutes(x.start))).className='sub';
      if(task){
        row.classList.add('task');
        row.style.setProperty('--priority',['','#779E83','#E5C17B','#D97268'][x.priority]);
        append(left,'div',['','Низкий','Средний','Высокий'][x.priority]+' приоритет').className='sub';
      }
      const right=append(row,'div',task?'◷ до '+dayLabel(x.deadline):windowDate(x.date));
      right.className='meta';
      const pencil=append(right,'button','✎');
      pencil.setAttribute('aria-label','Изменить '+(task?x.title:'окно '+x.start));
      pencil.onclick=()=>edit(key,x);
    }
  }
}
const dialog = el('editor');
function edit(key,original) {
  const task = key==='tasks';
  el('formTitle').textContent=(original?'Изменить ':'Добавить ')+(task?'задачу':'свободное окно');
  el('fields').replaceChildren();
  el('error').textContent='';
  const fields = task ? [['title','Название','text'],['durationMinutes','Осталось работы, мин','number'],['deadline','Срок','date'],['priority','Приоритет','range']] :
    [['date','Дата','date'],['start','Начало','text'],['end','Конец (ЧЧ:ММ или 24:00)','text']];
  for (const [name,label,type] of fields) {
    const parent=append(el('fields'),'label',label);
    const input=append(parent,'input','');
    input.type=type;
    input.name=name;
    input.required=true;
    if(type==='range'){input.min=1;input.max=3;input.step=1;}
    input.value=original?.[name] ?? (name==='priority'?2:type==='date'?localDate(new Date()):'');
    if(type==='range'){
      const output=append(parent,'output','');
      input.oninput=()=>{output.textContent=['','Низкий','Средний','Высокий'][input.value];input.setAttribute('aria-valuetext',output.textContent);};
      input.oninput();
    }
    if(name==='start'||name==='end') addDial(input);
  }
  if(task) append(el('fields'),'small','Срок считается до конца дня. Работа может быть разбита на части.');
  el('remove').hidden=!original;
  el('remove').onclick=()=>{commit({...state,[key]:state[key].filter(x=>x.id!==original.id)});dialog.close();};
  dialog.showModal();
  dialog.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const record=Object.fromEntries(new FormData(e.target));
    record.id=original?.id ?? (globalThis.crypto?.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"));
    if(task) {

      record.title=record.title.trim();
      record.priority=Number(record.priority);
      record.durationMinutes=Number(record.durationMinutes);
    }
    try {
      commit({...state,[key]:original?state[key].map(x=>x.id===record.id?record:x):[...state[key],record]});
      dialog.close();
    } catch(err) { el('error').textContent=err.message; }
  };
}
el('addTask').onclick=()=>edit('tasks');
el('addSlot').onclick=()=>edit('intervals');
el('cancel').onclick=()=>dialog.close();
el('demo').onclick=()=>{if(confirm('Заменить текущие задачи и окна демонстрационными?')) commit(demoState(new Date()),true);};
el('reset').onclick=()=>{if(confirm('Удалить все задачи и окна?')) commit(emptyState(),true);};
document.addEventListener('visibilitychange',()=>{if(!document.hidden) render();});
function addDial(input) {
  const panel=append(el('fields'),'details','');
  append(panel,'summary','Циферблат: '+(input.name==='start'?'начало':'конец'));
  const face=append(panel,'div','');
  face.className='dial';
  function draw(mode) {
    face.replaceChildren();
    const hours=mode==='hours';
    const count=hours?24:12;
    for(let i=0;i<count;i++){
      const value=hours?i:i*5;
      const button=append(face,'button',String(value).padStart(2,'0'));
      button.type='button';
      const radius=hours&&i>=12?26:41;
      const angle=Math.PI*i/6;
      button.style.left=(50+radius*Math.sin(angle))+'%';
      button.style.top=(50-radius*Math.cos(angle))+'%';
      button.onclick=()=>{
        if(hours){input.value=String(value).padStart(2,'0')+':00';draw('minutes');}
        else {input.value=input.value.slice(0,3)+String(value).padStart(2,'0');panel.open=false;draw('hours');}
      };
    }
  }
  draw('hours');
  if(input.name==='end'){
    const midnight=append(panel,'button','Конец дня · 24:00');
    midnight.type='button';
    midnight.onclick=()=>{input.value='24:00';panel.open=false;draw('hours');};
  }
}
el('help').onclick=()=>el('guide').showModal();
el('closeGuide').onclick=()=>el('guide').close();
el('download').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='task-overflow.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
el('upload').onclick=()=>el('file').click();
el('file').onchange=async e=>{
  const file=e.target.files[0];
  e.target.value='';
  if(!file)return;
  try {
    const next=validate(JSON.parse(await file.text()));
    if(confirm('Заменить текущий план данными из файла?'))commit(next,true);
  } catch(error){alert('Не удалось открыть план: '+error.message);}
};
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
let choice;
try {choice=localStorage.getItem('task-overflow:theme');} catch {}
function applyTheme(){
  const dark=(choice??(systemTheme.matches?'dark':'light'))==='dark';
  document.documentElement.dataset.theme=dark?'dark':'light';
  el('theme').textContent=dark?'☀ Светлая тема':'☾ Тёмная тема';
}
el('theme').onclick=()=>{
  choice=document.documentElement.dataset.theme==='dark'?'light':'dark';
  try{localStorage.setItem('task-overflow:theme',choice);}catch{}
  applyTheme();
};
systemTheme.addEventListener('change',applyTheme);
applyTheme();
render();
})();
