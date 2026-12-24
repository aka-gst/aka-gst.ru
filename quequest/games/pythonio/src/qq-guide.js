/* QueQuest 19.0 · a gentler first minute (local patch, see VERSION).
   Only inside QueQuest (html[data-host="quequest"], set by host-bridge.js on hello) and only on the very first
   order: the screen is dimmed except ONE thing to press, and a bubble says in plain words what it does.
   What to do next is decided in one place, advice.js (Workshop.step): the guide opens the page of that step and
   points. A step that needs a look at the floor (a wrong line, a pause, no money) it leaves to the order page.
   Standalone Pythonio never runs it. «Без подсказок» switches it off for good. */
(function () {
    'use strict';
    const OFF_KEY = 'pythonio.qqguide.off', ON = 'html[data-host="quequest"] body.qqg-on ';
    const EXTRA = ['.topbar nav', '#discoveriesButton', '.scorebar', '.zoom', '.sim-controls', '#advancedTools', '#pythonConcept', '#guideAction', '.coach', '.tools-title', '#pythonButton', '.dock-note', '#wordBank', '[data-mode="move"]', '#undo', '.machine-button.locked', 'footer', '.note', '#ruleRows', '#clearRule', '.status-card', '#pulseList', '#machinePulse', '#inspector', '.map-caption', '#mapMessage'];
    const css = `
${EXTRA.map((s) => ON + s).join(',')}{display:none!important}
.qqg-ring{position:fixed;z-index:50;pointer-events:none;border:3px solid #ffd36b;border-radius:12px;box-shadow:0 0 0 9999px #050c0899,0 0 24px #ffd36b;transition:left .2s,top .2s,width .2s,height .2s}
.qqg-ring[data-spot="true"]{border-radius:50%;animation:qqgPulse 1s ease-in-out infinite}
@keyframes qqgPulse{50%{transform:scale(1.18)}}
.qqg-bubble{position:fixed;z-index:51;max-width:min(360px,calc(100vw - 24px));box-sizing:border-box;padding:12px 14px;border:2px solid #ffd36b;border-radius:12px;background:#1c2b1f;color:#fff6dc;font:16px/1.45 system-ui,sans-serif;box-shadow:0 10px 30px #000a}
.qqg-bubble{pointer-events:none}.qqg-bubble button{pointer-events:auto}
.qqg-bubble b{display:block;margin-bottom:4px;color:#ffd36b;font:800 14px ui-monospace,monospace;letter-spacing:.06em}
.qqg-bubble button{margin-top:8px;min-height:44px;padding:0 10px;border:1px solid #ffffff44;border-radius:8px;background:#0e1a12;color:#c9d6c0;font:600 14px system-ui,sans-serif;cursor:pointer}
@media(prefers-reduced-motion:reduce){.qqg-ring{transition:none;animation:none}}`;
    let ring = null, bubble = null, lastStep = '', lastTitle = '', on = false;

    function off() { try { return localStorage.getItem(OFF_KEY) === '1'; } catch (_) { return false; } }
    function active() {
        const W = globalThis.Workshop, S = W && W.state;
        if (!S || document.documentElement.dataset.host !== 'quequest' || off()) return false;
        if (!document.body.classList.contains('first-contract')) return false;
        if (document.getElementById('welcome')?.open || document.getElementById('modal')?.open) return false;
        return S.mode === 'campaign' && S.chapter === 0 && !S.claimed.includes(0);
    }
    const $ = (s) => document.querySelector(s);
    const visible = (el) => el && el.offsetParent !== null && getComputedStyle(el).display !== 'none';

    // The words of the first order, by the machine or the step.
    const TAKE = {
        router: ['ШАГ 2 · РАЗВИЛКА', 'Хватит руками. Возьми «Развилку»: она смотрит на каждый файл и решает, куда его отправить.'],
        photo: ['ШАГ 4 · ФОТО-МАШИНА', 'Правило знает, куда слать фото, но там пока никого нет. Возьми «Фото → карточка».']
    };
    const PUT = {
        router: ['ШАГ 2 · ПОСТАВЬ', 'Нажми на светящийся круг на полу — там встанет развилка.'],
        photo: ['ШАГ 4 · ПОСТАВЬ', 'Нажми на светящийся круг — там встанет фото-машина.']
    };
    const NAMES = { in: 'Приём', router: 'Развилку', photo: 'Фото', out: 'Готово' };

    // The one thing to press now: the step is the workshop's own, here are only its place and its plain words.
    function step() {
        const W = globalThis.Workshop, S = W.state, g = W.step, [kind, type] = g.kind.split(':');
        if (kind === 'claim') return { id: 'claim', page: 'task', el: $('#claim'), title: 'ГОТОВО', text: 'Все двенадцать фотографий Лиды сделаны. Нажми «Отдать заказ» — она ждёт.' };
        if (g.id === 'manual') return { id: 'manual', page: 'task', el: $('#manual'), title: `ШАГ 1 · РУКАМИ (${S.progress[0].manual} из 3)`, text: 'Нажми «Сделать самому». Это ты сам обрабатываешь одну фотографию Лиды. Сделай так три раза — и почувствуешь, как это скучно.' };
        if (kind === 'build' && TAKE[type]) {
            const held = W.tool === g.kind, [title, text] = (held ? PUT : TAKE)[type];
            return held ? { id: 'place-' + type, page: 'map', spot: g.spot, title, text } : { id: type, page: 'tools', el: $(`[data-build="${type}"]`), title, text };
        }
        if (kind === 'rule') return { id: 'rule', page: 'rule', row: g.row, el: $('.rule-edit'), title: 'ШАГ 3 · ПРАВИЛО', text: 'Скажи развилке, что делать: в первом списке выбери «фото», во втором — «в фото». Получится: ЕСЛИ пришло фото → ТО отправить в фото-машину.' };
        if (kind === 'link') {
            if (W.tool !== 'link') return { id: 'link', page: 'map', el: $('[data-mode="link"]'), title: 'ШАГ 5 · ПРОВОДА', text: 'Теперь соедини машины проводами. Нажми «Линия».' };
            const from = S.nodes.find((n) => n.id === g.from), to = S.nodes.find((n) => n.id === g.to), begun = W.view.linkFrom === from.id, target = begun ? to : from, name = NAMES[target.type];
            return { id: `link-${from.type}-${to.type}-${begun}`, page: 'map', spot: [target.x, target.y], title: 'ШАГ 5 · ПРОВОДА', text: begun ? `Теперь нажми на «${name}» — провод протянется туда.` : `Нажми на «${name}» — отсюда пойдёт провод. Нужно: Приём → Развилка → Фото → Готово.` };
        }
        if (kind === 'watch') return { id: 'watch', page: 'map', el: $('#mapArea'), title: 'ШАГ 6 · УБЕРИ РУКИ', text: 'Линия собрана. Ничего не нажимай и смотри: оставшиеся фото проходят путь сами. Это и есть автоматизация.' };
        return null;
    }

    function ensure() {
        if (ring) return;
        const st = document.createElement('style'); st.id = 'qqGuideStyle'; st.textContent = css; document.head.append(st);
        ring = document.createElement('div'); ring.className = 'qqg-ring'; ring.setAttribute('aria-hidden', 'true');
        bubble = document.createElement('div'); bubble.className = 'qqg-bubble'; bubble.setAttribute('role', 'status'); bubble.dataset.qqGuide = '';
        document.body.append(ring, bubble);
        bubble.addEventListener('click', (e) => { if (e.target.closest('[data-qqg-off]')) { try { localStorage.setItem(OFF_KEY, '1'); } catch (_) { /* ignore */ } hide(); } });
    }
    function hide() { on = false; document.body.classList.remove('qqg-on'); if (ring) ring.hidden = true; if (bubble) bubble.hidden = true; lastStep = ''; lastTitle = ''; document.body.dataset.qqGuide = ''; }
    function place(s) {
        let r;
        if (s.spot) { const p = globalThis.Workshop.view.screen(s.spot[0], s.spot[1]); r = { left: p.x - 26, top: p.y - 26, width: 52, height: 52 }; }
        else if (s.el && visible(s.el)) { const b = s.el.getBoundingClientRect(); r = { left: b.left - 6, top: b.top - 6, width: b.width + 12, height: b.height + 12 }; }
        else { ring.hidden = true; return; }
        ring.hidden = false; ring.dataset.spot = String(Boolean(s.spot));
        Object.assign(ring.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
        // The bubble goes where there is room: below the target, else above.
        const bw = Math.min(360, innerWidth - 24), bh = bubble.offsetHeight || 120;
        let top = r.top + r.height + 10; if (top + bh > innerHeight - 8) top = Math.max(8, r.top - bh - 10);
        const left = Math.max(12, Math.min(innerWidth - bw - 12, r.left + r.width / 2 - bw / 2));
        Object.assign(bubble.style, { left: `${left}px`, top: `${top}px` });
    }
    function tick() {
        const s = active() ? step() : null;
        if (!s) { if (on) hide(); return; }
        ensure();
        if (!on) { on = true; document.body.classList.add('qqg-on'); }
        // QueQuest 20.0: the step's own counter («ШАГ 1 · РУКАМИ (1 из 3)») is redrawn too — it stayed «0 из 3».
        if (s.id !== lastStep || s.title !== lastTitle) {
            if (s.id !== lastStep) { globalThis.Workshop.panel(s.page); if (Number.isInteger(s.row)) globalThis.Workshop.openRow(s.row); }
            lastStep = s.id; lastTitle = s.title; document.body.dataset.qqGuide = s.id;
            bubble.innerHTML = `<b>${s.title}</b><span>${s.text}</span><br><button type="button" data-qqg-off>Без подсказок</button>`;
            bubble.hidden = false;
        }
        place(s);
    }
    function start() { if (!globalThis.Workshop) return; setInterval(tick, 150); addEventListener('resize', tick); }
    globalThis.PythonioQQGuide = { step: () => (active() ? step() : null), get on() { return on; } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
}());
