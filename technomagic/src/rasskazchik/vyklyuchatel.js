/*
 * РАССКАЗЧИК — выключатель «РАССКАЗЧИК: ВКЛ/ВЫКЛ».
 *
 * Хранится в localStorage этого браузера; хранилища может не быть (приватное
 * окно, запрет) — тогда читаем «включён» и не падаем.
 */

export const KLYUCH = 'technomagic.rasskazchik';

function defoltnoe() {
  try { return localStorage; } catch (error) { return null; }
}

export function chitat(hranilishche = defoltnoe()) {
  try {
    return !hranilishche || hranilishche.getItem(KLYUCH) !== '0';
  } catch (error) {
    return true;
  }
}

export function zapisat(on, hranilishche = defoltnoe()) {
  try {
    if (hranilishche) hranilishche.setItem(KLYUCH, on ? '1' : '0');
    return Boolean(hranilishche);
  } catch (error) {
    return false;
  }
}

export const podpis = (on) => `РАССКАЗЧИК: ${on ? 'ВКЛ' : 'ВЫКЛ'}`;

/*
 * Кнопка в шапке книги: того же класса, что ЗАКРЫТЬ и ЖУРНАЛ (один ряд —
 * один размер, свод п.13). Вставляется перед ЗАКРЫТЬ и спрятана, пока
 * рассказчика нет на этаже (он есть только в деревне) — показывает её
 * podklyuchenie.js.
 */
export function postavitKnopku(doc, zakryt, r, { vkl, pri = () => {} } = {}) {
  const b = doc.createElement('button');
  b.type = 'button';
  b.id = 'tomeRasskazchik';
  b.className = 'tome-close';
  b.hidden = true;
  b.textContent = podpis(r.vklyuchen);
  zakryt.before(b);
  b.addEventListener('click', () => {
    const on = !r.vklyuchen;
    vkl(r, on);
    zapisat(on);
    b.textContent = podpis(on);
    pri(on);
  });
  return b;
}
