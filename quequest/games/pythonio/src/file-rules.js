/* What a machine and an order ask of a file. One table for the refusal at a machine, the return at the end
 * and the words the player reads: every sentence says what is wrong and what to do next. */
(function (g, f) { if (typeof module === 'object' && module.exports)
    module.exports = f(require('./data.js'));
else
    g.WorkshopFileRules = f(g.WorkshopData); })(globalThis, function (D) {
    'use strict';
    // The mark on the file, the machine that puts it, the words of the return, which order asks for it. In the order of a working line.
    const STEPS = [
        ['personalized', 'template', 'нужна персонализация', (c, p) => c.personalized || c.personalizedText && p.type === 'text'],
        ['tabulated', 'table', 'нужна таблица', (c, p) => c.tabulated || c.tabulatedImage && p.type === 'image'],
        ['summarized', 'summary', 'нужна сводка'], ['checked', 'check', 'нужна проверка'], ['jsoned', 'json', 'нужен JSON'],
        ['scheduled', 'schedule', 'нужно расписание'], ['exported', 'csv', 'нужна выгрузка CSV'],
        ['idempotent', 'idempotency', 'нужен ключ операции'], ['resilient', 'retry', 'нужна политика повтора'],
        ['sent', 'api', 'нужна отправка в API'], ['emailed', 'mail', 'нужна отправка email'],
        ['monitored', 'monitor', 'нужна запись в журнале'], ['foldered', 'folder', 'нужно разложить по папкам']
    ];
    // A machine and the marks it needs on a file before it starts. «order» marks matter only when the file's own order asks for them.
    const BEFORE = {
        summary: [['tabulated']], csv: [['tabulated'], ['summarized', 'order'], ['checked', 'order']],
        api: [['checked'], ['jsoned', 'order']], retry: [['checked']], idempotency: [['checked']],
        mail: [['personalized', 'order'], ['checked']]
    };
    const LACK = { tabulated: 'Строк таблицы ещё нет.', summarized: 'Итогов ещё нет.', checked: 'Файл не проверен.', jsoned: 'Этот API принимает JSON.', personalized: 'В письме нет имени.' };
    const MARKS = STEPS.map(s => s[0]), REMEMBERED = ['personalized', 'tabulated', 'summarized', 'checked', 'jsoned', 'scheduled', 'exported', 'foldered'];
    const maker = { image: 'photo', text: 'writer' };
    /** What a machine does, in one sentence. */
    const about = type => D.machines[type].detail.split('. ')[0].replace(/\.$/, '') + '.';
    const name = type => '«' + D.machines[type].name + '»', order = p => D.contracts[Math.min(p.contract, D.contracts.length - 1)] || {};
    const wants = (p, [mark, , , rule]) => { const c = order(p); return Boolean(rule ? rule(c, p) : c[mark]); };
    const machineOf = mark => STEPS.find(s => s[0] === mark)[1];

    const wrong = why => ({ machine: null, why }), after = (type, why) => ({ machine: type, why: why + ' Сначала ' + name(type) + ', потом сюда.' });
    /** What stops this file at this machine: { machine that must come first or null for a wrong kind of file, why } or null. */
    function obstacle(type, p) {
        if (type === 'photo') return p.type === 'image' ? null : wrong('Пришёл текст. Нужна другая ветка.');
        if (type === 'writer') return p.type === 'text' ? null : wrong('Пришло фото. Нужна другая ветка.');
        if (['in', 'out', 'router', 'buffer', 'cache'].includes(type)) return null;
        if (!p.prepared && (type !== 'folder' || order(p).foldered)) return after(maker[p.type], 'Приехал сырой файл.');
        if (type === 'template' && p.type !== 'text') return wrong('Приехало фото, а имя подставляют в текст. Фото веди мимо.');
        if (type === 'table' && p.type !== 'image') return wrong('Приехал текст, а в таблицу идут чеки с фото. Текст веди мимо.');
        if (['summary', 'csv'].includes(type) && p.type !== 'image') return wrong('Приехал текст, а здесь нужны строки таблицы из чеков. Эту линию убери.');
        if (type === 'monitor' && !p.sent && !p.emailed) return { machine: order(p).emailed ? 'mail' : 'api', why: 'Наружу ещё ничего не ушло. Журнал ставь после ' + name('api') + ' или ' + name('mail') + '.' };
        for (const [mark, when] of BEFORE[type] || [])
            if (!p[mark] && (!when || wants(p, STEPS.find(s => s[0] === mark)))) return after(machineOf(mark), LACK[mark]);
        return null;
    }
    /** Why this machine will not take this file, or null. */
    const refusal = (type, p) => obstacle(type, p)?.why || null;
    /** The outside service answers with a failure: the safety that is missing before the API, { machine, why } or null. */
    function apiFault(p) {
        const c = order(p);
        if (c.resilient && !p.resilient) return { machine: 'retry', why: 'API ответил ошибкой 503. Поставь ' + name('retry') + ' перед ним.' };
        if (c.ambiguous && !p.idempotent) return { machine: 'idempotency', why: 'Ответ API потерялся, повтор без ключа задвоит операцию. Поставь ' + name('idempotency') + ' перед ним.' };
        return null;
    }
    /** The first thing the order still wants from the file: { machine, words } or null. */
    function missing(p) {
        if (!p.prepared) return { machine: maker[p.type], words: 'файл не обработан' };
        const step = STEPS.find(s => wants(p, s) && !p[s[0]]) || (p.defect ? STEPS.find(s => s[0] === 'checked') : null);
        return step ? { machine: step[1], words: step[2] } : null;
    }
    /** The words of a return. has(type): does such a machine stand on the floor. */
    function returnWords(p, has) {
        const m = missing(p);
        return m && m.words + (has(m.machine) ? '. ' + name(m.machine) + ' в цехе есть, но файл прошёл мимо: проведи путь через неё, прямую линию в «Готово» убери'
            : '. Поставь ' + name(m.machine) + ' перед «Готово»');
    }
    /** By hand a file is made and checked, nothing more: what the order wants beyond that, or null. */
    const byHand = p => { const m = missing({ ...p, prepared: true, checked: true, defect: false }); return m && 'Руками этот заказ не сдать: нужна машина ' + name(m.machine) + '.'; };
    /** Is the remembered result enough for the order of this file. */
    const covers = (m, p) => Boolean(m) && STEPS.every(s => !REMEMBERED.includes(s[0]) || !wants(p, s) || m[s[0]]);
    const remember = p => Object.fromEntries(REMEMBERED.map(k => [k, Boolean(p[k])]));
    /** A returned file starts the way from the beginning: no marks, a fresh trace. */
    function wipe(p) {
        p.target = null;
        for (const k of ['prepared', 'cached', 'old', 'apiFailed', ...MARKS]) if (k in p) p[k] = false;
        if (p.trace) p.trace = [p.trace[0] || 'Приём файлов', 'Вернулось на вход'];
        return p;
    }
    /** Why the machine stands, for the card, the map, the pulse and the diagnosis. The sign outlives the file it was put for. */
    const SIGN = 20, CALM = /^(Ожидает файл|Обрабатывает|Передал|Следующая машина заполнена|Запрос не прошёл)/;
    const stands = n => Boolean(n.queue.length || n.active) && !CALM.test(n.status);
    const trouble = (s, n) => n.sign && s.time - n.sign.t < SIGN ? n.sign.why : stands(n) ? n.status : null;
    return { STEPS, MARKS, maker, name, about, order, wants, obstacle, refusal, apiFault, missing, returnWords, byHand, covers, remember, wipe, stands, trouble };
});
