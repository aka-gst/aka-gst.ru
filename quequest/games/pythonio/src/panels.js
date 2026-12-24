/* What the workshop shows around the map: the order, the next step, the tools, the board, the chosen machine, the pulse. */
(function (g) {
    'use strict';
    const D = g.WorkshopData, E = g.WorkshopEngine, R = g.WorkshopFileRules, P = g.WorkshopPuzzles;
    const CONCEPTS = ['функция + первый конвейер', 'if / elif', 'очередь и параллельная работа', 'проверка результата', 'словарь-кэш', 'композиция функций', 'измерение узкого места', 'автоматический pipeline', 'f-string / шаблон', 'структура dict', 'ветвление типов данных', 'повторяемая система', 'for + dict.get', 'функция + расписание', 'csv.DictWriter / сериализация', 'JSON + HTTP POST / side effect', 'pathlib.Path / shutil', 'json.dumps + схема данных', 'email / SMTP side effect', 'try/except + retry/backoff', 'idempotency key / request_id', 'logging + наблюдаемость'];
    const BUILDABLE = Object.keys(D.machines).filter(type => !['in', 'out'].includes(type));
    const MARKS = [['personalized', 'персонализировано'], ['tabulated', 'строка таблицы'], ['summarized', 'сводка готова'], ['scheduled', 'по расписанию'], ['exported', 'CSV готов'], ['jsoned', 'JSON'], ['foldered', 'в папке'], ['sent', 'отправлено в CRM'], ['emailed', 'письмо ушло'], ['resilient', 'повтор при ошибке'], ['idempotent', 'ключ операции'], ['monitored', 'журнал'], ['checked', 'проверено']];
    const BY_HAND = 'Обрабатывает один настоящий файл на входе. Не заменяет автоматические цели.';
    function mount(app) {
        const { $, esc, ru, act, renderHTML } = app, each = (id, sel, fn) => $(id).querySelectorAll(sel).forEach(fn), stat = (label, value) => `<div class="mini-stat"><span>${label}</span><strong>${value}</strong></div>`;

        function order(S, c, step) {
            const puzzle = S.mode === 'puzzle', claimed = S.claimed.includes(S.chapter), done = puzzle ? P.ready(S) : E.ready(S), claim = $('claim');
            $('chapterLabel').textContent = puzzle ? 'ЗАДАЧА В МАСТЕРСКОЙ' : app.preview ? 'ДЕМОНСТРАЦИЯ · НЕ СОХРАНЯЕТСЯ' : (app.layout && !app.layout.wide ? 'ПИСЬМО · ' : 'ПИСЬМО ОТ СОСЕДА · ') + (S.chapter + 1) + ' / ' + D.contracts.length;
            const known = g.PythonioHost?.host ? PythonioHost.knownFor(S.chapter, PythonioHost.host.known) : [];
            renderHTML('pythonConcept', '<b>PYTHON-СМЫСЛ</b><span>' + esc(CONCEPTS[S.chapter]) + '</span>' + (known.length ? '<small class="known-move">✓ ' + esc(known.join(', ')) + ' — уже знаешь: тут это просто рабочий инструмент</small>' : ''));
            $('contractName').textContent = puzzle ? S.puzzle.name : c.name;
            $('clientPlace').textContent = puzzle ? 'Мастерская логики' : c.client + ' · ' + c.place;
            $('avatar').textContent = c.client[0];
            $('letter').textContent = puzzle ? S.puzzle.description : c.letter;
            if (!app.lab) renderHTML('goals', (puzzle ? P.goals(S) : E.goals(S)).map(v => `<div class="goal ${v.value >= v.target ? 'done' : ''}" style="--part:${Math.min(1, v.value / v.target).toFixed(2)}"><span>${esc(v.label)}</span><b>${v.value >= v.target ? '✓ ' : v.value + ' / '}${v.target}</b></div>`).join(''));
            claim.disabled = !done && !(claimed && !puzzle);
            claim.textContent = puzzle ? (done ? 'Задача решена! Вернуться' : 'Реши маленькую задачу') : claimed ? (S.chapter < D.contracts.length - 1 ? 'Следующий заказ →' : 'Свободная игра →') : done ? 'Отдать заказ · +' + c.reward + ' ¤' : 'Заказ в работе';
            const pay = c.reward + ' монет и ' + c.rep + ' репутации за заказ';
            $('reward').title = puzzle ? '' : pay; $('reward').textContent = puzzle ? 'Пробуй без риска для своей мастерской' : app.layout ? '+' + c.reward + ' ¤ · +' + c.rep + ' ✦' : pay;
            if (!app.lab) renderHTML('coach', `<strong>${esc(step.title)}</strong><br>${esc(step.text)}`);
            $('guideAction').textContent = step.action; document.documentElement.dataset.qqStep = step.kind.split(':')[0];
            if (S.mode !== 'sandbox' || app.preview || !S.ending) return;
            $('chapterLabel').textContent = D.contracts.length + ' ИСТОРИЙ · СВОБОДНЫЙ ВЕЧЕР';
            $('contractName').textContent = 'Праздник состоялся';
            $('letter').textContent = 'Ты помог всем соседям. Старые решения продолжают работать. Теперь сравни разные способы сделать мастерскую быстрее, надёжнее или экономнее.';
            claim.disabled = false; claim.textContent = 'Вспомнить финал →';
            $('reward').textContent = 'Без риска для твоих построек и монет';
        }
        function numbers(S, m) {
            $('coins').innerHTML = Math.floor(S.coins) + ' <em>¤</em>';
            $('auto').innerHTML = S.total.auto + ' <em>карточек</em>';
            $('rate').innerHTML = m.rate + ' <em>/ мин</em>';
            $('rep').innerHTML = S.rep + ' <em>✦</em>';
            $('albumButton').textContent = '▧ Альбом мастерской · ' + app.main().memories.length;
            $('autonomy').textContent = m.autoShare + '%'; $('autonomyBar').style.width = m.autoShare + '%';
            $('pause').textContent = S.paused ? '▶ Продолжить' : 'Ⅱ Пауза'; $('pause').disabled = false;
            $('undo').disabled = !app.canUndo; $('endDay').disabled = false;
            document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('active', +b.dataset.speed === S.speed));
            document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('active', b.dataset.mode === app.tool));
            const minutes = Math.min(839, Math.floor((S.time - S.dayStart) * 2));
            $('dayLabel').textContent = 'День ' + S.day + ' · ' + String(8 + Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
        }
        /** «Сделать самому» says beforehand what the hands cannot do in this order. */
        function hands(S) {
            const why = S.mode !== 'puzzle' && E.manualBlock(S), note = $('manual').nextElementSibling;
            for (const b of [$('manual'), ...document.querySelectorAll('.quick-manual')]) { b.disabled = Boolean(why); b.title = why || ''; }
            if (note) note.textContent = why || BY_HAND;
        }
        function tools(S, step) {
            const open = S.unlocked.filter(t => BUILDABLE.includes(t)).length, roomy = Boolean(app.layout?.roomy(open));
            $('unlockedCount').textContent = (app.layout && !app.layout.wide ? Math.floor(S.coins) + ' ¤ · ' : '') + open + ' / ' + BUILDABLE.length; $('buildTools').classList.toggle('roomy', roomy);
            renderHTML('buildTools', BUILDABLE.map(type => { const d = D.machines[type], un = S.unlocked.includes(type); return `<button class="machine-button ${un ? '' : 'locked'} ${app.tool === 'build:' + type ? 'active' : ''} ${step.machine === type ? 'next' : ''}" data-build="${type}" ${un ? '' : 'disabled'} title="${esc(d.detail)}"><img src="${g.WorkshopIcons.picture(type)}" alt=""><span>${d.name}<small>${!un ? 'Откроется с новым заказом' : roomy ? esc(R.about(type)) : ru(d.seconds) + ' с на файл'}</small></span><b>${d.price} ¤</b></button>`; }).join(''));
            each('buildTools', '[data-build]', b => b.onclick = () => { app.setTab('factory'); app.setTool('build:' + b.dataset.build); });
        }
        /** The board offers the words of the machines the player has: seventeen at once told nothing. */
        const words = (S, part) => Object.entries(part === 'condition' ? D.conditions : D.actions).filter(([v]) => part === 'condition' || v === 'out' || S.unlocked.includes(v) || S.nodes.some(n => n.type === v) || S.rules.some(r => r.action === v));
        const PARTS = ['condition', 'action'];
        function board(S, step) {
            renderHTML('ruleRows', S.rules.map((r, i) => `<button class="${app.row === i ? 'active' : ''}" data-row="${i}" aria-label="Строка правила ${i + 1}">${i + 1}${r.condition && r.action ? ' •' : ''}</button>`).join(''));
            each('ruleRows', '[data-row]', b => b.onclick = () => { app.row = +b.dataset.row; app.render(true); });
            for (const part of PARTS) {
                const list = $(part), offer = words(S, part), now = S.rules[app.row][part] || '', key = offer.map(([v]) => v).join();
                if (list.dataset.offer !== key) { list.dataset.offer = key; list.replaceChildren(list.options[0], ...offer.map(([v, label]) => new Option(label, v))); list.value = now; }
                if (document.activeElement !== list) list.value = now;
            }
            renderHTML('wordBank', PARTS.flatMap(part => words(S, part).filter(([v]) => part === 'condition' || v === step.then || S.nodes.some(n => n.type === v)).map(([value, label]) => `<button class="word ${part}" draggable="true" data-word="${value}" data-part="${part}">${label}</button>`)).join(''));
            each('wordBank', '[data-word]', b => { const word = { value: b.dataset.word, part: b.dataset.part }; b.ondragstart = e => e.dataTransfer.setData('text/plain', JSON.stringify(word)); b.onclick = () => setPart(word.part, word.value); });
            $('codeModeBanner').hidden = !S.program;
            $('pythonButton').textContent = S.program ? '✓ Код управляет развилкой' : 'А где здесь Python? ↗';
        }
        const file = p => `<h3>Файл №${p.id}</h3><p>${p.type === 'image' ? 'Фото' : 'Текст'} · ${p.prepared ? 'уже обработано' : 'ещё не обработано'}${MARKS.filter(([k]) => p[k]).map(([, words]) => ' · ' + words).join('')}</p><p>${p.trace.map(esc).join(' → ')}</p>`;
        const inside = n => n.active?.job || n.queue[0];
        /** All that is known of a machine and of the file in it: too much for the card, so in a window of its own. */
        function more(n) { const d = D.machines[n.type], p = inside(n); app.openModal(`<div class="eyebrow">МАШИНА · УР. ${n.level}</div><h2>${d.name}</h2><p>${esc(d.detail)}</p>${p ? file(p) : '<p>Сейчас внутри ни одного файла.</p>'}`); }
        function machine(S) {
            const n = E.get(S, app.selected);
            document.documentElement.dataset.qqNode = n ? '1' : '';
            if (!n) { renderHTML('inspector', '<div class="eyebrow">ЛЮБОПЫТСТВО ПОЛЕЗНО</div><h3>Нажми на машину</h3><p>Здесь появится её очередь, причина остановки и история конкретного файла. Улучшения никогда не покупаются случайным кликом по карте.</p>'); return; }
            const d = D.machines[n.type], why = R.trouble(S, n), own = !['in', 'out'].includes(n.type);
            const links = S.links.filter(l => l.from === n.id).map(l => { const to = D.machines[E.get(S, l.to).type].name; return `<div class="link"><span>→ ${to}</span><button data-unlink="${l.to}" aria-label="Убрать линию к ${to}" title="Убрать эту линию">×</button></div>`; }).join('');
            const head = `<div class="look-head"><h3>${d.name}${own ? ` <small>ур. ${n.level}</small>` : ''}</h3>${app.layout ? '<button id="wholeFloor" class="text-button">← Весь цех</button>' : ''}</div>`;
            const buy = own ? `<button class="secondary" id="upgradeMachine" ${n.level >= 4 ? 'disabled' : ''}>${n.level >= 4 ? 'Уровень предельный' : 'Улучшить · ' + Math.ceil(d.price * .65 * n.level) + ' ¤'}</button><button class="secondary" id="copyMachine">Копия · ${E.configurationCost(n.type, n.level)} ¤</button><button class="text-button" id="removeMachine">Убрать · вернуть 75%</button>` : '';
            renderHTML('inspector', `<div class="look-what">${head}<p>${esc(d.detail.length > 100 ? R.about(n.type) : d.detail)}</p><div class="status ${why ? 'stuck' : ''}">${why ? '<b>СТОИТ.</b> ' + esc(why) : esc((S.paused ? 'Пауза · ' : '') + n.status)}</div><div class="look-stats">${stat('Внутри', (n.queue.length + !!n.active) + ' / ' + d.capacity)}${stat('Обработано', n.done)}</div></div><div class="look-do"><div class="row">${buy}<button class="text-button" id="aboutMachine">Подробнее</button></div><div class="links">${links}</div></div>`);
            if (app.layout) $('wholeFloor').onclick = () => { app.select(null); app.render(true); };
            $('aboutMachine').onclick = () => more(E.get(app.S, n.id));
            each('inspector', '[data-unlink]', b => b.onclick = () => act(() => E.disconnect(S, n.id, b.dataset.unlink)));
            if (!own) return;
            $('copyMachine').onclick = () => { app.setTab('factory'); app.setTool('copy:' + n.id); app.toast('Поставь копию на свободном полу. Новые линии нужно подключить.'); };
            $('upgradeMachine').onclick = () => act(() => E.upgrade(S, n.id));
            $('removeMachine').onclick = () => { if (act(() => E.remove(S, n.id))?.ok) app.unselect(); };
        }
        /** The first reason that is true now: a machine that stands, then files sent back, then a queue, and only then the praise. */
        function pulse(S, m, reading) {
            const stands = reading.find(v => v.kind === 'blocked'), back = [...S.quarantine].reverse().find(p => p.why), crowd = [...S.nodes].sort((a, b) => b.queue.length - a.queue.length)[0];
            const why = stands ? stands.name + ': ' + stands.reason : back ? 'Файл №' + back.id + ' вернулся: ' + back.why : crowd.queue.length > 8 ? 'Копится перед ' + R.name(crowd.type) + '. Посмотри, что задерживает следующую машину.' : S.total.auto ? 'Каждый готовый результат прошёл свою цепочку.' : 'Пока ни одного автоматического результата. Сначала собери первую цепь.';
            renderHTML('diagnosis', `<p class="${stands || back ? 'stuck' : ''}">${esc(why)}</p>${stat('В работе и ожидании', m.queue)}${stat('Возвратов на доработку', S.quarantine.length)}${stat('Принято с попыток', m.accuracy === null ? '—' : m.accuracy + '%')}${stat('Ср. путь готового файла', m.latency.toFixed(1) + ' с')}${stat('Потрачено на обработку', S.total.cost + ' ¤')}`);
            $('rework').hidden = !S.quarantine.length; $('rework').textContent = 'Вернуть ' + S.quarantine.length + ' на вход';
            renderHTML('log', S.log.map(l => `<p>${esc(l.text)}</p>`).join(''));
        }
        const RANK = ['blocked', 'busy', 'downstream', 'disconnected'];
        /** «Где тормозит?»: the table of the busy and the standing. */
        function heat(S, reading) {
            app.view.pulse = reading;
            $('advancedTools').hidden = !app.lab && !app.preview && !S.total.auto;
            $('heatLegend').hidden = !app.view.heat; $('heatButton').classList.toggle('active', !!app.view.heat); $('heatButton').setAttribute('aria-pressed', String(!!app.view.heat));
            if (app.layout) chooser(S);
            const serious = reading.filter(v => RANK.includes(v.kind) && (v.kind === 'blocked' || !['in', 'out'].includes(v.type))).sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind));
            renderHTML('pulseList', app.view.heat ? `<div class="section-title">Где теряется время</div><p class="small">Наблюдение за последними 12 игровыми секундами. Это подсказка, а не доказательство единственного узкого места.</p>${serious.slice(0, 4).map(v => `<button class="pulse-card ${v.kind}" data-inspect="${v.id}"><strong>${esc(v.name)} <span>${ru(v.utilization)}% работы</span></strong><small>${esc(v.reason)}</small></button>`).join('') || '<p class="small">Явных задержек сейчас не видно. Дай потоку поработать.</p>'}` : '');
            each('pulseList', '[data-inspect]', b => b.onclick = () => { app.select(b.dataset.inspect); app.render(true); $('inspector').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
            const v = reading.find(v => v.id === app.selected);
            renderHTML('machinePulse', v ? `<p>${v.utilization === null ? '' : `За 12 секунд: в работе <b>${v.utilization}%</b>, стоит с файлом <b>${v.blocked}%</b>. `}${esc(v.kind === 'blocked' ? v.tip : v.reason + ' ' + v.tip)}</p>` : '');
        }
        /** On a phone a machine is chosen from the list: a finger is wider than a machine. */
        function chooser(S) {
            const linking = app.tool === 'link', twins = n => S.nodes.filter(x => x.type === n.type);
            renderHTML('nodeChooser', `<label class="qq-node-label">${linking ? (app.linkFrom ? 'Линия: получатель' : 'Линия: источник') : 'Выбрать машину'}<select id="qqNodeChoice" aria-label="Выбрать машину"><option value="">Весь цех</option>${S.nodes.map(n => `<option value="${esc(n.id)}">${esc(D.machines[n.type].name)}${twins(n).length > 1 ? ' · ' + (twins(n).indexOf(n) + 1) : ''}</option>`).join('')}</select></label>`);
            const choose = $('qqNodeChoice'); choose.value = linking ? '' : app.selected || '';
            choose.onchange = event => { if (E.get(app.S, choose.value)) app.onNode(choose.value, event); else { app.select(null); app.render(true); } };
        }
        function scene(S) {
            if (app.tab === 'yard') {
                renderHTML('sceneActions', `<div class="section-title">Сделай место своим</div>${D.decor.map(d => `<div class="scene-action"><strong>${d.name}</strong><p>${d.desc}</p><button class="secondary full" data-decor="${d.id}" ${S.decor.includes(d.id) ? 'disabled' : ''}>${S.decor.includes(d.id) ? 'Уже построено' : 'Построить · ' + d.cost + ' ¤'}</button></div>`).join('')}`);
                each('sceneActions', '[data-decor]', b => b.onclick = () => act(() => E.decorate(S, b.dataset.decor)));
            }
            else if (app.tab === 'town') {
                renderHTML('sceneActions', '<div class="section-title">Заглянуть к соседям</div><div class="neighbor-shortcuts">' + [0, 1, 2, 3].map(ch => '<button class="secondary" data-neighbor="' + ch + '">' + esc(D.contracts[ch].client) + '</button>').join('') + '</div>');
                each('sceneActions', '[data-neighbor]', b => b.onclick = () => app.book.neighbor(+b.dataset.neighbor));
            }
            else renderHTML('sceneActions', '');
        }
        /** The words under the map: the chosen tool first, then the next step. The same step is marked on the floor. */
        function field(S, step) {
            const own = !app.lab && !app.preview && S.mode === 'campaign' && app.tab === 'factory';
            app.view.lines = own ? g.WorkshopAdvice.route(S) : S.links; app.view.hint = !own ? null : step.hidden ? { kind: 'riddle', of: step.kind, node: step.lone } : step; // of a riddle the floor shows only the machine it asks about
            $('mapCaption').textContent = app.preview ? 'ДЕМОНСТРАЦИЯ · ТВОЙ ПРОГРЕСС НЕ МЕНЯЕТСЯ' : app.tab === 'town' ? 'ГОРОД ПОМНИТ ДОБРЫЕ ДЕЛА' : app.tab === 'yard' ? 'ДОМА ХОРОШО' : 'МАСТЕРСКАЯ';
            const words = app.toolWords(), { layout } = app, n = layout && !layout.wide && E.get(S, app.selected), line = (title, text) => `<b>${esc(title)}.</b> ${esc(text)}`;
            const said = own && layout?.wide && layout.page === 'task'; // the same words stand beside the floor
            if (!app.lab) renderHTML('mapMessage', words ? esc(words) : said ? '' : n ? line(D.machines[n.type].name, (R.trouble(S, n) || n.status + '.') + ' Подробнее — «ОСМОТР».') : own ? line(step.title, step.text) : S.paused ? 'Пауза. Можно спокойно перестроить цех.' : 'Нажми на машину, чтобы понять её работу. Зажми её и протяни к другой — получится линия.');
        }
        function render() {
            const { S, lab } = app, step = app.guide(), m = E.metrics(S), reading = E.diagnose(S);
            if (!app.preview && S.mode === 'campaign') g.PythonioHost?.orderActive(S.chapter);
            document.body.classList.toggle('first-contract', !app.preview && S.mode === 'campaign' && S.chapter === 0 && !S.claimed.length);
            app.layout?.call(app.pane(step), app.asks(step)); field(S, step); order(S, E.contract(S), step); numbers(S, m); hands(S); tools(S, step); board(S, step); machine(S); pulse(S, m, reading); heat(S, reading); scene(S);
            app.labUI.render(lab);
        }

        // ---- the words of the board
        const setPart = (part, value) => app.applyWord({ part, value: value || null }, { kind: 'rule', row: app.row, part });
        function pickWord(hit) {
            app.openModal(`<div class="eyebrow">СТРОКА ${hit.row + 1} · ПРАВИЛО МЕНЯЕТ МИР</div><h2>${hit.part === 'condition' ? 'Что пришло?' : 'Что сделать?'}</h2><p>Полное правило действует сразу. Неполное — не действует.</p><div class="buttons">${words(app.S, hit.part).map(([v, l]) => `<button class="secondary" data-pick="${v}">${l}</button>`).join('')}<button class="secondary danger" data-pick="">Убрать слово</button></div>`);
            each('modalContent', '[data-pick]', b => b.onclick = () => { app.closeModal(); app.applyWord({ part: hit.part, value: b.dataset.pick || null }, hit); });
        }
        function bind() {
            for (const part of PARTS) $(part).onchange = () => setPart(part, $(part).value);
            $('clearRule').onclick = () => act(() => E.rule(app.S, app.row, null, null));
        }
        return { render, bind, pickWord };
    }
    g.WorkshopPanels = { mount };
})(globalThis);
