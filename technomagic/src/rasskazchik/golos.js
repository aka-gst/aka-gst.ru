/*
 * РАССКАЗЧИК — точка для озвучки.
 *
 * Голоса пока нет. Для каждой строки есть имя файла
 * (`assets/golos/rasskazchik/<ключ>-<номер>.mp3`, см. шапку stroki.js);
 * играется только то, что вписано в GOLOS. Нет в списке — тишина, без
 * запроса к серверу и без ошибок: файл, которого нет, не должен ронять
 * кадр и не должен засорять консоль 404.
 *
 * Как подключить голос: положить файл по имени, вписать ключ в GOLOS
 * (stroki.js), и всё. Звук игры выключен — молчим и здесь.
 */

import { GOLOS, GOLOS_ADRES } from './stroki.js';
import { kanal, zvuchit, ostanovit } from '../golos/kanal.js';

export function adresGolosa(id) {
  return `${GOLOS_ADRES}${id}.mp3`;
}

/* Играет ли строка голосом: true — запущено, false — голоса нет или звук выключен. */
export function sygrat(id, { zvukVyklyuchen = () => false, sozdatAudio = (url) => new Audio(url), spisok = GOLOS } = {}) {
  if (!id || !spisok.has(id) || zvukVyklyuchen()) return false;
  /* Говорит житель — рассказчик молчит голосом, строка остаётся текстом. */
  if (zvuchit(kanal.zhitel)) return false;
  ostanovit('rasskazchik');
  try {
    const a = sozdatAudio(adresGolosa(id));
    a.volume = 0.9;
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
    kanal.rasskazchik = a;
    return true;
  } catch (error) {
    /* Файл не открылся — тишина: комментарий читается и без голоса. */
    return false;
  }
}
