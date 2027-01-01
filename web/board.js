function toHex(el,n){
  const row=Math.floor(n/9);
  el.style.left=100*((n%9)+.5+(row%2)*.5)/9.5+'%';
  el.style.top=100*(.5+.75*row)/5.5+'%';
}
function setupBoard(){
  const board=$('#board');
  for(let n=0;n<63;n++){
    const el=document.createElement('button');el.id='cell'+n;el.className='hex';toHex(el,n);
    el.onclick=()=>playerTurn(n);el.onpointerleave=el.onblur=clearTip;
    el.onpointerenter=el.onfocus=()=>{
      if(dialog||busy)return;
      const b=army(),i=[0,1,2,3].find(v=>b[v]===n&&b[v+4]>0);
      if(i===undefined)return;
      const a=i===0?'Удар мечом':i===1?allies[companion].skill:i===2?'Укус':'Каменный кулак';
      const dmg=[8+b[11],w.fight_ally_power(companion)+b[11],7+b[12],9+b[12]][i];
      const prediction=w.fight_preview(B,n);
      const shield=i!==3?'':!b[12]?'<br>Броня · −2 от стрел':b[6]>0?'<br>Ледяной щит · −5 от стрел':'';
      const roots=i>1&&b[15]===i?'<br>Корни · движение недоступно':'';
      let tipText=a+' · '+dmg+' урона';
      if(prediction<0)tipText='Лечение · +'+(-prediction)+' ОЗ';
      if(prediction>0)tipText='Ваш удар нанесёт '+prediction+' ед. урона<br>'+(prediction>=b[4+i]?'Смертельный удар':'Останется '+(b[4+i]-prediction)+' ОЗ');
      tooltip(el,units[i]+' · '+b[4+i]+' ОЗ',tipText+shield+roots);
    };
    board.append(el);
  }
  for(let i=0;i<4;i++){
    const t=document.createElement('div');t.className='token';t.id='u'+i;
    t.innerHTML=face(i)+'<div class="hp"></div>';board.append(t);
  }
}
function startBattle(){
  epoch++;mode='fight';busy=false;
  const begin=north()?w.fight_north:w.fight_start;
  begin(B,w.amber_attack(J),w.amber_health(J));
  w.fight_companion(B,companion);
  renderFight();save();
}
function renderFight(){
  stage.classList.add('combat');
  $('#map').hidden=true;$('#arena').hidden=false;
  const b=army(),who=b[8],turn=b[9];
  const ally=allies[companion];
  const max=[30+b[14],w.fight_ally_hp(companion)+b[14],north()?26:19,north()?44:32];
  const dmg=[8+b[11],w.fight_ally_power(companion)+b[11],7+b[12],9+b[12]];
  const icons=['swords',ally.icon,'swords','shield'];
  let queue='',canHit=false,canHeal=false;
  for(let i=0;i<4;i++){
    const t=$('#u'+i),hp=b[4+i],alive=hp>0,hint=w.fight_hint(B,b[i]);
    if(i===1)t.firstElementChild.className='tokenface p1 ally'+companion;
    t.hidden=!alive;toHex(t,b[i]);
    t.className='token'+(i>1?' red':'')+(i===who?' turn':'')+(hint===2?' target':'');
    if(hint===3)t.classList.add('healable');
    if(i>1&&b[15]===i)t.classList.add('rooted');
    if(north()&&i===3&&b[6]>0)t.classList.add('protected');
    t.querySelector('.hp').innerHTML=hp+'<i style="width:'+100*hp/max[i]+'%"></i>';
    queue+=`<div class="queueface ${!alive?'dead':i===who?'turn':''}" title="${units[i]} · ${hp} ОЗ">${face(i)}</div>`;
  }
  for(let cell=0;cell<63;cell++){
    const el=$('#cell'+cell),v=w.fight_hint(B,cell);
    const i=[0,1,2,3].find(u=>b[u]===cell&&b[u+4]>0);
    if(v===2)canHit=true;
    if(v===3)canHeal=true;
    el.className='hex '+(v===3?'heal':v===2?'hit':v===1?'free':cell===b[who]?'home':'');
    el.setAttribute('aria-disabled',v===0);
    el.setAttribute('aria-label',(v===3?'Лечение · ':v===2?'Атаковать ':v===1?'Перейти на клетку ':'Клетка ')+(i===undefined?cell+1:units[i]));
    el.tabIndex=v===0?-1:0;
  }
  const ai=who>1;
  topBar.innerHTML=`<div class="title trim">${icon('swords')}${north()?'Битва у маяка':'Битва у ворот'}</div><div class="queue trim" aria-label="Порядок ходов">${queue}</div>
    <div class="row"><div class="day trim">Раунд ${turn}</div>${tools()}</div>`;
  const sub=ai?(b[15]===who?'Корни удерживают врага на месте':'Противник обдумывает ход'):
    canHeal?'Зелёный крест лечит, красная цель получает урон':
    north()&&companion===0&&b[6]>0?'Убейте волка, чтобы снять щит стража':
    canHit?'Ударьте по цели в красной клетке или смените позицию':'Выберите бирюзовую клетку для движения';
  bottomBar.innerHTML=`<div class="roster trim"><div class="portrait">${face(who)}</div><div class="stats">
    <b>${units[who]}</b><span class="steptext">${icon('heart')}${b[4+who]} / ${max[who]} · ${icon(icons[who])}${dmg[who]}</span></div>
    <div class="divider"></div><button class="equipment" id="retreat">${icon('flag')}Отступить</button></div>
    <div class="quest trim">${icon(icons[who])}<div><b>${ai?'Ход противника':who===0?'Ваш ход · рыцарь':ally.name+' · '+ally.skill}</b><span class="sub">${sub}</span></div></div>
    ${btn('skip','Пропустить ход','cta',ai?'Ход врага…':'Пропустить ход')}`;
  $('#skip').disabled=ai||!!b[10];$('#retreat').disabled=ai||!!b[10];
  click('retreat',()=>{
    if(busy||dialog)return;
    modal('retreat',north()?'Отступить от маяка?':'Отступить от ворот?','<p>Отряд вернётся к развилке на следующий день. Обе стороны восстановят здоровье.</p><div class="actions">'+btn('cancel','Остаться','alt')+btn('leave','Отступить')+'</div>');
    click('cancel',hide);click('leave',retreat);
  });
  click('skip',()=>playerTurn(-1));bindTools();
}
function strike(before){
  const b=army();
  for(let i=0;i<4;i++){
    const dmg=before[4+i]-b[4+i];
    if(dmg===0)continue;
    if(!mobileMotion.matches&&before[8]===1&&companion!==3&&i!==1){
      const shot=document.createElement('i');shot.className='shot projectile'+companion;
      const board=$('#board'), from=$('#cell'+before[1]), target=$('#cell'+b[i]);
      const dx=target.offsetLeft-from.offsetLeft,dy=target.offsetTop-from.offsetTop;
      toHex(shot,before[1]);board.appendChild(shot);
      const angle=' rotate('+Math.atan2(dy,dx)+'rad)';
      const flight=shot.animate([{transform:'translate(0,0)'+angle},{transform:'translate('+dx+'px,'+dy+'px)'+angle}],{duration:215,easing:'ease-out'});
      flight.onfinish=()=>shot.remove();
    }
    const label=document.createElement('b');label.className=dmg<0?'hurt healed':'hurt';label.innerText=dmg<0?'+'+(-dmg):'−'+dmg;
    toHex(label,b[i]);label.onanimationend=()=>label.remove();$('#board').append(label);
    $('#u'+i).classList.add(dmg<0?'restored':'shaken');
  }
}
function step(n){
  const before=[...army()];
  if(!w.fight_step(B,n))return false;
  clearTip();renderFight();strike(before);save();
  if(north()&&before[6]>0&&!army()[6]&&army()[7]>0)notify('Ледяной щит разбит');
  return true;
}
async function advanceAI(){
  if(mode!=='fight'||busy||dialog)return;
  busy=true;
  const ver=epoch;
  while(!army()[10]&&army()[8]>1){
    await delay(mobileMotion.matches?220:690);
    if(ver!==epoch)return;
    if(!step(-2))break;
  }
  if(army()[10]){
    await delay(460);if(ver!==epoch)return;
    busy=false;resultScreen();
  }else busy=false;
}
function playerTurn(n){
  if(busy||dialog||mode!=='fight'||army()[8]>1||army()[10])return;
  if(step(n))advanceAI();
  else if(n>=0)notify('Выберите подсвеченную клетку или цель');
}
function retreat(){
  mode='map';epoch++;hide();w.amber_finish(J,0);
  stage.classList.remove('combat');renderMap();save();notify('Отряд отошёл к развилке · День '+stats()[1]);
}
function resultScreen(){
  const b=army(),victory=b[10]===1;
  if(victory&&!stats()[11]){w.amber_finish(J,1);save()}
  const outcome=north()?`Кипет и ${units[1]} зажгли Северный маяк. Корабли снова могут войти в Белую бухту.`:'Отряд Кипета поднял знамя Липового дола над Чёрной цитаделью. На севере погас маяк. Пора в путь!';
  const score=north()&&stats()[13]?`<p>За два уровня · <b>${stats()[13]+stats()[11]} из 6 звёзд</b></p>`:'';
  const onward=north()?btn('replay','Ещё раз','alt')+btn('fresh','Новый поход'):
    btn('fresh','Новый поход','alt')+btn('nextLevel','К Северному маяку');
  const text=victory?
    `${icon('laurel')}<div class="stars">${'★'.repeat(stats()[11])+'☆'.repeat(3-stats()[11])}</div><p>${outcome}</p><p><b>День ${stats()[1]} · Раунд ${b[9]}</b></p>
    ${score}<div class="actions">${onward}</div>`:
    `<p>Стражи удержали ${north()?'маяк':'ворота'}. Попробуйте другую тактику или вернитесь к развилке за подкреплением.</p>
    <div class="actions">${btn('leave','К карте','alt')}${btn('retry','Повторить бой')}</div>`;
  modal('result',victory?(north()?'Маяк снова горит!':'Долина свободна!'):'Отряд разбит',text,false);
  click('nextLevel',()=>enterMap(w.amber_north));click('replay',replayNorth);
  click('fresh',reset);click('leave',retreat);click('retry',()=>{mode='map';hide();startBattle()});
}
document.addEventListener('keydown',e=>{
  if(stage.inert)return;
  if(e.key==='Escape'&&dialog&&dialog!=='result'){hide();return}
  if(dialog&&e.key==='Tab'){
    const items=[...panel.querySelectorAll('button:not(:disabled), a[href]')];
    const index=items.indexOf(document.activeElement);
    const next=(index+(e.shiftKey?-1:1)+items.length)%items.length;
    items[next]?.focus();e.preventDefault();return;
  }
  if(e.code==='Space'&&!dialog&&!busy&&!e.repeat){
    e.preventDefault();if(mode==='map')endDay();else playerTurn(-1);
  }
});
load();
if(north()){
  $('#loading').classList.add('north');
  $('#loadingTitle').textContent=chapters[1];
}
if(mode==='fight'){
  $('#loading').classList.add('battle');
  $('#loadingStatus').textContent='Загрузка поля боя…';
}
function prepareScene(){
  setupMap();setupBoard();
  if(mode==='fight')renderFight();else renderMap();
}
function resumeScene(){
  if(mode==='fight'){
    if(army()[10])resultScreen();else advanceAI();
  }else if(stats()[0]===12)encounter();
}
