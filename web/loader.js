// The first screen is live before the parser reaches any of the artwork.
const loadArt=(()=>{
  const cover=document.getElementById('loading'), progress=document.getElementById('loadingProgress');
  const retry=document.getElementById('retryLoad'), sheet=document.getElementById('art').sheet;
  const pending=[], total=Number(progress.getAttribute('aria-valuemax'));
  let decoded=0;
  document.getElementById('loadingGem').innerHTML=icon('gem');
  retry.onclick=()=>location.reload();

  function failed(){
    cover.hidden=false;
    document.getElementById('stage').inert=true;
    progress.hidden=true;
    document.getElementById('loadingStatus').textContent='Не удалось загрузить игру.';
    retry.hidden=false;
  }
  window.addEventListener('error',failed);
  document.addEventListener('DOMContentLoaded',async()=>{
    window.removeEventListener('error',failed);
    try{
      if(pending.length!==total)return failed();
      await Promise.all(pending);
      if(!retry.hidden)return;
      prepareScene();
      // Give the browser a frame to paint the scene behind the loading window.
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      if(!mobileMotion.matches){
        await cover.animate([{opacity:1},{opacity:0}],{duration:220,easing:'ease-out'}).finished;
      }
      cover.hidden=true;
      stage.inert=false;
      stage.removeAttribute('aria-busy');
      resumeScene();
    }catch(error){
      console.error(error);
      failed();
    }
  },{once:true});

  // Keep the idle timeout off requests waiting for a free connection.
  const slots=Array.from({length:4},()=>Promise.resolve());
  function schedule(rule,src){
    if(!/^https?:$/.test(location.protocol)||!src.startsWith('art/'))return decodeArt(rule,src,false);
    const task=slots.shift().then(()=>decodeArt(rule,src,true));
    slots.push(task);
    return task;
  }
  // Only retry a stalled file. A slow connection that still delivers bytes is fine.
  function download(src,attempt){
    return new Promise((resolve,reject)=>{
      const request=new XMLHttpRequest();
      let timer;
      function resetTimer(){
        clearTimeout(timer);
        timer=setTimeout(()=>request.abort(),12000*(attempt+1));
      }
      request.open('GET',attempt?src+'?retry='+attempt:src);
      request.responseType='blob';
      request.onprogress=resetTimer;
      request.onload=()=>request.status===200?resolve(request.response):reject(new Error(src));
      request.onerror=request.onabort=()=>reject(new Error(src));
      request.onloadend=()=>clearTimeout(timer);
      resetTimer();
      request.send();
    });
  }
  async function decodeArt(rule,src,hosted){
    for(let attempt=0;;attempt++){
      let url=src;
      try{
        if(hosted)url=URL.createObjectURL(await download(src,attempt));
        const image=new Image();
        image.src=url;
        await image.decode();
        // Keep the decoded URL available for later chapter and party changes.
        rule.style.backgroundImage=`url("${url}")`;
        return;
      }catch(error){
        if(url!==src)URL.revokeObjectURL(url);
        if(!hosted||attempt>=2)throw error;
        await new Promise(done=>setTimeout(done,400*(attempt+1)));
      }
    }
  }
  return (selector,src)=>{
    // Reserve cascade order even when the portrait atlas finishes after Kipet.
    const slot=sheet.insertRule(`${selector}{}`,sheet.cssRules.length);
    pending.push(schedule(sheet.cssRules[slot],src).then(()=>{
      if(!retry.hidden)return;
      decoded++;
      progress.setAttribute('aria-valuenow',decoded);
      progress.style.setProperty('--loaded',decoded/total);
    }).catch(failed));
  };
})();
