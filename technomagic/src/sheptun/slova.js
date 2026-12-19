/*
 * ШЕПТУН — СЛОВА (этап 7, 27.10). Каждая строка — ключ с пометкой «черновик
 * сессии» ({ chernovik }): своё слово Сергей подставит строкой вместо
 * объекта. Список на озвучку — docs/OZVUCHIT-SHEPTUN.md (tests/sheptun-
 * zahvat.mjs сверяет: каждый ключ там есть, лишних нет).
 *
 *   rech.*    говорит житель, страж или захваченный — пузырём над головой
 *   ekran.*   строки экрана (нижняя строка, подпись под ногами, блок слева
 *             сверху) — не озвучиваются, но тоже черновик
 */

const ch = (chernovik) => ({ chernovik });

export const SLOVA_SHEPTUNA = {
  /* Захваченный говорит то, что ему велели (ПУСК рядом с человеком). */
  'rech.otvlech': ch('Там у моста шум. Глянь, я тут постою'),
  'rech.peredat': ch('Велено передать: всё по плану'),
  /* Отпущенный приходит в себя. */
  'rech.otpushchen.strazh': ch('Чего это я? Пост же. Пост!'),
  'rech.otpushchen.zhitel': ch('Ой. А куда я шёл-то?'),
  /* Свидетель — о деле захваченного. */
  'rech.vina.drugoy': ch('Видали? Сам, своими руками! Всем расскажу'),
  'rech.vina.geroy': ch('Это ты его повёл, я видел! Колдун'),
  /* Собака облаяла своего; страж — ей. */
  'rech.sobaka.strazh': ch('Полкан, ты чего? Свои же! Пусти штанину'),
  /* Наблюдатель поручения идёт смотреть. */
  'rech.nablyudatel': ch('Пойду к мосту. Хочу это видеть'),
  'ekran.pusk.zahvat': ch('ПУСК — ЗАХВАТИТЬ'),
  'ekran.pusk.kormit': ch('ПУСК — ПРИКОРМИТЬ СОБАКУ'),
  'ekran.vtele': ch('В ЧУЖОМ ТЕЛЕ'),
  'ekran.otpustit': ch('Q — ОТПУСТИТЬ'),
  'ekran.otpustit.palec': ch('СБРОС — ОТПУСТИТЬ'),
  'ekran.pusk.vorota': ch('ПУСК — ОТКРЫТЬ ВОРОТА'),
  'ekran.pusk.skazat': ch('ПУСК — СКАЗАТЬ'),
  'ekran.zahvatil': ch('ЗАХВАТИЛ'),
  'ekran.otpustil': ch('ОТПУСТИЛ'),
  'ekran.daleko': ch('ДАЛЕКО — НЕ ДОТЯНУТЬСЯ'),
  'ekran.silnee': ch('ВОЛЯ СИЛЬНЕЕ ТВОЕЙ'),
  'ekran.telo': ch('ТВОЁ ТЕЛО ТРОНУЛИ — СВЯЗЬ ПОРВАЛАСЬ'),
  'ekran.povodok': ch('СЛИШКОМ ДАЛЕКО ОТ СЕБЯ — СВЯЗЬ ПОРВАЛАСЬ'),
  'ekran.kormish': ch('КОРМИШЬ СОБАКУ'),
  'ekran.sobaka.tvoya': ch('СОБАКА ТЕПЕРЬ ТВОЯ'),
  'ekran.sobaka.ushla': ch('СОБАКА ВЕРНУЛАСЬ К ХОЗЯИНУ'),
  'ekran.pismo': ch('ПИСЬМО У ТЕБЯ'),
  'ekran.glagol.shepot': ch('ПУСК ПО ЧЕЛОВЕКУ ИЛИ КРЫСЕ — ЗАХВАТИТЬ, Q — ОТПУСТИТЬ'),
};

/* Текст ключа: принятая строка или черновик. Нет ключа — громко (свод 7р). */
export function slovoSh(klyuch) {
  const v = SLOVA_SHEPTUNA[klyuch];
  if (v === undefined) {
    console.warn(`шептун: строки «${klyuch}» нет в src/sheptun/slova.js`);
    return '';
  }
  return typeof v === 'string' ? v : v.chernovik;
}
