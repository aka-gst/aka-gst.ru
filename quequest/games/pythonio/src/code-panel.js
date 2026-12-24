/* Optional code workshop. Failed checks never alter the live routing table. */
(function (g) {
    'use strict';
    const P = g.WorkshopPython, D = g.WorkshopData, R = g.WorkshopFileRules, esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const file = (type, ready, checked) => ({ type, ready, checked });
    const lessons = [
        {
            title: 'Ответ', question: 'return значит «верни ответ». Сейчас программа возвращает None — «решения нет». Верни строку "photo", чтобы фото поехало в машину ' + R.name('photo') + '.',
            source: 'def route(item):\n    return None', solution: 'def route(item):\n    return "photo"',
            checks: [{ item: file('image', false, false), want: 'photo' }],
            passed: 'Но эта программа отправит в машину ' + R.name('photo') + ' всё, даже тексты. Ставь её, только если тексты сейчас не приходят.'
        },
        {
            title: 'Две ветки', question: 'Фото и текст нельзя обрабатывать одной машиной. Для image верни photo; иначе — writer. Исправь одну строку.',
            source: 'def route(item):\n    if item["type"] == "image":\n        return "photo"\n    else:\n        return "photo"', solution: 'def route(item):\n    if item["type"] == "image":\n        return "photo"\n    else:\n        return "writer"',
            checks: [{ item: file('image', false, false), want: 'photo' }, { item: file('text', false, false), want: 'writer' }, { item: file('image', true, false), want: 'photo' }, { item: file('text', true, false), want: 'writer' }]
        },
        {
            title: 'Проверка', question: 'Готовое, но непроверенное → check. Готовое и проверенное → out. Сырое фото → photo, сырой текст → writer. Проверен ли файл, говорит item["checked"]; «и» пишут and, «не» — not. Выше стоит более важное условие.',
            source: 'def route(item):\n    if item["ready"]:\n        return "out"\n    if item["type"] == "image":\n        return "photo"\n    return "writer"', solution: 'def route(item):\n    if item["ready"] and not item["checked"]:\n        return "check"\n    if item["ready"]:\n        return "out"\n    if item["type"] == "image":\n        return "photo"\n    return "writer"',
            checks: [{ item: file('image', true, false), want: 'check' }, { item: file('text', true, false), want: 'check' }, { item: file('image', true, true), want: 'out' }, { item: file('text', true, true), want: 'out' }, { item: file('image', false, false), want: 'photo' }, { item: file('text', false, false), want: 'writer' }]
        }
    ];
    function fromRules(rules) {
        const lines = ['# Те же правила, только записанные текстом.', 'def route(item):']; let count = 0;
        for (const r of rules) {
            if (!r.condition || !r.action) continue;
            const c = { image: 'item["type"] == "image"', text: 'item["type"] == "text"', ready: 'item["ready"]', all: 'True' }[r.condition];
            lines.push('    ' + (count++ ? 'elif' : 'if') + ' ' + c + ':', '        return "' + r.action + '"');
        }
        lines.push('    return None'); return lines.join('\n');
    }
    /** What a lesson checks: null when all is right, else the first file that goes the wrong way. */
    const judge = (lesson, table) => lesson.checks.find(t => table[P.key(t.item)] !== t.want) || null;

    function mount(host) {
        const drafts = new Map(); // a lesson keeps its own text for the visit; the player's program is never touched by it
        const describe = item => `${item.type === 'image' ? 'Фото' : 'Текст'} · ${item.ready ? 'готовое' : 'сырое'} · ${item.checked ? 'проверено' : 'не проверено'}`;
        const name = v => v === null ? 'стоит на месте (None)' : D.actions[v] || v;
        function show(lesson = -1) {
            const owner = host.state(), own = lesson < 0, L = lessons[lesson], first = own ? owner.codeDraft || owner.program?.source || fromRules(owner.rules) : drafts.get(lesson) ?? L.source;
            const words = Object.entries(D.actions).filter(([v]) => v === 'out' || owner.unlocked.includes(v) || owner.nodes.some(n => n.type === v));
            let checked = null, checkedSource = '', sequence = 0, sure = false;
            host.open(`<div class="eyebrow">ДОПОЛНИТЕЛЬНАЯ МАСТЕРСКАЯ · ИСТОРИЮ МОЖНО ПРОЙТИ СЛОВАМИ</div>
    <h2>Теперь правило пишешь ты.</h2>
    <p class="code-intro">Это <b>исполняемый учебный Python</b>: небольшой интерпретатор условий, переменных и циклов, а не полный CPython. Код остаётся на устройстве.</p>
    <div class="code-lessons"><button class="${own ? 'primary' : 'secondary'}" data-lesson="-1">Моя развилка</button>${lessons.map((l, i) => `<button class="${lesson === i ? 'primary' : 'secondary'}" data-lesson="${i}">${host.done('lesson-' + i) ? '✓ ' : ''}${i + 1}. ${l.title}</button>`).join('')}</div>
    <div class="code-task">${esc(own ? 'Программа отвечает, куда развилке отправить файл. Измени её и проверь: ниже будет ответ для каждого из восьми файлов.' : L.question)}</div>
    <label class="code-label" for="pythonSource">Функция route(item) · Tab — четыре пробела · Ctrl/⌘+Enter — проверить</label>
    <textarea id="pythonSource" class="python-editor" rows="11" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="Редактор учебного Python">${esc(first)}</textarea>
    <div class="buttons code-buttons"><button id="runCode" class="primary">▶ Проверить программу</button><button id="deployCode" class="secondary" disabled>Поставить в развилку</button></div>
    <div id="codeResult" class="code-result" role="status" aria-live="polite">${owner.program ? 'Развилкой уже управляет код. Измени его и проверь — прежний работает, пока не поставишь новый.' : 'Пока ничего не установлено. Сначала проверь программу.'}</div>
    <div class="buttons code-more">${own ? '<button id="restoreWords" class="text-button">Взять код с доски</button>' : '<button id="codeSolution" class="text-button">Показать решение</button><button id="codeAgain" class="text-button">Начать урок сначала</button>'}${owner.program ? '<button id="disableCode" class="secondary">Вернуть управление словам</button>' : ''}<button id="exportPython" class="text-button">Скачать .py</button></div>
    <details class="code-reference" open><summary>Словарь учебного Python</summary><p><code>item["type"]</code> — <code>"image"</code> (фото) или <code>"text"</code>; <code>item["ready"]</code> — файл обработан; <code>item["checked"]</code> — проверен.</p><p>Ответы: ${words.map(([v, label]) => `<code>"${v}"</code> ${esc(label.toLowerCase())}`).join(', ')}, <code>None</code> — стоять.</p><p>Можно: <code>if / elif / else</code>, <code>for</code>, <code>while</code>, <code>return</code>, переменные, списки, словари, <code>len, range, sum, print</code>. Нельзя: импорты, файлы, классы, сеть. Не больше 20 000 шагов.</p></details>`);
            const $ = id => document.getElementById(id), input = $('pythonSource'), on = (id, fn) => { if ($(id)) $(id).onclick = fn; };
            const valid = () => host.state() === owner && $('pythonSource') === input;
            function keep(text) { if (own) { owner.codeDraft = text.slice(0, 12000); host.save(); } else drafts.set(lesson, text); }
            function invalidate() {
                if (checked) $('codeResult').textContent = 'Программа изменена. Проверь её ещё раз.';
                checked = null; checkedSource = ''; sequence++; sure = false; $('deployCode').disabled = true; $('deployCode').textContent = 'Поставить в развилку'; keep(input.value);
            }
            const put = (text, note) => { input.value = text; invalidate(); if (note) $('codeResult').textContent = note; };
            input.oninput = invalidate;
            input.onkeydown = e => {
                if (e.code === 'Tab') { e.preventDefault(); input.setRangeText('    ', input.selectionStart, input.selectionEnd, 'end'); invalidate(); }
                if ((e.ctrlKey || e.metaKey) && (e.code === 'Enter' || e.code === 'NumpadEnter')) { e.preventDefault(); $('runCode').click(); }
            };
            document.querySelectorAll('[data-lesson]').forEach(b => b.onclick = () => show(+b.dataset.lesson));
            on('restoreWords', () => put(fromRules(owner.rules)));
            on('codeAgain', () => put(L.source, 'Урок начат сначала.'));
            on('codeSolution', () => put(L.solution, 'Прочитай решение и запусти проверку. Ничего не установлено автоматически.'));
            on('exportPython', () => host.download('my_workshop_route.py', input.value + '\n', 'text/x-python'));
            on('disableCode', () => { host.act(() => { owner.program = null; return { ok: true, message: 'Снова действуют слова на доске.' }; }); show(lesson); });
            on('runCode', async () => {
                const source = input.value, run = ++sequence; checked = null; $('deployCode').disabled = true; $('runCode').disabled = true; $('codeResult').textContent = 'Исполняю программу на восьми состояниях…';
                try {
                    const result = await P.checkAsync(source); if (!valid() || run !== sequence) return;
                    const tests = own ? result.cases.map(c => ({ item: c.item, want: c.result })) : L.checks, passed = own || !judge(L, result.table);
                    checked = result; checkedSource = source; keep(source);
                    if (!own && passed) host.discovery('lesson-' + lesson);
                    const title = own ? 'Программа отвечает так. Проверь, туда ли поедет каждый файл.' : passed ? 'Получилось! Все проверочные случаи совпали.' : 'Программа работает, но задача ещё не решена.';
                    const note = own ? 'Программа выбирает дорогу; машина и линия к ней должны стоять на полу.' : passed ? L.passed || 'Можешь поставить эту программу в развилку или вернуться к словам.' : 'Исправь код и запусти снова. Цех не изменён.';
                    $('codeResult').innerHTML = `<strong class="${passed ? 'code-ok' : 'code-warning'}">${title}</strong><div class="code-cases">${tests.map(t => { const v = result.table[P.key(t.item)], ok = v === t.want; return `<div class="code-case ${ok ? '' : 'wrong'}"><span>${esc(describe(t.item))}</span><b>${esc(name(v))}${ok ? '' : ' · нужно: ' + esc(name(t.want))}</b></div>`; }).join('')}</div><p class="small">${esc(note)}</p>`;
                    $('deployCode').disabled = !passed || host.locked();
                }
                catch (e) { if (valid() && run === sequence) $('codeResult').innerHTML = `<strong class="code-warning">Строка ${e.line || 1}: ${esc(e.message)}</strong><p class="small">${esc(e.code || 'Ошибка')}. Цех не изменён.</p>`; }
                finally { if (valid()) $('runCode').disabled = false; }
            });
            on('deployCode', () => {
                if (!checked || input.value !== checkedSource || !valid()) return;
                // A lesson's program takes the place of the player's own one: that is said before, not after.
                if (!own && !sure && (owner.program || owner.codeDraft)) { sure = true; $('deployCode').textContent = 'Заменить мою программу уроком?'; return; }
                if (host.install(checkedSource)?.ok) { host.close(); host.toast('Код управляет развилкой. Любое изменение слова вернёт доску.'); }
            });
        }
        return { show };
    }
    g.WorkshopCodePanel = { mount, fromRules, lessons, judge };
})(globalThis);
