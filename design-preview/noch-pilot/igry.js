// Один список игр сайта: из него берут главная (ряд и полка «Все игры») и /vse-igry/.
// k — ключ (по нему же картинка vse-media/<k>.webp), t — название, c — цвет, u — адрес (пусто = «скоро»),
// s — короткая строка на плитке, j — одно-два слова для плитки на телефоне, g — длинная строка на главной, v — ролик плитки (нет — мягкий наезд).
const VM='vse-media/', KL='/assets/clips/';
const MUHA_ROLIK=KL+'clip-arena-muh.mp4';
const SPISOK=[
  {k:'muha',    t:'МУХА',        c:'#c46bff', u:'/muha/',         s:'Воздушные бои с мухами', g:'Воздушные бои с мухами', v:MUHA_ROLIK},
  {k:'qq',      t:'QUEQUEST',    c:'#3dff8a', u:'/quequest/',     j:'склад', s:'Таскай ящики и научи склад работать сам', g:'Таскаешь ящики за бабки. Мож научишься прогать, чтоб tаskали за тебя?', v:'/ps5-media/qq.mp4'},
  {k:'fight',   t:'FIGHT BODY',  c:'#ff4fa8', u:'/fight-body/',   j:'бокс', s:'Бей грушу, она даёт сдачи', g:'Подойди к груше и бей: она даёт сдачи', v:'/ps5-media/fight.mp4'},
  {k:'pulse',   t:'PULSE ARENA', c:'#3fd8ff', u:'/pulse-arena/',  j:'перестрелка', s:'Перестрелка с ботами', g:'Перестрелка с ботами в городе', muhi:true},
  {k:'grom',    t:'ГРОМОЛЕСЬЕ',  c:'#ff9a3c', u:'/gromolesye/',   j:'магия', s:'Учись магии и разгадывай тайну', g:'Школа магии, чудо, тайна', v:'/ps5-media/grom.mp4'},
  {k:'znaki',   t:'ЗНАКИ',       c:'#ffe14a', u:'',               j:'глаза ребёнка', s:'Смотри на мир глазами ребёнка', g:'Глазами ребёнка забор — не помеха', v:'/ps5-media/znaki.mp4'},
  {k:'uno',     t:'УНО',         c:'#ff5a4a', u:'/acid/',         j:'карты', s:'Кидай карты и делай ставки', g:'Карты, ставки и сюжет за столом', v:'/ps5-media/uno.mp4'},
  {k:'match',   t:'МАТЧ РПГ',    c:'#9d7bff', u:'/puzzle-quest/', j:'три в ряд', s:'Собирай три в ряд и бей врага', g:'Три в ряд — и камни бьют за тебя', v:'/ps5-media/match.mp4'},
  {k:'kinetic', t:'KINETIC',     c:'#ff8a1f', u:'',               j:'мотоцикл', s:'Гони на мотоцикле', g:'Мотоцикл, трамплины и соперники на хвосте', v:'/ps5-media/kinetic.mp4'},
  {k:'rifm',    t:'РИФМАНТИЯ',   c:'#4fe0d0', u:'',               j:'слова', s:'Меняй мир словами', g:'Скажи слово — и стена станет водой', v:'/ps5-media/rifm.mp4'},
  {k:'tehno',   t:'ТЕХНОМАГИЯ',  c:'#5dff6a', u:'/technomagic/',  j:'химия', s:'Жги, топи и бей током', g:'Огонь и химия против двери', v:'/ps5-media/tehno.mp4'},
  {k:'neon-lines',      t:'Неон Линии',     c:'#ff7ad9', u:'/lines/',          j:'шарики', tk:'ШАРИКИ', g:'Шарики: собирай пять в ряд', s:'Шарики: собирай пять в ряд', v:KL+'petlya-neon-lines.mp4'},
  {k:'tetcolor',        t:'Тетколор',       c:'#ffb020', u:'/tetcolor/',       j:'тетрис', tk:'ТЕТРИС', g:'Тетрис с цветами, как в 90-х', s:'Тетрис с цветами, как в 90-х', v:KL+'petlya-tetcolor.mp4'},
  {k:'beatdancer',      t:'BEATDANCER',     c:'#ff6b3d', u:'/beatdancer/',     j:'танцы', s:'Танцуй перед камерой в такт'},
  {k:'black-ice',       t:'Black Ice',      c:'#3cebff', u:'/black-ice/',      j:'по рельсам', s:'Прыгай по рельсам и стреляй', v:KL+'petlya-black-ice.mp4'},
  {k:'afterflow-prism', t:'Afterflow',      c:'#c6ff3d', u:'/afterflow/',      j:'твой трек', s:'Загрузи трек и лети по нему'},
  {k:'odin-udar',       t:'HOTLINE ABAKAN', c:'#b47cff', u:'/hotline-abakan/', j:'бой в такт', s:'Бей врагов в такт музыке', v:KL+'petlya-odin-udar.mp4'},
  {k:'sdvig-21',        t:'Сдвиг 21',       c:'#3dffb0', u:'/sdvig/',          j:'набери 21', s:'Набирай в ряду ровно 21', v:KL+'petlya-sdvig-21.mp4'},
  {k:'stealth',         t:'МГС',            c:'#ff6b3d', u:'/stealth/',        j:'крадись', s:'Крадись и снимай часовых', v:KL+'petlya-stealth.mp4'},
  {k:'nochnaya-smena',  t:'Ночная смена',   c:'#3cebff', u:'/nochnaya-smena/', j:'вызовы', s:'Три вызова за ночь', v:KL+'petlya-nochnaya-smena.mp4'},
  {k:'snos',            t:'СНОС!',          c:'#c6ff3d', u:'/snos/',           j:'взрывы', s:'Взрывай опоры и смотри, как падает', v:KL+'petlya-snos.mp4'},
  {k:'noxi',            t:'NOXI',           c:'#ff7ad9', u:'/noxi/',           j:'драка', s:'Дерись: потраченная жизнь не вернётся', v:KL+'petlya-noxi.mp4'},
  {k:'pauk',            t:'Паук',           c:'#ffb020', u:'/pauk/',           j:'паутина', s:'Летай на паутине над Петербургом', v:KL+'petlya-pauk.mp4'},
  {k:'kick-boom',       t:'KICK//BOOM',     c:'#b47cff', u:'/kick-boom/',      j:'толпа', s:'Отбивайся от толпы во дворе', v:KL+'petlya-kick-boom.mp4'},
];
// Что внутри Мухи: значок ведёт сразу в свой режим.
const znachok=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const MUHA_VNUTRI=[
  {t:'воздушный бой', u:'/muha/arena/',         i:znachok('<path d="M12 2l2 7 8 4v3l-8-2-1 5 3 2v1l-4-1-4 1v-1l3-2-1-5-8 2v-3l8-4z"/>')},
  {t:'шарики',        u:'/muha/?game=lines',    i:znachok('<circle cx="7" cy="16" r="5"/><circle cx="17" cy="16" r="5"/><circle cx="12" cy="7" r="5"/>')},
  {t:'тетрис',        u:'/muha/?game=tetcolor', i:znachok('<path d="M3 3h6v6H3zM3 10h6v6H3zM10 10h6v6h-6zM10 17h6v5h-6zM17 17h5v5h-5z"/>')},
  {t:'перестрелка',   u:'/pulse-arena/',        i:znachok('<path d="M11 1h2v4.1A7 7 0 0 1 18.9 11H23v2h-4.1a7 7 0 0 1-5.900 5.900V23h-2v-4.100A7 7 0 0 1 5.100 13H1v-2h4.100A7 7 0 0 1 11 5.100zm1 6a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/>')},
];
const fishki=()=>`<span class="vnutri">${MUHA_VNUTRI.map(x=>`<a href="${x.u}">${x.i}<span>${x.t}</span></a>`).join('')}</span>`;
// Приписка у Pulse Arena: все боты там с головой мухи (проверено на живом 26.12).
const PRIPISKA_MUH=`<span class="muhi" tabindex="0" data-pod="Тактику выбирает схема мозга мухи" aria-label="Все боты здесь мухи. Тактику выбирает схема мозга мухи"><img src="/ps5-media/muha-avatar.png" alt="" width="256" height="256">Все боты здесь мухи</span>`;
