# Сборка пилотов «Ночная улица» (Игры) и «Ночной стол» (Работа). Не для боя: design-preview не входит в выкладку.
# Запуск: python3 design-preview/noch-pilot/sobrat.py — пишет обе страницы рядом с собой.
import html, os
K=os.path.dirname(os.path.abspath(__file__))+"/"
JS="""<script>
/* Листание вбок: точки по числу экранов, «дальше» сдвигает на экран, в конце — в начало; петли играют только видимые */
(()=>{const d=document.getElementById('doma'),t=document.getElementById('tochki'),k=document.getElementById('dalshe');
 const n=()=>Math.max(1,Math.round(d.scrollWidth/d.clientWidth)), i=()=>Math.round(d.scrollLeft/d.clientWidth);
 const ris=()=>{const N=n();if(t.children.length!==N)t.innerHTML='<i></i>'.repeat(N);[...t.children].forEach((e,j)=>e.classList.toggle('on',j===i()));k.textContent=i()>=N-1?'‹ в начало':k.dataset.t+' ›';};
 k.dataset.t=k.textContent.replace(' ›','');k.addEventListener('click',()=>{d.scrollTo({left:i()>=n()-1?0:(i()+1)*d.clientWidth,behavior:'smooth'})});
 d.addEventListener('scroll',()=>requestAnimationFrame(ris),{passive:true});addEventListener('resize',ris);ris();
 const io=new IntersectionObserver(es=>es.forEach(e=>{const v=e.target;if(e.isIntersecting){v.preload='auto';v.play().catch(()=>{})}else v.pause()}),{root:d,threshold:.25});
 document.querySelectorAll('.doma video').forEach(v=>io.observe(v));})();
</script>"""
def okno(o,media,pervyy):
    c=o.get('c','--rozov'); t=html.escape(o['t'])
    if 'chislo' in o:
        b,i_=o['chislo']; vnutri=f'<div class="chislo" style="--kadr:url({media}/{o["kadr"]})"><b>{b}</b><i>{i_}</i></div>'
    elif 'img' in o:
        vnutri=f'<img class="naezd" src="{media}/{o["img"]}" alt="">'
    else:
        pre='metadata' if pervyy else 'none'
        vnutri=f'<video src="{media}/{o["v"]}.mp4" poster="{media}/{o["v"]}.jpg" muted loop playsinline preload="{pre}"></video>'
    if o.get('fakt'): vnutri+=f'<span class="fakt">{o["fakt"]}</span>'
    if o.get('stroyka'): vnutri+='<span class="stroyka">строится</span>'
    vnutri+='<div class="vzglyad" data-etap="2"></div>'
    if o.get('url'): kn=f'<a class="igrat" href="{o["url"]}">{o.get("kn","Играть")}</a>'
    else: kn=f'<a class="igrat" aria-disabled="true">{o.get("kn","Скоро")}</a>'
    small=f'<small>{o["dlya"]+" · " if o.get("dlya") else ""}<a href="#">подробнее</a></small>'
    cls='okno noutbuk' if o.get('noutbuk') else 'okno'
    korpus='<div class="korpus"></div>' if o.get('noutbuk') else ''
    return f'''      <article class="{cls}" style="--c: var({c})">
        <div class="vyveska">{t}</div>
        <div class="steklo">{vnutri}</div>{korpus}
        <div class="niz"><p class="glagol">{o["g"]}{small}</p>{kn}</div>
      </article>'''
def stranica(fajl,title,h1,pod,fon,media,strs,dalshe,kommentarij,ten='#07060dcc 0%, #07060d99 55%, #07060d33 100%',klass=''):
    sek=[]
    for j,(cls,zag,items) in enumerate(strs):
        z=f'      <h2 class="zagolovok-str">{zag}</h2>\n' if zag else ''
        sek.append(f'    <section class="stranitsa {cls}">\n{z}'+"\n".join(okno(o,media,j==0) for o in items)+'\n    </section>')
    out=f'''<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<!-- {kommentarij} -->
<link rel="stylesheet" href="noch-pilot.css">
</head>
<body class="{klass}">
<main class="ulitsa" style="--fon: linear-gradient(180deg, {ten}), url({media}/{fon})">
  <header class="shapka"><h1>{h1}</h1><span>{pod}</span></header>
  <div class="doma" id="doma">
{chr(10).join(sek)}
  </div>
  <nav class="dalshe" aria-label="Листать"><span class="tochki" id="tochki"></span><button id="dalshe" type="button">{dalshe} ›</button></nav>
</main>
{JS}
</body>
</html>
'''
    open(K+fajl,'w').write(out)

