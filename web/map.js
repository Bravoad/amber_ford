'use strict';
const units=['Кипет',allies[0].name,'Пепельный волк','Каменный страж'];
const chapters=['Янтарный брод','Северный маяк','Пепельная корона','Сады Луны'];
// A single WASM instance owns the rules. Pass pointers to Journey and Battle.
// Keeping one small allocation also makes partial saved battles reproducible.
const w=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(binary),c=>c.charCodeAt(0)))).exports;
w.__wasm_call_ctors();
const J=w.blood_alloc(192,16), B=J+64;
const stats=()=>new Int32Array(w.memory.buffer,J,15), army=()=>new Int32Array(w.memory.buffer,B,25);
// The first four units keep their original indices. Extra slots follow the legacy battle.
const positionOf=(b,i)=>b[i<4?i:12+i], healthOf=(b,i)=>b[i<4?4+i:15+i];
const north=()=>stats()[12]===2;
const crown=()=>stats()[12]===3;
const atPass=()=>crown()&&stats()[0]===6&&!stats()[7];
const gardens=()=>stats()[12]===4;
// Location determines which encounter to start or resume. Completed shrines stay open.
function encounterArena(j){
  if(j[0]===12)return [0,1,3,6][j[12]-1];
  if(j[12]===3&&j[0]===6&&!j[7])return 2;
  if(j[12]===4&&templeBit(j[0])&&!templeCleared(j[0],j))return j[0]===8?4:5;
  return -1;
}
const atBattle=()=>encounterArena(stats())>=0;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const stage=$('#stage'),topBar=$('#top'),bottomBar=$('#bottom'),overlay=$('#overlay'),panel=$('#panel'),hero=$('#hero'),tip=$('#tip');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const mobileMotion=matchMedia('(prefers-reduced-motion: reduce)');
let mode='map',busy=false,dialog='',priorFocus=null,epoch=0;
const saveKey='amber-ford-v1:'+location.pathname;
function save(){
  try{localStorage.setItem(saveKey,JSON.stringify({j:[...stats()],b:[...army()],mode,party}))}catch{}
}
function load(){
  w.amber_init(J);army().fill(0);
  try{
    const d=JSON.parse(localStorage.getItem(saveKey));
    if(!d||!['map','fight'].includes(d.mode)||!Array.isArray(d.j)||!Array.isArray(d.b))return;
    // The original save contains one chapter and twelve integers per struct.
    if(d.j.length===12&&d.b.length===12){d.j.push(1,0,0);d.b.push(0)}
    const legacy=d.b.length===13;
    if(legacy)d.b.push(0,0,0);
    if(d.b.length===16)d.b.push(...Array(9).fill(0));
    const choice=d.mode==='fight'?[d.b[13],...d.b.slice(22).filter(Boolean).map(v=>v-1)]:
      d.party??[d.companion??0];
    if(!validParty(choice))return;
    if(d.j.length!==stats().length||d.b.length!==army().length||![1,2,3,4].includes(d.j[12]))return;
    const volcanic=d.j[12]===3,sky=d.j[12]===4;
    if(sky&&(![0,1,6,3,7].includes(d.j[7])||d.j[0]===12&&!gardensOpen(d.j)))return;
    if(d.j[13]<0||d.j[13]>(d.j[12]-1)*3||d.j[14]<0||d.j[14]>(sky?63:volcanic?42:7)||d.j[11]<0||d.j[11]>3)return;
    if(volcanic&&[0,2,4].some(shift=>((d.j[14]>>shift)&3)>2))return;
    if(volcanic&&d.j[0]>6&&!d.j[7])return;
    if(volcanic&&d.j[0]===12&&(!(d.j[6]&(1<<8))||!(d.j[6]&(1<<11))))return;
    if(d.j.slice(8,11).some(v=>v<0||v>d.j[12]))return;
    if(![...d.j,...d.b].every(Number.isInteger)||d.j[0]<0||d.j[0]>12||d.j[1]<1||d.j[1]>99999||d.j[2]<0||d.j[2]>4)return;
    if(d.mode==='fight'){
      const order=turnOrder(choice);
      const arena=encounterArena(d.j);
      if(arena<0||d.b[12]!==arena||!order.includes(d.b[8]))return;
      if(healthOf(d.b,d.b[8])<=0||friendSlots.slice(choice.length).some(i=>healthOf(d.b,i)!==0))return;
      if(d.b.slice(22).some((v,i)=>v!==(choice[i+1]??-1)+1))return;
      if(order.some(i=>positionOf(d.b,i)<0||positionOf(d.b,i)>=63))return;
      const occupied=order.filter(i=>healthOf(d.b,i)>0).map(i=>positionOf(d.b,i));
      if(new Set(occupied).size!==occupied.length)return;
    }
    if(![0,2,3].includes(d.b[15])||d.b[14]<0||d.b[14]>(sky?38:volcanic?24:18))return;
    stats().set(d.j);army().set(d.b);mode=d.mode;
    if(legacy&&mode==='fight')army()[14]=w.amber_health(J);
    selectParty(choice);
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
  if(dialog==='party'&&partyFromGate){encounter();return}
  dialog='';overlay.hidden=true;panel.replaceChildren();
  if(priorFocus?.isConnected)priorFocus.focus({preventScroll:true});
  if(mode==='fight'&&!busy&&enemy(army()[8])&&!army()[10])advanceAI();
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
  const title=mode==='fight'?'Правила боя':stats()[12]>2?chapters[stats()[12]-1]:north()?'Два огня на берегу':'Поход к цитадели';
  const mapHelp=gardens()?gardenHelp:crown()?crownHelp:north()?
    '<p class="left">Чтобы открыть путь к маяку, посетите обе жаровни. На каждый сигнальный огонь нужно <b>2 единицы древесины</b>. На день даётся четыре шага.</p><p class="left">В кузнице можно дважды улучшить каждую вещь. Чтобы усилить броню, сначала зажгите оба огня. На рынке можно получить золото, а у горячего источника — здоровье. За победу в первые <b>5 дней</b> получите три звезды.</p>':
    '<p class="left">Кипет ведёт отряд к Чёрной цитадели. Нажмите на точку, чтобы пройти к ней по дороге и забрать находки. Каждый переход стоит один шаг из четырёх за день.</p><p class="left">Соберите обе связки брёвен слева от реки. Для ремонта моста нужно 4 единицы древесины. Посетите мельницу ради ежедневного дохода и загляните в кузницу за улучшениями. Возьмите крепость за <b>4 дня</b>, чтобы получить три звезды.</p>';
  const content=mode==='fight'?battleHelp():mapHelp+'<p class="left">Откройте <b>«Отряд»</b> и выберите до четырёх спутников Кипета. Нажмите на портрет ещё раз, чтобы убрать бойца. Чем больше отряд, тем сильнее враги.</p>';
  const guide=$('#guideLink').cloneNode(true);
  guide.removeAttribute('id');
  modal('help',title,content+'<div class="under">Пробел — '+(mode==='map'?'завершить день':'пропустить ход')+' · Esc — закрыть окно</div>'+guide.outerHTML+'<div class="actions">'+btn('ok','Понятно')+'</div>');
  click('ok',hide);
}
function restart(){
  if(busy||dialog)return;
  const prompt=stats()[12]>1?'Отряд вернётся к началу этого уровня с тем снаряжением, с которым прибыл. Звёзды прошлых уровней сохранятся.':'Прогресс текущей партии будет потерян.';
  modal('reset',stats()[12]>1?'Начать уровень заново?':'Начать новый поход?','<p>'+prompt+'</p><div class="actions">'+btn('cancel','Отмена','alt')+btn('fresh','Начать заново')+'</div>');
  click('cancel',hide);click('fresh',replay);
}
function chooseLevel(){
  if(busy||dialog)return;
  const cards=chapters.map((name,i)=>`<button id="select${i+1}" class="action chapter-card" type="button">
    <span><small>Уровень ${i+1}${stats()[12]===i+1?' · текущий':''}</small><b>${name}</b></span></button>`).join('');
  modal('levels','Выбор уровня',cards+'<p>После победы отряд берёт с собой снаряжение и звёзды. При выборе уровня здесь поход начнётся без улучшений.</p>');
  chapters.forEach((name,i)=>click('select'+(i+1),()=>{
    if(i+1===stats()[12]){hide();return}
    modal('confirm','Начать «'+name+'»?','<p>Новый уровень заменит текущее сохранение.</p><div class="actions">'+btn('cancel','Отмена','alt')+btn('confirmLevel','Начать уровень')+'</div>');
    click('cancel',hide);click('confirmLevel',()=>enterMap([w.amber_init,w.amber_start_north,w.amber_start_crown,w.amber_start_gardens][i]));
  }));
}
function reset(){enterMap(w.amber_init)}
function replay(){enterMap([w.amber_init,w.amber_retry_north,w.amber_retry_crown,w.amber_retry_gardens][stats()[12]-1])}
function enterMap(begin){
  if(!begin(J))return;
  epoch++;busy=false;mode='map';hide();army().fill(0);setupMap();
  hero.style.transition='none';renderMap();void hero.offsetWidth;hero.style.transition='';save();
}
function face(i){
  if(gardens()&&enemy(i))return courtFace(i);
  if(crown()&&enemy(i))return monsterFace(i);
  return friendSlots.includes(i)?allyFace(allyId(i)):`<div class="tokenface p${i}"></div>`;
}
const valleySites=[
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
const northSites=[
 [235,690,'Порт Белая бухта','flag','Начало похода'],
 [367,597,'Лесной склад','wood','+2 древесины','+2'],
 [464,451,'Сосновая развилка','','Путь к западному огню'],
 [238,379,'Хижина лесничего','wood','+3 древесины','+3'],
 [452,265,'Западный огонь','fire','Розжиг за 2 древесины','2 дерева'],
 [635,289,'Зимний рынок','gold','+150 золота и ещё 25 каждый день','+150'],
 [692,509,'Каменный перевал','','Дорога к восточному берегу'],
 [841,664,'Полевой лагерь','wood','+2 древесины','+2'],
 [989,774,'Восточный огонь','fire','Розжиг за 2 древесины','2 дерева'],
 [1060,437,'Развилка у скал','','Путь к маяку'],
 [1058,302,'Горячий источник','potion','+6 здоровья каждому бойцу','+6'],
 [1210,559,'Янтарный грот','amber','+3 янтаря','+3'],
 [1304,348,'Северный маяк','swords','Победите полярного волка и ледяного стража','Маяк']
];
const northRoads=[
 '', 'C286 672 291 597 367 597','C553 541 355 514 464 451',
 'C393 493 303 454 238 379','C528 382 384 389 467 319 Q490 295 452 265',
 'Q488 303 484 319 Q539 292 568 300 T635 289','C523 409 550 533 692 509',
 'C780 523 717 588 844 610 Q885 624 841 664','C973 680 815 778 989 774',
 'C809 421 896 516 974 456 Q1004 428 1060 437',
 'C1087 365 1035 383 1058 302','C1120 480 1084 568 1210 559',
 'Q1087 387 1153 395 C1217 401 1211 362 1260 371 Q1280 371 1304 348'
];
let site;
function locate(el,x,y){el.style.left=x/15.86+'%';el.style.top=y/9.92+'%'}
function isSignal(i){return north()&&(i===4||i===8)}
function signalCount(){return w.amber_flag(J,4)+w.amber_flag(J,8)}
function setupMap(){
  const winter=north(), paths=[roads,northRoads,crownRoads,gardenRoads][stats()[12]-1];
  stage.classList.toggle('north',winter);
  stage.classList.toggle('crown',crown());
  stage.classList.toggle('gardens',gardens());
  site=[valleySites,northSites,crownSites,gardenSites][stats()[12]-1];
  units[2]=winter?'Полярный волк':'Пепельный волк';
  units[3]=winter?'Ледяной страж':'Каменный страж';
  if(crown())setCrownEnemies();
  if(gardens())setGardenEnemies();
  $('#spots').replaceChildren();
  $('#signals').replaceChildren();
  if(winter)for(const [i,x,y] of [[4,452,190],[8,988,725]]){
    const flame=document.createElement('span');flame.id='fire'+i;flame.innerHTML=icon('fire');
    locate(flame,x,y);$('#signals').appendChild(flame);
  }
  $('#roads').innerHTML=site.map((s,i)=>{
    const a=site[w.amber_parent(J,i)];
    return a?`<path id="road${i}" class="road" d="M${a[0]} ${a[1]} ${paths[i]}"/>`:'';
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
  const blocked=gardens()?i===12&&!gardensOpen():crown()?(i>6&&!stats()[7]||i===12&&shardCount()<2):
    north()?i===12&&!stats()[7]:i>=6&&!stats()[7]&&stats()[4]<4;
  while(at!==i&&distance<13){
    let next=w.amber_next(J,at,i),road=w.amber_parent(J,next)===at?next:at;
    distance++;
    $('#road'+road).classList.add(distance<=steps&&!blocked?'active':'beyond');at=next;
  }
  let description=site[i][4];
  if(gardens()&&templeBit(i))description=templeCleared(i)?'Храм свободен':stats()[7]?'Победите стражей, чтобы открыть дворец':site[i][4];
  else if(crown()&&i===6)description=stats()[7]?'Перевал свободен':site[i][4];
  else if(crown()&&isShard(i)&&w.amber_flag(J,i))description='Осколок уже у вас';
  else if(stats()[12]===1&&i===6&&stats()[7])description='Переправа открыта';
  else if(isSignal(i)&&w.amber_flag(J,i))description='Сигнальный огонь горит';
  else if(w.amber_flag(J,i)&&site[i][5]&&i!==12)description=i===5?'Доход 25 золота в день':'Припасы собраны';
  const requirement=gardens()?gardenGate:crown()?crownRequirement():north()?'Сначала зажгите оба огня':'Сначала соберите 4 дерева';
  const route=distance?(blocked?requirement:distance+' очк. пути'+(distance>steps?' · идти частями':'')):'Вы здесь';
  tooltip(el,site[i][2],description+'<br>'+route);
}
function objective(pos,moves,wood,open){
  if(gardens())return gardenObjective(pos,moves);
  if(crown())return crownObjective(pos,moves,open);
  if(pos===12)return ['swords',north()?'Войти в маяк':'Войти в цитадель','Нажмите здесь, чтобы начать бой'];
  const end=!moves?'Пора завершить день':'';
  if(open)return ['swords',north()?'Освободите маяк':'Захватите цитадель',end||'Усильте отряд или идите в бой'];
  if(north())return ['fire','Сигнальные огни · '+signalCount()+'/2',end||'Посетите обе жаровни · по 2 дерева'];
  if(wood>=4)return ['bridge','Восстановите мост',end||'Нажмите на мост для переправы'];
  return ['wood','Соберите древесину · '+wood+'/4',end||'Выберите связку брёвен на карте'];
}
function renderMap(){
  stage.classList.remove('combat','pass','boss','sunTemple','moonTemple','queen','chaining');
  $('#map').hidden=false;$('#arena').hidden=true;
  const [pos,day,moves,gold,wood,crystal,,bridge,sword,armor,rune]=stats();
  locate(hero,...site[pos]);
  site.forEach((s,i)=>{
    const el=$('#spot'+i),temple=gardens()&&templeBit(i);
    const cleared=temple?templeCleared(i):crown()&&i===6?bridge:w.amber_flag(J,i)&&i!==0&&i!==12;
    if(isSignal(i)){
      $('#fire'+i).hidden=!cleared;
      el.setAttribute('aria-label',s[2]+(cleared?' зажжён':' · 2 дерева'));
    }
    const combat=i===12||temple&&!cleared||crown()&&i===6&&!bridge;
    el.className='spot'+(pos===i?' current':'')+(combat?' goal':'')+(cleared?' cleared':'');
    if(temple)el.setAttribute('aria-label',s[2]+(cleared?' · свободен':bridge?' · бой':' · '+s[4]));
    if(crown()&&isShard(i))el.setAttribute('aria-label',s[2]+(cleared?' · осколок взят':' · осколок ключа'));
    el.innerHTML=(!s[3]||cleared)?'<span class="ring"></span>':
      `<span class="disk ${i===3||i===5?'reward':''}">${icon(s[3])}</span>`+(s[5]?`<span class="loot">${s[5]}</span>`:'');
  });
  const res=(i,num,label)=>`<span title="${label}" aria-label="${label} ${num}">${icon(i)}${num}</span>`;
  const sep='<div class="divider"></div>';
  const level=stats()[12];
  topBar.innerHTML=`<button id="levels" class="title trim" aria-label="Выбор уровня. ${chapters[level-1]}" title="Выбор уровня" aria-haspopup="dialog">
      ${icon('gem')}${chapters[level-1]}<span class="chapter-label">Уровни</span><span class="chevron"></span></button>
    <div class="ledger trim">${res('gold',gold,'Золото')}${sep}${res('wood',wood,'Древесина')}${sep}${res('amber',crystal,'Янтарь')}</div>
    <div class="row"><div class="day trim">${day<100?icon('sun'):''}День ${day}</div>${tools()}</div>`;
  const [symbol,progress,sub]=objective(pos,moves,wood,bridge);
  const ready=(sword<level&&gold>=150)||(armor<level&&(bridge||level>=3)&&wood>=3)||(rune<level&&crystal>=3);
  bottomBar.innerHTML=`<div class="roster trim"><div class="portrait">${face(0)}</div><div class="stats"><b>${units[0]}</b>
    <span class="steptext">${icon('boot')}<span class="pips">${[0,1,2,3].map(i=>'<i class="'+(moves>i?'lit':'')+'"></i>').join('')}</span>${moves} / 4</span></div>${sep}
    ${partyButton()}<button class="equipment ${ready?'ready':''}" id="forge">${icon('hammer')}Кузница</button></div>
    <div class="quest trim">${icon(symbol)}<div><b>${progress}</b><span class="sub">${sub}</span></div></div>
    ${btn('end','Завершить день',moves?'cta':'cta ready',icon('moon')+'Завершить день')}`;
  click('levels',chooseLevel);click('end',endDay);click('party',chooseAlly);click('forge',forge);bindTools();
  if(atBattle()){
    const q=$('.quest');q.classList.add('gate');q.tabIndex=0;q.setAttribute('role','button');
    q.onclick=()=>{if(!dialog&&!busy)encounter()};
    q.onkeydown=e=>{if(e.key==='Enter')q.click()};
  }
}
async function animateJourney(start,end){
  if(mobileMotion.matches)return;
  const forward=w.amber_parent(J,end)===start;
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
      if(code===-1)result.push('Закончились очки хода');
      if(code===-2)result.push(north()?'Для огня нужны 2 дерева':'Для моста нужны 4 единицы древесины');
      if(code===-3)result.push('Путь к маяку закрыт · Зажгите оба огня');
      if(code===-4||code===-5)result.push(crownRequirement());
      if(code===-6)result.push(gardenGate);
      break;
    }
    const now=stats(),pos=now[0];
    if(crown()&&isShard(pos)&&now[6]!==was[6])result.push(shardCount()===2?'Ключ собран · Логово Варгоса открыто':'Первый осколок ключа найден');
    else if(isSignal(pos)&&now[6]!==was[6])result.push(now[7]?'Оба огня горят · Путь к маяку открыт':site[pos][2]+' зажжён');
    else if(now[7]!==was[7])result.push('Мост восстановлен');
    else if(now[6]!==was[6]&&site[pos][5]&&pos!==12)result.push(site[pos][4]);
    renderMap();
    await animateJourney(was[0],pos);
    if(atPass())break;
  }
  busy=false;save();
  if(atBattle())encounter();
  else if(result.length)notify(result.join(' · '));
}
function endDay(){
  if(dialog||busy||mode!=='map')return;
  clearTip();const income=w.amber_day(J);renderMap();save();
  notify('День '+stats()[1]+(income?(stats()[12]>1?' · Рынок принёс ':' · Мельница принесла ')+income+' золота':' · Запас хода восстановлен'));
}
function forge(){
  if(busy||mode!=='map')return;
  const s=stats();
  const items=[['swords','Стальное оружие','+2 к урону каждого бойца',150,'gold'],['shield','Укреплённая броня','+6 к здоровью каждого бойца',3,'wood'],['amber','Янтарная руна','+1 к урону каждого бойца',3,'amber']];
  modal('forge','Походная кузница',items.map(([ico,name,desc,cost,key],i)=>{
    const rank=s[8+i],done=rank>=s[12],locked=i===1&&!s[7]&&s[12]<3,ok=s[3+i]>=cost&&!locked;
    const price=done?'Готово':locked?(north()?'После огней':'После моста'):cost+icon(key);
    return `<button class="action" id="buy${i}" ${!ok||done?'disabled':''}>${icon(ico)}<div><b>${name}${s[12]>1?' · '+rank+'/'+s[12]:''}</b><small>${desc}</small></div><div class="price">${price}</div></button>`;
  }).join('')+`<p>Весь отряд получает +${w.amber_attack(J)} к урону и +${w.amber_health(J)} к здоровью с учётом находок.</p><div class="actions">${btn('ok','К карте')}</div>`);
  for(let i=0;i<3;i++)click('buy'+i,()=>{if(w.amber_buy(J,i)){save();renderMap();forge()}});
  click('ok',hide);
}
function encounter(){
  if(crown())setCrownEnemies();
  if(gardens())setGardenEnemies();
  const intro=gardens()?gardenBriefing():crown()?crownBriefing():north()?'Полярный волк защищает ледяного стража от стрел. Магия и удары в ближнем бою пробивают щит.':'У ворот вас ждут пепельный волк и каменный страж. Победите обоих, чтобы освободить долину.';
  modal('encounter',stats()[12]>2?site[stats()[0]][2]:north()?'Северный маяк':'Ворота цитадели',`<div class="badge"><div class="foe">${face(2)}</div><div class="foe">${face(3)}</div></div>
    <p>${intro}</p>
    <button type="button" class="action" id="switchAlly" aria-haspopup="dialog">
      <span class="party-faces">${party.map(id=>`<span class="ally-mini">${allyFace(id)}</span>`).join('')}</span>
      <span><b>${partyNames()}</b><small>Спутники Кипета · ${party.length}/4</small></span><span class="price">Сменить</span>
    </button>
    <p><b>Усиления отряда</b> · +${w.amber_attack(J)} к урону, +${w.amber_health(J)} к здоровью</p>
    <div class="actions">${btn('cancel','К карте','alt')}${btn('engage','В бой!','cta',icon('swords')+'В бой!')}</div>`);
  click('switchAlly',chooseAlly);click('cancel',hide);click('engage',()=>{hide();startBattle()});
}
