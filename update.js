'use strict';
// Un seul site pour toutes les versions. Les observations restent dans le navigateur.
(()=>{
  const version=new URL(document.currentScript.src).searchParams.get('v');
  const button=$('app-update'), message=$('update-status'), info=$('offline-info');
  const service=navigator.serviceWorker;
  let readyVersion='', busy=false;
  const say=text=>{message.textContent=text};
  function showVersion(next){
    readyVersion=next===version?'':next;
    button.textContent=readyVersion?'Mettre à jour vers la V'+next:'Vérifier les mises à jour';
    button.classList.toggle('available',!!readyVersion);
    if(readyVersion)say("La nouvelle version est prête. Tu peux l'ouvrir quand tu veux.");
  }
  function unsaved(){
    const form=$('observation-form');
    return journalState.dirty || editId!==null ||
      [...form.elements].some(e=>{
        if(e.matches('input[type=radio],input[type=checkbox]'))return e.checked!==e.defaultChecked;
        if(e.matches('textarea,input'))return e.value!==e.defaultValue;
        if(e.matches('select'))return e.selectedIndex!==Math.max(0,[...e.options].findIndex(o=>o.defaultSelected));
        return false;
      }) || $('breath-setup').hidden || picked('breathBefore').length ||
      $('breathBeforeLevel').dataset.touched==='1';
  }
  if(!service||location.protocol==='file:'){
    info.textContent="Le mode installation est indisponible dans ce contexte.";
    button.addEventListener('click',()=>say("Ouvre l'application en ligne dans ton navigateur habituel pour vérifier sa version."));
    return;
  }
  function timeout(promise,ms){
    let timer;
    return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),ms)})])
      .finally(()=>clearTimeout(timer));
  }
  // Attendre que le téléchargement de tous les fichiers ait abouti.
  async function installed(reg){
    const worker=reg.installing||reg.waiting||reg.active;
    if(!worker)throw Error('missing');
    if(worker.state!=='activated'){
      await new Promise((resolve,reject)=>{
        const check=()=>{
          if(worker.state!=='activated'&&worker.state!=='redundant')return;
          worker.removeEventListener('statechange',check);
          if(worker.state==='activated')resolve();else reject(Error('install'));
        };
        worker.addEventListener('statechange',check);check();
      });
    }
    const channel=new MessageChannel();
    try{
      const answer=new Promise(resolve=>{channel.port1.onmessage=e=>resolve(e.data)});
      worker.postMessage({type:'POINT_VERSION'},[channel.port2]);
      const value=await timeout(answer,3000);
      if(!/^\d+\.\d+(\.\d+)?$/.test(value))throw Error('version');
      return value;
    }finally{channel.port1.close()}
  }
  const register=()=>service.register('./sw.js',{updateViaCache:'none'});
  async function discover(){
    try{
      const reg=await register();
      const value=await timeout(installed(reg),20000);
      info.textContent="Les fichiers de l'application sont prêts pour une utilisation hors connexion.";
      if(!busy && reg.active===service.controller)showVersion(value);
    }catch{
      info.textContent="La disponibilité hors connexion n'a pas pu être confirmée.";
    }
  }
  service.addEventListener('controllerchange',async()=>{
    try{
      const worker=service.controller;
      const value=await timeout(installed(await service.ready),20000);
      if(!busy&&worker===service.controller)showVersion(value);
    }catch{/* Une version antérieure peut ne pas répondre. */}
  });
  button.addEventListener('click',async()=>{
    if(busy)return;
    if(readyVersion){
      if(unsaved()&&!confirm("Une saisie est en cours. La mise à jour fermera cette page et les réponses non enregistrées seront perdues. Continuer quand même ?"))return;
      location.reload();
      return;
    }
    if(!navigator.onLine){say("Hors connexion. Réessaie quand tu auras accès à Internet.");return}
    busy=true;button.disabled=true;say('Vérification en cours…');
    try{
      const value=await timeout((async()=>{
        const reg=await service.getRegistration('./');
        const updated=reg&&reg.scope===new URL('./',location.href).href?await reg.update():await register();
        return installed(updated);
      })(),25000);
      showVersion(value);
      if(!readyVersion)say('Ton application est à jour (V'+version+').');
    }catch{
      say("Vérification impossible. Ta version reste disponible. Réessaie plus tard.");
    }finally{busy=false;button.disabled=false}
  });
  discover();
})();
