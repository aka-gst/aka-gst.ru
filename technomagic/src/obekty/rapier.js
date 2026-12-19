/*
 * ОБЪЕКТЫ МИРА — загрузка Rapier (физика, решение владельца 06.10).
 *
 * Файл пакета весит 4.4 МБ (src/vendor/rapier3d-deterministic@0.21.0/,
 * ИСТОЧНИК.md), поэтому грузится только динамическим import() и только
 * там, где на этаже есть объекты; в предзагрузку всей игры он не входит
 * (tools/modulepreload.mjs динамический импорт не берёт).
 *
 * createWorld синхронный, а Rapier поднимается асинхронно (wasm). Порядок:
 * сперва `await zagruzitRapier()`, потом createWorld. Это делают вход
 * игры (src/main.js — до первого мира этажа с объектами) и тесты. Забыл —
 * createWorld падает с объяснением (src/obekty/fizika.js), а не строит
 * мир без физики молча (п.7р свода).
 */


let R = null;
let zhdu = null;

export function zagruzitRapier() {
  if (R) return Promise.resolve(R);
  if (!zhdu) {
    /* Путь — буквой, не переменной: сборка «Комнаты» (tools/sobrat.sh)
       так кладёт Rapier в свой файл, а не ищет его по пути от себя. */
    zhdu = import('../vendor/rapier3d-deterministic@0.21.0/rapier.mjs').then(async (m) => {
      await m.default.init();
      R = m.default;
      return R;
    });
  }
  return zhdu;
}

/* Rapier, если уже поднят, иначе null. */
export function rapierGotov() {
  return R;
}

/* Нужен ли этажу Rapier: есть ли у него объекты. */
export function nuzhenRapier(level) {
  return Boolean(level && Array.isArray(level.objects) && level.objects.length);
}
