const assert = require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
   const errors=[];
   const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
   p.setDefaultTimeout(4500);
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
   const ready=async()=>{
     await p.locator('#loading').waitFor({state:'hidden'});
     assert.equal(await p.locator('#stage').evaluate(el=>el.inert),false);
   };
   // Intercept only the first embedded PNG on the designated navigation.
   await p.addInitScript(()=>{
     const test=sessionStorage.getItem('qa.loader')??'hold';
     if(test==='normal')return;
     sessionStorage.setItem('qa.loader','normal');
     const decode=Image.prototype.decode;
     Image.prototype.decode=async function(){
       if(!this.src.startsWith('data:image/png'))return decode.call(this);
       Image.prototype.decode=decode;
       if(test==='fail')throw new Error('Simulated PNG decode failure');
       await new Promise(resolve=>{window.releasePng=resolve});
       return decode.call(this);
     };
   });
   await p.goto(pathToFileURL(resolve(__dirname,'../index.html')).href);
   await p.waitForFunction(()=>typeof window.releasePng==='function');
   assert(await p.locator('#loading').isVisible());
   assert.equal(await p.locator('#loadingStatus').innerText(),'Загрузка карты…');
   assert(await p.locator('#loadingProgress[role="progressbar"]').isVisible());
   await p.locator('#loadingProgress[aria-valuemax="7"][aria-valuenow="6"]').waitFor();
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
   const names=['Эфрейя','Медианн','Беатвичи','Гримг','Пеллата'];
   const partyChoice=()=>p.evaluate(()=>companion);
   assert.equal(await partyChoice(),0);
   await click('#party');
   assert.deepEqual(await p.locator('.ally-option b').allTextContents(),names);
   const portraits=await p.locator('.ally-photo .tokenface').evaluateAll(faces=>faces.map(el=>getComputedStyle(el).backgroundPosition));
   assert.equal(new Set(portraits).size,5);
   for(let id=0;id<5;id++){
     await click('#ally'+id);
     assert.equal(await p.locator('#ally'+id).getAttribute('aria-pressed'),'true');
     assert.match(await p.locator('#dossier').innerText(),/ОЗ/);
   }
   await click('#ally2');
   assert.match(await p.locator('#dossier').innerText(),/Жрица-эльфийка/);
   assert.match(await p.locator('#dossier').innerText(),/Дар света/);
   await p.mouse.move(10,10);await shot('party');
   await p.keyboard.press('Escape');
   assert.equal(await partyChoice(),0);
   await click('#party');await click('#ally1');await click('#pickAlly');
   await p.reload();await ready();
   assert.equal(await partyChoice(),1);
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
   assert.equal(await partyChoice(),1);
   await click('#switchAlly');await click('#ally0');await click('#pickAlly');
   assert.equal(await partyChoice(),0);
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
     return leader.startsWith('url("data:image/png;base64,') &&
       ['#u0 .p0','.queueface .p0','.roster .p0'].every(s=>portrait(s)===leader) &&
       portrait('#u1 .p1')!==leader;
   }),true);
   assert.deepEqual(await battleState(),[19,37,25,43,42,30,19,32,0,1,0,3,0,0,12,0]);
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
   assert.deepEqual(await battleState(),[...finalBattle.slice(0,12),0,0,12,0]);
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
   assert.deepEqual(await battleState(),[28,10,33,52,48,36,26,44,0,1,0,6,1,0,18,0]);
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
   await focusWolfThenGuardian();
   assert.equal((await battleState())[9],4);
   assert.deepEqual((await locationState()).slice(11,14),[3,2,3]);
   await shot('north-win');
   await p.reload();await ready();await click('#fresh');
   assert.equal((await locationState())[12],1);
   assert.deepEqual((await locationState()).slice(0,5),[0,1,4,50,0]);
   await walkTo(4);await walkTo(12);await end();await walkTo(12);
   await click('#switchAlly');await click('#ally4');await click('#pickAlly');await click('#engage');
   assert.equal((await battleState())[13],4);
   await p.reload();await ready();
   assert.equal(await partyChoice(),4);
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
   await click('#party');await click('#ally2');await shot('party-mobile');await click('#pickAlly');
   await click('#levels');await click('#select2');await click('#confirmLevel');
   assert.equal(await partyChoice(),2);
   await p.locator('#stage.north #spot1').waitFor();
   const directStart=await locationState();
   assert.equal(directStart[12],2);
   await walkTo(1);
   assert.equal((await locationState())[0],1);
   await click('#again');await click('#fresh');
   assert.deepEqual(await locationState(),directStart);
   assert(await p.locator('#stage.north #spot1').isVisible());
   assert.deepEqual(errors,[]);
   console.log('PASS: loading, support, five companions, party selection, legacy saves, armor, northern fires, both map & battle reloads, both victories, retreat, defeat, retry, level selection and restart');
 } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
