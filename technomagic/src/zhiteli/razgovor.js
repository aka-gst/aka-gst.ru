/*
 * Жители: ход разговора — отказ, начало, реплика, закрытие.
 */

import { openTalk, stepTalk } from '../razgovory.js';
import { hasSight } from '../world.js';
import { knowsBlood } from '../karma.js';
import { REFUSALS } from './slova.js';
import { REFUSAL_TIME, CALL_COOLDOWN, TALK_REACH, REPUTATION } from './konstanty.js';
import { callGuard, nearestGuardTo, residentOf, dist, sawCrime, treeFor, ctxFor, applyEffects } from './mir.js';

function refuse(world, civ, why) {
  const zh = world.zhiteli;
  zh.refusal = { with: civ.resident.id, why, line: REFUSALS[why], until: world.time + REFUSAL_TIME };
  world.events.push({ type: 'talk-refused', id: civ.resident.id, why });
  if (why !== 'saw') return;
  /* Видевший зовёт ближайшего стража к себе — последствие видно в мире. */
  const last = zh.called[civ.resident.id] ?? -Infinity;
  if (world.time - last < CALL_COOLDOWN) return;
  zh.called[civ.resident.id] = world.time;
  callGuard(world, nearestGuardTo(world, civ), { x: civ.x, y: civ.y }, 'call');
}

export function closeTalk(world, why) {
  const zh = world.zhiteli;
  if (!zh.talk) return;
  const civ = residentOf(world, zh.talk.with);
  /* Свидетель, которого не уговорили, бежит дальше. */
  if (civ && civ.witness && civ.witness.state === 'talk') {
    civ.witness.state = civ.alive && !(civ.downed > 0) ? 'run' : 'stopped';
  }
  world.events.push({ type: 'talk-close', id: zh.talk.with, why });
  zh.talk = null;
}

export function startTalk(world, id) {
  const zh = world.zhiteli;
  const civ = residentOf(world, id);
  if (!civ || !civ.alive || civ.downed > 0) return;
  if (dist(civ, world.player) > TALK_REACH) return;
  if (!hasSight(world, world.player.x, world.player.y, civ.x, civ.y)) return;
  if (zh.talk) closeTalk(world, 'switch');

  const w = civ.witness;
  const running = w && w.state === 'run';
  if (!running) {
    if (sawCrime(civ)) return refuse(world, civ, 'saw');
    if (w && w.state === 'hushed') return refuse(world, civ, 'hushed');
    if (knowsBlood(world, civ)) return refuse(world, civ, 'karma');
    if (zh.wanted && REPUTATION.wanted) return refuse(world, civ, 'wanted');
    if (world.trevoga && world.trevoga.state === 'alert') return refuse(world, civ, 'alarm');
  }

  const tree = treeFor(civ);
  const memory = zh.memory[id] || {};
  const opened = openTalk(id, tree, ctxFor(world, civ), memory);
  if (!opened) return;
  zh.memory[id] = opened.memory;
  zh.talk = opened.state;
  zh.talkSince = world.time;
  zh.refusal = null;
  if (running) {
    /* Догнал бегущего — он встал и слушает. */
    w.state = 'talk';
    civ.vx = 0;
    civ.vy = 0;
  }
  world.events.push({ type: 'talk-open', id, node: zh.talk.node });
}

export function sayInTalk(world, choiceId) {
  const zh = world.zhiteli;
  if (!zh.talk) return;
  const civ = residentOf(world, zh.talk.with);
  if (!civ) { closeTalk(world, 'gone'); return; }
  const tree = treeFor(civ);
  const id = zh.talk.with;
  const out = stepTalk(zh.talk, { type: 'say', id: choiceId }, tree, ctxFor(world, civ), zh.memory[id] || {});
  if (out.rejected) {
    world.events.push({ type: 'talk-rejected', id, choice: choiceId });
    return;
  }
  zh.memory[id] = out.memory;
  applyEffects(world, civ, out.effects);
  world.events.push({ type: 'talk-say', id, choice: choiceId, node: out.state ? out.state.node : null });
  if (out.state) zh.talk = out.state;
  else closeTalk(world, 'done');
}
