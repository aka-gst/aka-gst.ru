/**
 * «Маршрут девяти» — deliberately fictional relay maze for an OPTIONAL vault.
 * A tile contains visible pathways, not a real electrical bypass technique.
 * A test pulse travels only through pairs of mutually facing ports.
 */
export const GRID_SIDE_V80 = 3;
export const GRID_TILES_V80 = Object.freeze(['corner','corner','corner','line','line','line','corner','corner','corner']);
export const GRID_INITIAL_V80 = Object.freeze([0,3,0,1,1,1,1,1,2]);
export const GRID_SENSOR_V80 = Object.freeze([2,4,6]);
const DIRS=['N','E','S','W'];
const PORTS={corner:['N','E'],line:['N','S']};
export const TILE_GLYPHS_V80 = Object.freeze({corner:['└','┌','┐','┘'],line:['│','─','│','─']});
export function portsOfTileV80(type,rotation){
 if(!PORTS[type]||!Number.isInteger(rotation)||rotation<0||rotation>3)return [];
 return PORTS[type].map(d=>DIRS[(DIRS.indexOf(d)+rotation)%4]);
}
export function traceRelayV80(rotations){
 if(!Array.isArray(rotations)||rotations.length!==GRID_TILES_V80.length||
    rotations.some(r=>!Number.isInteger(r)||r<0||r>3))return null;
 const ports=rotations.map((rot,i)=>portsOfTileV80(GRID_TILES_V80[i],rot));
 const lit=Array(9).fill(false),queue=[];
 if(ports[0].includes('W')){lit[0]=true;queue.push(0);}
 const shift=[[-1,0,'N','S'],[0,1,'E','W'],[1,0,'S','N'],[0,-1,'W','E']];
 while(queue.length){
  const from=queue.shift(),r=Math.floor(from/3),c=from%3;
  for(const [dr,dc,out,into] of shift){
   const nr=r+dr,nc=c+dc;if(nr<0||nr>=3||nc<0||nc>=3||!ports[from].includes(out))continue;
   const next=nr*3+nc;
   if(!lit[next]&&ports[next].includes(into)){lit[next]=true;queue.push(next);}
  }
 }
 const sensors=GRID_SENSOR_V80.map(i=>lit[i]);
 const exit=lit[8]&&ports[8].includes('E');
 const reached=lit.filter(Boolean).length;
 return {lit,sensors,exit,reached,complete:exit&&reached===9&&sensors.every(Boolean)};
}
export function rotateRelayV80(s,index,dir){
 if(!s?.active||s.finished||s.family!=='relay'||!Number.isInteger(index)||index<0||index>=9||![-1,1].includes(dir))return s;
 const lifts=s.lifts.map((v,i)=>i===index?(v+dir+4)%4:v);
 return {...s,lifts,selected:index,fixed:Array(9).fill(false),progress:0,moves:s.moves+1,
  message:`Контакт ${index+1} повернулся. Запусти контрольный импульс, чтобы проверить путь.`,tone:'info'};
}
export function testRelayV80(s){
 if(!s?.active||s.finished||s.family!=='relay')return s;
 const result=traceRelayV80(s.lifts);if(!result)return s;
 const finished=result.complete;
 return {...s,fixed:result.lit,progress:result.reached,finished,moves:s.moves+1,misses:s.misses+(finished?0:1),
  message:finished?'ДЕВЯТЬ КОНТАКТОВ ЗАГОРЕЛИСЬ! Реле отпустило дверь сейфа.':
   `Импульс достиг ${result.reached} из 9 узлов. Датчики: ${result.sensors.filter(Boolean).length}/3; выход ${result.exit?'откликнулся':'молчит'}. Ошибка подняла шум!`,
  tone:finished?'success':'warn'};
}
export function diagnoseRelayV80(s){
 if(!s?.active||s.finished||s.family!=='relay')return s;
 const result=traceRelayV80(s.lifts);if(!result)return s;
 return {...s,scans:s.scans+1,moves:s.moves+1,
  message:`Зонд: вход ${result.lit[0]?'подключён':'разомкнут'}. От входа доступны ${result.reached}/9 узлов, датчики ${result.sensors.filter(Boolean).length}/3. Проверь стыки соседних плиток — соединяются только встречные разъёмы.`,tone:'hint'};
}