A='https://aka-gst.ru'
igry1=[
 dict(t='Fight Body',c='--rozov',v='fight-body',g='Подойди к груше и бей: она даёт сдачи',url=A+'/fight-body/'),
 dict(t='Pulse Arena',c='--goluboy',v='pulse-boy',g='Бой с ботами, у которых мозг мухи',url=A+'/pulse-arena/'),
 dict(t='Знаки',c='--zhyolt',v='znaki',g='Глазами ребёнка забор — не помеха'),
 dict(t='QueQuest',c='--zel',v='quequest',g='Таскай ящики — потом научи склад сам',url=A+'/quequest/'),
 dict(t='Муха',c='--fiol',v='muha-rost',g='Вырасти свою муху — и сразись с ней',url=A+'/muha/'),
]
igry2=[
 dict(t='Арена мух',c='--fiol',v='muha',g='Воздушный бой мух и пилотов',url=A+'/muha/'),
 dict(t='Техномагия',c='--lampa',v='m-technomagic',g='Смешивай стихии: жги, топи, взрывай',url=A+'/technomagic/'),
 dict(t='Claw',c='--goluboy',v='m-neon-claw',g='Крыши, катана и стражи',url=A+'/claw/'),
 dict(t='Один удар',c='--rozov',v='m-odin-udar',g='Бей в долю музыки',url=A+'/hotline-abakan/'),
 dict(t='Стелс',c='--zel',v='m-stealth',g='Беги из тюрьмы сибирской ночью',url=A+'/stealth/'),
 dict(t='Наотмашь',c='--zhyolt',v='m-worm',g='Меч на цепи: разгонись и вынеси',url=A+'/naotmash/'),
 dict(t='Стихии',c='--fiol',v='m-knb',g='Камень-ножницы-бумага со стихиями',url=A+'/stihii/'),
 dict(t='Тетколор',c='--goluboy',v='m-tetcolor',g='Цветная головоломка из 90-х',url=A+'/tetcolor/'),
 dict(t='Линии',c='--rozov',v='m-neon-lines',g='Собирай линии, пока поле не забито',url=A+'/lines/'),
]
igry3=[dict(t=t,c=c,v='m-'+v,g='Строится — играть пока нельзя',stroyka=1) for t,c,v,g in [
 ('Kinetic','--goluboy','kinetic','Гонка, где падение — часть трюка'),('Паук','--fiol','pauk','Паук плетёт и ловит'),
 ('Noxi','--rozov','noxi','Бой в тени'),('Voidwing','--zel','voidwing','Полёт между планетами'),
 ('Снос','--lampa','snos','Ломай здание по кускам'),('Black Ice','--goluboy','black-ice','Взлом на льду')]]
stranica('vitrina-ulitsa-pilot.html','Ночная улица — пилот витрины игр','Игры','ночная улица · окна живые — заходи в любое','fon-ulitsa.jpg','vitrina-ulitsa-pilot-media',
 [('s1 pyat','',igry1),('s2','Дальше по улице <small>— ещё игры</small>',igry2),('s3','Мастерская <small>— строится, честно</small>',igry3)],'дальше по улице',
 'Пилот 11.12.2026 (Рот → сайт), правка по слову Сергея «делай и почини слабые места». Не для боя. Окно ≥10% кадра; петли 4 с; .vzglyad — место под этап 2.',
 ten='#07060d55 0%, #07060d99 30%, #07060d66 70%, #07060d22 100%', klass='ulica')
