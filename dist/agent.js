// SPDX-License-Identifier: AGPL-3.0-or-later
// The app's end of the local connector. Does nothing when the page is served any other way.
(function(){
const HEAD={'X-HI-App':'1'},CLIENT=Math.random().toString(36).slice(2);
let claimed=Date.now(),mirrored='';
const send=(path,body)=>fetch(path,{method:'POST',headers:{...HEAD,'Content-Type':'application/json'},body:JSON.stringify(body)});
const context=()=>({takes,samples:ownSamples.map(s=>({id:s.id,label:s.label})),sounds:trackSounds});

function state(){
  const lines=[HIActions.describe(project,context())];
  if(drafts.size)lines.push('','Uncommitted drafts (they play, and are not in the list above): '+[...drafts.keys()].map(k=>{const [t,b]=k.split(':').map(Number);return HIActions.TRACKS[t]+' bar '+(b+1)}).join(', '));
  const played=takes.filter(t=>t.notes.some(n=>n.len>0));
  lines.push('','TAKES on the play surface (newest last):'+(played.length?'':' none'));
  takes.forEach((t,i)=>{if(t.notes.some(n=>n.len>0))lines.push('  take '+(i+1)+(t.kept?' (kept)':'')+': '+HIActions.describeTake(t))});
  if(ownSamples.length)lines.push('','Saved samples: '+ownSamples.map(s=>s.id+' "'+s.label+'"').join(', '));
  lines.push('','Now: '+(playing?'playing':'stopped')+', showing the '+(surface.hidden?'studio':'play surface')+', selected '+HIActions.TRACKS[layer]+' bar '+(bar+1)+'.');
  return lines.join('\n');
}
function announce(text){status(text);$('surfaceStatus').textContent=text}
function refresh(){changed();if(!surface.hidden){renderControls();renderTakes()}}

function applyActions(actions){
  const result=HIActions.apply(project,actions,context());
  if(!validate(result.project))throw Error('The result is not a valid song. Nothing was changed.');
  // One undo step for the whole request, drafts included.
  checkpoint('all');
  project=result.project;
  for(const k of result.touched)drafts.delete(k);
  for(const k of [...drafts.keys()])if(+k.split(':')[1]>=project.bars)drafts.delete(k);
  result.sounds.forEach((s,i)=>trackSounds[i]=s);keepSounds();
  bar=Math.min(bar,project.bars-1);keyboard=[];stroke=null;
  refresh();
  announce('Agent: '+result.summary.join('. ')+'.');
  return result.summary.join('\n');
}
async function control(command){
  if(command==='play'){
    if(!playing)await play();
    renderControls();
    if(!playing)return 'Not playing: '+$('status').textContent;
    const sound=hybridOn?strudel.getAudioContext():ctx;
    return sound&&sound.state!=='running'?'Started, but the browser stays silent until you click once on the page.':'Playing';
  }
  if(command==='stop'){stop();stopLoop();renderControls();return 'Stopped'}
  if(command==='undo'||command==='redo'){
    if(!(command==='undo'?history:future).length)return 'Nothing to '+command;
    $(command).onclick();
    if(!surface.hidden)renderControls();
    announce('Agent: '+command+'.');return command==='undo'?'Undid the last change':'Redid the change';
  }
  if(command==='studio'||command==='surface'){showSurface(command==='surface');return 'Showing the '+(command==='studio'?'studio':'play surface')}
  throw Error('Command must be play, stop, undo, redo, studio or surface');
}
function packageSong(){
  if(!HI.events(project).length&&!currentCode())throw Error('The song is empty, so there is nothing to package');
  let binary='';for(const b of HI.midi(project))binary+=String.fromCharCode(b);
  return {json:JSON.stringify(project,null,2),strudel:HIPattern.toStrudel(project,{sounds:trackSounds,available:ownSamples.map(s=>s.id)}),midi:btoa(binary),text:HIActions.describe(project,context())};
}
async function handle(request){
  if(request.op==='state')return {text:state()};
  if(request.op==='apply')return {text:applyActions(request.actions)};
  if(request.op==='control')return {text:await control(request.command)};
  if(request.op==='package')return {files:packageSong()};
  throw Error('Unknown request');
}
// Keeps a song file next to the connector up to date. The app stays the source of truth.
async function mirror(){
  const text=JSON.stringify(project);
  if(text===mirrored)return;
  if((await send('app/song',{client:CLIENT,project})).ok)mirrored=text;
}
async function listen(){
  for(;;){
    try{
      const reply=await fetch('app/next?client='+CLIENT+'&claimed='+claimed,{headers:HEAD,cache:'no-store'});
      if(!reply.ok)throw Error();
      const job=await reply.json();
      if(job.active)await mirror();
      if(job.id){
        let result;
        try{await restored;result={ok:true,...await handle(job.request)}}catch(e){result={ok:false,error:String(e.message||e)}}
        await send('app/result',{id:job.id,result});
        await mirror();
      }
    }catch{await new Promise(r=>setTimeout(r,3000))}
  }
}
// The tab you touched last is the one the agent works on.
for(const type of ['pointerdown','focus'])window.addEventListener(type,()=>{claimed=Date.now()},true);
if(location.protocol.startsWith('http'))fetch('app/hello',{headers:HEAD,cache:'no-store'}).then(r=>r.ok?r.json():null).then(info=>{
  if(info?.connector!=='harmonic-ink')return;
  // Save the song file as soon as anything changes.
  const basePersist=persist;let timer=null;
  persist=function(){basePersist();clearTimeout(timer);timer=setTimeout(()=>mirror().catch(()=>{}),300)};
  listen();
}).catch(()=>{});
})();
