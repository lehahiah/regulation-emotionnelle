'use strict';
// V5. Les anciennes captures restent des entrées "instant" dans le même tableau.
// Aucune écriture à l'ouverture. Les champs inconnus restent attachés à leur entrée.
const wheelWords = [
  ['Joie','#f8da85'], ['Fierté','#fac99b'], ['Affection','#f6b9b8'],
  ['Colère','#ef9986'], ['Honte','#e6abc0'], ['Culpabilité','#d9bbdf'],
  ['Peur','#bcb7e1'], ['Tristesse','#a1c6e8'], ['Surprise','#9fdae1'],
  ['Intérêt','#95d6c5'], ['Sérénité','#b3dfb2'], ['Dégoût','#d4df96']
];
const journalText = {
  instantContext:'triggerDetail', instantThought:'thought', instantOther:'nowOtherEmotion',
  instantSignal:'signal', instantImpulseDetail:'impulseDetail', instantActual:'actionDetail',
  instantOutcome:'outcome', instantNeed:'need', instantRecurring:'familiar', instantReview:'review'
};
const journalChoices = {
  instantFit:'fitsFacts', instantUseful:'emotionUseful', instantActionUseful:'actionUseful'
};
const journalInputs = {...journalText,...journalChoices};
const reflectionKeys = ['actionDetail','outcome','need','familiar','review'];
const unknownWords = ['Je ne sais pas','Aucune émotion identifiée'];
const extraWords = ['Espoir','Apaisement','Tendresse','Amusement','Émerveillement','Nostalgie'];
const intensityLabels = ['Très faible','Faible','Modérée','Forte','Très forte'];
const journalState = {editing:null, dirty:false, levels:new Map(), reading:false};
const wheelButtons = new Map();
const wordChecks = new Map();

