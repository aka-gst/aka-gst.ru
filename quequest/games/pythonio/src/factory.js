/* The bounded crate batch of QueQuest (60 white and red crates). It borrows the engine's router, lines and interpreter. */
(function (g, f) { if (typeof module === 'object' && module.exports)
    module.exports = f(require('./floor.js'));
else
    g.WorkshopFactory = f(g.WorkshopFloor); })(globalThis, function (floor) {
    'use strict';
    const { node, get } = floor;
    const fail = message => ({ ok: false, message }), ok = (message = '', extra = {}) => ({ ok: true, message, ...extra });
    return function factory({ create, rule, setProgram, choose }) {
    // QueQuest's bounded factory order uses the same router, links, movement and
    // Python interpreter. image/text are transport types; color is its adapter.
    function createFactory() {
        const s = create(17); s.chapter = 1; s.started = true; s.coins = 1000;
        s.nodes = [node('in', 'in', 650, 710), node('left', 'photo', 240, 350), node('right', 'writer', 1120, 350)];
        s.nodes[0].queue = Array.from({length: 60}, (_,i) => ({ id:i+1, type:i%2?'text':'image', color:i%2?'red':'white', prepared:false, checked:false, target:null }));
        s.factory = { version:1, day:6, done:[], errors:[], paid:false }; return s;
    }
    function factoryRule(s, color, side) { if(!['white','red'].includes(color)||!['left','right'].includes(side))return fail('Выбери цвет и выход.'); if(s.program){s.rules[0]={condition:'image',action:s.program.table['image:0:0']};s.rules[1]={condition:'text',action:s.program.table['text:0:0']};} return rule(s, color === 'white' ? 0 : 1, color === 'white' ? 'image' : 'text', side === 'left' ? 'photo' : 'writer'); }
    function factoryProgram(s, source) {
        // Translate only the small public crate vocabulary into the interpreter's
        // existing file vocabulary. No evaluation or new Python implementation.
        const adapted = source.replace(/item\[(["'])color\1\]/g,'item["type"]').replace(/(["'])(white|red|left|right)\1/g,(_,q,v)=>q+({white:'image',red:'text',left:'photo',right:'writer'}[v])+q);
        const result = setProgram(s, adapted, ['photo', 'writer']); s.codeDraft = source; return result;
    }
    function factorySend(s, from, to, p) { s.transit.push({from,to,job:p,left:1.2,duration:1.2}); }
    function factoryManual(s, side) {
        if (!['left','right'].includes(side)) return fail('Выбери выход.');
        const p = get(s,'in').queue.shift(); if (!p) return fail('На входе пусто.');
        factorySend(s,'in',side,p); return ok('Рука перенесла ящик.');
    }
    function factoryRetry(s) { const jobs=s.factory.errors.splice(0); for(const p of jobs){p.target=null;get(s,'in').queue.push(p);} return ok('Ошибочные ящики возвращены. Исправь правило и запусти снова.'); }
    function factoryTick(s, dt) {
        if (!s.started || s.paused || !Number.isFinite(dt) || dt<=0) return;
        dt=Math.min(.1,dt); s.time+=dt;
        const arrived=[]; for(const t of s.transit){t.left-=dt;if(t.left<=0)arrived.push(t);}
        s.transit=s.transit.filter(t=>t.left>0);
        for(const t of arrived){const n=get(s,t.to);if(!n)continue;
            if(['left','right'].includes(n.id)){
                const p={...t.job,exit:n.id}; const correct=(p.color==='white'?'left':'right')===n.id;
                (correct?s.factory.done:s.factory.errors).push(p);n.done++;
                n.status=correct?'Верный выход':'ОШИБКА: чужой цвет';
            } else n.queue.push(t.job);
        }
        for(const n of s.nodes){
            if(!['in','router'].includes(n.type)||!n.queue.length)continue;
            n.factoryClock=(n.factoryClock||0)+dt;if(n.factoryClock<.45)continue;n.factoryClock=0;
            const p=n.queue[0],c=choose(s,n,p);
            if(!c.node){n.status=c.reason;continue;}
            p.target=c.target||null;n.queue.shift();factorySend(s,n.id,c.node.id,p);n.status='Передал ящик';
        }
    }
    return { createFactory, factoryRule, factoryProgram, factoryManual, factoryRetry, factoryTick };
    };
});
