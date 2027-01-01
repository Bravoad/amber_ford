// The first screen is live before the parser reaches any of the embedded PNGs.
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

  return (selector,src)=>{
    // Preserve CSS order even when the portrait atlas finishes after Kipet.
    sheet.insertRule(`${selector}{background-image:url("${src}")}`,sheet.cssRules.length);
    const image=new Image();
    image.src=src;
    pending.push(image.decode().then(()=>{
      if(!retry.hidden)return;
      decoded++;
      progress.setAttribute('aria-valuenow',decoded);
      progress.style.setProperty('--loaded',decoded/total);
    }).catch(failed));
  };
})();
