// SPDX-License-Identifier: AGPL-3.0-or-later
// Joins the lattice to the Strudel engine. Loads after app.js and wraps its play, stop and render.
// If Strudel cannot load (offline, blocked), Play falls back to the built-in synth.
const STRUDEL_SRC='https://unpkg.com/@strudel/web@1.3.0/dist/index.js';
const STRUDEL_SRI='sha384-Be7toEZy01lox8utUZEOBM2nCd1jVX8R9A3YwfZ7j5kBTv/MKy+LlCbTWqE97W8x';
const kitUrls=[];
function originalKits(){return HIDrums.sampleMap(bytes=>{const url=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));kitUrls.push(url);return url})}
const synthPlay=play,synthStop=stop,baseRender=render;
let engine=null,engineLoading=null,hybridOn=false,loadingPlay=false,frame=null,lastCode='',updateTimer=null,startCycle=0;
const ownSamples=[],trackSounds=['','','',''];
const SOUNDS_KEY='harmonic-ink-track-sounds',SEQ_KEY='harmonic-ink-sample-seq';
try{const kept=JSON.parse(localStorage.getItem(SOUNDS_KEY));if(Array.isArray(kept))trackSounds.forEach((_,i)=>{if(HIPattern.SAMPLE.test(kept[i]))trackSounds[i]=kept[i]})}catch{}
const keepSounds=()=>{try{localStorage.setItem(SOUNDS_KEY,JSON.stringify(trackSounds))}catch{}};

// Own samples live in IndexedDB: audio is too large for localStorage.
function sampleStore(mode,action){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('harmonic-ink-samples',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('samples',{keyPath:'id'});
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('samples',mode),request=action(tx.objectStore('samples'));
      tx.oncomplete=()=>{db.close();resolve(request.result)};
      tx.onabort=tx.onerror=()=>{db.close();reject(tx.error)};
    };
  });
}
// One entry plays it as a drum hit; the pitched one treats the recording as middle C.
async function registerSample(sample){
  const url=URL.createObjectURL(sample.blob);
  await strudel.samples({[sample.id]:[url],[sample.id+'_p']:{c4:url}});
}
const restored=sampleStore('readonly',s=>s.getAll()).then(list=>{
  for(const x of list)if(HIPattern.SAMPLE.test(x.id)&&x.blob)ownSamples.push({id:x.id,label:String(x.label),blob:x.blob});
  ownSamples.sort((a,b)=>a.id.slice(4)-b.id.slice(4));
}).catch(()=>status('Saved samples could not be read in this browser.'));

function loadEngine(){
  if(engine)return Promise.resolve(engine);
  if(engineLoading)return engineLoading;
  engineLoading=new Promise((resolve,reject)=>{
    // Strudel publishes its functions as globals; remember the page's own so any it overwrites can be put back.
    const tag=document.createElement('script'),mine=Object.keys(window).filter(k=>typeof window[k]==='function').map(k=>[k,window[k]]);
    tag.src=STRUDEL_SRC;tag.integrity=STRUDEL_SRI;tag.crossOrigin='anonymous';
    tag.onload=async()=>{try{const repl=await strudel.initStrudel({prebake:()=>strudel.samples(originalKits())});for(const [name,fn] of mine)if(window[name]!==fn)window[name]=fn;await restored;for(const s of ownSamples)await registerSample(s);engine={repl};resolve(engine)}catch(e){reject(e)}};
    tag.onerror=()=>{tag.remove();reject(Error('Strudel did not load'))};
    document.head.append(tag);
  }).catch(e=>{engineLoading=null;throw e});
  return engineLoading;
}
const currentCode=()=>HIPattern.toStrudel(playable(),{sounds:trackSounds,available:ownSamples.map(s=>s.id)});

async function hybridPlay(){
  if(hybridOn||playing){hybridStop();return}
  if(loadingPlay)return;
  if(!currentCode()){status('Nothing to play yet. Draw on the lattice or tap some drum steps.');return}
  loadingPlay=true;status('Loading Strudel…');
  const token=++playToken;
  try{await loadEngine()}catch{loadingPlay=false;status('Strudel unavailable, using the built-in synth. Drums and own samples need Strudel.');synthPlay();return}
  loadingPlay=false;
  if(token!==playToken)return;
  try{lastCode=currentCode();await engine.repl.evaluate(lastCode)}catch{status('Strudel could not play this pattern.');return}
  hybridOn=true;playing=true;startCycle=null;
  $('play').textContent='■ Stop';
  status('Playing through Strudel. Draw or edit and you will hear it change.');
  frame=setInterval(followPlayhead,45);
}
// Lights the lattice and timeline from Strudel's own clock.
function followPlayhead(){
  const now=engine.repl.scheduler.now();
  if(startCycle===null)startCycle=Math.floor(Math.max(0,now));
  const cycles=Math.max(0,now);
  if(!$('loop').checked&&cycles-startCycle>=project.bars){hybridStop();return}
  const barNow=Math.floor(cycles)%project.bars,phase=barNow*4+(cycles%1)*4;
  $('position').textContent=String(barNow+1).padStart(2,'0')+'.'+(Math.floor(phase%4)+1);
  const active=new Set(HI.events(playable()).filter(e=>e.beat<=phase&&e.beat+e.len>phase).map(e=>e.pc));
  if([...active].join()!==[...liveNotes].join()){liveNotes=active;draw()}
  if(barNow!==activeBar){activeBar=barNow;renderTimeline()}
  document.querySelectorAll('.step').forEach(el=>el.classList.toggle('now',+el.dataset.step===Math.floor((cycles%1)*16)));
}
function hybridStop(){
  if(hybridOn){clearInterval(frame);strudel.hush();hybridOn=false;status('Playback stopped.');playing=false}
  document.querySelectorAll('.step.now').forEach(el=>el.classList.remove('now'));
  synthStop();
}
// Any change to drawings, tracks or drums is re-evaluated while playing.
function scheduleUpdate(){
  $('code').textContent=currentCode()||'// Draw something to write a pattern';
  if(!hybridOn)return;
  clearTimeout(updateTimer);
  updateTimer=setTimeout(async()=>{
    if(!hybridOn)return;
    const code=currentCode();if(code===lastCode)return;
    lastCode=code;
    if(!code){hybridStop();return}
    try{await engine.repl.evaluate(code)}catch{status('Strudel could not play that change.')}
  },120);
}

