'use strict';
const units=['Кипет','Линн','Пепельный волк','Каменный страж'];
// A single WASM instance owns the rules. Pass pointers to Journey and Battle.
// Keeping one small allocation also makes partial saved battles reproducible.
const w=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(binary),c=>c.charCodeAt(0)))).exports;
w.__wasm_call_ctors();
const J=w.blood_alloc(128,16), B=J+64;
const stats=()=>new Int32Array(w.memory.buffer,J,12), army=()=>new Int32Array(w.memory.buffer,B,12);
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const stage=$('#stage'),topBar=$('#top'),bottomBar=$('#bottom'),overlay=$('#overlay'),panel=$('#panel'),hero=$('#hero'),tip=$('#tip');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const mobileMotion=matchMedia('(prefers-reduced-motion: reduce)');
let mode='map',busy=false,dialog='',priorFocus=null,epoch=0;
const saveKey='amber-ford-v1:'+location.pathname;
function save(){
  try{localStorage.setItem(saveKey,JSON.stringify({j:[...stats()],b:[...army()],mode}))}catch{}
}
function load(){
  w.amber_init(J);
  try{
    const d=JSON.parse(localStorage.getItem(saveKey));
    if(!d||!['map','fight'].includes(d.mode)||d.j?.length!==12||d.b?.length!==12)return;
    if(![...d.j,...d.b].every(Number.isInteger)||d.j[0]<0||d.j[0]>12||d.j[1]<1||d.j[1]>99999||d.j[2]<0||d.j[2]>4||d.b[8]<0||d.b[8]>3)return;
    if(d.mode==='fight'&&(d.j[0]!==12||d.b.slice(0,4).some(v=>v<0||v>=63)))return;
    stats().set(d.j);army().set(d.b);mode=d.mode;
  }catch{}
}
function notify(text){
  const n=document.createElement('span');n.className='notice';n.textContent=text;
  n.onanimationend=()=>n.remove();$('#notes').replaceChildren(n);
}
function tooltip(el,title,desc){
  if(busy||dialog)return;
  tip.innerHTML=`<b>${title}</b><small>${desc}</small>`;
  tip.hidden=false;
  const r=el.getBoundingClientRect(), f=stage.getBoundingClientRect();
  const x=r.left-f.left+r.width/2-tip.offsetWidth/2;
  let y=r.top-f.top-tip.offsetHeight-f.width*.009;
  if(y<f.width*.06)y=r.bottom-f.top+f.width*.008;
  tip.style.left=Math.max(6,Math.min(x,f.width-tip.offsetWidth-6))+'px';tip.style.top=y+'px';
}
function clearTip(){tip.hidden=true;$$('.road.active,.road.beyond').forEach(p=>p.setAttribute('class','road'))}
function click(id,fn){const el=$('#'+id);if(el)el.onclick=fn}
function btn(id,label,cls='cta',inner=label){return `<button type="button" class="${cls}" id="${id}" aria-label="${label}" title="${label}">${inner}</button>`}
function tools(){
  return `<div class="tools">
    ${btn('support','Поддержать','disk trim',icon('heart')+'<span>Поддержать</span>')}
    ${btn('help','Как играть','disk trim','?')}
    ${btn('again','Начать заново','disk trim','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10a8.3 8.3 0 1 1 1.7 7M4 4v6h6"/></svg>')}
  </div>`;
}
function bindTools(){click('support',support);click('help',help);click('again',restart)}
function modal(name,title,content,closable=true){
  if(!dialog)priorFocus=document.activeElement;
  dialog=name;clearTip();$('#notes').replaceChildren();
  panel.innerHTML=(closable?btn('close','Закрыть','close','×'):'')+`<h2 id="modalTitle">${title}</h2>`+content;
  overlay.hidden=false;panel.scrollTop=0;
  click('close',hide);
  if(closable)overlay.onclick=e=>{if(e.target===overlay)hide()};else overlay.onclick=null;
  const target=panel.querySelector('.cta:not(:disabled), .action:not(:disabled)')||panel.querySelector('button');target?.focus({preventScroll:true});
}
function hide(){
  dialog='';overlay.hidden=true;panel.replaceChildren();
  if(priorFocus?.isConnected)priorFocus.focus({preventScroll:true});
  if(mode==='fight'&&!busy&&army()[8]>1&&!army()[10])advanceAI();
}
function support(){
  if(busy||dialog)return;
  const link=url=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
  modal('support','СПОСОБЫ ПОДДЕРЖАТЬ МЕНЯ ФИНАНСОВО:',`
    <div class="support">
      <p><b>Отправить донат вне стримов:</b>
        ${link('https://www.donationalerts.com/r/bravoad')}</p>
      <p><b>Эксклюзивный контент:</b>
        ${link('https://boosty.to/bravoad')}</p>
    </div>
    <div class="actions">${btn('ok','Вернуться в игру')}</div>`);
  click('ok',hide);
}
function help(){
  if(busy||dialog)return;
  const chapter=mode==='map'?
   `<p class="left"><b>Рыцарь ${units[0]}</b> ведёт отряд к Чёрной цитадели. Нажмите на значок, чтобы пройти по дороге и забрать находку. Каждая точка пути стоит одно очко хода. На день даётся четыре очка.</p><p class="left">Соберите обе связки брёвен слева от реки. Ремонт моста обойдётся в 4 единицы древесины. Выберите мост или точку за рекой, чтобы отремонтировать его по пути.</p><p class="left">Посетите мельницу ради ежедневного дохода. Кнопка «Кузница» открывает улучшения. Захватите крепость за 4 дня, чтобы получить три звезды.</p>`:
   `<p class="left">Первым ходит <b>${units[0]}</b>, затем ${units[1]}, волк и страж. Порядок показан наверху. Выберите бирюзовую клетку для движения или красную цель для удара.</p><p class="left">${units[0]} ходит на 3 клетки. Удар занимает последний шаг. ${units[1]} ходит на 2 клетки или стреляет на 7. Вплотную её выстрел слабее на 3. Броня стража поглощает 2 единицы урона от стрел.</p><p class="left">Для победы одолейте обоих противников. Отступление возвращает к развилке и отнимает один день.</p>`;
  modal('help',mode==='map'?'Поход к цитадели':'Правила боя',chapter+'<div class="under">Пробел — '+(mode==='map'?'завершить день':'пропустить ход')+' · Esc — закрыть окно</div><div class="actions">'+btn('ok','Понятно')+'</div>');
  click('ok',hide);
}
function restart(){
  if(busy||dialog)return;
  modal('reset','Начать новый поход?','<p>Прогресс текущей партии будет потерян.</p><div class="actions">'+btn('cancel','Отмена','alt')+btn('fresh','Начать заново')+'</div>');
  click('cancel',hide);click('fresh',reset);
}
function reset(){
  epoch++;busy=false;mode='map';hide();w.amber_init(J);army().fill(0);
  hero.style.transition='none';renderMap();void hero.offsetWidth;hero.style.transition='';save();
}
function face(i){return `<div class="tokenface p${i}"></div>`}
const site=[
 [318,687,'Липовый дол','flag','Дом отряда'],
 [413,554,'Дровосек','wood','+2 древесины','+2'],
 [549,467,'Западная развилка','','Перекрёсток дорог'],
 [345,388,'Старинный склеп','gold','+100 золота','+100'],
 [555,328,'Лесная делянка','wood','+2 древесины','+2'],
 [364,193,'Ветряная мельница','gold','+100 золота и ещё 25 каждый день','+100'],
 [786,449,'Янтарный мост','bridge','Ремонт за 4 древесины','Мост'],
 [963,467,'Лесная тропа','','Развилка у моста'],
 [1009,231,'Лесопилка','wood','+3 древесины','+3'],
 [1130,488,'Восточная развилка','','Дорога к цитадели'],
 [1127,614,'Живая вода','potion','+6 здоровья каждому бойцу','+6'],
 [1350,797,'Янтарная жила','amber','+3 янтаря','+3'],
 [1390,275,'Чёрная цитадель','swords','Победите двух стражей крепости','Цитадель']
];
const roads=['','Q358 648 413 554','C350 509 489 495 549 467','Q483 437 461 439 Q373 432 345 388','C493 423 608 391 555 328','Q476 291 404 267 Q399 223 420 233 L364 193','Q625 468 672 467 Q716 446 786 449','Q848 446 901 468 L963 467','Q1108 406 1060 381 Q978 337 1102 296 Q1082 264 1009 231','Q1043 464 1130 488','Q1193 527 1274 532 Q1320 542 1300 565 Q1218 601 1127 614','Q1157 666 1119 714 Q1166 738 1183 775 Q1175 826 1265 825 L1350 797','Q1218 434 1224 414 Q1246 389 1306 370 L1321 338 L1314 327 L1353 293 L1390 275'];
function locate(el,x,y){el.style.left=x/15.86+'%';el.style.top=y/9.92+'%'}
function setupMap(){
  $('#roads').innerHTML=site.map((s,i)=>{
    const a=site[w.amber_parent(i)];
    return a?`<path id="road${i}" class="road" d="M${a[0]} ${a[1]} ${roads[i]}"/>`:'';
  }).join('');
  site.forEach(([x,y,name],i)=>{
    const el=document.createElement('button');el.className='spot';el.id='spot'+i;locate(el,x,y);
    el.setAttribute('aria-label',name);el.onclick=()=>walk(i);
    el.onpointerenter=el.onfocus=()=>describe(el,i);el.onpointerleave=el.onblur=clearTip;$('#spots').appendChild(el);
  });
}
function describe(el,i){
  if(busy||dialog||mode!=='map')return;
  clearTip();
  let [at,,steps]=stats(),distance=0;
  const blocked=i>=6&&!stats()[7]&&stats()[4]<4;
  while(at!==i&&distance<13){
    let next=w.amber_next(at,i),road=w.amber_parent(next)===at?next:at;
    distance++;
    $('#road'+road).classList.add(distance<=steps&&!blocked?'active':'beyond');at=next;
  }
  let description=site[i][4];
  if(i===6&&stats()[7])description='Переправа открыта';
  else if(w.amber_flag(J,i)&&site[i][5]&&i!==12)description=i===5?'Доход 25 золота в день':'Припасы собраны';
  if(i===12)description='Волк и каменный страж';
  const route=distance?(blocked?'Сначала соберите 4 дерева':distance+' очк. пути'+(distance>steps?' · идти частями':'')):'Вы здесь';
  tooltip(el,site[i][2],description+'<br>'+route);
}
function renderMap(){ stage.classList.remove('combat');
  $('#map').hidden=false;$('#arena').hidden=true;
  const [pos,day,moves,gold,wood,crystal,,bridge,sword,armor,rune]=stats();
  locate(hero,...site[pos]);
  site.forEach((s,i)=>{
    const el=$('#spot'+i),cleared=w.amber_flag(J,i)&&i!==0&&i!==12;
    el.className='spot'+(pos===i?' current':'')+(i===12?' goal':'')+(cleared?' cleared':'');
    el.innerHTML=(!s[3]||cleared)?'<span class="ring"></span>':
      `<span class="disk ${i===3||i===5?'reward':''}">${icon(s[3])}</span>`+(s[5]?`<span class="loot">${s[5]}</span>`:'');
  });
  const res=(i,num,label)=>`<span title="${label}" aria-label="${label} ${num}">${icon(i)}${num}</span>`;
  const sep='<div class="divider"></div>';
  topBar.innerHTML=`<div class="title trim">${icon('gem')}Янтарный брод</div>
    <div class="ledger trim">${res('gold',gold,'Золото')}${sep}${res('wood',wood,'Древесина')}${sep}${res('amber',crystal,'Янтарь')}</div>
    <div class="row"><div class="day trim">${day<100?icon('sun'):''}День ${day}</div>${tools()}</div>`;
  const progress=pos===12?'Войти в цитадель':bridge?'Захватите цитадель':wood>=4?'Восстановите мост':'Соберите древесину · '+wood+'/4';
  const sub=pos===12?'Нажмите здесь, чтобы начать бой':!moves?'Пора завершить день':bridge?'Усильте отряд или идите в бой':wood>=4?'Нажмите на мост для переправы':'Выберите связку брёвен на карте';
  const ready=(!sword&&gold>=150)||(!armor&&bridge&&wood>=3)||(!rune&&crystal>=3);
  bottomBar.innerHTML=`<div class="roster trim"><div class="portrait">${face(0)}</div><div class="stats"><b>${units[0]}</b>
    <span class="steptext">${icon('boot')}<span class="pips">${[0,1,2,3].map(i=>'<i class="'+(moves>i?'lit':'')+'"></i>').join('')}</span>${moves} / 4</span></div>${sep}
    <button class="equipment ${ready?'ready':''}" id="forge">${icon('hammer')}Кузница</button></div>
    <div class="quest trim">${icon(bridge?'swords':wood>=4?'bridge':'wood')}<div><b>${progress}</b><span class="sub">${sub}</span></div></div>
    ${btn('end','Завершить день',moves?'cta':'cta ready',icon('moon')+'Завершить день')}`;
  click('end',endDay);click('forge',forge);bindTools();
  if(pos===12){
    const q=$('.quest');q.classList.add('gate');q.tabIndex=0;q.setAttribute('role','button');
    q.onclick=()=>{if(!dialog&&!busy)encounter()};
    q.onkeydown=e=>{if(e.key==='Enter')q.click()};
  }
}
async function animateJourney(start,end){
  if(mobileMotion.matches)return;
  const forward=w.amber_parent(end)===start;
  const road=$('#road'+(forward?end:start));
  const len=road.getTotalLength(),frames=[];
  for(let i=0;i<=24;i++){
    const p=road.getPointAtLength(len*(forward?i:24-i)/24);
    frames.push({left:p.x/15.86+'%',top:p.y/9.92+'%'});
  }
  const motion=hero.animate(frames,{duration:Math.min(520,175+len*.85),easing:'ease-in-out'});
  await motion.finished;
}
async function walk(goal){
  if(busy||dialog||mode!=='map')return;
  clearTip();busy=true;
  const result=[];
  while(stats()[0]!==goal){
    const was=[...stats()],code=w.amber_travel(J,goal);
    if(code<=0){
      result.push(code===-1?'Закончились очки хода':'Для моста нужны 4 единицы древесины');break;
    }
    const now=stats(),pos=now[0];
    if(now[7]!==was[7])result.push('Мост восстановлен');
    else if(now[6]!==was[6]&&site[pos][5]&&pos!==12)result.push(site[pos][4]);
    renderMap();
    await animateJourney(was[0],pos);
  }
  busy=false;save();
  if(stats()[0]===12)encounter();
  else if(result.length)notify(result.join(' · '));
}
function endDay(){
  if(dialog||busy||mode!=='map')return;
  clearTip();const income=w.amber_day(J);renderMap();save();
  notify('День '+stats()[1]+(income?' · Мельница принесла '+income+' золота':' · Запас хода восстановлен'));
}
function forge(){
  if(busy||mode!=='map')return;
  const s=stats();
  const items=[['swords','Стальное оружие','+2 к урону каждого бойца',150,'gold'],['shield','Укреплённая броня','+6 к здоровью каждого бойца',3,'wood'],['amber','Янтарная руна','+1 к урону каждого бойца',3,'amber']];
  modal('forge','Походная кузница',items.map(([ico,name,desc,cost,key],i)=>{
    const done=s[8+i],ok=s[3+i]>=cost&&(i!==1||s[7]);
    return `<button class="action" id="buy${i}" ${!ok||done?'disabled':''}>${icon(ico)}<div><b>${name}</b><small>${desc}</small></div><div class="price">${done?'Готово':i===1&&!s[7]?'После моста':cost+icon(key)}</div></button>`;
  }).join('')+`<p>Весь отряд получает +${w.amber_attack(J)} к урону и +${w.amber_health(J)} к здоровью с учётом находок.</p><div class="actions">${btn('ok','К карте')}</div>`);
  for(let i=0;i<3;i++)click('buy'+i,()=>{if(w.amber_buy(J,i)){save();renderMap();forge()}});
  click('ok',hide);
}
function encounter(){
  modal('encounter','Ворота цитадели',`<div class="badge"><div class="foe">${face(2)}</div><div class="foe">${face(3)}</div></div>
    <p>${units[0]} и ${units[1]} добрались до ворот. Победите пепельного волка и каменного стража, чтобы освободить долину.</p>
    <p><b>Усиления отряда</b> · +${w.amber_attack(J)} к урону, +${w.amber_health(J)} к здоровью</p>
    <div class="actions">${btn('cancel','К карте','alt')}${btn('engage','В бой!','cta',icon('swords')+'В бой!')}</div>`);
  click('cancel',hide);click('engage',()=>{hide();startBattle()});
}
