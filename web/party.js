'use strict';
// IDs are shared by the save format, portrait sheets and Blood battle rules.
const allies=[
  {name:'Эфрейя',role:'Лучница',icon:'bow',skill:'Дальний выстрел',
   text:'Стреляет на 7 клеток. Вплотную к противнику теряет 3 единицы урона. Держите её за спиной Кипета.'},
  {name:'Медианн',role:'Маг',icon:'fire',skill:'Огненный шар',
   text:'Пробивает каменную броню и ледяной щит. Огонь наносит полный урон даже в упор.'},
  {name:'Беатвичи',role:'Жрица-эльфийка',icon:'sunheal',skill:'Дар света',
   text:'Атакует светом или лечит. Выберите зелёный крест в радиусе 5 клеток, чтобы вернуть себе или союзнику до 9 ОЗ.'},
  {name:'Гримг',role:'Воин',icon:'axe',skill:'Удар секирой',
   text:'Крепкий боец ближнего боя. Сам подходит к цели и тратит последний шаг на удар тяжёлой секирой.'},
  {name:'Пеллата',role:'Маг-эльфийка',icon:'roots',skill:'Цепкие корни',
   text:'Корни удерживают врага на месте в его следующий ход. Он по-прежнему может атаковать соседнюю клетку.'},
  {name:'Деус',role:'Рыцарь смерти',icon:'soulblade',skill:'Жатва душ',
   text:'Каждым ударом клинка вытягивает силы из врага и восстанавливает себе до 4 ОЗ.'},
  {name:'Палогач',role:'Паладин-дреней',icon:'sunhammer',skill:'Свет клятвы',
   text:'Удар молота возвращает до 4 ОЗ соратнику, потерявшему больше всего здоровья. Себя паладин не лечит.'},
  {name:'Сильвия',role:'Тёмная охотница',icon:'shadowbow',skill:'Теневой выстрел',
   text:'Стрела тени пробивает броню и щит. Если у врага осталось не больше половины здоровья, наносит ещё 4 урона.'}
];
// Slots 2 and 3 belong to the enemies even in saves from the first edition.
const friendSlots=[1,4,5,6];
let party=[0],partyFromGate=false;
const enemy=i=>i===2||i===3;
const allyId=i=>party[friendSlots.indexOf(i)];
const turnOrder=(ids=party)=>[0,...friendSlots.slice(0,ids.length),2,3];
const partyNames=()=>party.map(id=>allies[id].name).join(', ');
function validParty(ids){
  return Array.isArray(ids)&&ids.length>=1&&ids.length<=friendSlots.length&&new Set(ids).size===ids.length&&
    ids.every(id=>Number.isInteger(id)&&id>=0&&id<allies.length);
}
function selectParty(ids){
  party=ids.slice();
  friendSlots.forEach((unit,index)=>units[unit]=allies[party[index]]?.name);
}
function allyFace(id){return `<span class="tokenface p1 ally${id}${id>=5?' recruit':''}"></span>`}
function partyButton(){
  return `<button id="party" class="equipment" aria-haspopup="dialog" title="Спутники Кипета · ${partyNames()}" aria-label="Отряд. ${partyNames()}. Выбрать спутников">
    <span class="ally-mini">${allyFace(party[0])}<small>${party.length}/4</small></span>Отряд</button>`;
}
function chooseAlly(){
  if(mode!=='map'||busy||(dialog&&dialog!=='encounter'))return;
  partyFromGate=dialog==='encounter';
  const draft=party.slice();
  const faces=allies.map((ally,i)=>`<button type="button" class="ally-option" id="ally${i}" aria-label="${ally.name}, ${ally.role}">
    <span class="ally-photo">${allyFace(i)}<span class="order"></span></span><b>${ally.name}</b></button>`).join('');
  modal('party','Спутники Кипета',`<div class="party">
    <div class="candidates">
      <div class="party-summary"><b id="partyCount"></b><span id="partyHint" role="status"></span></div>
      <div class="ally-list" role="group" aria-label="Выберите от одного до четырёх спутников">${faces}</div>
    </div>
    <div id="dossier" aria-live="polite"></div>
    <div class="actions">${btn('cancel','Отмена','alt')}${btn('pickAlly','Собрать отряд')}</div>
  </div>`);
  function preview(id){
    const ally=allies[id],hp=w.fight_ally_hp(id)+w.amber_health(J),attack=w.fight_ally_power(id)+w.amber_attack(J);
    $('#dossier').innerHTML=`<div class="profile"><span class="ally-photo">${allyFace(id)}</span>
      <div><b>${ally.name}</b><span>${ally.role}</span></div></div>
      <div class="attributes">
        <span>${icon('heart')}ОЗ <b>${hp}</b></span><span>${icon('swords')}Урон <b>${attack}</b></span>
        <span>${icon('bow')}Дальность <b>${w.fight_ally_range(id)}</b></span><span>${icon('boot')}Ход <b>${w.fight_ally_stride(id)}</b></span>
      </div>
      <div class="skill">${icon(ally.icon)}<b>${ally.skill}</b></div><p>${ally.text}</p>`;
  }
  function update(full=false){
    $$('.ally-option').forEach((el,i)=>{
      const order=draft.indexOf(i)+1;
      el.setAttribute('aria-pressed',String(order>0));
      el.querySelector('.order').textContent=order||'';
      el.setAttribute('aria-label',allies[i].name+', '+allies[i].role+(order?', в отряде под номером '+order:''));
    });
    $('#partyCount').textContent=`В отряде · ${draft.length}/4`;
    $('#partyHint').textContent=full?'Сначала уберите одного из спутников':
      !draft.length?'Выберите хотя бы одного спутника':'Порядок выбора задаёт очерёдность ходов';
    $('#pickAlly').disabled=!draft.length;
  }
  allies.forEach((_,i)=>{
    const el=$('#ally'+i);
    el.onfocus=()=>preview(i);
    el.onpointerenter=e=>{if(e.pointerType==='mouse')preview(i)};
    el.onclick=()=>{
      preview(i);
      const index=draft.indexOf(i);
      if(index!==-1)draft.splice(index,1);
      else if(draft.length===friendSlots.length){update(true);return}
      else draft.push(i);
      update();
    };
  });
  update();
  $('#ally'+draft[0]).focus({preventScroll:true});
  click('cancel',hide);
  click('pickAlly',()=>{
    if(!validParty(draft))return;
    selectParty(draft);
    save();
    $('#party').outerHTML=partyButton();
    click('party',chooseAlly);
    if(!partyFromGate)priorFocus=$('#party');
    hide();
  });
}
function battleHelp(){
  const armor=gardens()?gardenBattleHelp():crown()?crownBattleHelp():north()?'Пока жив полярный волк, ледяной щит поглощает до 5 единиц урона от обычных стрел.':'Каменная броня стража поглощает 2 единицы урона от обычных стрел.';
  const skills=party.map(id=>`<p class="left"><b>${allies[id].name} · ${allies[id].skill}</b>. ${allies[id].text}</p>`).join('');
  return `<p class="left">Первым ходит <b>Кипет</b>, затем спутники в порядке выбора и противники. Бирюзовые клетки доступны для движения, красные цели можно атаковать. Кипет проходит до трёх клеток, тратя на удар последний шаг.</p>
    ${skills}<p class="left">${armor} Для победы одолейте обоих врагов.</p>`;
}
