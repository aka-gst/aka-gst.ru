/*
 * Движок: методы кадра Renderer — render (проходы мира, теней,
 * прозрачного, частиц, призраков стен, свечения и сведения), униформы
 * кадра, рисование буфера, персонажей с костями и искр. Класс KadrMethods
 * нужен только как носитель методов: renderer.js переносит их в прототип
 * Renderer как есть.
 * Часть src/view3d/engine.js (разрезан 06.10); снаружи — через engine.js.
 */

import * as M from '../math.js';
import { OBYCHNYY } from '../oblik-vida.js';
import { STRIDE } from './osnova.js';
import { GHOST, SKIN_STRIDE } from './sheydery.js';
/* Эффекты атласами (огонь, пар, вспышки) — сцена кладёт их в this.sprites. */
import { drawSprites } from '../vfx/risovat.js';

/*
 * Видна ли рамка [x0, y0, z0, x1, y1, z1] в кадре: все восемь углов за
 * одной и той же гранью пирамиды взгляда — не видна. Без рамки — видна.
 * Ошибка в сторону «видна» безвредна (лишний вызов), в сторону «не видна» —
 * дыра в мире; поэтому только полное отсечение по одной грани.
 */
export function vidnaRamka(vp, b) {
  if (!b) return true;
  let left = 0, right = 0, down = 0, up = 0, near = 0, far = 0;
  for (let i = 0; i < 8; i += 1) {
    const x = i & 1 ? b[3] : b[0], y = i & 2 ? b[4] : b[1], z = i & 4 ? b[5] : b[2];
    const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    const cz = vp[2] * x + vp[6] * y + vp[10] * z + vp[14];
    const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (cx < -cw) left += 1; if (cx > cw) right += 1;
    if (cy < -cw) down += 1; if (cy > cw) up += 1;
    if (cz < -cw) near += 1; if (cz > cw) far += 1;
  }
  return !(left === 8 || right === 8 || down === 8 || up === 8 || near === 8 || far === 8);
}

export class KadrMethods {
  /*
   * camera: { view, proj, eye, focus, ortho, viewDir }
   * params: { time, lights, fogRange }
   */
  render(camera, params, particles, soft = null) {
    const gl = this.gl;
    this.eye = camera.eye;
    this.viewProjection = M.multiply(camera.proj, camera.view);
    /* Куски карты за экраном не рисуются (igra/kuski.js) — раз на кадр. */
    for (const s of this.statics) s.vis = vidnaRamka(this.viewProjection, s.bounds);
    this.stats.kuskovVidno = this.statics.filter((s) => s.bounds && s.vis).length;
    this.stats.kuskovVsego = this.statics.filter((s) => s.bounds).length;
    const opaque = [], transparent = [], skinned = [];
    const walk = (node, parent) => {
      if (!node.visible) return;
      node.world = M.multiply(parent, node.localMatrix || M.compose(node.position, node.rotation, node.scale));
      if (node.skin) skinned.push(node);
      else if (node.geometry) {
        if (node.material.alpha < 0.999 || node.material.additive || node.material.shadow) transparent.push(node);
        else opaque.push(node);
      }
      for (const c of node.children) walk(c, node.world);
    };
    walk(this.scene, M.identity());
    this.stats.calls = 0; this.stats.triangles = 0;
    this.stats.lights = this.pickLights(params.lights || [], camera.focus);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets[0].fbo);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(...this.fog, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true);

    const p = this.program;
    gl.useProgram(p.p);
    this.sceneUniforms(p, camera, params);

    const identity = M.identity();
    /* s.alpha < 1 — гаснущий буфер (крыша дома, igra/kryshi.js): не здесь,
       а после прозрачного; 0 — не рисуется вовсе. */
    for (const s of this.statics) if (!s.transparent && s.vis !== false && !(s.alpha < 0.999)) this.drawBuffer(s.key, identity, NEUTRAL);
    for (const n of opaque) this.drawNode(n);
    /* Кожа с alpha < 1 (призрак героя, src/view3d/scena/prizrak.js) — не
       здесь, а после прозрачного, со смешиванием. */
    const skinGhost = skinned.filter((n) => n.material.alpha < 0.999);
    const skinSolid = skinGhost.length ? skinned.filter((n) => !(n.material.alpha < 0.999)) : skinned;
    this.stats.prizrakov = skinGhost.length;
    if (skinSolid.length) this.drawSkinned(skinSolid, camera, params);


