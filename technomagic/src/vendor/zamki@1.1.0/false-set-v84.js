/**
 * v8.4 — fictional pressure/feedback puzzle. Entirely abstract: its notches,
 * feedback and numbers do NOT describe a real lock or bypass technique.
 * Pure functions are independently testable and preserve mission state.
 */
export const FALSE_SET_WORKING_BAND_V84=Object.freeze([28,60]);
export const FALSE_SET_SAFE_PASS_V84=28;
const valid=(s,l)=>s?.active&&!s.finished&&s.family==='falsepin'&&Array.isArray(l?.pins)&&Array.isArray(l?.notches);
const reply=(s,message,tone='info',delta={})=>({...s,...delta,message,tone,log:[message,...(s.log??[])].slice(0,5)});
function seal(s,l){
  const i=s.selected, target=l.pins[i], order=l.order[s.progress];
  if(s.lifts[i]!==target)return s;
  if(order!==i)return reply(s,`Деталь ${i+1} на верхнем рубеже, но не откликается. Другой канал сейчас активнее.`);
  if(s.tension<FALSE_SET_WORKING_BAND_V84[0])return reply(s,'Чувствуется чистое положение, но давления пока недостаточно для фиксации.');
  if(s.tension>FALSE_SET_WORKING_BAND_V84[1])return reply(s,'Перенапряжение! Механизм зацепился за ложный выступ. Сбрось давление.', 'warn',{jammedIndex:i,misses:s.misses+1});
  const fixed=s.fixed.map((f,n)=>n===i?true:f),progress=s.progress+1,finished=progress===fixed.length;
  return reply(s,finished?'ЧИСТЫЙ КЛАЦ! Все защитные кассеты отперты — проход свободен.':`Чистый отклик: кассета ${progress}/4 закреплена.`,finished?'success':'set',{fixed,progress,finished});
}
export function turnFalsePinV84(s,dir,l){
 if(!valid(s,l)||![1,-1].includes(dir)||s.jammedIndex>=0||s.fixed[s.selected])return s;
 const i=s.selected,current=s.lifts[i],next=Math.max(0,Math.min(6,current+dir));
 if(current===next)return s;
 const base={...s,lifts:s.lifts.map((v,j)=>j===i?next:v),moves:s.moves+1};
 if(dir>0&&next===l.notches[i]&&s.tension>=FALSE_SET_SAFE_PASS_V84){
   return reply(base,`ГЛУХОЙ ЩЕЛЧОК! Деталь ${i+1} застряла в ложном пазу. Ослабь давление до 20% и отпусти фиксатор.`, 'warn',{jammedIndex:i,misses:s.misses+1});
 }
 if(next===l.pins[i])return seal(base,l);
 if(next>l.pins[i])return reply(base,'Ход слишком высокий. Верни деталь к точке чистого отклика.','warn',{misses:s.misses+1});
 return reply(base,s.tension<FALSE_SET_SAFE_PASS_V84?'Лёгкий ход. Слушай глухие и чистые щелчки, прежде чем фиксировать.':'Металл сопротивляется — не каждый щелчок настоящий.');
}
export function tensionFalsePinV84(s,value,l){
 if(!valid(s,l))return s;
 const tension=Math.max(0,Math.min(100,Math.round(Number(value)||0)));
 if(tension===s.tension)return s;
 const next={...s,tension};
 if(s.jammedIndex>=0)return reply(next,tension<=20?'Давление снято. Теперь нажми «Отпустить ложный паз».':'Ложный паз удерживает инструмент. Уменьши давление до 20%.');
 if(!s.fixed[s.selected]&&s.lifts[s.selected]===l.pins[s.selected])return seal(next,l);
 return next;
}
export function releaseFalsePinV84(s,l){
 if(!valid(s,l)||s.jammedIndex<0)return s;
 if(s.tension>20)return reply(s,'Для освобождения сначала ослабь давление до 20%.','info');
 const i=s.jammedIndex;
 return reply(s,`Ложный паз ${i+1} освобождён. Удерживай слабое давление, проходя мимо обманного щелчка.`,'hint',{
  jammedIndex:-1,releaseCount:(s.releaseCount??0)+1,
  lifts:s.lifts.map((v,k)=>k===i?Math.max(0,l.notches[i]-1):v)
 });
}
export function listenFalsePinV84(s,l,{quiet=false}={}){
 if(!valid(s,l))return s;
 const i=s.selected,working=l.order[s.progress];
 if(quiet){
  return reply(s,`Зонд: сейчас откликается кассета ${working+1}. У выбранной №${i+1} ложный паз на отметке ${l.notches[i]}, чистая фиксация — ${l.pins[i]}.`, 'hint',{scans:s.scans+1});
 }
 return reply(s,s.jammedIndex>=0?'Звук глухой и неподвижный: ложный паз захвачен.':`Ведущая кассета №${working+1}. У кассеты ${i+1} ${s.lifts[i]<=l.notches[i]?'слышен глухой обманный щелчок впереди':'глухой паз уже позади; ищи чистый звук'}.`,'hint',{scans:s.scans+1});
}