function journalWord(r,word){
  const n=r.emotionLevels?.[word];
  return Number.isInteger(n) && n>=1 && n<=5 ? word+' · '+n+'/5' : word;
}
function journalFields(r,notes){
  return [
    ['Émotions',(r.nowEmotion||[]).map(word=>journalWord(r,word)).join(', ')],
    ['Nuances',join(r.nowEmotionNuance)],
    ['Mes mots',notes && r.nowOtherEmotion], ['Faits et contexte',notes && r.triggerDetail],
    ['Mon interprétation',notes && r.thought], ['Lien avec les faits',r.fitsFacts],
    ["Utilité de l'émotion",r.emotionUseful], ['Ce que je remarque',notes && r.signal],
    ["Tendance d'action",join(r.impulse)], ['Précision',notes && r.impulseDetail],
    ["Utilité de l'action envisagée",r.actionUseful],
    ['Action réalisée',notes && r.actionDetail], ['Effet observé',notes && r.outcome],
    ['Besoin',notes && r.need], ['Situation familière',notes && r.familiar],
    ['Avec du recul',notes && r.review],
    ['Dernière relecture annotée',notes && r.reviewedAt && new Date(r.reviewedAt).toLocaleString('fr-FR')]
  ];
}
// Chaque ligne CSV doit avoir les mêmes colonnes, même si la première est quotidienne.
function journalColumns(r,notes){
  const entry=r.kind==='instant'?r:{};
  return {
    intensitesParEmotion:(entry.nowEmotion||[]).filter(w=>journalWord(entry,w)!==w).map(w=>journalWord(entry,w)),
    lienAvecFaits:entry.fitsFacts||'',utiliteEmotion:entry.emotionUseful||'',utiliteAction:entry.actionUseful||'',
    ...(notes?{effetObserve:entry.outcome||'',besoin:entry.need||'',situationFamiliere:entry.familiar||'',
      regardAvecRecul:entry.review||'',relectureLe:entry.reviewedAt||''}:{})
  };
}
function svgPart(type,attrs,txt){
  const node=document.createElementNS('http://www.w3.org/2000/svg',type);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
  if(txt)node.textContent=txt;
  return node;
}
function buildWheel(){
  const svg=$('emotion-wheel');
  const point=(r,a)=>[180+r*Math.cos(a*Math.PI/180),180+r*Math.sin(a*Math.PI/180)].join(' ');
  wheelWords.forEach(([word,color],i)=>{
    const a=30*i-90, start=a-15, end=a+15;
    const g=svgPart('g',{role:'button',tabindex:'0','aria-label':word,'aria-pressed':'false'});
    const d=['M',point(65,start),'L',point(177,start),'A177 177 0 0 1',point(177,end),
      'L',point(65,end),'A65 65 0 0 0',point(65,start),'Z'].join(' ');
    const rot=a>90?a-180:a;
    const [x,y]=point(123,a).split(' ');
    g.append(svgPart('path',{d,fill:color}),svgPart('text',{x,y,dy:5,transform:'rotate('+rot+' '+x+' '+y+')'},word));
    const [cx,cy]=point(78,a).split(' ');
    g.append(svgPart('circle',{cx,cy,r:10}),svgPart('path',{d:'M-5 0 l3 4 7 -8',transform:'translate('+cx+' '+cy+')',class:'tick'}));
    g.addEventListener('click',()=>wordChecks.get(word).click());
    g.addEventListener('keydown',e=>{
      if(e.key===' '||e.key==='Enter'){e.preventDefault();if(!e.repeat)wordChecks.get(word).click()}
    });
    wheelButtons.set(word,g);
    svg.append(g);
  });
  const center=svgPart('g',{'aria-hidden':'true',class:'wheel-center'});
  center.append(svgPart('circle',{cx:180,cy:180,r:60,fill:'#f1f7f4'}),
    svgPart('path',{d:'M180 169 C152 150 174 139 180 150 C186 139 208 150 180 169Z',fill:'#37786a'}),
    svgPart('text',{id:'wheel-count',x:180,y:190},'Ici et'),
    svgPart('text',{id:'wheel-caption',x:180,y:209},'maintenant'));
  svg.append(center);
}
function setMode(list){
  $('emotion-wheel').toggleAttribute('hidden',list);
  $('eventEmotion').hidden=!list;
  $('picker-mode').textContent=list?'Roue':'Liste';
  $('picker-mode').setAttribute('aria-label',list?'Afficher la roue':'Afficher la liste');
}
function addWord(word,primary=false){
  if(wordChecks.has(word))return;
  const input=chip($(primary?'eventEmotion':'eventEmotionMore'),'eventEmotion',word);
  input.addEventListener('change',()=>{
    if(input.checked){
      const unknown=unknownWords.includes(word);
      for(const [other,check] of wordChecks){
        if(other!==word && (unknown||unknownWords.includes(other)))check.checked=false;
      }
    }
    syncPicker();
  });
  wordChecks.set(word,input);
}
function syncPicker(nuanceSelection){
  const selected=picked('eventEmotion');
  for(const [word,g] of wheelButtons)g.setAttribute('aria-pressed',String(selected.includes(word)));
  $('wheel-count').textContent=selected.length?String(selected.length):'Ici et';
  $('wheel-caption').textContent=selected.length?'choix':'maintenant';
  const dest=$('instant-intensities');
  dest.replaceChildren();
  dest.hidden=!selected.length;
  for(const word of journalState.levels.keys())if(!selected.includes(word))journalState.levels.delete(word);
  if(selected.some(w=>!unknownWords.includes(w)))dest.append(element('p','Intensité facultative, de 1 à 5','level-caption'));
  for(const word of selected){
    const row=element('div',undefined,'emotion-scale');
    const remove=element('button',word+' ×','remove-word');
    remove.type='button';
    remove.setAttribute('aria-label','Retirer '+word);
    remove.addEventListener('click',()=>wordChecks.get(word).click());
    row.append(remove);
    if(!unknownWords.includes(word)){
      const buttons=element('div',undefined,'level-buttons');
      buttons.setAttribute('role','group');
      buttons.setAttribute('aria-label','Intensité de '+word);
      intensityLabels.forEach((label,i)=>{
        const n=i+1, b=element('button',String(n));
        b.type='button';
        b.setAttribute('aria-label',word+', '+n+' sur 5, '+label);
        b.setAttribute('aria-pressed',String(journalState.levels.get(word)===n));
        b.addEventListener('click',()=>{
          const unset=journalState.levels.get(word)===n;
          if(unset)journalState.levels.delete(word);
          else journalState.levels.set(word,n);
          for(const node of buttons.children)node.setAttribute('aria-pressed',String(!unset&&node===b));
          journalState.dirty=true;
        });
        buttons.append(b);
      });
      row.append(buttons);
    }
    dest.append(row);
  }
  renderNuances('eventEmotion',nuanceSelection);
  $('journal-nuances').hidden=$('eventEmotionNuances').hidden;
}
function dateInput(d){return localDate(d)+'T'+d.toTimeString().slice(0,5)}
function resetInstantForm(){
  $('instant-form').reset();
  journalState.editing=null;
  journalState.dirty=false;
  journalState.levels.clear();
  $('journal-date').value=dateInput(new Date());
  $('instant-save').textContent='Enregistrer dans mon journal';
  $('instant-editing').hidden=$('instant-cancel').hidden=true;
  if(storageOK)$('instant-status').textContent='';
  for(const node of $('instant-form').querySelectorAll('details'))node.open=false;
  syncPicker([]);
}
function journalPanel(reading,message=''){
  journalState.reading=reading;
  $('instant-form').hidden=reading;
  $('journal-pages').hidden=!reading;
  $('journal-write').setAttribute('aria-pressed',String(!reading));
  $('journal-read').setAttribute('aria-pressed',String(reading));
  $('journal-message').textContent=message;
  if(reading)renderJournal();
  else if(!journalState.editing&&!journalState.dirty)$('journal-date').value=dateInput(new Date());
  window.scrollTo(0,0);
}
function enterJournal(){journalPanel(false)}
function editInstant(r){
  if(journalState.dirty&&!confirm("Abandonner la saisie en cours pour ouvrir cette entrée ?"))return;
  resetInstantForm();
  journalState.editing=r;
  $('journal-date').value=dateInput(new Date(r.timestamp));
  for(const [id,key] of Object.entries(journalInputs))$(id).value=r[key]||'';
  for(const word of r.nowEmotion||[]){
    addWord(word);
    wordChecks.get(word).checked=true;
    if(!wheelButtons.has(word))$('eventEmotionMoreDetails').open=true;
    if(journalWord(r,word)!==word)journalState.levels.set(word,r.emotionLevels[word]);
  }
  syncPicker(r.nowEmotionNuance||[]);
  for(const box of $('eventImpulse').querySelectorAll('input'))box.checked=(r.impulse||[]).includes(box.value);
  $('journal-nuances').open=!!r.nowEmotionNuance?.length;
  if(r.nowOtherEmotion)$('eventEmotionMoreDetails').open=true;
  $('instant-deep').open=!!(r.thought||r.impulse?.length||r.impulseDetail||r.signal||r.fitsFacts||r.emotionUseful||r.actionUseful);
  $('journal-later').open=reflectionKeys.some(key=>r[key]);
  $('instant-editing').hidden=$('instant-cancel').hidden=false;
  $('instant-save').textContent='Enregistrer les modifications';
  navigate('instant');
}
function saveInstant(event){
  event.preventDefault();
  if(!storageOK)return;
  const prev=journalState.editing, stamp=$('journal-date').value, now=new Date();
  const fail=text=>{$('instant-status').textContent=text};
  if(prev&&JSON.stringify(records.find(r=>r.id===prev.id))!==JSON.stringify(prev)){
    fail("Cette entrée a changé ou a été supprimée. Rouvre-la depuis le journal.");return;
  }
  const sameTime=prev&&dateInput(new Date(prev.timestamp))===stamp;
  // Conserver les secondes pour classer les saisies rapides faites dans la même minute.
  const when=sameTime?new Date(prev.timestamp):!prev&&stamp===dateInput(now)?now:new Date(stamp);
  if(!Number.isFinite(when.getTime())||dateInput(when)!==stamp||when>now&&!sameTime){
    fail("Vérifie la date et l'heure de cet instant.");return;
  }
  const fields=Object.fromEntries(Object.entries(journalInputs).map(([id,k])=>[k,$(id).value.trim()]));
  const nowEmotion=picked('eventEmotion'), impulse=picked('eventImpulse');
  if(!nowEmotion.length&&!impulse.length&&!Object.values(fields).some(Boolean)){
    fail('Choisis une émotion ou écris quelques mots pour enregistrer.');return;
  }
  const entry={
    ...prev,...fields,kind:'instant',id:prev?.id??(globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2)),
    timestamp:sameTime?prev.timestamp:when.toISOString(), day:sameTime?prev.day:localDate(when),
    createdAt:prev?.createdAt||prev?.timestamp||now.toISOString(),updatedAt:now.toISOString(),
    nowEmotion,nowEmotionNuance:picked('eventEmotionNuance'),impulse,
    emotionLevels:Object.fromEntries(journalState.levels)
  };
  if(reflectionKeys.some(k=>(prev?.[k]||'')!==fields[k])){
    entry.reviewedAt=reflectionKeys.some(k=>fields[k])?now.toISOString():'';
  }
  if(!persist(prev?records.map(r=>r.id===prev.id?entry:r):[...records,entry]))return;
  resetInstantForm();
  clearJournalFilters();
  refresh();
  journalPanel(true,prev?'Modifications enregistrées sur cet appareil.':'Entrée enregistrée sur cet appareil.');
}
function filterEmotion(list,value){
  return value?list.filter(r=>r.nowEmotion?.includes(value)||r.nowEmotionNuance?.includes(value)):list;
}
function refreshJournal(){
  const words=uniq(records.filter(r=>r.kind==='instant').flatMap(r=>[...(r.nowEmotion||[]),...(r.nowEmotionNuance||[])])).sort((a,b)=>a.localeCompare(b,'fr'));
  for(const select of [$('journal-emotion'),$('export-emotion')]){
    const old=select.value;
    select.replaceChildren(new Option('Toutes les émotions',''));
    for(const word of words)select.add(new Option(word,word));
    if(words.includes(old))select.value=old;
  }
  if(journalState.reading)renderJournal();
}
function clearJournalFilters(){
  for(const field of ['journal-from','journal-to','journal-emotion'])$(field).value='';
}
function renderJournal(){
  const from=$('journal-from').value,to=$('journal-to').value;
  const entries=filterEmotion(range(records.filter(r=>r.kind==='instant'),from,to),$('journal-emotion').value);
  const list=$('emotion-journal-list');
  list.replaceChildren();
  $('journal-count').textContent=entries.length+(entries.length===1?' entrée':' entrées');
  $('journal-export').disabled=!entries.length;
  if(!entries.length){
    const text=from&&to&&from>to?'La date de début est après la date de fin.':from||to||$('journal-emotion').value?'Aucune entrée pour ces critères.':'Tes émotions apparaîtront ici après enregistrement.';
    list.append(element('p',text,'empty'));
  }
  let day;
  for(const entry of entries){
    if(day!==entry.day){
      day=entry.day;
      list.append(element('h3',day===localDate()?"Aujourd'hui":formatDate(entry.timestamp),'journal-day'));
    }
    list.append(makeRecord(entry));
  }
}
function initJournal(){
  for(const id of Object.keys(journalChoices)){
    $(id).add(new Option('Sans réponse',''));
    for(const answer of ['Oui','En partie','Non','Je ne sais pas encore'])$(id).add(new Option(answer,answer));
  }
  for(const [word] of wheelWords)addWord(word,true);
  for(const word of [...unknownWords,...families,...moreEmotions,...extraWords])addWord(word);
  buildWheel();
  setMode(false);
  $('picker-mode').addEventListener('click',()=>setMode($('eventEmotion').hidden));
  $('instant-form').addEventListener('input',event=>{
    if(!journalState.editing&&!journalState.dirty&&event.target!==$('journal-date'))$('journal-date').value=dateInput(new Date());
    journalState.dirty=true;
    if(storageOK)$('instant-status').textContent='';
  });
  $('instant-form').addEventListener('submit',saveInstant);
  $('open-instant').addEventListener('click',()=>navigate('instant'));
  $('instant-cancel').addEventListener('click',()=>{
    if(journalState.dirty&&!confirm('Abandonner les modifications en cours ?'))return;
    resetInstantForm();journalPanel(true);
  });
  $('journal-read').addEventListener('click',()=>journalPanel(true));
  $('journal-write').addEventListener('click',()=>journalPanel(false));
  for(const id of ['journal-from','journal-to','journal-emotion'])$(id).addEventListener('change',renderJournal);
  $('journal-clear').addEventListener('click',()=>{clearJournalFilters();renderJournal()});
  $('journal-export').addEventListener('click',()=>{
    $('export-type').value='instant';
    for(const suffix of ['from','to','emotion'])$('export-'+suffix).value=$('journal-'+suffix).value;
    $('include-notes').checked=false;
    $('export-status').textContent='';
    navigate('settings');$('export-panel').scrollIntoView();
  });
  resetInstantForm();
}
