// SPDX-License-Identifier: AGPL-3.0-or-later
// The play surface: touch the lattice and it sounds. Everything played is kept as a "take"
// that can be looped, kept into the arrangement, or discarded.
const TAKES_KEY='harmonic-ink-takes',TAKE_GAP=2500,MAX_TAKES=8;
const surface=$('surface'),pad=$('pad'),pg=pad.getContext('2d'),net=HI.lattice(8,6);
let padNodes=[],padScale=1,padW=0,padH=0,padFocus=0,playTrack=1,playOctave=4,takes=[],chosen=null,open=null,gapTimer=null,loopTimer=null,loopVoices=[];
const held=new Map(),buffers=new Map();

try{const kept=JSON.parse(localStorage.getItem(TAKES_KEY));if(Array.isArray(kept))takes=kept.filter(t=>t&&HITake.validNotes(t.notes)).slice(-MAX_TAKES).map(t=>({notes:t.notes,aligned:t.aligned===true,kept:t.kept===true}))}catch{}
chosen=takes.at(-1)||null;
const saveTakes=()=>{try{localStorage.setItem(TAKES_KEY,JSON.stringify(takes.filter(t=>t!==open)))}catch{}};

// ---- sound: starts on touch, stops on release
function sampleFor(track){return ownSamples.find(s=>s.id===trackSounds[track])}
async function bufferFor(sample){
  if(!buffers.has(sample.id))buffers.set(sample.id,audio().decodeAudioData(await sample.blob.arrayBuffer()));
  return buffers.get(sample.id);
}
function startVoice(midi,track,when){
  const c=audio(),at=when??c.currentTime,gain=c.createGain(),layerState=project.layers[track],level=layerState.volume/100*.22;
  const sample=sampleFor(track);let source=null,endAt=null;
  const voice={stop(end){
    // A note that has not started yet is silenced outright when playback is cancelled.
    if(end===undefined&&at>c.currentTime)gain.disconnect();
    endAt=Math.max(end??c.currentTime,at+.04);
    gain.gain.setTargetAtTime(.0001,endAt,layerState.voice==='warm'?.09:.04);
    if(source)source.stop(endAt+.5);
  }};
  const begin=node=>{source=node;node.start(Math.max(at,c.currentTime));if(endAt!==null)node.stop(Math.max(endAt,c.currentTime)+.5)};
  if(sample){
    bufferFor(sample).then(buffer=>{const node=c.createBufferSource();node.buffer=buffer;node.playbackRate.value=2**((midi-60)/12);node.connect(gain);begin(node)}).catch(()=>status('That sample could not be played.'));
  }else{
    const osc=c.createOscillator(),filter=c.createBiquadFilter();
    osc.type={felt:'triangle',glass:'sine',warm:'sawtooth',pluck:'triangle',bass:'sine'}[layerState.voice]||'sine';
    osc.frequency.value=440*2**((midi-69)/12);
    filter.type='lowpass';filter.frequency.value=layerState.voice==='warm'?900:layerState.voice==='bass'?500:4000;
    osc.connect(filter);filter.connect(gain);begin(osc);
  }
  return voice;
}
// ---- where a touch lands: a note, or the triad of a triangle
// kind 1 = notes only, 3 = chords only: a drag stays what it started as.
function targetAt(p,kind){
  const nearestNode=padNodes.reduce((a,n)=>Math.hypot(n.x-p.x,n.y-p.y)<Math.hypot(a.x-p.x,a.y-p.y)?n:a);
  if(kind!==3&&Math.hypot(nearestNode.x-p.x,nearestNode.y-p.y)<padScale*.3)return {key:'n'+nearestNode.id,ids:[nearestNode.id]};
  if(kind===1)return null;
  const f=net.triangles.findIndex(t=>HI.inside(p,t.map(i=>padNodes[i])));
  return f<0?null:{key:'f'+f,ids:net.triangles[f]};
}
function midisFor(target){
  const pcs=target.ids.map(i=>net.nodes[i].p);
  return pcs.length===1?[12*(playOctave+1)+pcs[0]]:HI.voicing(pcs,playOctave);
}
const nowBeats=()=>hybridOn?engine.repl.scheduler.now()*4:performance.now()/1000*project.bpm/60;

