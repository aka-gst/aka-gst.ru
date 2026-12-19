/*
 * Движок: шейдеры — мир с поверхностями и прозрачными стенами (VS, FS,
 * GHOST), персонажи с костями (SKINVS, SKIN_BONES, SKIN_STRIDE), размытие
 * свечения и сведение кадра (QUADVS, BLURFS, POSTFS), искры (POINTVS, POINTFS).
 * Часть src/view3d/engine.js (разрезан 06.10); снаружи — через engine.js.
 */

import { WALL_H } from '../camera.js';
/* Высота кроны дерева для среза 4 (единицы WALL_H): кроны деревни 5–9 м. */
const CROWN_H = 7.0;
import { MAX_LIGHTS } from './osnova.js';

/* ---------------------------------------------------------
   ШЕЙДЕРЫ
   --------------------------------------------------------- */

/*
 * ПРОЗРАЧНЫЕ СТЕНЫ (отзыв Сергея 06.10, п.3.4: «как в Ultima —
 * прозрачно», вместо опускания до пенька). Где стена закрывает героя или
 * предмет рядом с ним, она не опускается, а становится призраком: в
 * первом проходе такие точки выбрасываются, во втором (u_ghost = 1,
 * drawGhosts) рисуются поверх уже нарисованного мира одним слоем,
 * полупрозрачными: непрозрачность от 1 к GHOST.alpha вместе с долей среза,
 * ступеньки нет. Стена остаётся на месте и в полный рост: фонарь
 * на ней не висит в воздухе, а предмет за ней виден сквозь неё.
 */
export const GHOST = { on: true, alpha: 0.17, reveal: 6 };

export const VS = `
attribute vec3 a_position; attribute vec3 a_normal; attribute vec3 a_color; attribute vec4 a_extra; attribute vec2 a_anchor; attribute vec2 a_uv;
uniform mat4 u_model; uniform mat4 u_viewProjection;
uniform vec3 u_cutCenter; uniform vec2 u_cutDir; uniform vec4 u_cut; uniform vec2 u_cut2;
uniform vec3 u_reveal[${GHOST.reveal}];
varying vec3 v_world; varying vec3 v_normal; varying vec3 v_color; varying vec4 v_extra; varying float v_cut; varying float v_fade; varying vec2 v_uv;
/*
 * Срез — та же формула, что cutOne в camera.js (там же разбор); менять
 * обе разом, test-kamera.mjs сверяет их на сетке точек.
 *   lateral — клетка в полосе ±radius по ширине экрана вокруг точки;
 *   front   — впереди точки вдоль взгляда или её собственная клетка;
 *   need    — луч от ступней к камере над ней не проходит.
 */
float cutAtH(vec2 rel, float radius, float h){
  float along = dot(rel, u_cutDir);
  float side = abs(rel.x * u_cutDir.y - rel.y * u_cutDir.x);
  float dist = length(rel);
  float lateral = 1. - smoothstep(radius, radius + u_cut2.x, side);
  float front = max(smoothstep(-.15, .3, along), 1. - smoothstep(.6, .9, dist));
  float allowed = (along - u_cut2.y) * u_cut.x + .12;
  float need = 1. - smoothstep(h - .25, h + .35, allowed);
  float amount = lateral * front * need;
  return amount;
}
float cutAt(vec2 rel, float radius){ return cutAtH(rel, radius, ${WALL_H.toFixed(2)}); }
void main(){
  vec4 w = u_model * vec4(a_position, 1.);
  float k = 0., fade = 0.;
  if (a_extra.z > .5 && u_cut.w > .5) {
    vec2 rel = a_anchor - u_cutCenter.xz;
    /* Срез 4 — крона дерева (04.12, приёмка: кроны 5–9 м закрывали героя у
       засады): как 3, но высота — кроны (CROWN_H), полоса шире. */
    float amount = a_extra.z > 3.5 ? cutAtH(rel, u_cut.y, ${CROWN_H.toFixed(2)}) : cutAt(rel, u_cut.y);
    if (a_extra.z > 2.5) {
      /* Срез 3 — высокий предмет (кристалл, щиток, стог): редеет решёткой
         точек — сквозь него видно героя, а сам он остаётся узнаваемым.
         Только если стоит прямо перед героем (кадр с сажей: нанос сбоку
         редел без причины). */
      float side = abs(rel.x * u_cutDir.y - rel.y * u_cutDir.x);
      fade = amount * (1. - (a_extra.z > 3.5 ? smoothstep(1.3, 1.9, side) : smoothstep(.75, 1.15, side)));
      /* Герой стоит наверху (бочка, стол; u_cutCenter.y — высота ступней,
         igra/sozdat.js): всё, что ниже его ступней, его не закрывает — и
         бочка под ногами не редеет (отзыв Сергея 22.10, п.18: «зачем
         бочка прозрачная, если я вижу себя»). Выше ступней — как было. */
      if (u_cutCenter.y > .3 && w.y < u_cutCenter.y + .15) fade = 0.;
    } else {
      /* Стена (1) и украшение на ней (2) — призрак: вокруг героя и вокруг
         предметов рядом с ним (u_reveal: x, z, радиус; радиус 0 — пусто). */
      for (int i = 0; i < ${GHOST.reveal}; i++) {
        vec3 r = u_reveal[i];
        if (r.z > 0.) amount = max(amount, cutAt(a_anchor - r.xy, r.z));
      }
      k = amount;
    }
  }
  v_cut = k; v_fade = fade;
  v_world = w.xyz;
  v_normal = normalize(mat3(u_model) * a_normal);
  v_color = a_color; v_extra = a_extra; v_uv = a_uv;
  gl_Position = u_viewProjection * w;
}`;