function setStep(name,i){
  checkpoint();
  const d=HIPattern.drumState(project);
  d.rows[name]=d.rows[name]||Array(16).fill(false);
  d.rows[name][i]=!d.rows[name][i];
  project.drums=d;changed();
}
function renderDrums(){
  const d=HIPattern.drumState(project);
  const rows=[...HIPattern.DRUMS,...ownSamples.map(s=>[s.id,s.label])];
  const focused=document.activeElement?.dataset?.cell;
  $('grid').replaceChildren(...rows.map(([name,label])=>{
    const row=document.createElement('div');row.className='drum-row';
    const title=document.createElement('span');title.textContent=label;title.title=label;
    const own=ownSamples.find(s=>s.id===name);
    if(own){
      const x=document.createElement('button'),text=document.createElement('span');
      x.className='remove';x.textContent='×';x.setAttribute('aria-label','Remove sample '+label);x.onclick=()=>removeSample(own);
      title.textContent='';text.textContent=label;title.className='own';title.append(x,text);
    }
    row.append(title);
    for(let i=0;i<16;i++){
      const b=document.createElement('button'),on=!!d.rows[name]?.[i];
      b.className='step'+(i%4===0?' beat':'');b.dataset.step=i;b.dataset.cell=name+':'+i;
      b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',label+' step '+(i+1));
      b.onclick=()=>setStep(name,i);row.append(b);
    }
    return row;
  }));
  if(focused)$('grid').querySelector('[data-cell="'+focused+'"]')?.focus({preventScroll:true});
  $('kit').value=d.kit;
  $('trackSound').replaceChildren(...[['','Instrument setting'],...ownSamples.map(s=>[s.id,s.label])].map(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;return o}));
  $('trackSound').value=trackSounds[layer];
  $('trackSoundLabel').textContent=defs[layer].name+' sound';
}
async function addSample(file){
  if(!file)return;
  if(file.size>10000000){status('That file is over 10 MB. Use a shorter sample.');return}
  status('Loading '+file.name+'…');
  try{
    await loadEngine();
    // Reject files the browser cannot decode before saving them.
    await strudel.getAudioContext().decodeAudioData(await file.arrayBuffer());
    // Ids are never reused, so old drum steps cannot pick up a different sound.
    const next=Math.max(Number(localStorage.getItem(SEQ_KEY))||0,...ownSamples.map(s=>+s.id.slice(4)))+1;
    if(next>999){status('Sample limit reached.');return}
    localStorage.setItem(SEQ_KEY,next);
    const sample={id:'user'+next,label:file.name.replace(/\.[^.]+$/,'').slice(0,24),blob:file};
    await registerSample(sample);
    let saved=true;
    try{await sampleStore('readwrite',s=>s.put({id:sample.id,label:sample.label,blob:sample.blob}))}catch{saved=false}
    ownSamples.push(sample);
    renderDrums();scheduleUpdate();
    status('Loaded '+file.name+(saved?' and saved in this browser.':'. It could not be saved, so it lasts until you reload.'));
  }catch{status('Could not load that sample.')}
}

async function removeSample(sample){
  if(!confirm('Remove "'+sample.label+'" from this browser? This cannot be undone.'))return;
  try{await sampleStore('readwrite',s=>s.delete(sample.id))}catch{status('Could not remove that sample.');return}
  ownSamples.splice(ownSamples.indexOf(sample),1);
  trackSounds.forEach((v,i)=>{if(v===sample.id)trackSounds[i]=''});keepSounds();
  renderDrums();scheduleUpdate();status('Removed '+sample.label+'.');
}

play=hybridPlay;stop=hybridStop;
render=function(){baseRender();renderDrums();scheduleUpdate()};
$('play').onclick=hybridPlay;
$('kit').onchange=e=>{checkpoint();const d=HIPattern.drumState(project);d.kit=e.target.value;project.drums=d;changed()};
$('trackSound').onchange=e=>{trackSounds[layer]=e.target.value;keepSounds();scheduleUpdate()};
$('sampleFile').onchange=async e=>{for(const f of e.target.files)await addSample(f);e.target.value=''};
$('starter').onclick=()=>{checkpoint();const at=list=>Array.from({length:16},(_,i)=>list.includes(i)),d=HIPattern.drumState(project);Object.assign(d.rows,{bd:at([0,8,10]),sd:at([4,12]),hh:at([0,2,4,6,8,10,12,14])});project.drums=d;changed()};
$('clearDrums').onclick=()=>{checkpoint();project.drums={kit:HIPattern.drumState(project).kit,rows:{}};changed()};
$('drumToggle').onclick=()=>{const open=$('drawer').hidden;$('drawer').hidden=!open;document.body.classList.toggle('drums-open',open);$('drumToggle').setAttribute('aria-expanded',open)};
$('copyCode').onclick=async()=>{try{await navigator.clipboard.writeText(currentCode());status('Strudel code copied.')}catch{status('Copy failed. Select the code and copy it by hand.')}};
render();
restored.then(()=>{renderDrums();scheduleUpdate()});