    /* Тени — до прозрачного, с отступом по глубине: иначе пятно мерцает
       на полу (та самая z-борьба). */
    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    for (const s of this.statics) if (s.shadow && s.vis !== false) this.drawBuffer(s.key, identity, NEUTRAL);
    for (const n of transparent) if (n.material.shadow) this.drawNode(n);
    for (const s of this.statics) {
      if (!s.transparent || s.shadow || s.vis === false) continue;
      gl.blendFunc(gl.SRC_ALPHA, s.additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      this.drawBuffer(s.key, identity, NEUTRAL);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    this.drawFading(identity);
    const eye = camera.ortho ? camera.focus.map((v, i) => v + camera.viewDir[i] * 60) : camera.eye;
    const rest = transparent.filter((n) => !n.material.shadow);
    rest.sort((a, b) => Math.hypot(b.world[12] - eye[0], b.world[13] - eye[1], b.world[14] - eye[2])
      - Math.hypot(a.world[12] - eye[0], a.world[13] - eye[1], a.world[14] - eye[2]));
    for (const n of rest) {
      gl.blendFunc(gl.SRC_ALPHA, n.material.additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      this.drawNode(n);
    }
    if (skinGhost.length) {
      /* Сложением: сквозь призрака видно то, что за ним, — он светится, а не заслоняет. */
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      this.drawSkinned(skinGhost, camera, params);
    }
    for (const a of ['a_position', 'a_normal', 'a_color', 'a_extra', 'a_anchor', 'a_uv']) { const l = this.attr(p, a); if (l >= 0) gl.disableVertexAttribArray(l); }
    /* Эффекты атласами (src/view3d/vfx/risovat.js): глубину не пишут. */
    if (this.sprites && this.sprites.length) drawSprites(this, this.sprites, camera, params);
    /* Мягкие клубы (пар, пыль) — обычным смешиванием: облако прячет то,
       что за ним. Искры — сложением поверх: они светятся. */
    if (soft && soft.length) this.drawParticles(soft, camera, false);
    if (particles && particles.length) this.drawParticles(particles, camera);
    if (this.cut.on && GHOST.on) this.drawGhosts(camera, params);

    gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const bp = this.blurProgram;
    gl.useProgram(bp.p); this.bindQuad(bp);
    for (let pass = 0; pass < 2; pass += 1) {
      const t = this.targets[pass + 1], source = this.targets[pass];
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.viewport(0, 0, t.w, t.h);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, source.texture);
      gl.uniform1i(this.loc(bp, 'u_texture'), 0);
      gl.uniform2f(this.loc(bp, 'u_step'), pass === 0 ? 2.4 / t.w : 0, pass === 1 ? 2.4 / t.h : 0);
      gl.uniform1f(this.loc(bp, 'u_extract'), pass === 0 ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disableVertexAttribArray(this.attr(bp, 'a_position'));
    const pp = this.postProgram;
    gl.useProgram(pp.p); this.bindQuad(pp);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.targets[0].texture);
    gl.uniform1i(this.loc(pp, 'u_texture'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.targets[2].texture);
    gl.uniform1i(this.loc(pp, 'u_bloom'), 1);
    gl.uniform1f(this.loc(pp, 'u_time'), params.time || 0);
    gl.uniform1f(this.loc(pp, 'u_bloomPower'), params.bloom ?? 0.8);
    /* Виньетка — доля затемнения края (у пилота 0.2, как было). */
    gl.uniform1f(this.loc(pp, 'u_vignette'), params.vignette ?? 0.2);
    /* Тон сведения (16.12, пилот облика src/view3d/oblik-vida.js): по
       умолчанию — прежние числа, зашитые в шейдер до пилота. */
    const g = params.grade || OBYCHNYY.grade;
    gl.uniform3fv(this.loc(pp, 'u_shadowTint'), g.shadow);
    gl.uniform3fv(this.loc(pp, 'u_lightTint'), g.light);
    gl.uniform1f(this.loc(pp, 'u_curve'), g.curve);
    gl.uniform1f(this.loc(pp, 'u_sat'), g.sat);
    gl.uniform2f(this.loc(pp, 'u_pixel'), 1 / this.width, 1 / this.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(this.attr(pp, 'a_position'));
  }

  /*
   * Призраки стен (GHOST) — последними, поверх всего мира, героя, колец и
   * частиц. Один слой: сначала глубина ближайшей призрачной грани (цвет не
   * пишется), потом цвет только там, где глубина совпала, — иначе стена,
   * видимая сквозь лицо, крышку и заднюю грань, гасила бы героя втрое.
   * Непрозрачность — от 1 к GHOST.alpha вместе с долей среза: ступеньки
   * на краю нет и решётки тоже.
   */
  drawGhosts(camera, params) {
    const gl = this.gl, p = this.program, identity = M.identity();
    gl.useProgram(p.p);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.uniform1f(this.loc(p, 'u_ghost'), 1);
    gl.uniform1f(this.loc(p, 'u_ghostAlpha'), GHOST.alpha);
    gl.disable(gl.BLEND); gl.colorMask(false, false, false, false); gl.depthMask(true);
    const glukhie = this.statics.filter((s) => !s.transparent && s.vis !== false && !(s.alpha < 0.999));
    for (const s of glukhie) this.drawBuffer(s.key, identity, NEUTRAL);
    gl.colorMask(true, true, true, true); gl.depthMask(false); gl.depthFunc(gl.EQUAL);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    for (const s of glukhie) this.drawBuffer(s.key, identity, NEUTRAL);
    gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.uniform1f(this.loc(p, 'u_ghost'), 0);
    for (const a of ['a_position', 'a_normal', 'a_color', 'a_extra', 'a_anchor', 'a_uv']) { const l = this.attr(p, a); if (l >= 0) gl.disableVertexAttribArray(l); }
  }

  /*
   * Гаснущие буферы (s.alpha между 0 и 1: крыша дома, когда герой вошёл
   * или дом закрыл его от камеры). Как призраки стен — сначала глубина
   * ближней грани без цвета, потом цвет только там, где глубина совпала:
   * иначе скат, фронтон и конёк, видимые друг сквозь друга, темнели бы
   * пятнами. Глубина остаётся — под крышей поверх неё не рисуется
   * прозрачное (пар, искры в доме), пока она не погасла.
   */
  drawFading(identity) {
    const gl = this.gl;
    const list = this.statics.filter((s) => !s.transparent && s.vis !== false && s.alpha < 0.999 && s.alpha > 0.004);
    this.stats.gasnushchih = list.length;
    if (!list.length) return;
    for (const s of list) {
      gl.disable(gl.BLEND); gl.colorMask(false, false, false, false); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
      this.drawBuffer(s.key, identity, NEUTRAL);
      gl.colorMask(true, true, true, true); gl.depthMask(false); gl.depthFunc(gl.EQUAL);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.drawBuffer(s.key, identity, { ...NEUTRAL, alpha: s.alpha });
    }
    gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.enable(gl.BLEND);
  }

  /* Общие униформы кадра — и для мира, и для персонажей (одна FS). */
  sceneUniforms(p, camera, params) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.loc(p, 'u_viewProjection'), false, this.viewProjection);
    gl.uniform3fv(this.loc(p, 'u_eye'), camera.eye);
    gl.uniform3fv(this.loc(p, 'u_viewDir'), camera.viewDir);
    gl.uniform1f(this.loc(p, 'u_ortho'), camera.ortho ? 1 : 0);
    gl.uniform3fv(this.loc(p, 'u_focus'), camera.focus);
    gl.uniform3fv(this.loc(p, 'u_fog'), this.fog);
    gl.uniform2fv(this.loc(p, 'u_fogRange'), params.fogRange || [9, 20]);
    gl.uniform3fv(this.loc(p, 'u_sky'), this.sky);
    gl.uniform3fv(this.loc(p, 'u_ground'), this.ground);
    gl.uniform3fv(this.loc(p, 'u_moonDir'), this.moonDir);
    gl.uniform3fv(this.loc(p, 'u_moonColor'), this.moonColor);
    gl.uniform4fv(this.loc(p, 'u_lightPos[0]'), this.lightPos);
    gl.uniform4fv(this.loc(p, 'u_lightCol[0]'), this.lightCol);
    gl.uniform1f(this.loc(p, 'u_time'), params.time || 0);
    gl.uniform1f(this.loc(p, 'u_grass'), this.grass);
    const c = this.cut;
    gl.uniform3fv(this.loc(p, 'u_cutCenter'), c.center);
    gl.uniform2fv(this.loc(p, 'u_cutDir'), c.dir);
    gl.uniform4f(this.loc(p, 'u_cut'), c.depth, c.radius, c.low, c.on ? 1 : 0);
    gl.uniform2f(this.loc(p, 'u_cut2'), c.soft ?? 0.75, c.extent ?? 0.5);
    /* Точки, вокруг которых стены тоже призрачны (предметы у героя). */
    const rv = new Float32Array(GHOST.reveal * 3);
    (c.reveal || []).slice(0, GHOST.reveal).forEach((r, i) => rv.set([r[0], r[1], r[2]], i * 3));
    gl.uniform3fv(this.loc(p, 'u_reveal[0]'), rv);
    gl.uniform1f(this.loc(p, 'u_ghost'), 0);
  }

  bindQuad(p) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = this.attr(p, 'a_position');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  }

  drawNode(n) { this.drawBuffer(n.geometry, n.world, n.material); }

  drawBuffer(key, model, material) {
    const gl = this.gl, p = this.program, g = this.geometries.get(key);
    if (!g || !g.count) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, g.buffer);
    const bytes = g.stride * 4;
    const attribute = (name, size, offset) => {
      const a = this.attr(p, name);
      if (a < 0) return;
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, size, gl.FLOAT, false, bytes, offset * 4);
    };
    attribute('a_position', 3, 0); attribute('a_normal', 3, 3); attribute('a_color', 3, 6);
    attribute('a_extra', 4, 9); attribute('a_anchor', 2, 13);
    /* Картинка — только у буферов модели (шаг 17): у обычного буфера
       включённый a_uv читал бы за его концом, и WebGL отказал бы в вызове. */
    const uv = this.attr(p, 'a_uv');
    const map = g.texture || material.map || null;
    if (uv >= 0) {
      if (g.stride > STRIDE) { gl.enableVertexAttribArray(uv); gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, bytes, STRIDE * 4); }
      else gl.disableVertexAttribArray(uv);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, map && g.stride > STRIDE ? map : this.white);
    gl.uniform1i(this.loc(p, 'u_map'), 0);
    gl.uniform1f(this.loc(p, 'u_useMap'), map && g.stride > STRIDE ? 1 : 0);
    gl.uniformMatrix4fv(this.loc(p, 'u_model'), false, model);
    gl.uniform3fv(this.loc(p, 'u_tint'), material.color);
    gl.uniform1f(this.loc(p, 'u_emissive'), material.emissive || 0);
    gl.uniform1f(this.loc(p, 'u_alpha'), material.alpha ?? 1);
    gl.uniform1f(this.loc(p, 'u_unlit'), material.unlit || 0);
    /* Номер поверхности у узла — из материала, у печи — из вершины. */
    gl.uniform1f(this.loc(p, 'u_surf'), material.surf ?? -1);
    gl.drawArrays(gl.TRIANGLES, 0, g.count);
    this.stats.calls += 1; this.stats.triangles += g.count / 3;
  }

  /*
   * Персонажи: своя программа, общие униформы кадра; у узла node.skin —
   * Float32Array матриц костей (gltf.js finishPose), node.geometry — имя
   * из registerSkinned. После — атрибуты выключаются, мир рисуется дальше
   * своей программой (униформы у программы свои и не теряются).
   */
  drawSkinned(nodes, camera, params) {
    const gl = this.gl, main = this.program;
    for (const a of ['a_position', 'a_normal', 'a_color', 'a_extra', 'a_anchor', 'a_uv']) { const l = this.attr(main, a); if (l >= 0) gl.disableVertexAttribArray(l); }
    const p = this.skinProgram;
    gl.useProgram(p.p);
    this.sceneUniforms(p, camera, params);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.white);
    gl.uniform1i(this.loc(p, 'u_map'), 0);
    gl.uniform1f(this.loc(p, 'u_useMap'), 0);
    const attrs = [['a_position', 3, 0], ['a_normal', 3, 3], ['a_color', 3, 6], ['a_joints', 4, 9], ['a_weights', 4, 13], ['a_glow', 1, 17]];
    for (const n of nodes) {
      const g = this.skinGeometries.get(n.geometry);
      if (!g) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, g.vbuf);
      for (const [name, size, offset] of attrs) {
        const a = this.attr(p, name);
        if (a < 0) continue;
        gl.enableVertexAttribArray(a);
        gl.vertexAttribPointer(a, size, gl.FLOAT, false, SKIN_STRIDE * 4, offset * 4);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ibuf);
      gl.uniformMatrix4fv(this.loc(p, 'u_model'), false, n.world);
      gl.uniformMatrix4fv(this.loc(p, 'u_bones[0]'), false, n.skin);
      const m = n.material;
      gl.uniform3fv(this.loc(p, 'u_tint'), m.color);
      gl.uniform1f(this.loc(p, 'u_emissive'), m.emissive || 0);
      gl.uniform1f(this.loc(p, 'u_alpha'), m.alpha ?? 1);
      gl.uniform1f(this.loc(p, 'u_unlit'), m.unlit || 0);
      gl.uniform1f(this.loc(p, 'u_surf'), m.surf ?? -1);
      gl.drawElements(gl.TRIANGLES, g.count, g.type, 0);
      this.stats.calls += 1; this.stats.triangles += g.count / 3;
    }
    for (const [name] of attrs) { const a = this.attr(p, name); if (a >= 0) gl.disableVertexAttribArray(a); }
    gl.useProgram(main.p);
  }

  drawParticles(data, camera, additive = true) {
    const gl = this.gl, p = this.pointProgram;
    gl.useProgram(p.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    const attrs = [['a_position', 3, 0], ['a_color', 4, 12], ['a_size', 1, 28]];
    for (const [name, size, offset] of attrs) {
      const a = this.attr(p, name);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, size, gl.FLOAT, false, 32, offset);
    }
    gl.uniformMatrix4fv(this.loc(p, 'u_viewProjection'), false, this.viewProjection);
    /* Размер точки в пикселях: у перспективы делится на глубину, у
       ортографии — на масштаб кадра (camera.pointScale). */
    /* proj[5] — масштаб по вертикали у обеих проекций: у ортографии это
       1/halfH, у перспективы 1/tan(fov/2). Одна формула для обеих, и
       точка не меняет размер, когда крупный план уходит в перспективу. */
    gl.uniform1f(this.loc(p, 'u_scale'), camera.proj[5] * this.height / 2);
    gl.uniform1f(this.loc(p, 'u_ortho'), camera.ortho ? 1 : 0);
    gl.blendFunc(gl.SRC_ALPHA, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.POINTS, 0, data.length / 8);
    for (const [name] of attrs) gl.disableVertexAttribArray(this.attr(p, name));
  }
}

const NEUTRAL = { color: [1, 1, 1], emissive: 0, alpha: 1, unlit: 0 };
