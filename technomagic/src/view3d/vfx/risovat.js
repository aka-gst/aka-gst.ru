/*
 * Рисование эффектов-спрайтов (06.10): прямоугольник с кадром атласа,
 * повёрнутый к камере. Своя маленькая программа, рядом с искрами
 * (kadr.js, drawParticles): после прозрачного мира, до клубов и искр.
 *
 *   глубину проверяет, но не пишет — стена перед огнём его прячет, а
 *   огонь не прячет ни героя за собой, ни соседний язык;
 *   сложение (blend 'add') — для огня, вспышек, разряда: светится;
 *   обычное смешивание (blend 'alpha') — для пара: прячет, что за ним;
 *   такие рисуются последними, от дальних к ближним.
 *
 * Наклон (sprite.lean): 0 — стоит отвесно (ось вверх — ось мира: язык
 * огня не заваливается назад и не врезается в стену за клеткой), 1 —
 * смотрит прямо в камеру (кольцо вспышки). Вправо — всегда «вправо»
 * камеры: у взгляда сверху оно и так горизонтально.
 *
 * Туман тот же, что у мира (sheydery.js: smoothstep по расстоянию от
 * точки взгляда): дальний пожар тускнеет вместе с полом под ним.
 */

import { ATLASY, uvKadra, atlas } from './atlasy.js';

const VS = `attribute vec3 a_center;attribute vec2 a_corner;attribute vec2 a_size;attribute vec2 a_uv;attribute vec4 a_color;attribute float a_lean;
uniform mat4 u_viewProjection;uniform vec3 u_right;uniform vec3 u_up;uniform vec3 u_focus;uniform vec2 u_fogRange;
varying vec2 v_uv;varying vec4 v_color;
void main(){vec3 up=normalize(mix(vec3(0.,1.,0.),u_up,a_lean));vec3 p=a_center+u_right*a_corner.x*a_size.x+up*a_corner.y*a_size.y;
float fog=smoothstep(u_fogRange.x,u_fogRange.y,length(a_center.xz-u_focus.xz));
gl_Position=u_viewProjection*vec4(p,1.);v_uv=a_uv;v_color=vec4(a_color.rgb*(1.-fog*.75),a_color.a);}`;
const FS = `precision mediump float;uniform sampler2D u_map;varying vec2 v_uv;varying vec4 v_color;
void main(){vec4 t=texture2D(u_map,v_uv);float a=t.a*v_color.a;if(a<.004)discard;gl_FragColor=vec4(t.rgb*v_color.rgb,a);}`;

/* Шаг вершины: центр 3, угол 2, размер 2, uv 2, цвет 4, наклон 1. */
const STEP = 14;
const ATTRS = [['a_center', 3, 0], ['a_corner', 2, 3], ['a_size', 2, 5], ['a_uv', 2, 7], ['a_color', 4, 9], ['a_lean', 1, 13]];

const state = new WeakMap();
function stateOf(r) {
  let s = state.get(r);
  if (!s) {
    s = { program: null, error: null, buffer: null, textures: new Map(), data: new Float32Array(STEP * 6 * 64) };
    state.set(r, s);
  }
  return s;
}

/* Текстура атласа на этом холсте: один раз, когда картинка пришла. */
function textureOf(r, s, name) {
  let t = s.textures.get(name);
  if (t) return t;
  const image = atlas(name);
  if (!image) return null;
  t = r.createTexture(image);
  s.textures.set(name, t);
  return t;
}

/* Шесть вершин спрайта в data с позиции o; возвращает новую позицию. */
export function spraytVershiny(sp, data, o) {
  const a = ATLASY[sp.atlas];
  const [u0, v0, u1, v1] = uvKadra(a, sp.frame);
  const [px, py] = a.pivot;
  /* Угол: x от -px до 1-px, y от -(1-py) (низ) до py (верх). */
  const x0 = -px, x1 = 1 - px, yb = -(1 - py), yt = py;
  const c = sp.color || [1, 1, 1];
  const corners = [[x0, yb, u0, v1], [x1, yb, u1, v1], [x1, yt, u1, v0], [x0, yb, u0, v1], [x1, yt, u1, v0], [x0, yt, u0, v0]];
  for (const [cx, cy, u, v] of corners) {
    data[o] = sp.x; data[o + 1] = sp.y; data[o + 2] = sp.z;
    data[o + 3] = cx; data[o + 4] = cy; data[o + 5] = sp.w; data[o + 6] = sp.h;
    data[o + 7] = u; data[o + 8] = v;
    data[o + 9] = c[0]; data[o + 10] = c[1]; data[o + 11] = c[2]; data[o + 12] = sp.alpha ?? 1;
    data[o + 13] = sp.lean ?? 0;
    o += STEP;
  }
  return o;
}

