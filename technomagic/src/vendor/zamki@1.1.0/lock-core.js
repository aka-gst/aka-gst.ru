import {turnFalsePinV84,tensionFalsePinV84,releaseFalsePinV84,listenFalsePinV84} from './false-set-v84.js';
import {ACOUSTIC_PATTERN_V82} from './acoustic-lock-v82.js';
import {GRID_TILES_V80,GRID_INITIAL_V80,rotateRelayV80,diagnoseRelayV80} from './grid-relay-v80.js';
// «Вскрытие покажет» v0.3 — standalone game rules, independent of rendering.
// Mechanisms are simplified educational models, not real-world bypass procedures.
export const LEVELS = [
  {
    id:'school', no:'01', name:'Первый щелчок', place:'Мастерская • 21:40', family:'pin', type:'Штифтовый цилиндр', difficulty:'ОБУЧЕНИЕ',
    tagline:'Узнай, почему цилиндр поворачивается только когда зазоры совпали.',
    details:'Внутри штифтового цилиндра есть пары подпружиненных деталей. Когда их стыки находятся на линии вращения, сердечник может повернуться. Здесь принцип показан в разрезе.',
    pins:[3,2,4], order:[1,0,2], tension:[18,70], tip:'Нажми на штифт №2, выставь усилие около 40 и подними его до линии. Затем слушай следующий щелчок.',
    goal:'Совмести 3 стыка с жёлтой линией', hint:'Учебный замок: порядок заедания 2 → 1 → 3.'
  },
  {
    id:'warehouse', no:'02', name:'Тихая смена', place:'Склад • 23:12', family:'pin', type:'Штифтовый цилиндр', difficulty:'СРЕДНИЙ',
    tagline:'Пять штифтов, меньше подсказок и узкий рабочий диапазон.',
    details:'Штифтовые цилиндры могут различаться числом элементов и ощущением их движения. В этой игровой модели задача — найти следующий заедающий элемент и не создать лишнего напряжения.',
    pins:[2,5,3,1,4], order:[3,0,4,1,2], tension:[28,55], tip:'Усилие 28–55. Выбирай штифты мышью, а «Прослушать» подскажет следующий заедающий элемент.',
    goal:'Открой цилиндр с 5 штифтами', hint:'В реальных механизмах допуски и конструкция сложнее, чем эта мини-игра.'
  },
  {
    id:'drawer', no:'03', name:'Ящик чертёжника', place:'Архив • 00:06', family:'wafer', type:'Пластинчатый замок', difficulty:'НОВАЯ МЕХАНИКА',
    tagline:'Вместо круглых штифтов — пластины, которые мешают повороту.',
    details:'В пластинчатом замке подпружиненные пластины могут выступать из сердечника. В учебной модели ты двигаешь их так, чтобы прорези совпали с общей линией.',
    wafers:[1,3,2,4,1], tip:'Выбери пластину, подними или опусти её. Посмотри, как окошко проходит через жёлтую линию.',
    goal:'Совмести 5 окон на одной линии', hint:'У каждого замка свой принцип; одинаковые движения не подходят ко всем механизмам.'
  },
  {
    id:'vault', no:'04', name:'Три диска', place:'Хранилище • 01:18', family:'dial', type:'Кодовый дисковый', difficulty:'ФИНАЛ',
    tagline:'Никаких штифтов: только вращение, память и внутренние диски.',
    details:'В кодовом замке несколько дисков должны занять согласованное положение. Игра показывает этот принцип на условном трёхдисковом механизме, не воспроизводя методы открытия настоящих сейфов.',
    code:[12,27,5], tip:'Поверни большой диск мышью или кнопками ±1. Зафиксируй цифры по порядку. Найди три фрагмента записки в машинном зале либо используй диагностику.',
    goal:'Установи три числа из записки', hint:'Фрагменты записки спрятаны на двух маршрутах машинного зала.'
  },
  {
    id:'signal-matrix',no:'05',name:'Сигнальная матрица',place:'Панель питания • 00:42',
    family:'circuit',type:'Электронная панель',difficulty:'АЛЬТЕРНАТИВА',
    tagline:'Направь тестовый импульс через пять игровых фазовых модулей.',
    details:'Вымышленная сигнальная головоломка: каждый модуль сдвигает фазу импульса на указанное число делений по кругу А → Б → В → Г. Это не инструкция по отключению реальной электроники.',
    nodes:[1,2,3,2,1],tip:'Входная фаза — А. Каждый модуль прибавляет число на пластине по кругу из 4 фаз. Стрелками выставляй выходную фазу.',
    goal:'Проведи импульс через 5 фазовых модулей',hint:'А=0, Б=1, В=2, Г=3. После Г снова А.'
  },
  {
    id:'gear-cipher',no:'06',name:'Сцепленные кольца',place:'Пост охраны • 23:12',
    family:'gears',type:'Кольцевой шифратор',difficulty:'АЛЬТЕРНАТИВА',
    tagline:'Вращай связанные кольца: движение одного изменяет положение следующего.',
    details:'Вымышленный игровой шифратор с четырьмя сцепленными кольцами. Каждый поворот сдвигает выбранное кольцо и его правого соседа на один сектор. Это пространственная головоломка, а не описание устройства реального замка.',
    gears:[1,4,2,5],initial:[3,1,0,2],sectors:6,
    tip:'Четыре кольца, по шесть делений. Стрелки поворачивают выбранное и следующее кольцо по кругу. Совмести ВСЕ стрелки с жёлтыми метками одновременно.',
    goal:'Совмести четыре взаимосвязанных кольца',hint:'Последнее кольцо связано с первым. Ищи комбинацию ходов, а не выставляй кольца по одному.'
  },
  {
    id:'relay-maze',no:'07',name:'Маршрут девяти',place:'Сейф снабжения • Машинный зал',
    family:'relay',type:'Поворотные сигнальные дорожки',difficulty:'НЕОБЯЗАТЕЛЬНЫЙ',
    tagline:'Выстрой непрерывный маршрут через три датчика и подай импульс.',
    details:'Вымышленная головоломка из девяти плиток. Каждая рисует изгиб или прямой участок сигнального канала. Импульс идёт только по совпадающим граням: от западного входа в левом верхнем углу через все девять контактов к восточному выходу в правом нижнем углу. Три датчика должны загореться. Это не реальная электрическая схема.',
    tiles:GRID_TILES_V80,initial:GRID_INITIAL_V80,
    tip:'Нажми плитку и вращай её кликом / стрелками. Слева вход, справа внизу выход. Поверни ВСЕ дорожки в единую цепь, затем нажми «Проверить импульсом». Неверный импульс слышат охранники.',
    goal:'Проведи импульс через 9 плиток и 3 датчика',
    hint:'Встречные концы должны смотреть друг на друга; прямые дорожки и углы чередуются. Зонд покажет число соединённых контактов.'
  },
  {
    id:'acoustic-tumblers',no:'08',name:'Слуховой барабан',place:'Сейф снабжения • Машинный зал',
    family:'acoustic',type:'Резонаторный шифратор',difficulty:'НЕОБЯЗАТЕЛЬНЫЙ',
    tagline:'Слушай четыре удара и нажимай в нужный акцент, пока охрана ходит рядом.',
    details:'Вымышленная акустическая головоломка с четырьмя долями в такте. Три резонатора принимают последовательность акцентов. Нажимай в первые доли секунды нужного удара; неверный удар создаёт шум, а диагностический зонд облегчает один точный ввод. Это игровой музыкальный механизм, не способ взлома настоящего сейфа.',
    beats:ACOUSTIC_PATTERN_V82,
    tip:'Три акцента: 2-я → 4-я → 3-я доля каждого четырёхударного такта. Слушай метроном и смотри на четыре лампы. Нажимай ПРОБЕЛ или большую кнопку в момент нужного удара. Нет лимита времени, но ошибки шумят.',
    goal:'Согласуй три резонатора с ритмом',hint:'Подсветка показывает текущую долю. Тихий зонд расширяет окно следующего точного нажатия.'
  }
  ,{id:'false-set-v84',no:'09',name:'Ложные пазы',place:'Пост охраны • 23:12',
    family:'falsepin',type:'Кассетный механизм с ложными щелчками',difficulty:'АЛЬТЕРНАТИВА',
    tagline:'Отличай ложный щелчок от настоящего по давлению и обратной связи.',
    details:'Авторский вымышленный механизм с четырьмя кассетами. Глухой паз временно блокирует управление при сильном давлении. Ослабь силу, освободи кассету и найди чистый отклик. Четыре кассеты фиксируются по очереди. Это игровая абстракция, не инструкция по работе с реальными замками.',
    pins:[3,4,2,5],notches:[1,2,1,3],order:[2,0,3,1],
    tip:'Пробуй кассеты по звуку. При сильном давлении ложные пазы заклинивают. Если заело: давление до 20%, затем «Отпустить ложный паз». При слабом давлении пройди ложный паз, на правильной высоте добавь рабочее усилие 28–60%.',
    goal:'Закрепи четыре кассеты, различая ложные и чистые щелчки',hint:'Прослушивание шумит; тихий зонд уточняет кассету, ложный паз и цель за один заряд.'},
  {id:'service-signal-v85',no:'10',name:'Шлюз трёх маршрутов',place:'Сервисный шлюз • машинный зал',
    family:'circuit',type:'Сигнальный фазовый мост',difficulty:'НЕОБЯЗАТЕЛЬНЫЙ ПРОХОД',
    tagline:'Тихо перенастрой аварийные цепи и открой короткий проход.',
    details:'Авторский пятиузловой фазовый мост: импульс идёт по кругу А → Б → В → Г. На каждом узле выбери результат прибавления указанной величины к предыдущей фазе. Ошибка при прослушивании создаёт шум; быстрый обход возможен за клин и большой шум. Это не схема реального устройства.',
    nodes:[2,1,3,1,2],tip:'Последовательно выставляй фазы. Сначала А, затем прибавляй число текущего модуля по кругу А–Б–В–Г.',
    goal:'Проведи сигнал по пяти узлам аварийного шлюза',hint:'Правильные пять выходных фаз: В, Г, В, Г, Б.'}
];

