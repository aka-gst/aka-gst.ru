/*
 * Изометрия игры, часть createIsoRenderer (installOverlay): плоская
 * накладка на #screen — вспышки, «?»/«!» стражи, щитки защит, поручения,
 * имя выпущенного, плата, стрелка подсказки у края, жители и ведомое
 * задание. Общее состояние — ctx (см. sozdat.js).
 * Часть src/view3d/igra.js (разрезан 06.10); снаружи — через igra.js.
 */

import { ELEMENTS } from '../../vendor/khimiya@1.4.1/magic.js';
import { resistList, resistWords } from '../../zashchity.js';
import { NAD_STRAZHEM, podpisStrazha } from '../../nad-strazhem.js';
import { taskLabel } from '../../podgotovka.js';
import { CAST_LABEL_TIME, NAD_GOLOVOY } from '../vid-zaklinaniy.js';
import { hintPointer } from '../../ukazatel.js';
import { speechMarks } from '../../zhiteli-vid.js';
import { coneTint, guardMark } from '../../vidimost.js';
import { worldToScreen } from '../camera.js';
import { T, ACCENT } from './konstanty.js';
import { labPodpisi, podpisiEtazha } from './khimiya.js';
import { OCHERED_CVET, OCHERED_ZNAK } from '../../risovanie/ochered.js';
import { sozdatOblaka } from './oblaka.js';
import { razbit } from '../../razgovor-vid/oblako.js';

