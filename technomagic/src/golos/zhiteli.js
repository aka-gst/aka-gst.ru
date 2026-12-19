/*
 * ГОЛОС ЖИТЕЛЕЙ — реплика в разговоре играется записью, если она есть.
 *
 * Ключ реплики — `<житель латиницей>.<узел дерева>.<номер с 1>`
 * (nikita.privet.1): по имени, а не по клетке дома — карту двигают,
 * озвучка не слетает. Тот же ключ выдаёт tools/repliki-eksport.mjs —
 * список для записи (Рот, ElevenLabs, 13.10).
 *
 * Файл — assets/golos/zhiteli/<ключ>.mp3. Играется только то, что вписано
 * в ZHITELI_GOLOS (zhiteli-spisok.js): нет в списке — тишина, без запроса
 * к серверу и без 404. Звук игры выключен — молчим. Одновременно звучит
 * один житель: новая реплика обрывает прежнюю.
 */

import { ZHITELI_GOLOS } from './zhiteli-spisok.js';
import { kanal, ostanovit } from './kanal.js';

export const GOLOS_ZHITELEY_ADRES = 'assets/golos/zhiteli/';

const LAT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };

/* «Баба Нюра» → baba-nyura. */
export const slug = (s) => String(s).toLowerCase().split('').map((c) => LAT[c] ?? c).join('')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/*
 * Ключ реплики на экране: имя жителя (без гильдии), узел и какая по счёту
 * это строка узла. Строки нет среди строк узла — null (молчим).
 */
export function klyuchRepliki(imya, uzel, say, line) {
  const stroki = Array.isArray(say) ? say : [say];
  const i = stroki.indexOf(line);
  if (!imya || !uzel || i < 0) return null;
  return `${slug(String(imya).split(' · ')[0])}.${uzel}.${i + 1}`;
}

/* Сыграть реплику: true — запущено; false — записи нет или звук выключен. */
export function sygratZhitelya(klyuch, { zvukVyklyuchen = () => false, sozdatAudio = (url) => new Audio(url), spisok = ZHITELI_GOLOS } = {}) {
  ostanovit('zhitel');
  if (!klyuch || !spisok.has(klyuch) || zvukVyklyuchen()) return false;
  /* Житель важнее рассказчика (src/golos/kanal.js). */
  ostanovit('rasskazchik');
  try {
    const a = sozdatAudio(`${GOLOS_ZHITELEY_ADRES}${klyuch}.mp3`);
    a.volume = 0.9;
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
    kanal.zhitel = a;
    return true;
  } catch (error) {
    return false;
  }
}

/* Разговор закрыт — голос обрывается вместе с ним. */
export function zamolchat() {
  ostanovit('zhitel');
}