// Fictional four-phase signal circuit. Phase is shown to the player; the
// puzzle checks *contiguous* connectivity, not independent hidden digits.
export const GEAR_SECTORS = 6;
export function gearAlignment(level,lifts){
  if(!Array.isArray(level?.gears)||!Array.isArray(lifts)||level.gears.length!==lifts.length)return {aligned:0,match:[]};
  const match=lifts.map((v,i)=>v===level.gears[i]);
  return {aligned:match.filter(Boolean).length,match};
}
export const CIRCUIT_PHASES=['А','Б','В','Г'];
export function circuitPath(level,lifts){
  if(!Array.isArray(level?.nodes)||!Array.isArray(lifts))return {connected:0,expected:[]};
  let phase=0,connected=0;const expected=[];
  for(let i=0;i<level.nodes.length;i++){
    phase=(phase+level.nodes[i])%4;expected.push(phase);
    if(connected===i&&lifts[i]===phase)connected++;
  }
  return {connected,expected};
}
export const bound = (v,min,max) => Math.max(min,Math.min(max,v));
export function makeSession(levelIndex=0) {
  const level=LEVELS[levelIndex];
  if (!level) throw Error('Unknown level');
  return {
    levelIndex, family:level.family, active:false, finished:false, selected:0,
    lifts: Array((level.pins||level.wafers||level.nodes||level.gears||level.tiles||level.beats||[]).length).fill(0),
    fixed: Array((level.pins||level.wafers||level.gears||level.beats||[]).length).fill(false),
    tension:40, jammedIndex:-1,releaseCount:0, dial:0, digits:[], progress:0,clock:0,lastAttemptBeat:-1,assisted:false,
    moves:0, misses:0, scans:0, message:'Нажми «Начать», чтобы включить учебный стенд.', tone:'idle',
    log:['Мастерская готова. Механизм ждёт.']
  };
}
function event(s,message,tone='info',extra={}) {
  return {...s,...extra,message,tone,log:[message,...s.log].slice(0,5)};
}
export function begin(s) {
  if(s.active||s.finished) return s;
  const level=LEVELS[s.levelIndex];
  return event({...s,active:true,...((s.family==='gears'||s.family==='relay')&&s.moves===0?{lifts:[...level.initial]}:{})},level.tip,'info');
}
export function selectPart(s,index) {
  if(!s.active||s.finished||s.family==='dial'||!Number.isInteger(index)||index<0||index>=s.lifts.length) return s;
  return {...s,selected:index};
}
export function tensionTo(s,value) {
  if(s.family==='falsepin')return tensionFalsePinV84(s,value,LEVELS[s.levelIndex]);
  if(!s.active||s.finished||s.family!=='pin') return s;
  const next={...s,tension:bound(Number(value),0,100)};
  return trySetPin(next,false);
}
function trySetPin(s,fromMove) {
  const lv=LEVELS[s.levelIndex];
  const idx=s.selected, target=lv.pins[idx];
  if(s.fixed[idx] || s.lifts[idx]!==target) return s;
  if(lv.order[s.progress]!==idx) return fromMove ? event(s,'Штифт на нужной высоте, но сейчас не заедает. Ищи другой.','warn'):s;
  if(s.tension<lv.tension[0]) return event(s,'Усилие слишком слабое: нет уверенного отклика.','warn');
  if(s.tension>lv.tension[1]) return event(s,'Слишком сильное усилие. Снизь его, чтобы не зажимать сердечник.','warn', {misses:s.misses+Number(fromMove)});
  const fixed=s.fixed.map((v,i)=>i===idx?true:v), progress=s.progress+1;
  const finished=progress===fixed.length;
  return event({...s,fixed,progress,finished},finished?'КЛАЦ! Все стыки совпали. Сердечник свободен!':`ЩЁЛК! Штифт ${idx+1} зафиксирован.`,finished?'success':'set');
}
// 7.5: a fictional coupling wedge isolates ONE gear rotation. The tool is
// consumed by the LockUI, which owns mission-wide inventory. No bypass recipe.
export function wedgeTurn(s,dir){
  if(!s?.active||s.finished||s.family!=='gears'||(dir!==1&&dir!==-1))return s;
  const lv=LEVELS[s.levelIndex];
  if(!Array.isArray(lv?.gears)||!Number.isInteger(s.selected)||s.selected<0||s.selected>=lv.gears.length)return s;
  const lifts=s.lifts.map((value,i)=>i===s.selected?(value+dir+lv.sectors)%lv.sectors:value);
  const {aligned,match}=gearAlignment(lv,lifts),finished=aligned===lifts.length;
  return event({...s,lifts,fixed:match,progress:aligned,finished,moves:s.moves+1},
    finished?'КЛИН СНЯТ. Все кольца совпали — замок поста открыт.':
    `Клин разъединил сцепление: повернулось только кольцо ${s.selected+1}. Осталось ${aligned} из ${lifts.length} совпадений.`,
    finished?'success':aligned>s.progress?'set':'info');
}
export function nudge(s,dir) {
  if(!s.active||s.finished||!(dir===1||dir===-1)) return s;
  if(s.family==='falsepin')return turnFalsePinV84(s,dir,LEVELS[s.levelIndex]);
  if(s.family==='relay')return rotateRelayV80(s,s.selected,dir);
  if(s.family==='dial') return {...s,dial:(s.dial+dir+40)%40,moves:s.moves+1};
  if(s.family==='gears'){
    const level=LEVELS[s.levelIndex],n=level.gears.length;
    const lifts=s.lifts.map((v,i)=>(i===s.selected||i===(s.selected+1)%n)?(v+dir+level.sectors)%level.sectors:v);
    const {aligned,match}=gearAlignment(level,lifts),finished=aligned===n;
    return event({...s,lifts,fixed:match,progress:aligned,finished,moves:s.moves+1},
      finished?'ШИФР СОШЁЛСЯ! Все четыре кольца совпали — замок поста открыт.':
      `Кольца связаны: ${aligned} из ${n} меток совпали. Следующее кольцо тоже повернулось.`,
      finished?'success':aligned>s.progress?'set':'info');
  }
  if(s.family==='circuit'){
    const lifts=s.lifts.map((v,i)=>i===s.selected?(v+dir+4)%4:v);
    const {connected}=circuitPath(LEVELS[s.levelIndex],lifts);
    const finished=connected===lifts.length;
    const fixed=lifts.map((_,i)=>i<connected);
    return event({...s,lifts,fixed,progress:connected,finished,moves:s.moves+1},
      finished?'СИГНАЛ ПРОШЁЛ! Все модули согласованы. Панель разблокирована.':
      connected>s.progress?`СВЯЗЬ: ${connected} из ${lifts.length} модулей в цепи.`:
      `Сигнал проходит ${connected} из ${lifts.length}. Проверь фазу следующего модуля.`,
      finished?'success':connected>s.progress?'set':'info');
  }
  const i=s.selected;
  if(s.fixed[i]) return event(s,'Эта деталь уже зафиксирована. Выбери следующую.','info');
  const upper=s.family==='wafer'?4:6;
  const now=bound(s.lifts[i]+dir,0,upper);
  if(now===s.lifts[i]) return s;
  const next={...s,lifts:s.lifts.map((v,j)=>j===i?now:v),moves:s.moves+1};
  if(s.family==='pin') {
    const lv=LEVELS[s.levelIndex];
    if(now>lv.pins[i]) return event({...next,misses:s.misses+1},'Перебор: стык ушёл выше линии. Чуть опусти.','warn');
    if(now<lv.pins[i]) return event(next,'Чувствуется ход детали. Продолжай и следи за стыком.','info');
    return trySetPin(next,true);
  }
  const lv=LEVELS[s.levelIndex];
  if(now===lv.wafers[i]) {
    const fixed=s.fixed.map((v,j)=>j===i?true:v), progress=s.progress+1, finished=progress===fixed.length;
    return event({...next,fixed,progress,finished},finished?'КЛАЦ! Все пластины совместились. Ящик открыт!':`Тик! Окно пластины ${i+1} совпало с линией.`,finished?'success':'set');
  }
  return event(next,'Окно сместилось. Следи за жёлтой линией.','info');
}
export function scan(s) {
  if(!s.active||s.finished||s.family==='dial') return s;
  const lv=LEVELS[s.levelIndex], i=s.selected;
  if(s.family==='falsepin')return listenFalsePinV84(s,lv);
  if(s.family==='relay')return diagnoseRelayV80(s);
  if(s.family==='gears'){
    const {aligned,match}=gearAlignment(lv,s.lifts),wrong=match.findIndex(x=>!x);
    return event({...s,scans:s.scans+1,moves:s.moves+1},
      aligned===lv.gears.length?'Все метки совпали.':
      `Зонд: ${aligned}/${lv.gears.length} совпадений. Кольцо ${wrong+1}: сейчас ${s.lifts[wrong]}, цель ${lv.gears[wrong]}. Поворот затронет и соседнее кольцо.`, 'hint');
  }
  if(s.family==='circuit'){
    const {connected,expected}=circuitPath(lv,s.lifts);
    return event({...s,scans:s.scans+1,moves:s.moves+1},
      connected===s.lifts.length?'Цепь полностью согласована.':
      `Проверка: путь проходит ${connected}/${s.lifts.length}. Модуль ${connected+1}: нужна фаза ${CIRCUIT_PHASES[expected[connected]]}.`, 'hint');
  }
  if(s.fixed[i]) return event(s,'Деталь уже на месте.','info');
  let msg;
  if(s.family==='pin') {
    const next=lv.order[s.progress];
    msg=`Диагностика: сейчас заедает №${next+1}. ${s.lifts[i] < lv.pins[i]?'Стык выбранного штифта ниже линии.':s.lifts[i]>lv.pins[i]?'Стык выбранного штифта выше линии.':'Стык выбранного штифта на линии.'}`;
  } else {
    const relation=s.lifts[i]-lv.wafers[i];
    msg=`Диагностика пластины №${i+1}: ${relation===0?'окно совпало.':relation<0?'подними выше.':'опусти ниже.'}`;
  }
  return event({...s,scans:s.scans+1,moves:s.moves+1},msg,'hint');
}
export function dialTo(s,value) {
  if(!s.active||s.finished||s.family!=='dial') return s;
  return {...s,dial:(Math.round(value)+4000)%40,moves:s.moves+1};
}
export function commitDial(s) {
  if(!s.active||s.finished||s.family!=='dial') return s;
  const code=LEVELS[s.levelIndex].code;
  if(s.dial!==code[s.progress]) return event({...s,misses:s.misses+1,moves:s.moves+1},`Диски не совпали на ${String(s.dial).padStart(2,'0')}. Проверь найденные фрагменты или диагностику.`,'warn');
  const digits=[...s.digits,s.dial], progress=s.progress+1, finished=progress===code.length;
  return event({...s,digits,progress,finished,moves:s.moves+1},finished?'ГЛУХОЙ ЩЕЛЧОК! Три диска на месте. Дверь открыта.':`Диск ${progress} согласован. Переходи к следующему числу.`,finished?'success':'set');
}
export function countRating(s) {
  return Math.max(1,3 - (s.misses>=2?1:0) - (s.misses>=5?1:0) - (s.scans>=5?1:0));
}

export function falsePinReleaseV84(s){return releaseFalsePinV84(s,LEVELS[s.levelIndex]);}
export function falsePinQuietListenV84(s){return listenFalsePinV84(s,LEVELS[s.levelIndex],{quiet:true});}
