// SPDX-License-Identifier: AGPL-3.0-or-later
// Pure translation: Harmonic Ink project + drum grid -> Strudel code. One cycle is one bar.
// The result is evaluated as JavaScript, so every value written into it is validated here.
(function(global){
const NOTE=['c','db','d','eb','e','f','gb','g','ab','a','bb','b'];
const noteName=m=>NOTE[m%12]+(Math.floor(m/12)-1);
const KITS=['RolandTR909','RolandTR808','RolandTR707'];
const DRUMS=[['bd','Kick'],['sd','Snare'],['hh','Closed hat'],['oh','Open hat'],['cp','Clap']];
const VOICES={felt:'.s("triangle")',glass:'.s("sine")',warm:'.s("sawtooth").lpf(900).attack(.14).release(.35)',pluck:'.s("triangle").decay(.18).sustain(0)',bass:'.s("sine").lpf(500)'};
const SAMPLE=/^user[0-9]{1,3}$/;
const num=n=>String(Math.round(n*1000)/1000);

function drumState(project){
  const d=project&&project.drums||{},rows={};
  for(const [name,row] of Object.entries(d.rows||{}))
    if((DRUMS.some(x=>x[0]===name)||SAMPLE.test(name))&&Array.isArray(row))rows[name]=Array.from({length:16},(_,i)=>row[i]===true);
  return {kit:KITS.includes(d.kit)?d.kit:KITS[0],rows};
}

// One bar of one track as mini-notation. Notes that start together become a chord.
function barText(events){
  if(!events.length)return '~';
  const steps=new Map();
  for(const e of events){const k=e.beat;if(!steps.has(k))steps.set(k,[]);steps.get(k).push(noteName(e.note))}
  const tokens=[...steps.keys()].sort((a,b)=>a-b).map(k=>{const n=steps.get(k);return n.length>1?'['+n.join(',')+']':n[0]});
  return '['+tokens.join(' ')+']';
}

// A bar of played notes. 192 steps per bar; each lane is a sequence with weighted notes and rests.
function playedText(events){
  const lanes=[];
  for(const e of [...events].sort((a,b)=>a.beat-b.beat||a.note-b.note)){
    const from=Math.min(191,Math.max(0,Math.round(e.beat*48))),to=Math.min(192,Math.max(from+1,Math.round((e.beat+e.len)*48)));
    let lane=lanes.find(x=>x.end<=from);
    if(!lane){lane={end:0,tokens:[]};lanes.push(lane)}
    if(from>lane.end)lane.tokens.push('~@'+(from-lane.end));
    lane.tokens.push(noteName(e.note)+'@'+(to-from));lane.end=to;
  }
  return '['+lanes.map(x=>x.tokens.concat(x.end<192?['~@'+(192-x.end)]:[]).join(' ')).join(', ')+']';
}

// available: names of own samples loaded this session. sounds: per-track own sample, or ''.
function toStrudel(project,{sounds=[],available=[]}={}){
  const parts=[],solo=project.layers.some(l=>l.solo),own=n=>SAMPLE.test(n)&&available.includes(n);
  project.layers.forEach((layer,l)=>{
    if(layer.mute||layer.volume<=0||(solo&&!layer.solo))return;
    const bars=[],gates=[];let any=false;
    for(let b=0;b<project.bars;b++){
      const clip=layer.clips[b],events=clip?global.HI.clipEvents(clip,l,layer,0):[];
      if(events.length)any=true;
      const played=!!(clip&&clip.notes&&events.length);
      bars.push(played?playedText(events):barText(events));gates.push(num(played?1:(clip&&clip.gate!==undefined?clip.gate:90)/100));
    }
    if(!any)return;
    const sound=own(sounds[l])?'.s("'+sounds[l]+'_p")':VOICES[layer.voice]||VOICES.felt;
    const loud=num(layer.volume/100*(l===0?.3:l===3?.8:.4));
    parts.push('  note("<'+bars.join(' ')+'>")'+sound+'.clip("<'+gates.join(' ')+'>").gain('+loud+')');
  });
  const drums=drumState(project);
  for(const [name,row] of Object.entries(drums.rows)){
    if(!row.some(Boolean)||(SAMPLE.test(name)&&!own(name)))continue;
    parts.push('  s("'+row.map(on=>on?name:'~').join(' ')+'")'+(SAMPLE.test(name)?'':'.bank("'+drums.kit+'")')+'.gain(.7)');
  }
  if(!parts.length)return '';
  const bpm=Math.max(40,Math.min(220,Number(project.bpm)||92));
  return 'setcps('+bpm+'/240)\nstack(\n'+parts.join(',\n')+'\n)';
}
global.HIPattern={toStrudel,drumState,noteName,KITS,DRUMS,SAMPLE};
})(typeof globalThis!=='undefined'?globalThis:window);