export const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 v_world; varying vec3 v_normal; varying vec3 v_color; varying vec4 v_extra; varying float v_cut; varying float v_fade; varying vec2 v_uv;
uniform vec3 u_tint; uniform float u_emissive; uniform float u_alpha; uniform float u_unlit; uniform float u_surf;
uniform vec3 u_eye; uniform vec3 u_viewDir; uniform float u_ortho; uniform vec3 u_focus;
uniform vec3 u_fog; uniform vec2 u_fogRange;
uniform vec3 u_sky; uniform vec3 u_ground; uniform vec3 u_moonDir; uniform vec3 u_moonColor;
uniform vec4 u_lightPos[${MAX_LIGHTS}]; uniform vec4 u_lightCol[${MAX_LIGHTS}];
uniform float u_time; uniform float u_grass;
uniform sampler2D u_map; uniform float u_useMap;
uniform float u_ghost; uniform float u_ghostAlpha;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ return noise(p) * .55 + noise(p * 2.1 + 3.7) * .3 + noise(p * 4.3 + 9.1) * .15; }
void main(){
  /* Высокий предмет между камерой и героем редеет решёткой: каждая
     точка решает сама по шуму экрана, без сортировки прозрачного. */
  if (v_fade > .01) {
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    if (ign < v_fade * .55) discard;
  }
  /* Призрак стены (GHOST выше): первый проход выбрасывает, второй рисует. */
  bool ghost = v_cut > .005;
  if (ghost != (u_ghost > .5)) discard;
  float surf = u_surf >= 0. ? u_surf : v_extra.y;
  vec3 base = v_color * u_tint;
  /* Модель с картинкой (modeli.js): цвет вершины — тон, картинка — рисунок. */
  if (u_useMap > .5) base *= texture2D(u_map, v_uv).rgb;
  float alpha = v_extra.w * u_alpha * (u_ghost > .5 ? mix(1., u_ghostAlpha, clamp(v_cut, 0., 1.)) : 1.);
  vec3 n = normalize(v_normal);
  float spec = 0.;
  float emissive = v_extra.x + u_emissive;
  float flatLit = 0.;
  vec2 xz = v_world.xz;

  if (surf > 8.5 && surf < 9.5) { gl_FragColor = vec4(base, alpha); return; }

  if (surf > .5 && surf < 1.5) {           /* двор */
    float g = fbm(xz * .55);
    float tuft = smoothstep(.48, .62, g);
    vec3 dirt = base * (.8 + .4 * noise(xz * 7.));
    vec3 grass = vec3(.10, .16, .085) * u_grass * (.75 + .5 * noise(xz * 11. + 2.));
    base = mix(dirt, grass, tuft * .85);
    base *= .94 + .1 * noise(xz * 23.);
  } else if (surf > 1.5 && surf < 2.5) {    /* плиты */
    vec2 e = abs(fract(xz) - .5);
    float seam = smoothstep(.465, .49, max(e.x, e.y));
    base *= .86 + .22 * hash(floor(xz)) + .08 * noise(xz * 6.);
    base = mix(base, base * .45, seam);
    spec = .25;
  } else if (surf > 2.5 && surf < 3.5) {    /* кладка */
    float u = abs(n.x) > .5 ? v_world.z : v_world.x;
    float row = floor(v_world.y / .3);
    float bu = u / .55 + mod(row, 2.) * .5;
    float mortar = max(1. - smoothstep(.0, .07, fract(v_world.y / .3)), 1. - smoothstep(.0, .06, fract(bu)));
    base *= .82 + .3 * hash(vec2(floor(bu), row)) + .06 * noise(vec2(u, v_world.y) * 8.);
    base = mix(base, base * .4, mortar * .85);
  } else if (surf > 3.5 && surf < 4.5) {    /* верх стены */
    base *= .85 + .2 * noise(xz * 5.);
  } else if (surf > 4.5 && surf < 5.5) {    /* дерево */
    float u = abs(n.y) > .5 ? xz.x + xz.y * .2 : (abs(n.x) > .5 ? v_world.z : v_world.x);
    float plank = fract(u * 4.);
    base *= .8 + .28 * noise(vec2(u * 3., v_world.y * 30. + xz.y * 30.)) ;
    base *= .75 + .25 * smoothstep(.0, .08, plank) * smoothstep(1., .92, plank);
  } else if (surf > 5.5 && surf < 6.5) {    /* ковёр */
    vec2 f = fract(xz) - .5;
    float d = abs(f.x) + abs(f.y);
    float band = step(.36, max(abs(f.x), abs(f.y))) * step(max(abs(f.x), abs(f.y)), .44);
    base *= .85 + .3 * step(.5, fract(d * 4.)) * (1. - band);
    base = mix(base, vec3(.85, .62, .25) * .6, band * .8);
  } else if (surf > 6.5 && surf < 7.5) {    /* металл */
    base *= .85 + .15 * noise(vec2(v_world.y * 40., xz.x + xz.y));
    spec = 1.;
  } else if (surf > 7.5 && surf < 8.5) {    /* солома */
    base *= .7 + .45 * noise(vec2((xz.x + xz.y) * 22., v_world.y * 5.));
  } else if (surf > 9.5 && surf < 10.5) {   /* лужа */
    /* Мелкая рябь наклоняет нормаль — блики бегут; край неба по
       Френелю — лужа отражает ночь, а не лежит синей плиткой. */
    vec2 p1 = xz * 4.2 + vec2(u_time * .5, u_time * .2);
    float h0 = noise(p1), hx = noise(p1 + vec2(.06, 0.)), hz = noise(p1 + vec2(0., .06));
    n = normalize(vec3((h0 - hx) * 3., 1., (h0 - hz) * 3.));
    base *= .75 + .4 * h0;
    vec3 Vw = u_ortho > .5 ? u_viewDir : normalize(u_eye - v_world);
    base += vec3(.10, .16, .24) * pow(1. - max(dot(n, Vw), 0.), 3.) * 1.6;
    spec = 2.4;
  } else if (surf > 10.5 && surf < 11.5) {  /* пожар на полу */
    /* Не заливка, а угли: тёмное с яркими прожилками и мягким краем,
       иначе пожар читается жёлтой плиткой. Пламя — узлами сверху. */
    float f = fbm(xz * 2.4 + vec2(0., -u_time * 1.2));
    float edge = 1. - smoothstep(.3, .72, length(fract(xz) - .5));
    base = mix(vec3(.18, .03, .0), base, f);
    /* Было .25 + 1.1·f²: прожилки уходили в белое и под горящим стогом
       пол сливался в одно пятно (отзыв 04.10, п.14). */
    emissive += .2 + .8 * f * f;
    alpha *= edge * (.35 + .65 * f);
  } else if (surf > 11.5 && surf < 12.5) {  /* лёд */
    /*
     * Трещины — прямые, по две на клетку: лёд узнаётся по ломаным
     * линиям, а не по цвету. Первая версия (разность двух шумов) давала
     * волнистые линии, и лёд на кадре читался бассейном с рябью.
     */
    vec2 cell = floor(xz), f = fract(xz) - .5;
    float cr = 1.;
    for (int i = 0; i < 2; i++) {
      float a = hash(cell + float(i) * 7.1) * 3.1416;
      vec2 o = (vec2(hash(cell + 3.3 + float(i)), hash(cell + 9.7 + float(i))) - .5) * .6;
      cr = min(cr, abs(dot(f - o, vec2(-sin(a), cos(a)))));
    }
    float crack = 1. - smoothstep(.0, .022, cr);
    base *= .88 + .2 * noise(xz * 9.);
    base = mix(base, vec3(.9, .97, 1.), crack * .6);
    spec = 1.2;
  } else if (surf > 12.5 && surf < 13.5) {  /* грязь */
    float lump = noise(xz * 6.);
    base *= .7 + .45 * lump;
    /* Мокрый блеск на буграх: грязь, а не земля. */
    spec = .35 * smoothstep(.6, .9, lump);
  } else if (surf > 14.5 && surf < 15.5) {  /* ров */
    /*
     * Живая вода: два слоя ряби бегут навстречу, нормаль наклоняется по
     * ним — блики от луны и огней бегут по поверхности. Ров — большое
     * поле, неподвижная заливка читалась бы полом другого цвета.
     */
    vec2 p1 = xz * 1.7 + vec2(u_time * .35, u_time * .12);
    vec2 p2 = xz * 2.9 - vec2(u_time * .21, -u_time * .27);
    float h0 = noise(p1) * .6 + noise(p2) * .4;
    float hx = noise(p1 + vec2(.08, 0.)) * .6 + noise(p2 + vec2(.08, 0.)) * .4;
    float hz = noise(p1 + vec2(0., .08)) * .6 + noise(p2 + vec2(0., .08)) * .4;
    n = normalize(vec3((h0 - hx) * 6., 1., (h0 - hz) * 6.));
    base *= .75 + .5 * h0;
    /* Гребни ряби светлее (было .18) и отражение ночного неба полосами,
       которые бегут по воде (06.10, п.3.7): сверху ров читался тёмной
       полосой пола, а не водой. */
    float crest = smoothstep(.6, .78, h0);
    emissive += crest * .32;
    float sheen = smoothstep(.55, .95, noise(vec2(xz.x * .6 - xz.y * .9, xz.x * .9 + xz.y * .6) * .9 + vec2(u_time * .25, 0.)));
    base += vec3(.06, .11, .16) * sheen;
    spec = 2.6;
  } else if (surf > 15.5 && surf < 16.5) {  /* пропасть */
    /* Глубже — темнее, и свет туда не доходит: дна у пропасти нет.
       Первый кадр показал дальнюю стенку светлой полосой — без света
       и с множителем она читалась бежевой стеной, а не глубиной. */
    float depth = clamp(-v_world.y / 1.3, 0., 1.);
    float fall = (1. - depth) * (1. - depth);
    base *= fall * (.75 + .3 * noise(vec2(xz.x + xz.y, v_world.y) * 4.));
    gl_FragColor = vec4(pow(max(base * mix(vec3(1.), vec3(.6, .45, .9), depth), vec3(0.)), vec3(.92)), alpha);
    return;
  } else if (surf > 16.5 && surf < 17.5) {  /* масса стен */
    /* «Крыша» массы: тёмная и почти плоская — здесь ничего нет, и глаз
       не должен на ней задерживаться. Чуть светлее фона, чтобы край
       карты не сливался с массой. */
    base *= .85 + .2 * fbm(xz * .8);
    flatLit = 1.;
  } else if (surf > 17.5 && surf < 18.5) {  /* застывший камень */
    vec2 q = xz * 1.8;
    float seam = 1. - smoothstep(.0, .05, abs(noise(q) - noise(q + 3.1)));
    base *= .8 + .35 * noise(xz * 7.);
    base = mix(base, base * .35, seam);
    /* Остывающие прожилки: камень родился из лавы, и это видно. */
    emissive += seam * (.25 + .15 * sin(u_time * 1.3 + xz.x * 2.));
    base = mix(base, vec3(1., .42, .16), seam * .5);
  } else if (surf > 18.5 && surf < 19.5) {  /* сажа */
    base *= .65 + .5 * noise(vec2((xz.x - xz.y) * 9., v_world.y * 7.));
  }

  vec3 V = u_ortho > .5 ? u_viewDir : normalize(u_eye - v_world);
  vec3 light = mix(u_ground, u_sky, n.y * .5 + .5);
  float moon = max(dot(n, u_moonDir), 0.);
  light += u_moonColor * moon;
  vec3 hl = vec3(0.);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    vec4 lp = u_lightPos[i];
    if (lp.w <= 0.) continue;
    vec3 L = lp.xyz - v_world;
    float d = length(L);
    vec3 l = L / max(d, .001);
    float att = clamp(1. - d / lp.w, 0., 1.);
    att *= att;
    float nd = max(dot(n, l), 0.) * .8 + .2;
    light += u_lightCol[i].rgb * att * nd;
    if (spec > 0.) hl += u_lightCol[i].rgb * att * pow(max(dot(reflect(-l, n), V), 0.), 18.) * spec;
  }
  if (spec > 0.) hl += u_moonColor * pow(max(dot(reflect(-u_moonDir, n), V), 0.), 24.) * spec * .5;
  vec3 col = base * light + hl * .6;
  if (surf > 13.5 && surf < 14.5) col += base * pow(1. - max(dot(n, V), 0.), 2.5) * vec3(.35, .45, .7) * .9;
  col = mix(col, base, max(u_unlit, flatLit)) + base * emissive;
  float fd = length(xz - u_focus.xz);
  float fog = smoothstep(u_fogRange.x, u_fogRange.y, fd);
  col = mix(col, u_fog, fog * (1. - u_unlit * .4));
  gl_FragColor = vec4(pow(max(col, vec3(0.)), vec3(.92)), alpha);
}`;

/*
 * ПЕРСОНАЖ С КОЖЕЙ (modeli.js): своя вершинная программа, фрагментная —
 * та же FS, что у всего мира, поэтому свет, туман, подсветка края (SKIN)
 * и ночь у фигур те же, что у стен. Кости — массив матриц в униформах:
 * у наших персонажей 23 кости, SKIN_BONES × 4 векторов + 8 на остальное
 * укладываются в гарантированные WebGL 1 128 векторов. Срез стен фигуры
 * не касается (v_cut, v_fade = 0). Матрица из матрицы (mat3(mat4)) в
 * GLSL ES 1.0 не обязана собираться — нормаль ведётся через vec4(…, 0.).
 */
export const SKIN_BONES = 24;
export const SKIN_STRIDE = 18; /* положение 3 · нормаль 3 · цвет 3 · кости 4 · веса 4 · свечение 1 */
export const SKINVS = `
attribute vec3 a_position; attribute vec3 a_normal; attribute vec3 a_color; attribute vec4 a_joints; attribute vec4 a_weights; attribute float a_glow;
uniform mat4 u_model; uniform mat4 u_viewProjection; uniform mat4 u_bones[${SKIN_BONES}];
varying vec3 v_world; varying vec3 v_normal; varying vec3 v_color; varying vec4 v_extra; varying float v_cut; varying float v_fade; varying vec2 v_uv;
void main(){
  mat4 sk = u_bones[int(a_joints.x)] * a_weights.x + u_bones[int(a_joints.y)] * a_weights.y
          + u_bones[int(a_joints.z)] * a_weights.z + u_bones[int(a_joints.w)] * a_weights.w;
  vec4 w = u_model * (sk * vec4(a_position, 1.));
  v_world = w.xyz;
  v_normal = normalize((u_model * (sk * vec4(a_normal, 0.))).xyz);
  v_color = a_color; v_extra = vec4(a_glow, 0., 0., 1.); v_cut = 0.; v_fade = 0.; v_uv = vec2(0.);
  gl_Position = u_viewProjection * w;
}`;

export const QUADVS = 'attribute vec2 a_position;varying vec2 v_uv;void main(){v_uv=a_position*.5+.5;gl_Position=vec4(a_position,0.,1.);}';
/* Размытие свечения — как у Vanta: выжимка ярче порога и гаусс в две стороны. */
export const BLURFS = `precision mediump float;varying vec2 v_uv;uniform sampler2D u_texture;uniform vec2 u_step;uniform float u_extract;
vec3 sampleBright(vec2 uv){vec3 c=texture2D(u_texture,uv).rgb;return mix(c,max(c-.52,0.)*1.6,u_extract);}
void main(){vec3 c=sampleBright(v_uv)*.227027;c+=sampleBright(v_uv+u_step*1.384615)*.316216;c+=sampleBright(v_uv-u_step*1.384615)*.316216;c+=sampleBright(v_uv+u_step*3.230769)*.070270;c+=sampleBright(v_uv-u_step*3.230769)*.070270;gl_FragColor=vec4(c,1.);}`;
/* Сведение: сглаживание по контрасту и виньетка — от Vanta; тон — свой,
   ночной: тени уходят в синеву, свет тёплый. */
export const POSTFS = `precision mediump float;varying vec2 v_uv;uniform sampler2D u_texture;uniform sampler2D u_bloom;uniform float u_time;uniform float u_bloomPower;uniform vec2 u_pixel;uniform float u_vignette;uniform vec3 u_shadowTint;uniform vec3 u_lightTint;uniform float u_curve;uniform float u_sat;
void main(){vec2 uv=v_uv;vec3 col=texture2D(u_texture,uv).rgb;
vec3 ns=texture2D(u_texture,uv+vec2(0.,u_pixel.y)).rgb+texture2D(u_texture,uv-vec2(0.,u_pixel.y)).rgb;
vec3 ew=texture2D(u_texture,uv+vec2(u_pixel.x,0.)).rgb+texture2D(u_texture,uv-vec2(u_pixel.x,0.)).rgb;
float contrast=length(ns+ew-col*4.);col=mix(col,(col*4.+ns+ew)/8.,smoothstep(.07,.30,contrast)*.5);
col+=texture2D(u_bloom,uv).rgb*u_bloomPower;
float l=dot(col,vec3(.299,.587,.114));col=mix(vec3(l),col,u_sat);col=mix(col*u_shadowTint,col*u_lightTint,smoothstep(.12,.65,l));col=mix(col,smoothstep(0.,1.,col),u_curve);
float vig=smoothstep(.9,.25,length((uv-.5)*vec2(1.05,1.)));col*=1.-u_vignette*(1.-vig);
float grain=fract(sin(dot(uv+u_time*.01,vec2(12.9898,78.233)))*43758.5453);col+=(grain-.5)*.01;gl_FragColor=vec4(col,1.);}`;
/* Потолок размера точки поднят с 64 до 320: облако пара на крупном плане
   больше 64 точек, и упиралось в потолок квадратной кляксой. */
export const POINTVS = 'attribute vec3 a_position;attribute vec4 a_color;attribute float a_size;uniform mat4 u_viewProjection;uniform float u_scale;uniform float u_ortho;varying vec4 v_color;void main(){gl_Position=u_viewProjection*vec4(a_position,1.);gl_PointSize=clamp(a_size*u_scale/max(.1,mix(gl_Position.w,1.,u_ortho)),1.,320.);v_color=a_color;}';
export const POINTFS = 'precision mediump float;varying vec4 v_color;void main(){vec2 p=gl_PointCoord-.5;float d=length(p);float a=pow(max(0.,1.-d*2.),1.8);if(a<.02)discard;gl_FragColor=vec4(v_color.rgb,v_color.a*a);}';
