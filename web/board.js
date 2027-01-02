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
      const b=army(),i=turnOrder().find(v=>positionOf(b,v)===n&&healthOf(b,v)>0);
      const danger=w.fight_danger(B,n);
      if(i===undefined){
        if(danger)tooltip(el,'Огненное дыхание','Покиньте клетку до хода Варгоса');
        return;
      }
      const a=i===0?'Удар мечом':isMage(b,i)?'Пепельная стрела · дальность 5':i===2?'Укус':i===3?(crown()?'Когти дракона':north()?'Ледяной кулак':'Каменный кулак'):allies[allyId(i)].skill;
      const dmg=w.fight_power(B,i),hp=healthOf(b,i);
      const prediction=w.fight_preview(B,n);
      const shield=i!==3||crown()?'':!b[12]?'<br>Броня · −2 от стрел':b[6]>0?'<br>Ледяной щит · −5 от стрел':'';
      const roots=enemy(i)&&b[15]===i?'<br>Корни · движение недоступно':'';
      let tipText=a+' · '+dmg+' урона';
      if(prediction<0)tipText='Лечение · +'+(-prediction)+' ОЗ';
      if(prediction>0)tipText='Ваш удар нанесёт '+prediction+' ед. урона<br>'+(prediction>=hp?'Смертельный удар':'Останется '+(hp-prediction)+' ОЗ');
      if(prediction>0&&w.fight_exposed(B,n))tipText+='<br>После удара боец окажется под огнём!';
      tooltip(el,units[i]+' · '+hp+' ОЗ',tipText+shield+roots+(danger&&!enemy(i)?'<br>Под ударом Варгоса!':''));
    };
    board.append(el);
  }
  for(let i=0;i<7;i++){
    const t=document.createElement('div');t.className='token';t.id='u'+i;
    t.hidden=true;board.append(t);
  }
}
function startBattle(){
  epoch++;mode='fight';busy=false;
  const begin=crown()?(atPass()?w.fight_pass:w.fight_crown):north()?w.fight_north:w.fight_start;
  begin(B,w.amber_attack(J),w.amber_health(J));
  w.fight_party(B,...party,...Array(friendSlots.length-party.length).fill(-1));
  renderFight();save();
}
function renderFight(){
  stage.classList.add('combat');
  $('#map').hidden=true;$('#arena').hidden=false;
  const b=army(),who=b[8],turn=b[9];
  const boss=b[12]===3;
  stage.classList.toggle('pass',b[12]===2);
  stage.classList.toggle('boss',boss);
  const ally=allies[allyId(who)],order=turnOrder();
  const weapon=ally?.icon??(isMage(b,who)?'fire':boss&&who===3?'dragon':who===3?'shield':'swords');
  let queue='',canHit=false,canHeal=false;
  for(const i of friendSlots.slice(party.length))$('#u'+i).hidden=true;
  for(const i of order){
    const t=$('#u'+i),hp=healthOf(b,i),alive=hp>0,pos=positionOf(b,i),hint=w.fight_hint(B,pos);
    t.hidden=!alive;toHex(t,pos);
    t.className='token'+(enemy(i)?' red':'')+(i===who?' turn':'')+(hint===2?' target':'');
    if(hint===3)t.classList.add('healable');
    if(enemy(i)&&b[15]===i)t.classList.add('rooted');
    if(north()&&i===3&&b[6]>0)t.classList.add('protected');
    if(!enemy(i)&&w.fight_danger(B,pos))t.classList.add('threatened');
    t.innerHTML=face(i)+'<div class="hp">'+hp+'<i style="width:'+100*hp/w.fight_max_hp(B,i)+'%"></i></div>';
    queue+=`<div class="queueface ${!alive?'dead':i===who?'turn':''}" title="${units[i]} · ${hp} ОЗ">${face(i)}</div>`;
  }
  let breath=false;
  for(let cell=0;cell<63;cell++){
    const el=$('#cell'+cell),v=w.fight_hint(B,cell);
    const i=order.find(u=>positionOf(b,u)===cell&&healthOf(b,u)>0);
    if(v===2)canHit=true;
    if(v===3)canHeal=true;
    el.className='hex '+(v===3?'heal':v===2?'hit':v===1?'free':cell===positionOf(b,who)?'home':'');
    const danger=boss&&w.fight_danger(B,cell);
    if(danger){
      breath=true;
      el.classList.add('danger');
      if(!el.firstChild)el.innerHTML=icon('fire');
    }else if(el.firstChild)el.replaceChildren();
    el.setAttribute('aria-disabled',v===0);
    el.setAttribute('aria-label',(v===3?'Лечение · ':v===2?'Атаковать ':v===1?'Перейти на клетку ':'Клетка ')+(i===undefined?cell+1:units[i])+(danger?' · огненное дыхание':''));
    el.tabIndex=v===0?-1:0;
  }
  const ai=enemy(who);
  const title=boss?dragonStatus(b):`<div class="title trim">${icon('swords')}${atPass()?'Бой за перевал':north()?'Битва у маяка':'Битва у ворот'}</div>`;
  topBar.innerHTML=`${title}<div class="queue trim" aria-label="Порядок ходов">${queue}</div>
    <div class="row"><div class="day trim">Раунд ${turn}</div>${tools()}</div>`;
  const sub=breath?(ai?'Варгос готовится выдохнуть пламя':w.fight_danger(B,positionOf(b,who))?'Уйдите с огненной клетки до хода Варгоса!':'Вы в безопасности. Избегайте клеток с огнём'):
    ai?(b[15]===who?'Корни удерживают врага на месте':'Противник обдумывает ход'):
    canHeal?'Зелёный крест лечит, красная цель получает урон':
    north()&&allyId(who)===0&&b[6]>0?'Убейте волка, чтобы снять щит стража':
    canHit&&allyId(who)===5?'Каждый удар возвращает Деусу до 4 ОЗ':
    canHit&&allyId(who)===6?'Удар лечит самого раненого соратника на 4 ОЗ':
    canHit&&allyId(who)===7?'Целям с половиной ОЗ или меньше — ещё 4 урона':
    canHit?'Ударьте по цели в красной клетке или смените позицию':'Выберите бирюзовую клетку для движения';
  bottomBar.innerHTML=`<div class="roster trim"><div class="portrait">${face(who)}</div><div class="stats">
    <b>${units[who]}</b><span class="steptext">${icon('heart')}${healthOf(b,who)} / ${w.fight_max_hp(B,who)} · ${icon(weapon)}${w.fight_power(B,who)}</span></div>
    <div class="divider"></div><button class="equipment" id="retreat">${icon('flag')}Отступить</button></div>
    <div class="quest trim${breath?' warning':''}">${icon(breath?'fire':weapon)}<div><b>${ai?'Ход противника':who===0?'Ваш ход · рыцарь':ally.name+' · '+ally.skill}</b><span class="sub">${sub}</span></div></div>
    ${btn('skip','Пропустить ход','cta',ai?'Ход врага…':'Пропустить ход')}`;
  $('#skip').disabled=ai||!!b[10];$('#retreat').disabled=ai||!!b[10];
  click('retreat',()=>{
    if(busy||dialog)return;
    modal('retreat',crown()?(atPass()?'Отступить с перевала?':'Отступить от логова?'):north()?'Отступить от маяка?':'Отступить от ворот?','<p>Отряд вернётся к развилке на следующий день. Обе стороны восстановят здоровье.</p><div class="actions">'+btn('cancel','Остаться','alt')+btn('leave','Отступить')+'</div>');
    click('cancel',hide);click('leave',retreat);
  });
  click('skip',()=>playerTurn(-1));bindTools();
}
function strike(before,fireCells){
  if(!mobileMotion.matches)for(const el of fireCells){
    el.animate([{background:'#ffef86',filter:'brightness(3)'},{background:'#ff5812',offset:.35},{}],{duration:570});
  }
  const b=army(),actor=before[8],id=allyId(actor),origin=positionOf(before,actor);
  for(const i of turnOrder()){
    const dmg=healthOf(before,i)-healthOf(b,i),cell=positionOf(b,i);
    if(dmg===0)continue;
    if(!mobileMotion.matches&&i!==actor&&(isMage(before,actor)||id!==undefined&&w.fight_ally_range(id)>1)){
      const shot=document.createElement('i');shot.className='shot projectile'+(isMage(before,actor)?'Ash':id);
      const board=$('#board'), from=$('#cell'+origin), target=$('#cell'+cell);
      const dx=target.offsetLeft-from.offsetLeft,dy=target.offsetTop-from.offsetTop;
      toHex(shot,origin);board.appendChild(shot);
      const angle=' rotate('+Math.atan2(dy,dx)+'rad)';
      const flight=shot.animate([{transform:'translate(0,0)'+angle},{transform:'translate('+dx+'px,'+dy+'px)'+angle}],{duration:215,easing:'ease-out'});
      flight.onfinish=()=>shot.remove();
    }
    const label=document.createElement('b');label.className=dmg<0?'hurt healed':'hurt';label.innerText=dmg<0?'+'+(-dmg):'−'+dmg;
    toHex(label,cell);label.onanimationend=()=>label.remove();$('#board').append(label);
    $('#u'+i).classList.add(dmg<0?'restored':'shaken');
  }
}
function step(n){
  const before=[...army()];
  const fireCells=before[8]===3&&before[12]===3?$$('.hex.danger'):[];
  if(!w.fight_step(B,n))return false;
  clearTip();renderFight();strike(before,fireCells);save();
  if(furious(army())&&!furious(before))notify('Ярость Варгоса · +4 к урону');
  if(fireCells.length)notify('Огненное дыхание!');
  if(north()&&before[6]>0&&!army()[6]&&army()[7]>0)notify('Ледяной щит разбит');
  return true;
}
async function advanceAI(){
  if(mode!=='fight'||busy||dialog)return;
  busy=true;
  const ver=epoch;
  while(!army()[10]&&enemy(army()[8])){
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
  if(busy||dialog||mode!=='fight'||enemy(army()[8])||army()[10])return;
  if(step(n))advanceAI();
  else if(n>=0)notify('Выберите подсвеченную клетку или цель');
}
function retreat(){
  mode='map';epoch++;hide();w.amber_finish(J,0);
  stage.classList.remove('combat');renderMap();save();notify('Отряд отошёл к развилке · День '+stats()[1]);
}
function resultScreen(){
  const b=army(),victory=b[10]===1;
  if(victory&&atPass()){passVictory();return}
  if(victory&&!stats()[11]){w.amber_finish(J,1);save()}
  const outcome=crown()?'Варгос пал. Кипет бросил Пепельную корону в лаву. Впервые за сотню лет над островом видны звёзды.':
    north()?'Отряд Кипета зажёг Северный маяк. Его луч выхватил из тумана остров, над которым кружит дракон.':'Отряд Кипета поднял знамя Липового дола над Чёрной цитаделью. На севере погас маяк. Пора в путь!';
  const score=stats()[13]?`<p>За поход · <b>${stats()[13]+stats()[11]} из ${stats()[12]*3} звёзд</b></p>`:'';
  const onward=crown()?btn('replay','Повторить уровень','alt')+btn('fresh','Новый поход'):
    north()?btn('fresh','Новый поход','alt')+btn('replay','Повторить','alt')+btn('nextLevel','К Пепельной короне'):
    btn('fresh','Новый поход','alt')+btn('nextLevel','К Северному маяку');
  const text=victory?
    `${icon('laurel')}<div class="stars">${'★'.repeat(stats()[11])+'☆'.repeat(3-stats()[11])}</div><p>${outcome}</p><p><b>День ${stats()[1]} · Раунд ${b[9]}</b></p>
    ${score}<div class="actions">${onward}</div>`:
    `<p>Стражи удержали ${crown()?(atPass()?'перевал':'логово'):north()?'маяк':'ворота'}. Попробуйте другую тактику или вернитесь к развилке за подкреплением.</p>
    <div class="actions">${btn('leave','К карте','alt')}${btn('retry','Повторить бой')}</div>`;
  modal('result',victory?(crown()?'Варгос повержен!':north()?'Маяк снова горит!':'Долина свободна!'):'Отряд разбит',text,false);
  click('nextLevel',()=>enterMap(north()?w.amber_crown:w.amber_north));click('replay',replay);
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
if(north()||crown()){
  $('#loading').classList.add(crown()?'crown':'north');
  $('#loadingTitle').textContent=chapters[stats()[12]-1];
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
  }else if(atBattle())encounter();
}