D='rabota-stol-pilot-media'
stol1=[
 dict(t='Сикретики',c='--rozov',chislo=('0 слов','видит сервер из вашей переписки'),kadr='kadr-sikretiki.jpg',g='Тайная переписка на двоих',dlya='для тех, кому не всё равно, кто читает',url=A+'/sikretiki/',kn='Открыть'),
 dict(t='AshenNote',c='--lampa',v='ashennote',fakt='прочитали — и её нет',g='Ссылка с паролем сгорает после прочтения',dlya='для того, кто шлёт секреты в мессенджере',url=A+'/ashennote/',kn='Открыть'),
 dict(t='ФотоДата',c='--goluboy',v='fotodata',noutbuk=1,fakt='файлы не уходят с устройства',g='Дата съёмки у пачки фото — разом',dlya='для того, у кого перепутались даты в архиве',url='https://github.com/aka-gst/photo_meta_editer',kn='Код'),
 dict(t='Практикум LLM',c='--zel',v='praktikum-llm',fakt='что помнит и как проверить',g='Как устроен ИИ-агент — на живом примере',dlya='для разработчика, который ставит агента у себя',url=A+'/praktikum/llm/',kn='Открыть'),
 dict(t='CapaTrail',c='--zhyolt',chislo=('9 из 21','открытых MCP-серверов запускают команды'),kadr='kadr-capatrail.jpg',g='Что умеет чужой MCP-сервер — до запуска',dlya='для команд, что пускают агентов к коду',url='#napisat',kn='Доступ'),
 dict(t='Negative Control',c='--fiol',chislo=('4 из 5','шаблонов ИИ-судей приняли правдоподобную ложь'),kadr='kadr-negative.jpg',g='Ловит измеритель, который врёт',dlya='для тех, кто оценивает модели моделью',url='#napisat',kn='Доступ'),
]
stol2=[
 dict(t='ForgeLM',c='--lampa',chislo=('0,3 с','против 8 минут у модели в 4 млрд'),kadr='kadr-forgelm.jpg',g='Маленькая модель на своём железе',dlya='для задач с точным JSON',url='#napisat',kn='Доступ'),
 dict(t='Sherlock Web',c='--goluboy',chislo=('24, а не 62','ложных «находок» на несуществующем нике'),kadr='kadr-sherlock.jpg',g='Поиск по нику без выдумок',dlya='для проверок по открытым данным',url='#napisat',kn='Доступ'),
 dict(t='Local Agent Gateway',c='--zel',v='gateway',g='Своя нейросеть для обычных программ',url='https://github.com/aka-gst/local-agent-gateway',kn='Код'),
 dict(t='Psy Admin',c='--rozov',v='psy-admin',g='Голосовой администратор записывает на приём',url=A+'/psy-admin/',kn='Открыть'),
 dict(t='Макетчик',c='--zhyolt',v='maketchik',g='Схема страницы из блоков — дизайнеру',url=A+'/maketchik/',kn='Открыть'),
 dict(t='Воки-Токи',c='--fiol',v='voki-toki',g='Видеозвонки без интернета, в своей сети',url=A+'/meet/',kn='Открыть'),
 dict(t='Dharma AI',c='--goluboy',v='dharma',g='Магазин, которым управляют ИИ-агенты',url='https://dharma-ai.io',kn='Открыть'),
 dict(t='Практикум: тесты',c='--zel',v='praktikum-testing',g='Поднять нейросеть у себя и проверить',url='https://github.com/aka-gst/agent-lab/raw/main/docs/praktikum_codex_hermes_full_windows_macos_ru_v3.pdf',kn='Код'),
]
stranica('rabota-stol-pilot.html','Ночной стол — пилот вкладки «Работа»','Работа','ночной стол у того же окна · программы работают прямо здесь','fon-stol.jpg',D,
 [('s1','',stol1),('s2','Ещё на столе',stol2)],'ещё на столе',
 'Пилот 11.12.2026 (Рот → сайт), правка по слову Сергея. Не для боя. Окно ≥10% кадра; результат, а не форма: окна-числа поверх размытого кадра, AshenNote — настоящее прочтение. Ноутбук — один из предметов.',
 ten='#0a0705d9 0%, #0a0705b3 60%, #0a070566 100%')
print('ok')
