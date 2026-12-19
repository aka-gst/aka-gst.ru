/*
 * ТОЛКИ (19.12, альфа: docs/ALFA-PLAN.md, Д5; ФИНИШ п.3 «жители замечают и
 * обсуждают»). До этого житель реагировал только на огонь НА ВИДУ
 * (src/zhiteli/reakcii-tablica.js): потух — и деревня будто не заметила.
 * Образец Thief/Dishonored — люди говорят о происшествиях после; UO — истории,
 * которые про тебя рассказывают другие. Устройство — как молва хаба
 * (src/hab/molva.js): память мира → житель рядом → одна реплика.
 *
 * Пепелище (world.pepel, src/mir/sledy-pozhara.js) остыло TOLKI.pauza с —
 * житель, прошедший ближе TOLKI.r клеток, говорит о нём; каждый — раз на
 * пепелище, на пепелище — не больше TOLKI.skolko. Пепелище — клетки золы,
 * собранные квадратом TOLKI.kvadrat клеток.
 *
 * СЛОВА ЖДУТ СЕРГЕЯ: в ~/.claude/mir-rasskazov.md ТехноМагии нет, реплики не
 * выдумываются. Пока строки нет — пузырь «…» (житель обернулся и замолчал).
 * TOLKI.on = false — как было (молчат). Проверка — tests/tolki.mjs.
 */
export const TOLKI = { on: true, r: 5, pauza: 20, skolko: 2, kvadrat: 8, shag: 0.5, mezhdu: 8 };
/* vid → строка жителя. null — ждёт Сергея (zhdyot-sergey.md, 19.12). */
export const STROKI_TOLKOV = { pepel: null };
export const MOLCHANIE = '…';
const T = 32;

function pepelishcha(world) {
  const { pepel, pepelT } = world;
  if (!pepel || !pepelT) return [];
  const W = world.w;
  const kv = new Map();
  for (let i = 0; i < pepel.length; i += 1) {
    if (pepel[i] < 1 || world.time - pepelT[i] < TOLKI.pauza) continue;
    const x = i % W, y = (i / W) | 0;
    const key = `${(x / TOLKI.kvadrat) | 0},${(y / TOLKI.kvadrat) | 0}`;
    const k = kv.get(key);
    if (k) { k.n += 1; k.sx += x; k.sy += y; } else kv.set(key, { key, n: 1, sx: x, sy: y });
  }
  return [...kv.values()].map((k) => ({ key: k.key, x: k.sx / k.n, y: k.sy / k.n }));
}

/* Шаг: зовёт src/mir/shag.js. */
export function tolkiShag(world) {
  if (!TOLKI.on || !world.civilians || !world.civilians.length) return;
  const t = world.time || 0;
  if (world.tolki && t - world.tolki.proverka < TOLKI.shag) return;
  if (!world.tolki) world.tolki = { proverka: t, skazano: {}, posledniy: -Infinity };
  /* Не хором: между толками по деревне — TOLKI.mezhdu с. */
  if (t - world.tolki.posledniy < TOLKI.mezhdu) return;
  world.tolki.proverka = t;
  for (const p of pepelishcha(world)) {
    const bylo = world.tolki.skazano[p.key] || (world.tolki.skazano[p.key] = []);
    if (bylo.length >= TOLKI.skolko) continue;
    const cx = (p.x + 0.5) * T, cy = (p.y + 0.5) * T;
    /* Помним номер жителя, не сам объект: мир ходит в снимок кольца. */
    const n = world.civilians.findIndex((c, i) => c.alive && !bylo.includes(i)
      && Math.hypot(c.x - cx, c.y - cy) < TOLKI.r * T);
    if (n < 0) continue;
    const civ = world.civilians[n];
    bylo.push(n);
    world.tolki.posledniy = t;
    const text = STROKI_TOLKOV.pepel || MOLCHANIE;
    /* Обернулся к пепелищу. */
    civ.angle = Math.atan2(cy - civ.y, cx - civ.x);
    if (world.marks) world.marks.push({ x: civ.x, y: civ.y - 22, text, big: false, life: 3.5, max: 3.5, speech: true, kto: civ });
    world.events.push({ type: 'speech', who: 'civil', text, x: civ.x, y: civ.y, tolki: 'pepel', gde: p.key });
    return;
  }
}
