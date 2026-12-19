/*
 * МОЛВА (11.12): деревня-хаб замечает, что ты сделал в месте, и КАК. До этого
 * вернулся из Сторожки — деревня молчит, будто ничего не было. Паспорт: «мир
 * замечает, что ты делаешь»; образец Ultima Online — истории, которые про
 * тебя рассказывают другие; Dishonored — город обсуждает твою миссию.
 *
 * Хранилище хаба помнит последнее место и способ (pr.molva, src/glavnoe/hab.js).
 * Вернулся в деревню — жители, мимо которых проходишь (ближе MOLVA.r клеток),
 * по одному пересказывают это своими словами; не больше MOLVA.skolko, не чаще
 * MOLVA.pauza секунд. Тексты — черновик сессии, не голос Сергея.
 * MOLVA.on = false — как было (молчат).
 */
export const MOLVA = { on: true, r: 4, skolko: 3, pauza: 6 };

/*
 * ЖАР (11.12): громкий способ в месте (пролом, пожар, ток, напролом) —
 * деревня встречает настороженной стражей (тревога «НАСТОРОЖЕ», stels-ii:
 * зрение ×1,15, шаг ×1,25) на ZHAR.sek; тихий (люк, пар) — спокойной.
 * Выбор способа стоит чего-то и за пределами места. Образец Hitman — шум
 * миссии поднимает охрану; молва говорит, почему стража на взводе.
 * ZHAR.on = false — как было.
 */
export const ZHAR = { on: true, sek: 90, gromkie: ['ogon', 'otvlech', 'prolom', 'tok', 'naprolom'] };
export function zharVDerevne(world, m) {
  /* Свеча — без стражи: «напролом» там не шум. */
  if (!ZHAR.on || !m || !world.trevoga || m.mesto === 'svecha' || !ZHAR.gromkie.includes(m.sposob)) return false;
  world.trevoga.state = 'caution';
  world.trevoga.t = ZHAR.sek;
  world.zhar = true;
  return true;
}

const T = 32;
export const SLUHI = {
  komnata: {
    ogon: 'Сторожка горела! Масло у задней стены, говорят, вспыхнуло.',
    otvlech: 'Копна у сторожки занялась — стражи с вёдрами бегали, а банку тем временем вынесли.',
    obryv: 'Слыхал? Стражника Облмагсбыта ветром в люк сдуло!',
    prolom: 'Сарай у сторожки проломили — щепки до колодца летели.',
    par: 'Над сторожкой туман стоял — стражи своих рук не видели.',
    tok: 'Стражей в луже током приложило. Сами виноваты — нечего в луже стоять.',
    naprolom: 'Банку начальника из сторожки вынесли. Средь бела дня!',
  },
  dvor: {
    ogon: 'У алхимика двор горел — масло вспыхнуло.',
    otvlech: 'У алхимика копна полыхала, стража бегала, а кристалл-то и увели.',
    obryv: 'У алхимика стражник со скалы сорвался. Ветром, говорят.',
    prolom: 'Алхимику сарай проломили, как орех.',
    par: 'У алхимика пар стоял столбом — ничего не видно было.',
    tok: 'У алхимика стражу током побило. В луже стояли.',
    naprolom: 'Кристалл у алхимика увели. Кто — не видели.',
  },
  svecha: {
    veter: 'В Свече сено полыхнуло — свеча с бочки упала. Сама, что ли?',
    ogon: 'В Свече бочка сгорела, а свеча — целёхонька. Чудеса.',
    kamen: 'В Свече бочку в щепки разнесли. Камнем, говорят.',
    tok: 'В Свече бочку молнией разорвало. В ясный день!',
    bochka: 'В Свече бочки сами катаются. Одна другую с ног сбила.',
    naprolom: 'В Свече сено полыхнуло — свеча с бочки упала. Сама, что ли?',
  },
};

export function tekstMolvy(m) {
  const pro = m && SLUHI[m.mesto];
  if (!pro) return null;
  return pro[m.sposob] || pro.naprolom || null;
}

/* Поставить молву в мир деревни (primenit хаба, вернулся из места). */
export function nachatMolvu(world, m) {
  const text = tekstMolvy(m);
  if (!MOLVA.on || !text) return false;
  world.molva = { text, skazali: new Set(), posledniy: -Infinity };
  return true;
}

/* Шаг: житель рядом с героем пересказывает. Зовёт src/mir/shag.js. */
export function molvaShag(world) {
  const m = world.molva;
  if (!m || m.skazali.size >= MOLVA.skolko || !world.player || !world.civilians) return;
  const t = world.time || 0;
  if (t - m.posledniy < MOLVA.pauza) return;
  const p = world.player;
  const civ = world.civilians.find((c) => c.alive && !m.skazali.has(c) && Math.hypot(c.x - p.x, c.y - p.y) < MOLVA.r * T);
  if (!civ) return;
  m.skazali.add(civ);
  m.posledniy = t;
  if (world.marks) world.marks.push({ x: civ.x, y: civ.y - 22, text: m.text, big: false, life: 4.5, max: 4.5, speech: true, kto: civ });
  world.events.push({ type: 'speech', who: 'civil', text: m.text, x: civ.x, y: civ.y, molva: true });
}
