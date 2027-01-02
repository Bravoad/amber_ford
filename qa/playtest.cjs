const assert = require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
   const errors=[];
   const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
   p.setDefaultTimeout(8000);
   p.on('pageerror',e=>errors.push(String(e)));
   const click=s=>p.locator(s).click(), wait=t=>p.waitForTimeout(t);
   const idle=()=>p.waitForFunction(()=>!busy);
   const locationState=()=>p.evaluate(()=>[...stats()]);
   const battleState=()=>p.evaluate(()=>[...army()]);
   const walkTo=async i=>{await click('#spot'+i);await idle()};
   const shot=async n=>{await wait(300);if(process.env.AMBER_SHOTS)await p.screenshot({path:resolve(__dirname,n+'.png')})};
   const end=()=>click('#end');
   const buy=async n=>{await click('#forge');await click('#buy'+n);await click('#ok')};
   const cell=async n=>{await click('#cell'+n);await idle()};
   const focusWolfThenGuardian=async()=>{
     for(let turn=0;turn<12;turn++){
       const b=await battleState();
       if(b[10]!==0)break;
       assert(b[8]<2);
       await cell(b[6]>0?b[2]:b[3]);
     }
     await p.locator('#fresh').waitFor();
     assert.equal((await battleState())[10],1);
   };
   const fightCrown=async boss=>{
     await click('#engage');await idle();
     await p.locator(boss?'#stage.crown.boss #u3':'#stage.crown.pass #u3').waitFor();
     const initial=await battleState(),mage=boss?2:3;
     assert.deepEqual(initial.slice(11,15),[9,boss?3:2,0,boss?24:18]);
     const foes=boss?['Пепельный маг','Варгос']:['Огнехвост','Пепельный маг'];
     for(const [i,name] of foes.entries()){
       assert((await p.locator('.queueface').nth(i+2).getAttribute('title')).includes(name));
     }
     await p.mouse.move(10,10);await shot(boss?'boss':'pass');
     await cell(31);
     if(!boss){
       const passTurn=await battleState();
       await p.reload();await ready();
       assert.deepEqual(await battleState(),passTurn);
       assert(await p.locator('#stage.crown.pass #u1').isVisible());
     }
     // Fight through the UI. Both heroes can reach the mage after Kipet advances.
     let sawBreath=false;
     for(let turn=0;turn<20;turn++){
       const b=await battleState();
       if(b[10]!==0)break;
       assert(b[8]<2);
       if(boss&&b[9]===3&&!sawBreath){
         assert.equal(await p.locator('.hex.danger').count(),27);
         assert(await p.locator('#cell'+b[1]+'.danger').isVisible());
         await p.reload();await ready();
         assert.deepEqual(await battleState(),b);
         assert.equal(await p.locator('#stage.boss .hex.danger').count(),27);
         assert(await p.locator('#u1.threatened').isVisible());
         assert.match(await p.locator('#dragonStatus').innerText(),/Огненное дыхание/);
         await p.mouse.move(10,10);await shot('flames');
         sawBreath=true;
       }
       const target=b[4+mage]>0?mage:5-mage;
       assert(await p.locator('#cell'+b[target]+'.hit').isVisible());
       await cell(b[target]);
       assert((await battleState())[4+target]<b[4+target]);
     }
     assert.equal(sawBreath,boss);
     assert.equal((await battleState())[10],1);
     await p.locator(boss?'#fresh':'#continuePass').waitFor();
   };
   const equipGardens=async()=>{
     await walkTo(3);await walkTo(2);
     await end();await walkTo(4);await walkTo(5);
     const gear=(await locationState()).slice(8,11);
     for(const [item,rank] of gear.entries()){
       for(let tier=rank;tier<4;tier++)await buy(item);
     }
     assert.deepEqual((await locationState()).slice(8,11),[4,4,4]);
     await walkTo(6);await end();await walkTo(10);
     assert.deepEqual((await locationState()).slice(0,3),[10,3,2]);
   };
   const fightGardens=async(arena,attack,life)=>{
     const [scene,...foes]={
       4:['sunTemple','Солнечный грифон','Златолук'],
       5:['moonTemple','Лунная пантера','Вестница гроз'],
       6:['queen','Лунный двойник','Селестра']
     }[arena];
     await click('#engage');await idle();
     await p.locator('#stage.gardens.'+scene+' #u3').waitFor();
     assert.deepEqual((await battleState()).slice(11,15),[attack,arena,0,life]);
     for(const [i,name] of foes.entries()){
       assert((await p.locator('.queueface').nth(i+2).getAttribute('title')).includes(name));
     }
     if(arena===6){
       assert(await p.locator('#queenStatus').isVisible());
       await p.mouse.move(10,10);await shot('queen');
       // Stay adjacent for the forecast, then separate before the queen's turn.
       await click('#skip');await idle();await cell(24);
       const linked=await battleState();
       assert.equal(linked[9],2);
       assert.equal(await p.locator('.token.linked').count(),2);
       await p.reload();await ready();
       assert.deepEqual(await battleState(),linked);
       assert(await p.locator('#stage.queen.chaining #queenStatus').isVisible());
       assert.equal(await p.locator('.token.linked').count(),2);
       await p.mouse.move(10,10);await shot('chains');
       await cell(11);
       assert.equal(await p.locator('.token.linked').count(),0);
       for(const destination of [21,20,20,23,32,32,32,32,32])await cell(destination);
     }else{
       await cell(31);
       for(let turn=0;turn<24;turn++){
         const b=await battleState();
         if(b[10])break;
         assert(b[8]<2);
         const target=b[6]>0?2:3;
         assert(await p.locator('#cell'+b[target]+'.hit').isVisible());
         await cell(b[target]);
         assert((await battleState())[4+target]<b[4+target]);
       }
     }
     assert.equal((await battleState())[10],1);
     await p.locator(arena===6?'#fresh':'#continueTemple').waitFor();
   };
   const ready=async()=>{
     await p.locator('#loading').waitFor({state:'hidden'});
     assert.equal(await p.locator('#stage').evaluate(el=>el.inert),false);
   };
   // Block just the first illustration in either edition.
   await p.addInitScript(()=>{
     const test=sessionStorage.getItem('qa.loader')??'hold';
     if(test==='normal')return;
     sessionStorage.setItem('qa.loader','normal');
     const decode=Image.prototype.decode;
     Image.prototype.decode=async function(){
       if(!this.src.startsWith('data:image/png')&&!this.src.endsWith('.webp'))return decode.call(this);
       Image.prototype.decode=decode;
       if(test==='fail')throw new Error('Simulated image decode failure');
       await new Promise(resolve=>{window.releasePng=resolve});
       return decode.call(this);
     };
   });
   const edition=process.argv.includes('--pages')?'../dist/index.html':'../index.html';
   await p.goto(pathToFileURL(resolve(__dirname,edition)).href);
   await p.waitForFunction(()=>typeof window.releasePng==='function');
   assert(await p.locator('#loading').isVisible());
   assert.equal(await p.locator('#loadingStatus').innerText(),'Загрузка карты…');
   assert(await p.locator('#loadingProgress[role="progressbar"]').isVisible());
   await p.locator('#loadingProgress[aria-valuemax="14"][aria-valuenow="13"]').waitFor();
   assert(await p.locator('#retryLoad').isHidden());
   assert(await p.locator('#stage').evaluate(el=>el.inert));
   await p.keyboard.press('Tab');
   assert(await p.locator('#stage').evaluate(el=>!el.contains(document.activeElement)));
   await p.keyboard.press('Space');
   await p.evaluate(()=>window.releasePng());
   await ready();
   await p.locator('#spot1').waitFor();
   assert.deepEqual((await locationState()).slice(0,3),[0,1,4]);

   await p.evaluate(()=>sessionStorage.setItem('qa.loader','fail'));
   await p.reload();
   await p.locator('#retryLoad').waitFor();
   assert(await p.locator('#loading').isVisible());
   assert(await p.locator('#stage').evaluate(el=>el.inert));
   await click('#retryLoad');
   await ready();
   await p.locator('#spot1').waitFor();
   const checkLeader=async()=>{
     assert.equal(await p.locator('.roster .stats b').innerText(),'Кипет');
     await click('#help');
     assert.match(await p.locator('#panel').innerText(),/Кипет/);
     await click('#ok');
   };
   const checkSupport=async()=>{
     const state=()=>p.evaluate(()=>[mode,...stats(),...army()]);
     const before=await state();
     await click('#support');
     assert.equal(await p.locator('#modalTitle').textContent(),'СПОСОБЫ ПОДДЕРЖАТЬ МЕНЯ ФИНАНСОВО:');
     const rows=p.locator('#panel .support > p');
     assert.equal(await rows.count(),2);
     assert(await rows.evaluateAll(items=>items.every(row=>row.querySelector('a[href]'))));
     assert(await p.locator('#panel').evaluate(el=>!/\b(?:\d{4}[\s-]*){3}\d{4}\b/.test(el.textContent)));
     const links=p.locator('#panel a[href]');
     const urls=['https://www.donationalerts.com/r/bravoad','https://boosty.to/bravoad'];
     assert.deepEqual(await links.evaluateAll(items=>items.map(a=>a.href)),urls);
     assert(await links.evaluateAll(items=>items.every(a=>a.target==='_blank' &&
       a.relList.contains('noopener') && a.relList.contains('noreferrer'))));
     await p.locator('#close').focus();
     const visited=[];
     const count=await p.locator('#panel button:enabled, #panel a[href]').count();
     for(let i=0;i<count;i++){
       await p.keyboard.press('Tab');
       const href=await p.evaluate(()=>document.activeElement.href);
       if(href)visited.push(href);
     }
     assert.deepEqual(visited,urls);
     await p.keyboard.press('Escape');
     assert(await p.locator('#overlay').isHidden());
     assert(await p.locator('#support').evaluate(el=>document.activeElement===el));
     assert.deepEqual(await state(),before);
   };
   await checkLeader();
   await checkSupport();
   await p.mouse.move(10,10);
   await shot('map');
   const names=['Эфрейя','Медианн','Беатвичи','Гримг','Пеллата','Деус','Палогач','Сильвия'];
   const partyChoice=()=>p.evaluate(()=>[...party]);
   const selected=()=>p.locator('.ally-option[aria-pressed="true"]').evaluateAll(els=>els.map(el=>Number(el.id.slice(4))));
   const squad=[0,5,6,7];
   const chooseSquad=async()=>{
     for(const id of await selected())await click('#ally'+id);
     for(const id of squad)await click('#ally'+id);
     assert.deepEqual(await selected(),squad);
   };
   const unusedSlots=Array(9).fill(0);
   assert.deepEqual(await partyChoice(),[0]);
   await click('#party');
   assert.deepEqual(await p.locator('.ally-option b').allTextContents(),names);
   const portraits=await p.locator('.ally-photo .tokenface').evaluateAll(faces=>new Set(faces.map(el=>{
     const style=getComputedStyle(el);
     return style.backgroundImage+' '+style.backgroundPosition;
   })).size);
   assert.equal(portraits,names.length);
   assert.deepEqual(await selected(),[0]);
   await click('#ally0');
   assert(await p.locator('#pickAlly').isDisabled());
   for(let id=0;id<names.length;id++){
     await click('#ally'+id);
     assert.deepEqual(await selected(),[id]);
     assert.match(await p.locator('#dossier').innerText(),/ОЗ/);
     if(id===2){
       assert.match(await p.locator('#dossier').innerText(),/Жрица-эльфийка/);
       assert.match(await p.locator('#dossier').innerText(),/Дар света/);
     }
     await click('#ally'+id);
   }
   await chooseSquad();
   await p.mouse.move(10,10);await shot('party');
   if(await p.locator('#ally1').isEnabled())await click('#ally1');
   assert.deepEqual(await selected(),squad);
   await p.keyboard.press('Escape');
   assert.deepEqual(await partyChoice(),[0]);
   await click('#party');await click('#ally0');await click('#ally1');await click('#pickAlly');
   await p.reload();await ready();
   assert.deepEqual(await partyChoice(),[1]);
   assert.match(await p.locator('#party').getAttribute('aria-label'),/Медианн/);
   await walkTo(6);
   assert.equal((await locationState())[2],4);
   await walkTo(4);await walkTo(5);
   assert.deepEqual((await locationState()).slice(0,5),[5,1,0,150,4]);
   await buy(0);
   await p.reload();await ready();await p.locator('#spot1').waitFor();
   assert.equal((await locationState())[8],1);
   await end(); await walkTo(12);
   assert.deepEqual((await locationState()).slice(0,5),[7,2,0,25,0]);
   await end();await walkTo(8);await buy(1);await walkTo(10);
   await end();await walkTo(11);await buy(2);await walkTo(12);
   await click('#switchAlly');await click('#ally3');await click('#cancel');
   assert.deepEqual(await partyChoice(),[1]);
   await click('#switchAlly');await click('#ally1');await click('#ally0');await click('#pickAlly');
   assert.deepEqual(await partyChoice(),[0]);
   assert.match(await p.locator('#switchAlly').innerText(),/Эфрейя/);
   await shot('encounter');
   await click('#engage');
   await checkLeader();
   await checkSupport();
   assert.match(await p.locator('.queueface').first().getAttribute('title'),/^Кипет ·/);
   await p.locator('#cell19').hover();
   assert.match(await p.locator('#tip').innerText(),/^Кипет ·/);
   assert.equal(await p.evaluate(()=>{
     const portrait=selector=>getComputedStyle(document.querySelector(selector)).backgroundImage;
     const leader=portrait('#hero .p0');
     return (leader.startsWith('url("data:image/png;base64,') || leader.endsWith('/art/kipet.webp")')) &&
       ['#u0 .p0','.queueface .p0','.roster .p0'].every(s=>portrait(s)===leader) &&
       portrait('#u1 .p1')!==leader;
   }),true);
   assert.deepEqual(await battleState(),[19,37,25,43,42,30,19,32,0,1,0,3,0,0,12,0,...unusedSlots]);
   await cell(22);
   const savedBattle=await battleState();
   await p.evaluate(()=>sessionStorage.setItem('qa.loader','hold'));
   await p.reload();
   assert.equal(await p.locator('#loadingStatus').innerText(),'Загрузка поля боя…');
   await p.keyboard.press('Space');
   await p.evaluate(()=>window.releasePng());
   await ready();await p.locator('#cell25').waitFor();
   assert.deepEqual(await battleState(),savedBattle);
   await shot('archer');
   assert.equal((await battleState())[8],1);
   await p.locator('#cell25').hover();
   assert.match(await p.locator('#tip').innerText(),/Ваш удар/);
   await shot('forecast');
   await focusWolfThenGuardian();
   assert.match(await p.locator('#panel').innerText(),/Отряд Кипета/);
   assert.equal((await locationState())[11],3);
   await shot('win');

   // Migrate the original single-level save without losing the victory screen.
   const victory=await locationState(), finalBattle=await battleState();
   await p.evaluate(()=>localStorage.setItem(saveKey,JSON.stringify({
     mode,j:[...stats()].slice(0,12),b:[...army()].slice(0,12)
   })));
   await p.reload();await ready();
   assert.deepEqual(await locationState(),[...victory.slice(0,12),1,0,0]);
   assert.deepEqual(await battleState(),[...finalBattle.slice(0,12),0,0,12,0,...unusedSlots]);
   assert.deepEqual(await partyChoice(),[0]);
   await click('#nextLevel');
   await p.locator('#stage.north #spot1').waitFor();
   const northStart=await locationState();
   assert.deepEqual(northStart,[0,1,4,50,0,0,1,0,1,1,1,0,2,3,7]);
   await p.mouse.move(10,10);
   await shot('north');
   await walkTo(12);
   assert.deepEqual(await locationState(),northStart);
   await walkTo(5);await buy(0);
   const firstFire=await locationState();
   assert(firstFire[6] & (1<<4));
   assert.equal(firstFire[7],0);
   assert.equal(firstFire[8],2);
   await p.reload();await ready();
   await p.locator('#stage.north #spot5').waitFor();
   assert.deepEqual(await locationState(),firstFire);
   await end();await walkTo(12);
   assert.deepEqual((await locationState()).slice(0,3),[5,2,4]);
   await walkTo(3);await walkTo(6);
   await end();await walkTo(8);
   const fires=await locationState();
   assert(fires[6] & (1<<8));
   assert.equal(fires[7],1);
   assert.equal(fires[4],3);
   await buy(1);await walkTo(9);
   await end();await walkTo(11);await buy(2);await walkTo(10);
   await end();await walkTo(10);await walkTo(12);
   assert.deepEqual((await locationState()).slice(0,2),[12,5]);
   assert.deepEqual((await locationState()).slice(8,11),[2,2,2]);
   await click('#engage');
   await p.locator('#stage.north.combat #cell31').waitFor();
   assert.deepEqual(await battleState(),[28,10,33,52,48,36,26,44,0,1,0,6,1,0,18,0,...unusedSlots]);
   await p.mouse.move(10,10);
   await shot('ice');
   await cell(31);
   const iceBattle=await battleState();
   // Before companions the two-level game saved 15 journey and 13 battle fields.
   await p.evaluate(()=>localStorage.setItem(saveKey,JSON.stringify({
     mode,j:[...stats()],b:[...army()].slice(0,13)
   })));
   await p.reload();await ready();
   await p.locator('#stage.north.combat #cell33').waitFor();
   assert.deepEqual(await battleState(),iceBattle);
   assert.deepEqual(await partyChoice(),[0]);
   await focusWolfThenGuardian();
   assert.equal((await battleState())[9],4);
   assert.deepEqual((await locationState()).slice(11,14),[3,2,3]);
   await shot('north-win');
   await p.reload();await ready();await click('#nextLevel');
   await p.locator('#stage.crown #spot1').waitFor();
   const crownStart=await locationState();
   assert.deepEqual(crownStart,[0,1,4,50,0,0,1,0,2,2,2,0,3,6,42]);
   assert.deepEqual(await partyChoice(),[0]);
   await p.mouse.move(10,10);await shot('crown');
   await walkTo(12);
   assert.deepEqual(await locationState(),crownStart);
   await walkTo(3);await buy(1);await buy(2);await walkTo(4);
   await end();await walkTo(5);await buy(0);await walkTo(6);
   assert.deepEqual((await locationState()).slice(8,11),[3,3,3]);
   await end();await walkTo(6);
   await click('#engage');await click('#retreat');await click('#leave');
   assert.deepEqual((await locationState()).slice(0,3),[2,4,4]);
   assert.equal((await locationState())[7],0);
   // A click beyond the locked pass must stop at the ambush, even on a return visit.
   await walkTo(8);
   assert.equal((await locationState())[0],6);
   await fightCrown(false);
   await p.reload();await ready();await click('#continuePass');
   const passWon=await locationState();
   assert.equal(passWon[0],6);assert.equal(passWon[7],1);assert.equal(passWon[11],0);
   await p.reload();await ready();
   assert.deepEqual(await locationState(),passWon);
   assert(await p.locator('#overlay').isHidden());
   await walkTo(8);
   const oneShard=await locationState();
   assert(oneShard[6] & (1<<8));
   await walkTo(12);
   assert.deepEqual(await locationState(),oneShard);
   await walkTo(9);await end();await walkTo(10);await walkTo(11);
   const twoShards=await locationState();
   assert(twoShards[6] & (1<<11));
   assert(twoShards[6] & (1<<10));
   await end();await walkTo(12);
   assert.deepEqual((await locationState()).slice(0,2),[12,6]);
   await fightCrown(true);
   assert.deepEqual((await locationState()).slice(11,14),[3,3,6]);
   assert.match(await p.locator('#panel').innerText(),/9 из 9/);
   await shot('crown-win');
   await p.reload();await ready();await click('#nextLevel');
   await p.locator('#stage.gardens #spot1').waitFor();
   const gardensStart=await locationState();
   assert.deepEqual(gardensStart,[0,1,4,50,0,0,1,0,3,3,3,0,4,9,63]);
   assert.deepEqual(await partyChoice(),[0]);
   await p.mouse.move(10,10);await shot('gardens');
   await walkTo(12);
   assert.deepEqual(await locationState(),gardensStart);
   await equipGardens();
   await walkTo(8);await end();await walkTo(8);
   await click('#engage');await click('#retreat');await click('#leave');
   assert.deepEqual((await locationState()).slice(0,3),[7,5,4]);
   assert.equal((await locationState())[7],0);
   // Merely visiting a temple is not enough. Win the rematch to earn its gift.
   await walkTo(8);await fightGardens(4,12,30);
   await p.reload();await ready();await click('#continueTemple');
   const sunWon=await locationState();
   assert.equal(sunWon[0],8);assert.equal(sunWon[7],1);assert.equal(sunWon[11],0);
   await walkTo(12);assert.deepEqual(await locationState(),sunWon);
   await walkTo(11);await end();await walkTo(11);
   await fightGardens(5,14,30);await click('#continueTemple');
   const templesWon=await locationState();
   assert.equal(templesWon[0],11);assert.equal(templesWon[7],3);
   await p.reload();await ready();
   assert.deepEqual(await locationState(),templesWon);
   assert(await p.locator('#overlay').isHidden());
   await walkTo(12);
   assert.deepEqual((await locationState()).slice(0,2),[12,6]);
   await fightGardens(6,14,30);
   assert.deepEqual((await locationState()).slice(11,14),[3,4,9]);
   assert.match(await p.locator('#panel').innerText(),/12 из 12/);
   await shot('gardens-win');
   await p.reload();await ready();await click('#fresh');
   assert.equal((await locationState())[12],1);
   assert.deepEqual((await locationState()).slice(0,5),[0,1,4,50,0]);
   await walkTo(4);await walkTo(12);await end();await walkTo(12);
   await click('#switchAlly');await click('#ally0');await click('#ally4');await click('#pickAlly');await click('#engage');
   const pellataBattle=await battleState();
   assert.equal(pellataBattle[13],4);
   // The previous release saved a single companion and 16 battle fields.
   await p.evaluate(()=>localStorage.setItem(saveKey,JSON.stringify({
     mode,j:[...stats()],b:[...army()].slice(0,16),companion:4
   })));
   await p.reload();await ready();
   assert.deepEqual(await battleState(),pellataBattle);
   assert.deepEqual(await partyChoice(),[4]);
   assert.match(await p.locator('.queueface').nth(1).getAttribute('title'),/Пеллата/);
   assert(await p.locator('#u1 .ally4').isVisible());
   await click('#retreat');await click('#leave');
   assert.equal((await locationState())[0],9);
   await walkTo(12);await click('#engage');
   for(let turn=0;turn<20;turn++){
     if((await battleState())[10]!==0)break;
     await click('#skip');await idle();
   }
   assert.equal((await battleState())[10],-1);
   await click('#retry');assert.equal((await battleState())[9],1);
   await click('#again');await click('#fresh');
   await p.setViewportSize({width:1280,height:720});await shot('wide');
   await p.setViewportSize({width:430,height:860});await shot('portrait');
   await click('#party');await chooseSquad();await shot('party-mobile');await click('#pickAlly');
   await click('#levels');await click('#select2');await click('#confirmLevel');
   assert.deepEqual(await partyChoice(),squad);
   await p.locator('#stage.north #spot1').waitFor();
   const directStart=await locationState();
   assert.equal(directStart[12],2);
   await walkTo(1);
   assert.equal((await locationState())[0],1);
   await click('#again');await click('#fresh');
   assert.deepEqual(await locationState(),directStart);
   assert(await p.locator('#stage.north #spot1').isVisible());
   assert.deepEqual(await partyChoice(),squad);
   await p.setViewportSize({width:1440,height:900});
   await walkTo(4);await walkTo(8);await end();await walkTo(8);
   await end();await walkTo(12);await click('#engage');await idle();
   const fullBattle=await battleState();
   assert.equal(fullBattle.length,25);
   assert.equal(fullBattle[13],squad[0]);
   assert.deepEqual(fullBattle.slice(22),squad.slice(1).map(id=>id+1));
   assert.equal(new Set([...fullBattle.slice(0,4),...fullBattle.slice(16,19)]).size,7);
   assert([...fullBattle.slice(4,8),...fullBattle.slice(19,22)].every(hp=>hp>0));
   for(let i=0;i<7;i++)assert(await p.locator('#u'+i).isVisible());
   const allyUnits=[1,4,5,6];
   for(const [slot,id] of squad.entries()){
     assert(await p.locator('#u'+allyUnits[slot]+' .ally'+id).isVisible());
     assert((await p.locator('.queueface').nth(slot+1).getAttribute('title')).includes(names[id]));
   }
   await p.mouse.move(10,10);await shot('squad');
   for(const unit of [0,...allyUnits]){
     const turn=await battleState();
     assert.equal(turn[8],unit);
     if(unit===5){
       await p.reload();await ready();await p.locator('#u5').waitFor();
       assert.deepEqual(await battleState(),turn);
       assert.deepEqual(await partyChoice(),squad);
     }
     const activeName=unit===0?'Кипет':names[squad[allyUnits.indexOf(unit)]];
     assert.equal(await p.locator('.roster .stats b').innerText(),activeName);
     if(unit===1||unit===6){
       // Both archers can shoot the wolf from their starting cells.
       await cell(turn[2]);
       assert((await battleState())[6]<turn[6]);
     }else{
       const position=unit===0?0:16+unit-4;
       await cell(turn[position]+1);
       assert.equal((await battleState())[position],turn[position]+1);
     }
   }
   assert.deepEqual((await battleState()).slice(8,11),[0,2,0]);
   // Downsize after retreat, with a different leader and reversed selection order.
   await click('#retreat');await click('#leave');
   await walkTo(12);await click('#switchAlly');
   for(const id of [...squad,7,2])await click('#ally'+id);
   assert.equal(await p.locator('#ally7 .order').innerText(),'1');
   assert.equal(await p.locator('#ally2 .order').innerText(),'2');
   await click('#pickAlly');await click('#engage');
   assert.deepEqual(await partyChoice(),[7,2]);
   assert.equal(await p.locator('.queueface').count(),5);
   assert(await p.locator('#u1 .ally7').isVisible());
   assert(await p.locator('#u4 .ally2').isVisible());
   assert(await p.locator('#u5').isHidden());
   assert(await p.locator('#u6').isHidden());
   // Direct entry and a restart keep the chosen companions, without importing gear or stars.
   await click('#retreat');await click('#leave');
   await click('#levels');await click('#select3');await click('#confirmLevel');
   const standaloneCrown=await locationState();
   assert.deepEqual(standaloneCrown,[0,1,4,50,0,0,1,0,0,0,0,0,3,0,0]);
   await walkTo(1);await buy(1);
   assert.equal((await locationState())[9],1);
   await click('#again');await click('#fresh');
   assert.deepEqual(await locationState(),standaloneCrown);
   assert.deepEqual(await partyChoice(),[7,2]);
   assert(await p.locator('#stage.crown #spot1').isVisible());
   // Start without inherited equipment and visit the Moon Temple first.
   await click('#levels');await click('#select4');await click('#confirmLevel');
   const standaloneGardens=await locationState();
   assert.deepEqual(standaloneGardens,[0,1,4,50,0,0,1,0,0,0,0,0,4,0,0]);
   assert.deepEqual(await partyChoice(),[7,2]);
   await click('#party');await click('#ally7');await click('#ally2');await click('#ally0');await click('#pickAlly');
   await equipGardens();
   await walkTo(11);await end();await walkTo(11);
   await fightGardens(5,12,30);await click('#continueTemple');
   assert.equal((await locationState())[7],6);
   await walkTo(8);await end();await walkTo(8);
   await click('#engage');
   assert.deepEqual((await battleState()).slice(11,15),[12,4,0,38]);
   await p.reload();await ready();
   assert.deepEqual((await battleState()).slice(11,15),[12,4,0,38]);
   await click('#again');await click('#fresh');
   assert.deepEqual(await locationState(),standaloneGardens);
   assert.deepEqual(await partyChoice(),[0]);
   assert.deepEqual(errors,[]);
   console.log('PASS: loading, support, eight companions, four-companion battle and reload, party selection, legacy saves, armor, northern fires, pass ambush, key shards, dragon breath, both temple gifts, lunar chains, map & battle reloads, twelve stars, retreat, defeat, retry, level selection and restart');
 } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
