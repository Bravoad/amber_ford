'use strict';
// Indices are shared by the save format, portrait sheet and Blood battle rules.
const allies=[
  {name:'Эфрейя',role:'Лучница',icon:'bow',skill:'Дальний выстрел',
   text:'Стреляет дальше всех. Вплотную к противнику теряет 3 единицы урона. Держите её за спиной Кипета.'},
  {name:'Медианн',role:'Маг',icon:'fire',skill:'Огненный шар',
   text:'Пробивает каменную броню и ледяной щит. Огонь наносит полный урон даже в упор.'},
  {name:'Беатвичи',role:'Жрица-эльфийка',icon:'sunheal',skill:'Дар света',
   text:'Атакует светом или лечит себя либо Кипета. Нажмите на зелёный крест в радиусе 5 клеток, чтобы вернуть до 9 ОЗ.'},
  {name:'Гримг',role:'Воин',icon:'axe',skill:'Удар секирой',
   text:'Крепкий боец ближнего боя. Сам подходит к цели и тратит последний шаг на удар тяжёлой секирой.'},
  {name:'Пеллата',role:'Маг-эльфийка',icon:'roots',skill:'Цепкие корни',
   text:'Корни удерживают врага на месте в его следующий ход. Он по-прежнему может атаковать соседнюю клетку.'}
];
let companion=0,partyFromGate=false;
function allyFace(id){return `<span class="tokenface p1 ally${id}"></span>`}
function selectAlly(id){
  companion=id;
  units[1]=allies[id].name;
}
function partyButton(){
  return `<button id="party" class="equipment" aria-haspopup="dialog" title="Спутники Кипета · ${units[1]}" aria-label="Отряд. ${units[1]}. Выбрать спутника">
    <span class="ally-mini">${allyFace(companion)}</span>Отряд</button>`;
}
function chooseAlly(){
  if(mode!=='map'||busy||(dialog&&dialog!=='encounter'))return;
  partyFromGate=dialog==='encounter';
  let choice=companion;
  const faces=allies.map((ally,i)=>`<button type="button" class="ally-option" id="ally${i}" aria-label="${ally.name}, ${ally.role}">
    <span class="ally-photo">${allyFace(i)}</span><b>${ally.name}</b></button>`).join('');
  modal('party','Спутники Кипета',`<div class="party">
    <div class="ally-list" role="group" aria-label="Выберите одного спутника">${faces}</div>
    <div id="dossier" aria-live="polite"></div>
    <div class="actions">${btn('cancel','Отмена','alt')}<button id="pickAlly" type="button" class="cta"></button></div>
  </div>`);
  function preview(id){
    choice=id;
    const ally=allies[id],hp=w.fight_ally_hp(id)+w.amber_health(J),attack=w.fight_ally_power(id)+w.amber_attack(J);
    $$('.ally-option').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===id)));
    $('#dossier').innerHTML=`<div class="skill">${icon(ally.icon)}<b>${ally.skill}</b><span>${ally.role}</span></div>
      <div class="attributes">
        <span>${icon('heart')}ОЗ <b>${hp}</b></span><span>${icon('swords')}Урон <b>${attack}</b></span>
        <span>${icon('bow')}Дальность <b>${w.fight_ally_range(id)}</b></span><span>${icon('boot')}Ход <b>${w.fight_ally_stride(id)}</b></span>
      </div><p>${ally.text}</p>`;
    $('#pickAlly').textContent=choice===companion?'Оставить в отряде':'Взять в отряд';
  }
  allies.forEach((_,i)=>click('ally'+i,()=>preview(i)));
  preview(choice);
  $('#ally'+choice).focus({preventScroll:true});
  click('cancel',hide);
  click('pickAlly',()=>{
    selectAlly(choice);
    save();
    const current=$('#party');
    current.outerHTML=partyButton();
    click('party',chooseAlly);
    if(!partyFromGate)priorFocus=$('#party');
    hide();
  });
}
function battleHelp(){
  const ally=allies[companion];
  const armor=north()?'Пока жив полярный волк, ледяной щит поглощает до 5 единиц урона от стрел.':'Каменная броня стража поглощает 2 единицы урона от стрел.';
  return `<p class="left">Первым ходит <b>Кипет</b>, затем ${ally.name}, волк и страж. Бирюзовые клетки доступны для движения, красные цели можно атаковать. Кипет проходит до трёх клеток, тратя на удар последний шаг.</p>
    <p class="left"><b>${ally.name} · ${ally.skill}</b>. ${ally.text}</p>
    <p class="left">${armor} Меч, секира и магия обходят защиту. Для победы одолейте обоих врагов.</p>`;
}
