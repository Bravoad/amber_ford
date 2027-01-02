// The fourth chapter has two optional routes. A temple is won, not merely visited.
const gardenSites=[
 [214,737,'Воздушная гавань','flag','Здесь причалил отряд Кипета'],
 [313,547,'Склад кедра','wood','+12 древесины','+12'],
 [479,436,'Яблоневый сад','','Дорога к звёздной площади'],
 [193,345,'Янтарная пещера','amber','+12 янтаря','+12'],
 [498,194,'Сокровищница','gold','+250 золота','+250'],
 [498,665,'Шёлковый рынок','gold','+300 золота и ещё 25 каждый день','+300'],
 [816,435,'Звёздная площадь','','Здесь сходятся мосты к храмам'],
 [837,315,'Рассветный мост','','Дорога к храму Солнца'],
 [939,180,'Храм Солнца','sun','Дар Солнца · +2 к урону','Солнце'],
 [847,553,'Сумеречный мост','','Дорога к храму Луны'],
 [996,506,'Источник под ивой','potion','+6 здоровья каждому бойцу','+6'],
 [918,747,'Храм Луны','moon','Дар Луны · +8 ОЗ','Луна'],
 [1375,277,'Дворец Селестры','diadem','Одолейте королеву и её двойника','Селестра']
];
const gardenRoads=[
 '', 'Q252 706 221 655 Q196 583 313 547',
 'C487 513 376 477 479 436',
 'Q157 561 235 490 C304 432 106 470 224 380 Q246 359 193 345',
 'C420 367 539 358 485 307 Q411 257 498 194',
 'Q431 455 420 513 Q383 582 469 622 L498 665',
 'Q574 414 642 430 T816 435',
 'C778 372 837 369 837 315',
 'Q838 246 939 180',
 'Q869 495 847 553',
 'Q891 463 996 506',
 'C786 650 822 664 918 747',
 'C1044 427 1026 336 1176 354 Q1304 358 1375 277'
];
const gardenHelp=`<p class="left">Соберите припасы на западе. В кузнице доступны четыре ступени улучшений. На центральном острове у ивы есть источник, который даст каждому бойцу 6 ОЗ.</p>
  <p class="left">Освободите <b>оба храма</b>. Первый подарит отряду благословение до конца главы. Солнце на севере добавит 2 единицы урона, Луна на юге — 8 ОЗ. Второй храм откроет дворец. Победите Селестру за <b>7 дней</b>, чтобы получить три звезды.</p>`;
