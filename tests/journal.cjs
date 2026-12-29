// Exécuter avec Node et Playwright Chromium via node tests/journal.cjs.
// V46_DIR peut pointer vers une copie de la V4.6 pour tester la mise à jour.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
let version=process.env.V46_DIR||root;
let simulated='';
const mime={html:'text/html',css:'text/css',js:'application/javascript',webmanifest:'application/manifest+json',png:'image/png',ico:'image/x-icon'};
const server=http.createServer((req,res)=>{
  const name=req.url.slice(1).split('?')[0]||'index.html';
  const file=path.join(version,name);
  if(!/^[a-z0-9-]+\.(html|css|js|webmanifest|png|ico)$/.test(name)||!fs.existsSync(file)){
    res.writeHead(404);res.end();return;
  }
  res.writeHead(200,{'Content-Type':mime[name.split('.')[1]],'Cache-Control':'no-store'});
  let contents=fs.readFileSync(file);
  if(simulated&&['sw.js','index.html'].includes(name))contents=contents.toString().replaceAll('5.0.1',simulated);
  res.end(contents);
});
const key='point-ancrage-observations-v1';
async function test(browser){
  const context=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,locale:'fr-FR',timezoneId:'Europe/Paris'});
  const p=await context.newPage();
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.error(e)});
  p.setDefaultTimeout(4500);
  const tap=s=>p.tap(s);
  const data=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const chip=(group,word)=>p.locator('#'+group+' label').filter({hasText:word}).first().tap();
  const entries=p.locator('#emotion-journal-list .rec');
  const url='http://127.0.0.1:'+server.address().port+'/';
  await p.goto(url);
  const daily={kind:'daily',id:'daily',timestamp:'2025-11-02T09:30:18.176Z',day:'2025-11-02',emotions:['Peur'],thought:'privé'};
  const previous={kind:'instant',id:'old',timestamp:'2025-11-01T10:12:34.127Z',day:'2025-11-01',nowEmotion:['Joie','Frustration'],nowEmotionNuance:['Joie : Plaisir'],nowOtherEmotion:'ressenti privé',impulse:['Me retirer'],triggerDetail:'fait privé',thought:'idée privée',impulseDetail:'envie privée',unknownField:42};
  if(version!==root){
    await tap('nav [data-view=observe]');
    await tap('#open-instant');
    await chip('eventEmotion','Joie');
    await chip('eventEmotionNuances','Plaisir');
    await tap('#eventEmotionMoreDetails summary');
    await chip('eventEmotionMore','Frustration');
    await chip('eventImpulse','Me retirer');
    for(const [id,value] of Object.entries({instantOther:previous.nowOtherEmotion,instantContext:previous.triggerDetail,instantThought:previous.thought,instantImpulseDetail:previous.impulseDetail}))await p.fill('#'+id,value);
    await tap('#instant-save');
    Object.assign(previous,(await data())[0]);
    assert.deepEqual(previous.nowEmotionNuance,['Joie : Plaisir']);
    await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    version=root;
  }
  const raw=JSON.stringify([daily,previous]);
  await p.evaluate(([key,raw])=>{
    localStorage.setItem(key,raw);
    localStorage.setItem('point-ancrage-rappels-v1',JSON.stringify({banner:true,times:[new Date().toTimeString().slice(0,5)],days:[0,1,2,3,4,5,6]}));
    localStorage.setItem('point-ancrage-sauvegarde-v1',JSON.stringify({snooze:'2099-01-01'}));
  },[key,raw]);
  await p.reload();
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),raw);
  await tap('nav [data-view=instant]');
  await tap('#instant-save');
  assert.match(await p.innerText('#instant-status'),/Choisis/);
  await tap('#emotion-wheel [aria-label="Peur"]');
  await tap('#instant-save');
  assert.equal(await entries.count(),2);
  assert.deepEqual((await data())[2].nowEmotion,['Peur']);
  assert.match(await p.textContent('#daily-title'),/^0 /);
  await tap('nav [data-view=home]');
  await tap('#reminder-observe');
  assert(await p.isVisible('#observation-form'));
  assert(!await p.isVisible('#reminder-banner'));
  await tap('#open-instant');
  await tap('#journal-read');
  await p.selectOption('#journal-emotion','Joie : Plaisir');
  assert.equal(await entries.count(),1);
  await entries.locator('summary').tap();
  await entries.locator('.secondary').tap();
  assert.equal(await p.inputValue('#instantThought'),previous.thought);
  await tap('#journal-later summary');
  await p.fill('#instantReview','relecture privée');
  await tap('#instant-save');
  const saved=await data();
  assert.equal(saved.length,3);
  assert.deepEqual(saved[0],daily);
  for(const [k,v] of Object.entries(previous))assert.deepEqual(saved[1][k],v,k);
  assert(saved[1].reviewedAt);
  console.log('OK - anciennes entrées, rappel, saisie rapide et relecture');
  await tap('#journal-write');
  await p.fill('#journal-date','2025-12-01T10:15');
  await tap('#picker-mode');
  assert(!await p.isVisible('#emotion-wheel'));
  await chip('eventEmotion','Joie');
  await tap('#picker-mode');
  await tap('#emotion-wheel [aria-label="Colère"]');
  await tap('button[aria-label^="Joie, 4"]');
  await tap('button[aria-label^="Colère, 2"]');
  await tap('#journal-nuances summary');
  await chip('eventEmotionNuances','Irritation');
  await p.fill('#instantContext','fait privé');
  await tap('#instant-deep summary');
  await p.fill('#instantThought','idée privée');
  await p.selectOption('#instantFit','Oui');
  await p.selectOption('#instantUseful','En partie');
  await p.fill('#instantSignal','signal privé');
  await chip('eventImpulse','Me retirer');
  await p.fill('#instantImpulseDetail','envie privée');
  await p.selectOption('#instantActionUseful','Non');
  await tap('#journal-later summary');
  for(const id of ['Actual','Outcome','Need','Recurring','Review'])await p.fill('#instant'+id,id+' privé');
  await tap('#instant-save');
  const row=(await data())[3];
  assert.equal(row.timestamp,'2025-12-01T09:15:00.000Z');
  assert.deepEqual(row.emotionLevels,{Joie:4,Colère:2});
  assert.deepEqual(row.nowEmotionNuance,['Colère : Irritation']);
  assert.deepEqual(row.impulse,['Me retirer']);
  assert.equal(row.actionUseful,'Non');
  await p.fill('#journal-from','2025-12-01');
  await p.fill('#journal-to','2025-12-01');
  await p.selectOption('#journal-emotion','Joie');
  assert.equal(await entries.count(),1);
  await tap('#journal-export');
  assert(!await p.isChecked('#include-notes'));
  assert.equal(await p.inputValue('#export-emotion'),'Joie');
  assert.equal(await p.inputValue('#export-type'),'instant');
  const download=async selector=>{
    const [file]=await Promise.all([p.waitForEvent('download'),tap(selector)]);
    return fs.readFileSync(await file.path(),'utf8');
  };
  await p.evaluate(()=>{window.print=()=>{}});
  for(const notes of [false,true]){
    await p.setChecked('#include-notes',notes);
    const json=JSON.parse(await download('#export-json')).observations;
    assert.equal(json.length,1);
    assert.equal(json[0].id,row.id);
    assert.equal(json[0].utiliteEmotion,'En partie');
    assert.equal('besoin' in json[0],notes);
    const csv=await download('#export-csv');
    await tap('#print');
    for(const text of [JSON.stringify(json),csv,await p.textContent('#print-view')]){
      assert(text.includes('Joie · 4/5'));
      assert.equal(text.includes('privé'),notes);
      assert.equal(text.includes('Review privé'),notes);
    }
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('point-ancrage-sauvegarde-v1')).last),undefined);
  }
  console.log('OK - intensités, nuances, filtres, CSV, JSON, aperçu imprimable et confidentialité');
  await p.waitForFunction(async()=>!!navigator.serviceWorker.controller&&(await caches.keys()).length===1&&(await caches.keys())[0]==='point-ancrage-v5-0-1');
  await context.setOffline(true);
  await p.reload();
  await tap('nav [data-view=instant]');
  await tap('#journal-read');
  assert.equal(await entries.count(),3);
  assert.deepEqual((await data())[3],row);
  for(const width of [320,375,430,900]){
    await p.setViewportSize({width,height:760});
    for(const panel of ['write','read']){
      await tap('#journal-'+panel);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Largeur '+width+' '+panel);
    }
  }
  // Un changement dans une autre fenêtre ne doit pas écraser la nouvelle version.
  await p.selectOption('#journal-emotion','Peur');
  assert.equal(await entries.count(),1);
  await entries.first().locator('summary').tap();
  await entries.first().locator('.secondary').tap();
  await p.fill('#instantContext','modification locale');
  const other=await context.newPage();
  await other.goto(url);
  await other.evaluate(k=>{
    const records=JSON.parse(localStorage.getItem(k));
    records[2].triggerDetail='modification distante';
    localStorage.setItem(k,JSON.stringify(records));
  },key);
  await p.waitForFunction(()=>document.querySelector('#history-list').textContent.includes('modification distante'));
  await tap('#instant-save');
  assert.match(await p.innerText('#instant-status'),/a changé/);
  assert.equal((await data())[2].triggerDetail,'modification distante');
  assert.equal(await p.inputValue('#instantContext'),'modification locale');
  // Simuler un stockage plein. Aucun succès affiché, texte encore disponible.
  await p.reload();
  await tap('[data-go=instant]');
  await p.fill('#instantContext','nouvelle saisie');
  const before=await data();
  await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Quota','QuotaExceededError')}});
  p.once('dialog',dialog=>dialog.accept());
  await tap('#instant-save');
  assert.match(await p.innerText('#instant-status'),/Impossible/);
  assert.equal(await p.inputValue('#instantContext'),'nouvelle saisie');
  assert.deepEqual(await data(),before);
  console.log('OK - modification concurrente et stockage plein');
  assert.deepEqual(errors,[]);
  console.log('OK - réouverture hors ligne et largeurs de 320 à 900 px');
}
async function testUpdate(browser){
  const c=await browser.newContext({viewport:{width:360,height:740},isMobile:true,hasTouch:true,locale:'fr-FR'});
  const p=await c.newPage(), errors=[];
  p.setDefaultTimeout(9000);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e)});
  const url='http://127.0.0.1:'+server.address().port+'/';
  await p.goto(url);
  await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  const check=()=>p.tap('#app-update');
  const status=async expected=>{
    try{await p.waitForFunction(s=>document.querySelector('#update-status').textContent.includes(s),expected)}
    catch(e){console.error(await p.innerText('#update-status'));throw e}
  };
  await check();
  await status('est à jour');
  await c.setOffline(true);
  await check();
  await status('Hors connexion');
  await c.setOffline(false);
  await p.tap('[data-go=instant]');
  await p.tap('#emotion-wheel [aria-label="Peur"]');
  await p.tap('#instant-save');
  const before=await p.evaluate(k=>localStorage.getItem(k),key);
  assert(before);
  await p.tap('#journal-write');
  await p.fill('#instantContext','brouillon');
  await p.tap('nav [data-view=home]');
  simulated='5.0.2';
  await check();
  await status('est prête');
  assert.match(await p.innerText('#app-update'),/5\.0\.2/);
  let asked=false;
  p.once('dialog',async d=>{asked=true;await d.dismiss()});
  await check();
  assert(asked);
  assert.equal(await p.inputValue('#instantContext'),'brouillon');
  await p.tap('[data-go=instant]');
  await p.tap('#instant-save');
  const saved=await p.evaluate(k=>localStorage.getItem(k),key);
  assert.equal(JSON.parse(saved).length,2);
  await p.tap('nav [data-view=home]');
  await c.setOffline(true);
  await Promise.all([p.waitForEvent('load'),check()]);
  assert.equal(await p.innerText('.update-bar span'),'V5.0.2');
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),saved);
  assert.equal(p.url(),url);
  assert.deepEqual(errors,[]);
  console.log('OK - vérification en ligne, hors connexion, mise à jour simulée, brouillon et conservation du journal');
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu']});
    if(!process.env.UPDATE_ONLY)await test(browser);
    version=root;
    await testUpdate(browser);
  }finally{if(browser)await browser.close();server.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