function press(key,target){
  clearTimeout(gapTimer);stopLoop();
  // A take keeps one clock: starting or stopping the song begins a new take.
  if(open&&open.aligned!==hybridOn)closeTake();
  if(!open){open={notes:[],aligned:hybridOn,kept:false};takes.push(open);while(takes.length>MAX_TAKES)takes.shift();chosen=open}
  const at=nowBeats(),midis=midisFor(target);
  const notes=midis.map(midi=>({midi,start:at,len:0,vel:.8}));
  open.notes.push(...notes);if(open.notes.length>256)open.notes.splice(0,open.notes.length-256);
  held.set(key,{target,notes,voices:midis.map(m=>startVoice(m,playTrack))});
  drawPad();renderTakes();
}
function release(key){
  const h=held.get(key);if(!h)return;
  held.delete(key);
  const end=nowBeats();
  for(const n of h.notes)n.len=Math.max(1/12,end-n.start);
  for(const v of h.voices)v.stop();
  if(!held.size){clearTimeout(gapTimer);gapTimer=setTimeout(closeTake,TAKE_GAP)}
  drawPad();renderTakes();
}
const releaseAll=()=>{for(const key of [...held.keys()])release(key)};
function closeTake(){
  clearTimeout(gapTimer);
  if(!open||held.size)return;
  open=null;saveTakes();renderTakes();
}

// ---- takes: loop, keep, discard
const gridValue=()=>Number($('snap').value);
const prepared=take=>HITake.prepare(take.notes.filter(n=>n.len>0),{grid:gridValue(),aligned:take.aligned});
function stopLoop(){
  clearTimeout(loopTimer);loopTimer=null;
  for(const v of loopVoices)v.stop();loopVoices=[];
  $('loopTake').textContent='▶ Loop it';
}
function loopTake(){
  if(loopTimer){stopLoop();return}
  closeTake();
  if(!chosen)return;
  const notes=prepared(chosen),beat=60/project.bpm,length=HITake.barCount(notes)*4*beat,c=audio();
  if(!notes.length)return;
  let next=c.currentTime+.05;
  const cycle=()=>{
    loopVoices=notes.map(n=>{const v=startVoice(n.midi,playTrack,next+n.start*beat);v.stop(next+(n.start+n.len)*beat);return v});
    next+=length;loopTimer=setTimeout(cycle,Math.max(30,(next-c.currentTime-.1)*1000));
  };
  cycle();$('loopTake').textContent='■ Stop loop';
}
// Places the take on the chosen track, in the first run of empty bars.
function keepTake(){
  closeTake();stopLoop();
  if(!chosen)return;
  const bars=HITake.toBars(prepared(chosen)),clips=project.layers[playTrack].clips;
  if(!bars.length)return;
  const free=b=>b>=project.bars||(!clips[b]&&!drafts.has(playTrack+':'+b));
  let at=0;while(at<32&&!bars.every((_,i)=>free(at+i)))at++;
  if(at+bars.length>32){status('No room left on '+defs[playTrack].name+'. Clear some bars in the studio.');say();return}
  checkpoint();
  while(project.bars<at+bars.length){project.bars++;project.layers.forEach(l=>l.clips.push(null))}
  bars.forEach((notes,i)=>{
    if(!notes.length)return;
    project.layers[playTrack].clips[at+i]=HIActions.noteClip(notes);
  });
  chosen.kept=true;layer=playTrack;bar=at;saveTakes();changed();renderTakes();
  status('Kept on '+defs[playTrack].name+', bar '+(at+1)+(bars.length>1?' to '+(at+bars.length):'')+'.');say();
}
function discardTake(){
  closeTake();stopLoop();
  if(!chosen)return;
  takes.splice(takes.indexOf(chosen),1);chosen=takes.at(-1)||null;saveTakes();renderTakes();
}
const say=()=>{$('surfaceStatus').textContent=$('status').textContent};

