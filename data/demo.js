function localDate(d) {
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
function demoState(today) {
  const day = n => localDate(new Date(today.getFullYear(),today.getMonth(),today.getDate()+n,12));
  const tasks = [['Матанализ',240,1,3],['Лабораторная',240,3,3],['Коллоквиум',180,3,2],['Доклад',120,5,1]]
    .map(([title,durationMinutes,n,priority],i)=>({id:'demo-task-'+i,title,durationMinutes,deadline:day(n),priority}));
  const intervals = [[1,'16:00','18:00'],[1,'19:00','21:00'],[2,'17:00','20:00'],[3,'16:00','18:00'],[4,'17:00','20:00'],[5,'16:00','19:00']]
    .map(([n,start,end],i)=>({id:'demo-window-'+i,date:day(n),start,end}));
  return {schemaVersion:1,demoStart:day(1),tasks,intervals};
}
