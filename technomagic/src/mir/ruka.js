/*
 * ТЕХНОМАГИЯ — мир, часть: стихия в руке (06.10).
 *
 * Слова Сергея (docs/ОТЗЫВ-СЕРГЕЯ-2026-10-04.md, часть 5, последний
 * абзац): когда мутишь заклинание — чтобы его было видно сразу в мире:
 * огненный шар горит, лёд — лёд, «и окружающие могли это иногда
 * замечать». Картинка — src/view3d/vfx/ruka.js; здесь — последствия:
 *
 *   ОГОНЬ    в руке СВЕТИТ: источник света радиуса RUKA.ogonR у героя
 *            (src/vospriyatie/svet.js, updateLighting). Во тьме «Башни»
 *            героя видно дальше (vision.js МГС считает дальность по
 *            освещённости), зато пятно света вокруг видно и ему самому.
 *            Только на этажах со светом: где света нет, все и так видны.
 *   МОЛНИЯ   в руке ТРЕЩИТ: шум RUKA.treskR каждые RUKA.treskShag с
 *            (emitNoise, источник 'tresk') — ближний страж идёт глянуть.
 *   ОСТАЛЬНОЕ — тихо.
 *   СТРАЖ, увидевший стихию в руке, — «Опусти посох!» (лестница
 *            реакции, src/vospriyatie/tolchok.js, ступень 1), не тревога.
 *
 * «В руке» — набранная очередь и стихия, которая набирается.
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (tests/ruka.mjs обязан покраснеть от каждой):
 *   RUKA.svet = false            — огонь в руке не светит;
 *   RUKA.tresk = false           — молния не трещит;
 *   RUKA.preduprezhdenie = false — страж говорит «проходи», как без стихии.
 */

import { TILE_SIZE } from '../level.js';
import { emitNoise } from './zvuk-chasticy.js';

export const RUKA = {
  svet: true,
  tresk: true,
  preduprezhdenie: true,
  ogonR: 2.5 * TILE_SIZE,   /* радиус света огня в руке, px */
  treskShag: 0.5,           /* с между двумя тресками */
  treskR: 3 * TILE_SIZE,    /* слышно на столько, px */
};

/* Стихии в руке героя: очередь и набираемая. Пустое множество — пусто. */
export function vRuke(player) {
  const out = new Set(player && player.alive ? player.stack : []);
  if (player && player.alive && player.chargeLeft > 0 && player.charging) out.add(player.charging);
  /* Украденное вором (src/vor/karman.js) — тоже в руке: огонь светит, ток трещит. */
  const k = player && player.alive && player.vorKarman;
  if (k && k.st === 'ogon') out.add('fire');
  if (k && k.st === 'tok') out.add('bolt');
  return out;
}

export const ogonVRuke = (player) => vRuke(player).has('fire');

/* Шаг героя (igrok.js): молния в руке трещит. */
export function rukaShag(world, dt) {
  const p = world.player;
  if (!RUKA.tresk || !p.alive || !vRuke(p).has('bolt')) {
    p.treskT = 0;
    return;
  }
  p.treskT = (p.treskT || 0) - dt;
  if (p.treskT > 0) return;
  p.treskT = RUKA.treskShag;
  emitNoise(world, p.x, p.y, RUKA.treskR, 'tresk');
  world.events.push({ type: 'tresk', x: p.x, y: p.y });
}