const templeBit=pos=>pos===8?1:pos===11?2:0;
const templeCleared=(pos,j=stats())=>!!(j[7]&templeBit(pos));
const gardensOpen=(j=stats())=>(j[7]&3)===3;
const atTemple=()=>gardens()&&!!templeBit(stats()[0])&&!templeCleared(stats()[0]);
const templeGift=()=>stats()[7]&4?'Дар Луны · +8 ОЗ':'Дар Солнца · +2 к урону';
const gardenGate='Сначала освободите оба храма';
function gardenObjective(pos,moves){
  const rest=moves?'':'Пора завершить день';
  if(atTemple()||pos===12)return [site[pos][3],site[pos][2],'Нажмите здесь, чтобы начать бой'];
  if(!stats()[7])return ['diadem','Выберите первый храм',rest||'Солнце даёт +2 к урону, Луна даёт +8 ОЗ'];
  if(gardensOpen())return ['diadem','Одолейте Селестру',rest||templeGift()];
  const moon=templeCleared(8);
  return [moon?'moon':'sun',moon?'Освободите храм Луны':'Освободите храм Солнца',rest||templeGift()];
}
const court=[
  {name:'Солнечный грифон',skill:'Налёт · до 4 клеток',icon:'sun'},
  {name:'Златолук',skill:'Золотая стрела · дальность 6',icon:'bow'},
  {name:'Лунная пантера',skill:'Укус · лечение до 5 ОЗ',icon:'moon'},
  {name:'Вестница гроз',skill:'Разряд · дальность 5',icon:'storm'},
  {name:'Лунный двойник',skill:'Зеркальный клинок',icon:'shield'},
  {name:'Селестра',skill:'Лунный луч · дальность 5',icon:'diadem'}
];
const courtIndex=i=>(stats()[0]===8?0:stats()[0]===11?2:4)+i-2;
function setGardenEnemies(){
  for(const i of [2,3])units[i]=court[courtIndex(i)].name;
}
function courtFace(i){
  const id=courtIndex(i);
  return `<div class="tokenface court court${id}" role="img" aria-label="${court[id].name}"></div>`;
}
function gardenBattleHelp(){
  if(stats()[0]===8)return '<b>Солнечный грифон</b> атакует с четырёх клеток. <b>Златолук</b> стреляет на шесть клеток и теряет 4 урона в упор.';
  if(stats()[0]===11)return '<b>Лунная пантера</b> возвращает себе до 5 ОЗ при каждом укусе. <b>Вестница гроз</b> бьёт молнией на пять клеток.';
  return '<b>Лунный двойник</b> вдвое снижает урон по Селестре. После его гибели королева получит +4 к урону. Каждый чётный раунд <b>Лунная цепь</b> поражает героев, стоящих рядом друг с другом. Оставляйте между бойцами хотя бы одну клетку.';
}
function gardenBriefing(){
  let extra='';
  if(atTemple())extra=!stats()[7]?site[stats()[0]][4]+' каждому бойцу до конца главы. Дар даёт только первый храм.':'После победы откроется дворец. '+templeGift()+'.';
  if(w.amber_attack(J)<10||w.amber_health(J)<24)extra+=' Перед боем загляните в кузницу.';
  return gardenBattleHelp()+(extra?'<span class="gift">'+extra+'</span>':'');
}
function templeVictory(){
  const pos=stats()[0],first=!stats()[7],s=site[pos];
  const story=first?
    `<b>${s[4]}</b> каждому бойцу до конца главы. Теперь освободите ${pos===8?'храм Луны на юге':'храм Солнца на севере'}.`:
    `Солнце и Луна снова встали на свои места. Мост ко дворцу Селестры открыт. <b>${templeGift()}</b>.`;
  modal('result',s[2]+' свободен!',`${icon(s[3])}<p>${story}</p>
    <div class="actions">${btn('continueTemple',first?'К другому храму':'Ко дворцу')}</div>`,false);
  click('continueTemple',()=>{
    if(!w.amber_finish(J,1))return;
    mode='map';epoch++;hide();army().fill(0);renderMap();save();
  });
}
function queenStatus(b,chain){
  const max=w.fight_max_hp(B,3);
  const forecast=!b[7]?'Побеждена':chain?'Лунная цепь!':'Цепь в раунде '+(b[9]+1);
  return `<div class="title trim" id="queenStatus" role="status">
    <div class="foe">${courtFace(3)}</div>
    <div class="vital"><b>Селестра</b><span>${b[7]} / ${max}</span>
      <div class="vital-bar"><i style="width:${100*b[7]/max}%"></i></div></div>
    <small>${forecast}</small>
  </div>`;
}
function chainHint(b,who){
  if(enemy(who))return 'Цепь поразит соседних бойцов в ход королевы';
  return w.fight_linked(B,who)?'Разорвите цепь! Перейдите на бирюзовую клетку':
    'Держите дистанцию. Фиолетовые клетки опасны';
}
// Draw only the edges between adjacent targets already marked by the Blood rules.
function drawLinks(b,chain){
  const layer=$('#chainLines');
  if(!chain){layer.replaceChildren();return}
  const targets=turnOrder().filter(i=>w.fight_linked(B,i)).map(i=>{
    const cell=positionOf(b,i),row=Math.floor(cell/9);
    return {x:(cell%9)*100+50+(row%2)*50,y:50+row*75};
  });
  let lines='';
  for(const [index,a] of targets.entries())for(const c of targets.slice(index+1)){
    if(Math.hypot(a.x-c.x,a.y-c.y)>101)continue;
    lines+=`<path d="M${a.x} ${a.y} L${c.x} ${c.y}"/><circle cx="${(a.x+c.x)/2}" cy="${(a.y+c.y)/2}" r="5"/>`;
  }
  layer.innerHTML=lines;
}