/*
 * sprites — список из сцены (ogon.js, vspyshki.js). Программа — по
 * первому требованию и под try: не собралась — эффекты молча не рисуются
 * (а прежний вид живёт только до загрузки атласа, поэтому ошибка пишется
 * в консоль: молчать о своей поломке нельзя, свод п.7р).
 */
export function drawSprites(r, sprites, camera, params = {}) {
  if (!sprites || !sprites.length) return;
  const gl = r.gl, s = stateOf(r);
  if (s.error) return;
  if (!s.program) {
    try { s.program = r.makeProgram(VS, FS); s.buffer = gl.createBuffer(); } catch (error) {
      s.error = error.message;
      console.warn(`vfx: программа спрайтов не собралась — ${s.error}`);
      return;
    }
  }
  const p = s.program;
  const v = camera.view;
  const right = [v[0], v[4], v[8]], up = [v[1], v[5], v[9]];
  const eye = camera.eye || camera.focus;
  /* Сложение — в любом порядке; обычное — от дальних к ближним. */
  const add = sprites.filter((sp) => ATLASY[sp.atlas].blend !== 'alpha');
  const mix = sprites.filter((sp) => ATLASY[sp.atlas].blend === 'alpha');
  mix.sort((a, b) => Math.hypot(b.x - eye[0], b.y - eye[1], b.z - eye[2]) - Math.hypot(a.x - eye[0], a.y - eye[1], a.z - eye[2]));

  gl.useProgram(p.p);
  gl.uniformMatrix4fv(r.loc(p, 'u_viewProjection'), false, r.viewProjection);
  gl.uniform3fv(r.loc(p, 'u_right'), right);
  gl.uniform3fv(r.loc(p, 'u_up'), up);
  gl.uniform3fv(r.loc(p, 'u_focus'), camera.focus || [0, 0, 0]);
  gl.uniform2fv(r.loc(p, 'u_fogRange'), params.fogRange || [9, 20]);
  gl.uniform1i(r.loc(p, 'u_map'), 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindBuffer(gl.ARRAY_BUFFER, s.buffer);
  for (const [name, size, offset] of ATTRS) {
    const a = r.attr(p, name);
    if (a < 0) continue;
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, size, gl.FLOAT, false, STEP * 4, offset * 4);
  }
  gl.enable(gl.BLEND); gl.depthMask(false); gl.enable(gl.DEPTH_TEST);

  /* Подряд идущие спрайты одного атласа — одним вызовом. */
  const draw = (list, additive) => {
    gl.blendFunc(gl.SRC_ALPHA, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    let i = 0;
    while (i < list.length) {
      const name = list[i].atlas;
      let j = i;
      while (j < list.length && list[j].atlas === name) j += 1;
      const tex = textureOf(r, s, name);
      if (tex) {
        const need = (j - i) * 6 * STEP;
        if (s.data.length < need) s.data = new Float32Array(need * 2);
        let o = 0;
        for (let k = i; k < j; k += 1) o = spraytVershiny(list[k], s.data, o);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.bufferData(gl.ARRAY_BUFFER, s.data.subarray(0, o), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, o / STEP);
        r.stats.calls += 1; r.stats.triangles += (j - i) * 2;
      }
      i = j;
    }
  };
  add.sort((a, b) => (a.atlas < b.atlas ? -1 : a.atlas > b.atlas ? 1 : 0));
  draw(add, true);
  draw(mix, false);
  for (const [name] of ATTRS) { const a = r.attr(p, name); if (a >= 0) gl.disableVertexAttribArray(a); }
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
}