function renderTakes(){
  $('takes').replaceChildren(...takes.map((take,i)=>{
    const b=document.createElement('button'),notes=take===open?take.notes:prepared(take);
    b.className='take';b.setAttribute('aria-pressed',take===chosen);
    b.setAttribute('aria-label','Take '+(i+1)+(take.kept?', kept':''));
    const label=document.createElement('span');label.textContent=(take===open?'● ':take.kept?'✓ ':'')+'Take '+(i+1);b.append(label);
    const roll=document.createElement('span');roll.className='roll';
    const done=notes.filter(n=>n.len>0);
    if(done.length){
      const start=Math.min(...done.map(n=>n.start)),end=Math.max(...done.map(n=>n.start+n.len)),low=Math.min(...done.map(n=>n.midi)),high=Math.max(...done.map(n=>n.midi));
      for(const n of done){const line=document.createElement('i');line.style.left=(n.start-start)/(end-start||1)*100+'%';line.style.width=Math.max(2,n.len/(end-start||1)*100)+'%';line.style.top=(high===low?10:(high-n.midi)/(high-low)*20)+'px';roll.append(line)}
    }
    b.append(roll);b.onclick=()=>{closeTake();stopLoop();chosen=take;renderTakes()};
    return b;
  }));
  // Keep the chosen take visible when the strip is wider than the screen.
  const strip=$('takes'),sel=strip.querySelector('[aria-pressed=true]');
  if(sel)strip.scrollLeft+=Math.max(0,sel.getBoundingClientRect().right-strip.getBoundingClientRect().right);
  for(const id of ['loopTake','keepTake','discardTake'])$(id).disabled=!chosen;
}

// ---- drawing
function sizePad(){
  const r=pad.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1);
  if(!r.width||!r.height)return;
  padW=r.width;padH=r.height;pad.width=Math.round(padW*dpr);pad.height=Math.round(padH*dpr);pg.setTransform(dpr,0,0,dpr,0,0);
  const rows=5*Math.sqrt(3)/2;
  padScale=Math.min((padW-36)/7.5,(padH-48)/rows);
  const ox=(padW-7.5*padScale)/2,oy=(padH-rows*padScale)/2;
  padNodes=net.nodes.map(n=>({id:n.id,p:n.p,x:ox+n.x*padScale,y:oy+n.y*padScale}));
  drawPad();
}
function drawPad(){
  if(!padNodes.length)return;
  pg.clearRect(0,0,padW,padH);
  const lit=new Set([...held.values()].flatMap(h=>h.target.ids)),faces=new Set([...held.values()].filter(h=>h.target.ids.length===3).map(h=>h.target.key));
  net.triangles.forEach((t,f)=>{
    const minor=HI.chord(t.map(i=>net.nodes[i].p)).endsWith('m');
    pg.beginPath();t.forEach((i,k)=>pg[k?'lineTo':'moveTo'](padNodes[i].x,padNodes[i].y));pg.closePath();
    pg.fillStyle=faces.has('f'+f)?defs[playTrack].color+'aa':minor?'#75b9ae1c':'#d6b7761c';pg.fill();
    pg.strokeStyle='#3a4a50';pg.lineWidth=1;pg.stroke();
  });
  const radius=Math.max(11,Math.min(34,padScale*.25));
  for(const n of padNodes){
    const on=lit.has(n.id);
    pg.beginPath();pg.arc(n.x,n.y,on?radius*1.15:radius,0,Math.PI*2);pg.fillStyle=on?defs[playTrack].color:'#1b2527';pg.fill();
    pg.strokeStyle=document.activeElement===pad&&n.id===padFocus?'#fff':'#5a6a6e';pg.lineWidth=document.activeElement===pad&&n.id===padFocus?3:1;pg.stroke();
    pg.fillStyle=on?'#172022':'#e1e4da';pg.font='600 '+Math.max(11,Math.min(20,padScale*.2))+'px system-ui';pg.textAlign='center';pg.textBaseline='middle';pg.fillText(HI.names[n.p],n.x,n.y+.5);
  }
  const names=[...held.values()].map(h=>h.target.ids.length===3?HI.chord(h.target.ids.map(i=>net.nodes[i].p)):HI.names[net.nodes[h.target.ids[0]].p]);
  $('nowPlaying').textContent=names.join(' + ');
}

