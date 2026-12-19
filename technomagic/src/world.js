/*
 * ТЕХНОМАГИЯ — мир: тела, столкновения, оружие, смерть.
 *
 * Здесь нет ни отрисовки, ни ввода. Мир получает намерение игрока
 * (куда идти, куда смотреть, что нажал) и продвигает себя на dt.
 * Что рисовать — решает render.js, что делают враги — ai.js.
 *
 * Главное правило жанра: с одного удара умирают все, включая игрока.
 * Поэтому здоровья нет ни у кого, а есть только «жив» и «лежит».
 *
 * Оружия у игрока нет вовсе — только очередь демонов. Подобрать с пола
 * нечего, бросить нечего: всё, что он умеет, набирается стрелками. У
 * врагов оружие осталось: бита и пистолет — это их роль, а не инвентарь.
 */

/*
 * РАЗРЕЗАН НА ЧАСТИ (06.10, Сергей: «сделай маленькими файликами, чтобы
 * удобно править»). Сам код живёт в src/mir/ — по файлу на тему, в шапке
 * каждого сказано, что в нём. Этот файл — только фасад: его импортируют
 * десятки модулей и тестов, и все имена, что он отдавал, он отдаёт и
 * сейчас, теми же словами. Новое имя наружу — дописать сюда.
 *
 * Порядок важен: konstanty.js первым — он ни от кого не зависит.
 */

export { TILE_SIZE } from './level.js';
export { BODY, WEAPONS, clamp, lerp, angleDelta, turnToward } from './mir/konstanty.js';
export { tileAt, tileIndex } from './mir/setka.js';
export { setPower, setCircuit, noteAlarm } from './mir/pitanie.js';
export { resolveBodyImpact, hasSight, hasShot } from './mir/telo.js';
export { emitNoise } from './mir/zvuk-chasticy.js';
export { createWorld } from './mir/sozdanie.js';
export { resistList, resists, resisted, knockDown } from './mir/stoikost.js';
export { killEnemy, openExit, killPlayer } from './mir/smert.js';
export { splashWater } from './mir/sled.js';
export { discharge } from './mir/razryad.js';
export { update, grantElement, raiseStack, tryExit } from './mir/shag.js';