export function installOverlay(ctx) {
  const { overlay, size, surface, probe } = ctx;
  const oblaka = sozdatOblaka();
  /* ---------------- плоская накладка ---------------- */

  function drawOverlay(world, spec, time) {
    if (ctx.castPending) { cast = { ...ctx.castPending, at: time }; ctx.castPending = null; }
    const g = overlay;
    const W = size.cssW, H = size.cssH;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, surface.width, surface.height);
    g.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    const at = (x, y, h) => worldToScreen(spec, [x / T, h, y / T]);
    /* Подписи холста — в пульт (debug.teksty): DOM их не видит, а замер
       экрана (tools/zamer-ekrana.mjs) считает и их. Рамка — CSS-точки. */
    const teksty = [];
    ctx.teksty = teksty;
    const zapisat = (kanal, text, x, y, size) => {
      const w = g.measureText(text).width;
      teksty.push({ kanal, text, x: x - w / 2, y: y - size / 2, w, h: size });
    };

    if (world.fx && world.fx.flash > 0.01) {
      g.fillStyle = `rgba(120,255,214,${world.fx.flash * 0.2})`;
      g.fillRect(0, 0, W, H);
    }
    /* Откат кольца (src/kolco.js): золотая вспышка, гаснет за ~0.7 с.
       Свой цвет — не бирюза удара: игрок должен отличить «вернуло» от
       «попал». */
    if (world.fx && world.fx.ring > 0.01) {
      g.fillStyle = `rgba(255,206,110,${world.fx.ring * 0.5})`;
      g.fillRect(0, 0, W, H);
    }

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    oblaka.yakorya(world, at, W, H);

    const label = (text, s, colour, size = 18, kanal = 'metka-mira') => {
      g.font = `900 ${size}px ui-monospace, Menlo, monospace`;
      zapisat(kanal, text, s.x, s.y, size);
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(6,8,14,.9)';
      g.strokeText(text, s.x, s.y);
      g.fillStyle = colour;
      g.fillText(text, s.x, s.y);
    };

    /* «?» — страж идёт на шум или обыскивает, «!» — гонится. Цвет — его
       же взгляда (vidimost.js: guardMark, coneTint — у обыска свой). */
    if (world.trevoga) {
      for (const e of world.enemies) {
        const mark = probe.hide.has('marks') ? null : guardMark(e);
        /* 22 точки, а не 18: на телефоне метка была 13–16 точек (замер). */
        if (mark) label(mark, at(e.x, e.y, 1.8), `rgb(${coneTint(e.state)})`, 22);
      }
      /* Место обыска — словом над лиловым кругом на полу (gameLayer). */
      const spots = [];
      for (const e of world.enemies) {
        if (!e.alive || e.downed > 0 || e.state !== 'search' || !e.searchPoint) continue;
        if (spots.some((s) => Math.hypot(s.x - e.searchPoint.x, s.y - e.searchPoint.y) < 8)) continue;
        spots.push(e.searchPoint);
        label('ОБЫСК', at(e.searchPoint.x, e.searchPoint.y, 0.6), `rgb(${coneTint('search')})`, 11);
      }
    }

    /*
     * ЗАЩИТЫ ВРАГОВ (отзыв 04.10, п.18; src/zashchity.js): над головой —
     * щиток на каждую стихию, которой враг не берётся, её цветом и знаком
     * (ОГ, ВД…). Сбоку от «?»/«!» тревоги, а не на их месте. У врага под
     * прицелом — словами «НЕ БЕРЁТ: ОГОНЬ». Блок удара (e.blocked) —
     * щиток вспыхивает. До 05.10 защиту было видно только кольцом на полу.
     * С второго круга 27.10 (src/nad-strazhem.js) щитки — только вспышкой
     * блока, а словами — одна строка у стража под прицелом (ниже).
     */
    const vse = !NAD_STRAZHEM.tolkoPodPricelom;
    if (!probe.hide.has('resist')) {
      for (const e of world.enemies) {
        if (!e.alive || (e.downed || 0) > 0) continue;
        const ids = vse ? resistList(e, ELEMENTS) : podpisStrazha(world, e).shchitki;
        if (!ids.length) continue;
        const s = at(e.x, e.y, 1.62);
        const w = 22, h = 25, gap = 3;
        const x0 = s.x + 14 - ((ids.length - 1) * (w + gap)) / 2;
        ids.forEach((id, k) => {
          resistBadge(g, x0 + k * (w + gap), s.y, w, h, ELEMENTS[id], (e.blocked || 0) > 0);
          /* Щиток — тоже слово над полем («ЗМ»): замер экрана считает и его. */
          teksty.push({ kanal: 'shchitok', text: ELEMENTS[id].short, x: x0 + k * (w + gap) - w / 2, y: s.y - h / 2, w, h });
        });
        if (vse && world.locked === e) label(resistWords(ids, ELEMENTS), { x: s.x, y: s.y - h }, '#ffffff', 11);
      }
    }

    /*
     * ПОРУЧЕНИЯ СТРАЖИ (05.10, src/podgotovka.js): над щитками защит —
     * словом, что он делает: «ТУШИТ · ВЕДРО», «ЗА ПЛАЩОМ», «МОЧИТ ПЛАЩ»;
     * в плаще — «МОКРЫЙ ПЛАЩ» / «ПЛАЩ СОХНЕТ» / «ПЛАЩ СУХОЙ». Щиток ОГ
     * в мокром плаще рисует блок защит выше (zashchity.js, поле gear).
     */
    if (!probe.hide.has('marks')) {
      /* Двое у одной бочки — подписи не ложатся одна на другую: следующая
         встаёт строкой выше (кадр дыма v10: «ТУШИТ · ВЕДРО» поверх соседа). */
      const placed = [];
      for (const e of world.enemies) {
        /* С второго круга 27.10: одна строка, только под прицелом —
           чем не взять, а без защит — что делает (src/nad-strazhem.js). */
        const t = vse ? taskLabel(e) : (() => { const q = podpisStrazha(world, e); return q.tekst ? { text: q.tekst, colour: q.colour } : null; })();
        if (!t) continue;
        const s = { ...at(e.x, e.y, 2.3) };
        for (let k = 0; k < 4 && placed.some((q) => Math.abs(q.x - s.x) < 90 && Math.abs(q.y - s.y) < 13); k += 1) s.y -= 13;
        /* Не за край экрана (телефон: страж у края — «…ЕРЁТ: ЗЕМЛЯ»). */
        if (!vse) {
          g.font = '900 11px ui-monospace, Menlo, monospace';
          const pol = g.measureText(t.text).width / 2 + 8;
          s.x = Math.max(pol, Math.min(W - pol, s.x));
        }
        placed.push(s);
        label(t.text, s, t.colour, 11);
      }
    }

    /* Свидетель бежит доносить (svideteli.js) — «!» над ним: его ещё можно
       перехватить. */
    for (const civ of world.civilians || []) {
      if (!civ.alive || !civ.witness || civ.witness.state !== 'run' || probe.hide.has('marks')) continue;
      label('!', at(civ.x, civ.y, 1.8), '#ff8c3c', 22);
    }

    /* Сбит с ног толчком стража (tolchok.js) — звёзды над головой. */
    const p = world.player;

    /*
     * НАД ГОЛОВОЙ (27.10, docs/INTERFEYS-PRAVILA.md). Реплики жителя, стража
     * и героя — облаками с хвостом к говорящему (этап 11, oblaka.js): по
     * очереди, в экране, не на герое, не на кнопках и не на разговоре.
     * Плата и прочие числа — строкой над местом; задела облако — выше.
     */
    const podpis = world.talkPrompt && p.alive ? podpisRamka(world, g, at, W) : null;
    const oblakaVidny = oblaka.risovat(g, world, at, W, H, podpis ? [...ctx.avoidRects, podpis] : ctx.avoidRects, teksty, world.time || 0);
    const nadGolovoy = [];
    {
      const ryad = oblakaVidny.map((r) => ({ ...r, rech: true }));
      const marks = world.marks || [];
      for (let k = marks.length - 1; k >= 0; k -= 1) {
        const mark = marks[k];
        if (mark.speech || mark.geroy) continue;
        const fade = Math.min(1, mark.life / (mark.max * 0.45));
        if (fade <= 0) continue;
        const size = mark.big ? 16 : 13;
        g.font = `800 ${size}px ui-monospace, Menlo, monospace`;
        /* Шире экрана (надпись места, src/pamyat/znakomye.js) — в две строки
           по словам и не за край, как было до облаков. */
        const stroki = razbit(mark.text, (t) => g.measureText(t).width, W - 16);
        const w = Math.max(...stroki.map((t) => g.measureText(t).width));
        const h = stroki.length * (size + 3) - 3;
        const s = { ...at(mark.x, mark.y, 1.3) };
        s.x = Math.max(8 + w / 2, Math.min(W - 8 - w / 2, s.x));
        const box = () => ({ x: s.x - w / 2, y: s.y - h / 2, w, h });
        const lozhitsya = (b) => ryad.some((q) => b.x < q.x + q.w && q.x < b.x + b.w && b.y < q.y + q.h + 2 && q.y < b.y + b.h + 2);
        for (let n = 0; n < 4 && lozhitsya(box()); n += 1) s.y -= size + 3;
        ryad.push({ ...box(), rech: false });
        nadGolovoy.push({ mark, s, size, fade, w, h, stroki });
      }
    }
    for (const { mark, s, size, fade, w, h, stroki } of nadGolovoy.reverse()) {
      g.globalAlpha = Math.max(0, fade);
      g.font = `800 ${size}px ui-monospace, Menlo, monospace`;
      teksty.push({ kanal: 'chislo-nad-polem', text: mark.text, x: s.x - w / 2, y: s.y - h / 2, w, h });
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(6,8,14,.85)';
      g.fillStyle = mark.big ? '#ffe14d' : '#e8f2f6';
      stroki.forEach((t, n) => {
        const y = s.y - h / 2 + size / 2 + n * (size + 3);
        g.strokeText(t, s.x, y);
        g.fillText(t, s.x, y);
      });
    }
    g.globalAlpha = 1;

    /* Что выпущено (отзыв 04.10, п.17): «ЖАР · ВЫДОХ» над головой цветом
       вещества, 1.2 с, всплывает и гаснет. Часы — отрисовки (кадры замера
       при стоящих часах совпадают).
       С 27.10 — только смесь (две стихии и больше) и только когда над
       героем нет реплики: «ОГОНЬ · ПЛЕВОК» при одном огне ничего не
       говорит, а на кадре Сергея лёг на «Стража! Сюда!». */
    const nadGeroem = at(p.x, p.y, 2.25);
    const repl = (q) => q.x < nadGeroem.x + 160 && q.x + q.w > nadGeroem.x - 160 && q.y < nadGeroem.y + 40 && q.y + q.h > nadGeroem.y - 40;
    if (cast && p.alive && ((cast.sostav || 2) < 2 && !NAD_GOLOVOY.imyaOdnoy)) cast = null;
    if (cast && p.alive && oblakaVidny.some(repl)) cast = null;
    if (cast && p.alive) {
      const age = time - cast.at;
      if (age >= 0 && age < CAST_LABEL_TIME) {
        const s = at(p.x, p.y, 2.25);
        g.globalAlpha = Math.min(1, (CAST_LABEL_TIME - age) / 0.35);
        label(cast.text, { x: s.x, y: s.y - age * 14 }, cast.colour, 15, 'zaklinanie-nad-polem');
        g.globalAlpha = 1;
      } else if (age >= CAST_LABEL_TIME) cast = null;
    }
    if (p.alive && (p.stun || 0) > 0) {
      for (let i = 0; i < 3; i += 1) {
        const a = time * 7 + (i * Math.PI * 2) / 3;
        const s = at(p.x + Math.cos(a) * 9, p.y + Math.sin(a) * 9, 2.05);
        label('✦', s, '#ffe14d', 17);
      }
    }

    /* Очередь указаний тактической паузы (src/vvod/ochered.js): линия пути
       по полу и пронумерованные метки — тем же переводом точек, что у
       подписей; плоский вид рисует то же (src/risovanie/ochered.js). */
    if (world.ochered && world.ochered.punkty.length) {
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      for (const q of world.ochered.punkty) {
        g.strokeStyle = OCHERED_CVET[q.tip] || '#fff';
        g.globalAlpha = 0.8;
        g.lineWidth = 3;
        const from = at(q.ot.x, q.ot.y, 0.05);
        g.beginPath();
        g.moveTo(from.x, from.y);
        if (q.tip === 'zaklinanie' || q.tip === 'brosit') g.setLineDash([6, 6]);
        else for (const w of q.put) { const s = at(w.x, w.y, 0.05); g.lineTo(s.x, s.y); }
        const end = at(q.x, q.y, 0.05);
        g.lineTo(end.x, end.y);
        g.stroke();
        g.setLineDash([]);
      }
      g.restore();
      for (const q of world.ochered.punkty) {
        const s = at(q.x, q.y, 0.3);
        g.fillStyle = 'rgba(8,14,20,0.82)';
        g.strokeStyle = OCHERED_CVET[q.tip] || '#fff';
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(s.x, s.y, 14, 0, 6.29);
        g.fill();
        g.stroke();
        label(`${q.n}${OCHERED_ZNAK[q.tip] || ''}`, s, OCHERED_CVET[q.tip] || '#fff', 14);
      }
    }

    /*
     * Стрелка подсказки у края: где — решает ukazatel.js (луч от героя к
     * цели, не под кнопками), здесь — только перевод точек мира в экран
     * через ту же матрицу, которой нарисован кадр. Цель в кадре — её
     * показывает кольцо и стрелка-конус в объёме (scene.js, hintLayer).
     */
    ctx.pointer = null;
    const hint = world.hint;
    /* За меню (заставка, kamera/zastavka.js) стрелки нет: игра ещё не начата. */
    if (hint && hint.target && world.state === 'play' && !world.zastavka) {
      const target = at(hint.target.x, hint.target.y, 0);
      const anchor = at(world.player.x, world.player.y, 0);
      /* Запас от кнопок — с половину стрелки: ukazatel.js сторожит остриё,
         а тело стрелки (±16 точек) на кадре 844×390 ложилось на кнопку
         ОГНЯ краем. */
      /* Стрелка с 03.10 (второй заход) крупнее — не меньше ACCENT.arrow
         точек и не меньше 0.55 клетки на экране (на компьютере клетка
         крупнее, и лампа рядом крупнее), — сплошная, светлее и со
         свечением: за кадром она и есть акцент кадра. Дышит размером и
         свечением, а не прозрачностью — прозрачная она темнела до 170 из
         255 и проигрывала белому огню ламп. Запас от кнопок — по её телу
         (±0.78 размера). */
      const big = ACCENT.on ? Math.max(ACCENT.arrow, 0.55 * (spec.pxPerUnit || 0)) : 13;
      ctx.pointer = hintPointer({ w: W, h: H }, target, { anchor, avoid: ctx.avoidRects, pad: Math.max(24, Math.round(big * 0.9 + 10)) });
      if (!ctx.pointer.onScreen && !probe.hide.has('hint')) {
        const breath = 0.5 + 0.5 * Math.sin(world.time * 4.2);
        const sizePx = ACCENT.on ? big * (0.92 + 0.16 * breath) : big + breath * 3;
        g.save();
        g.translate(ctx.pointer.x, ctx.pointer.y);
        g.rotate(ctx.pointer.angle);
        g.beginPath();
        g.moveTo(sizePx, 0);
        g.lineTo(-sizePx * 0.7, -sizePx * 0.78);
        g.lineTo(-sizePx * 0.3, 0);
        g.lineTo(-sizePx * 0.7, sizePx * 0.78);
        g.closePath();
        g.lineWidth = 3;
        g.strokeStyle = 'rgba(5,11,12,0.92)';
        g.stroke();
        if (ACCENT.on) {
          g.shadowColor = 'rgba(255,225,77,0.9)';
          g.shadowBlur = 10 + breath * 10;
          g.fillStyle = '#ffe96e';
        } else g.fillStyle = `rgba(255,225,77,${0.75 + 0.25 * breath})`;
        g.fill();
        g.restore();
      }
    }

    talkOverlay(world, g, at, label, W, H);
    /* Подписи ячеек «Лаборатории» (химия мира, 06.10). */
    labPodpisi(world, g, at);
    podpisiEtazha(world, g, at);
  }
  let cast = null;

  /* Подпись у героя («ГОВОРИТЬ (F) · ИМЯ»): под ногами, не за край экрана
     (телефон: «…НИКИТА · ШЕПТУН» уходила вправо, 27.10). В чужом теле
     (шептун) — под тем, кем ходят: кадр держит его. */
  function podpisRamka(world, g, at, W) {
    const p = world.player;
    const pod = world.zahvat && world.zahvat.sosud ? world.zahvat.sosud : p;
    const s = at(pod.x, pod.y, 0);
    g.font = '900 12px ui-monospace, Menlo, monospace';
    const tw = Math.min(W - 8, g.measureText(world.talkPrompt.text).width + 16);
    const x = Math.max(4, Math.min(W - 4 - tw, s.x - tw / 2));
    return { x, y: s.y + 20, w: tw, h: 20 };
  }

  /* Щиток защиты: тёмный щит с каймой цвета стихии и её знаком. */
  function resistBadge(g, cx, cy, w, h, element, flash) {
    g.save();
    g.beginPath();
    g.moveTo(cx - w / 2, cy - h / 2);
    g.lineTo(cx + w / 2, cy - h / 2);
    g.lineTo(cx + w / 2, cy + h * 0.08);
    g.quadraticCurveTo(cx + w / 2, cy + h * 0.36, cx, cy + h / 2);
    g.quadraticCurveTo(cx - w / 2, cy + h * 0.36, cx - w / 2, cy + h * 0.08);
    g.closePath();
    g.fillStyle = flash ? element.colour : 'rgba(6,10,12,.92)';
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = element.colour;
    g.stroke();
    g.fillStyle = flash ? '#050b0c' : element.colour;
    g.font = '900 10px ui-monospace, Menlo, monospace';
    g.fillText(element.short, cx, cy - 1);
    g.restore();
  }

  /*
   * ЖИТЕЛИ (слой «г») — как у плоского вида (render.js, drawTalkMarks):
   * «…» в облачке над головой у того, кто станет говорить; ярче — он в
   * дальности разговора; «»» — с ним разговор. Под героем — «ГОВОРИТЬ
   * (F) · КУЗНЕЦ». Цель ведомого задания (world.questPin) — бирюзовым
   * кольцом на полу в кадре или стрелкой у края, с подписью словом.
   */
  function talkOverlay(world, g, at, label, W, H) {
    if (!world.zhiteli) return;
    /* Облачко «…» не рисуется поверх реплики: говорящий уже говорит
       (27.10, телефон: облачко Фёдора закрывало середину его строки). */
    const repliki = (ctx.teksty || []).filter((t) => t.kanal === 'replika' || t.kanal === 'replika-geroya');
    for (const m of speechMarks(world, world.talkNear || null)) {
      /* С кем идёт разговор — видно по лестнице с хвостом к нему (DOM). */
      if (m.mode === 'talk') continue;
      const s = at(m.x, m.y, 2.2);
      const big = m.mode !== 'idle';
      const w = big ? 30 : 24, h = big ? 18 : 14;
      if (repliki.some((t) => s.x + w / 2 > t.x && s.x - w / 2 < t.x + t.w && s.y + h / 2 + 5 > t.y - 2 && s.y - h / 2 < t.y + t.h + 2)) continue;
      const y = s.y - (m.mode === 'near' ? 3 + Math.sin(world.time * 5) * 2 : 0);
      g.save();
      g.globalAlpha = big ? 1 : 0.85;
      g.fillStyle = m.mode === 'talk' ? '#ffe9a8' : '#f2e6c9';
      g.strokeStyle = 'rgba(6,8,14,.92)';
      g.lineWidth = 2;
      if (big) { g.shadowColor = '#f2e6c9'; g.shadowBlur = 12; }
      g.beginPath();
      g.roundRect(s.x - w / 2, y - h / 2, w, h, 5);
      g.moveTo(s.x - 4, y + h / 2);
      g.lineTo(s.x, y + h / 2 + 5);
      g.lineTo(s.x + 4, y + h / 2);
      g.fill();
      g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = '#16120c';
      g.font = `900 ${big ? 14 : 12}px ui-monospace, Menlo, monospace`;
      g.fillText(m.mode === 'talk' ? '»' : '…', s.x, y - (m.mode === 'talk' ? 0 : 2));
      g.restore();
    }

    const p = world.player;
    if (world.talkPrompt && p.alive) {
      const r = podpisRamka(world, g, at, W);
      g.save();
      g.font = '900 12px ui-monospace, Menlo, monospace';
      ctx.teksty.push({ kanal: 'podpis-deystviya', text: world.talkPrompt.text, ...r });
      g.fillStyle = 'rgba(7,11,13,.86)';
      g.fillRect(r.x, r.y, r.w, r.h);
      g.strokeStyle = '#f2e6c9';
      g.lineWidth = 1;
      g.strokeRect(r.x, r.y, r.w, r.h);
      g.fillStyle = '#f2e6c9';
      g.fillText(world.talkPrompt.text, r.x + r.w / 2, r.y + r.h / 2);
      g.restore();
    }

    ctx.questPin = null;
    const pin = world.questPin;
    if (!pin || world.state !== 'play') return;
    const target = at(pin.x, pin.y, 0);
    /* Стрелку подсказки ступени обходит, как кнопку: две в одном месте
       ложились одна на другую (кадр 03.10). */
    const avoid = ctx.pointer && !ctx.pointer.onScreen ? [...ctx.avoidRects, { x: ctx.pointer.x - 22, y: ctx.pointer.y - 22, w: 44, h: 44 }] : ctx.avoidRects;
    ctx.questPin = hintPointer({ w: W, h: H }, target, { anchor: at(p.x, p.y, 0), avoid, pad: 24 });
    const breath = 0.5 + 0.5 * Math.sin(world.time * 3.4);
    let lx = ctx.questPin.x, ly = ctx.questPin.y;
    g.save();
    if (ctx.questPin.onScreen) {
      g.lineWidth = 2.5;
      g.setLineDash([6, 5]);
      g.strokeStyle = `rgba(127,252,255,${0.55 + 0.35 * breath})`;
      g.beginPath();
      g.ellipse(ctx.questPin.x, ctx.questPin.y, 22 + breath * 3, 11 + breath * 1.5, 0, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      ly = ctx.questPin.y - 26;
    } else {
      const sizePx = 12 + breath * 3;
      g.save();
      g.translate(ctx.questPin.x, ctx.questPin.y);
      g.rotate(ctx.questPin.angle);
      g.beginPath();
      g.moveTo(sizePx, 0);
      g.lineTo(-sizePx * 0.7, -sizePx * 0.78);
      g.lineTo(-sizePx * 0.3, 0);
      g.lineTo(-sizePx * 0.7, sizePx * 0.78);
      g.closePath();
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(5,11,12,0.92)';
      g.stroke();
      g.fillStyle = `rgba(127,252,255,${0.75 + 0.25 * breath})`;
      g.fill();
      g.restore();
      lx = ctx.questPin.x - Math.cos(ctx.questPin.angle) * 30;
      ly = ctx.questPin.y - Math.sin(ctx.questPin.angle) * 22;
    }
    label(pin.label, { x: lx, y: ly }, '#7ffcff', 11, 'metka-zadaniya');
    g.restore();
  }
  Object.assign(ctx, { drawOverlay });
}