// ---- input
const spot=e=>{const r=pad.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
const fingers=new Set();
pad.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  e.preventDefault();pad.setPointerCapture(e.pointerId);fingers.add(e.pointerId);
  const t=targetAt(spot(e));if(t)press(e.pointerId,t);
});
pad.addEventListener('pointermove',e=>{
  if(!fingers.has(e.pointerId))return;
  const h=held.get(e.pointerId),t=targetAt(spot(e),h?.target.ids.length);
  if(!t||h?.target.key===t.key)return;
  release(e.pointerId);press(e.pointerId,t);
});
for(const type of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(type,e=>{fingers.delete(e.pointerId);release(e.pointerId)});
pad.addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();const n=padNodes[padFocus],dx=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,dy=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0,x=n.x+dx*padScale,y=n.y+dy*padScale*.866;
    padFocus=padNodes.reduce((a,m)=>Math.hypot(m.x-x,m.y-y)<Math.hypot(a.x-x,a.y-y)?m:a).id;drawPad();
  }else if((e.key==='Enter'||e.key===' ')&&!e.repeat){e.preventDefault();press('key',{key:'n'+padFocus,ids:[padFocus]})}
});
pad.addEventListener('keyup',e=>{if(e.key==='Enter'||e.key===' ')release('key')});
pad.addEventListener('focus',drawPad);pad.addEventListener('blur',()=>{release('key');drawPad()});
window.addEventListener('blur',releaseAll);
document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseAll();stopLoop()}});

// ---- controls and the move between playing and refining
function renderControls(){
  $('playTracks').replaceChildren(...defs.map((d,l)=>{const b=document.createElement('button');b.textContent=d.mark+' '+d.name;b.style.setProperty('--ink',d.color);b.setAttribute('aria-pressed',l===playTrack);b.onclick=()=>{releaseAll();stopLoop();playTrack=l;playOctave=project.layers[l].oct;renderControls();drawPad()};return b}));
  $('playOct').textContent='Octave '+playOctave;
  $('backing').textContent=playing?'■ Stop song':'▶ Play song';
}
function showSurface(on){
  releaseAll();stopLoop();closeTake();
  surface.hidden=!on;document.body.classList.toggle('surfacing',on);
  if(on){renderControls();renderTakes();sizePad()}else render();
}
$('octDown').onclick=()=>{playOctave=Math.max(2,playOctave-1);renderControls()};
$('octUp').onclick=()=>{playOctave=Math.min(6,playOctave+1);renderControls()};
$('snap').onchange=()=>{stopLoop();renderTakes()};
$('backing').onclick=async()=>{closeTake();stopLoop();await play();renderControls();say()};
$('loopTake').onclick=loopTake;$('keepTake').onclick=keepTake;$('discardTake').onclick=discardTake;
$('toStudio').onclick=()=>showSurface(false);
$('toPlay').onclick=()=>showSurface(true);
new ResizeObserver(sizePad).observe(pad);
playOctave=project.layers[playTrack].oct;
showSurface(true);
restored.then(renderControls);
