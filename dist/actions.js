// SPDX-License-Identifier: AGPL-3.0-or-later
// Song actions: the vocabulary an agent uses to write and adjust a song, in musical terms.
// Pure functions: apply() works on a copy and either does every action or none of them.
// Needs HI (music.js), HITake (take.js) and HIPattern (pattern.js).
(function(global){
const TRACKS=['harmony','melody','loop','bass'];
const INSTRUMENTS=['felt','glass','warm','pluck','bass'];
const LETTER={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const OUT=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const DURATION={w:4,h:2,q:1,e:.5,s:.25};
const DRUM_NAMES={kick:'bd',snare:'sd',closedHat:'hh',openHat:'oh',clap:'cp',bd:'bd',sd:'sd',hh:'hh',oh:'oh',cp:'cp'};
const KIT_NAMES={909:'RolandTR909',808:'RolandTR808',707:'RolandTR707'};
const QUALITY={'':[0,4,7],maj:[0,4,7],m:[0,3,7],min:[0,3,7],'-':[0,3,7],dim:[0,3,6],'°':[0,3,6],aug:[0,4,8],'+':[0,4,8],'5':[0,7],sus2:[0,2,7],sus4:[0,5,7],sus:[0,5,7],
  '6':[0,4,7,9],m6:[0,3,7,9],'69':[0,4,7,9,14],'7':[0,4,7,10],maj7:[0,4,7,11],M7:[0,4,7,11],m7:[0,3,7,10],min7:[0,3,7,10],'m(maj7)':[0,3,7,11],m7b5:[0,3,6,10],'ø':[0,3,6,10],'ø7':[0,3,6,10],dim7:[0,3,6,9],'°7':[0,3,6,9],'7sus4':[0,5,7,10],
  add9:[0,4,7,14],madd9:[0,3,7,14],'9':[0,4,7,10,14],maj9:[0,4,7,11,14],m9:[0,3,7,10,14],'11':[0,7,10,14,17],m11:[0,3,7,10,14,17],'13':[0,4,10,14,21],'7b9':[0,4,7,10,13],'7#9':[0,4,7,10,15],'7#5':[0,4,8,10],'7b5':[0,4,6,10]};
const MODES={major:[0,2,4,5,7,9,11],ionian:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10],aeolian:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],phrygian:[0,1,3,5,7,8,10],lydian:[0,2,4,6,7,9,11],mixolydian:[0,2,4,5,7,9,10],locrian:[0,1,3,5,6,8,10],'harmonic minor':[0,2,3,5,7,8,11],'melodic minor':[0,2,3,5,7,9,11]};
const mod=n=>((n%12)+12)%12;
const round=n=>Math.round(n*1000)/1000;
const fail=message=>{throw Error(message)};
const net=()=>global.HI.lattice(8,6);

// ---- pitches, durations, chords
const accidental=s=>s==='#'||s==='♯'?1:s==='b'||s==='♭'?-1:0;
function midiOf(name){
  if(Number.isInteger(name)){if(name<0||name>127)fail('MIDI note '+name+' is out of range');return name}
  const m=/^([A-Ga-g])([#b♯♭]?)(-?\d)$/.exec(String(name));
  if(!m)fail('Not a pitch: "'+name+'". Write note and octave, like C4, F#3 or Bb5');
  const midi=12*(Number(m[3])+1)+LETTER[m[1].toUpperCase()]+accidental(m[2]);
  if(midi<0||midi>127)fail('Pitch '+name+' is out of range');
  return midi;
}
const pitchName=m=>OUT[mod(m)]+(Math.floor(m/12)-1);
function durationOf(text){
  const m=/^([whqes])(\.?)(t?)$/.exec(text);
  if(m)return DURATION[m[1]]*(m[2]?1.5:1)*(m[3]?2/3:1);
  const n=Number(text);
  if(!(n>0&&n<=64))fail('Not a duration: "'+text+'". Use w h q e s (add . for dotted, t for triplet) or a number of beats');
  return n;
}
function parseChord(symbol){
  const m=/^([A-G])([#b♯♭]?)(.*?)(?:\/([A-G])([#b♯♭]?))?$/.exec(String(symbol).trim());
  if(!m)fail('Not a chord symbol: "'+symbol+'"');
  const quality=m[3].replace('♭','b').replace('♯','#');
  if(!Object.prototype.hasOwnProperty.call(QUALITY,quality))fail('Unknown chord quality in "'+symbol+'". Known: '+Object.keys(QUALITY).filter(Boolean).join(' '));
  const root=mod(LETTER[m[1]]+accidental(m[2]));
  return {root,intervals:QUALITY[quality],bass:m[4]?mod(LETTER[m[4]]+accidental(m[5])):null,name:String(symbol).trim()};
}
// Roman numerals in a key, e.g. "ii7" in "C major" or "bVII" in "A minor".
function romanToSymbol(numeral,key){
  const k=/^([A-G])([#b♯♭]?)\s+(.+)$/.exec(String(key).trim());
  const scale=k&&MODES[k[3].toLowerCase()];
  if(!scale)fail('Give the key as a note and mode, like "A minor" or "D dorian"');
  const m=/^([b#♭♯]?)(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)(.*?)(?:\/([A-G][#b]?))?$/.exec(numeral);
  if(!m)return null;
  const degree=['i','ii','iii','iv','v','vi','vii'].indexOf(m[2].toLowerCase()),minor=m[2]===m[2].toLowerCase();
  // A flat is read against the major scale (bVII is G in A minor, Bb in C major); a sharp raises the key's own degree.
  const bend=accidental(m[1]),step=bend<0?MODES.major[degree]:scale[degree];
  const root=mod(LETTER[k[1]]+accidental(k[2])+step+bend);
  let quality=m[3];
  if(quality==='o'||quality==='°')quality='dim';else if(quality==='o7'||quality==='°7')quality='dim7';else if(quality==='ø'||quality==='ø7')quality='m7b5';
  else if(minor&&['','6','7','9','11','add9'].includes(quality))quality=quality==='add9'?'madd9':'m'+quality;
  return OUT[root]+quality+(m[4]?'/'+m[4]:'');
}
function chordFor(token,key){
  if(/^[b#♭♯]?[ivIV]/.test(token)){
    if(!key)fail('"'+token+'" is a Roman numeral, so give a key too');
    const symbol=romanToSymbol(token,key);
    if(symbol)return {...parseChord(symbol),numeral:token};
  }
  return parseChord(token);
}
// Chord tones as MIDI notes, root in the given octave. "smooth" picks the inversion nearest the chord before.
function voice(chord,octave,style,previous){
  const base=12*(octave+1)+chord.root;
  let notes=chord.intervals.map(i=>base+i);
  if(style==='spread'&&notes.length>2)notes[1]+=12;
  else if(style==='first'&&notes.length>1)notes.push(notes.shift()+12);
  else if(style==='second'&&notes.length>2){notes.push(notes.shift()+12);notes.push(notes.shift()+12)}
  else if(style==='smooth'&&previous?.length){
    const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
    let best=null,score=Infinity;
    for(let shift=-12;shift<=12;shift+=12){
      let turn=notes.map(n=>n+shift);
      for(let i=0;i<notes.length;i++){
        const moved=turn.reduce((sum,n)=>sum+Math.min(...previous.map(p=>Math.abs(p-n))),0)+Math.abs(mean(turn)-mean(previous))*.5;
        if(moved<score){score=moved;best=[...turn]}
        turn=[...turn.slice(1),turn[0]+12];
      }
    }
    notes=best;
  }else if(style&&!['close','spread','first','second','smooth'].includes(style))fail('Voicing must be close, spread, first, second or smooth');
  notes.sort((a,b)=>a-b);
  if(chord.bass!==null){let low=notes[0]-1;while(mod(low)!==chord.bass)low--;notes=[low,...notes.filter(n=>mod(n)!==chord.bass||n<low)]}
  return notes.filter(n=>n>=0&&n<=127);
}

// ---- clips
// A clip holds real notes (beats from the bar start). ids and points only draw its shape on the lattice.
function noteClip(notes,name){
  const lattice=net(),pitches=[...new Set(notes.map(n=>mod(n.midi)))];
  const ids=pitches.map(pc=>lattice.nodes.filter(n=>n.p===pc).sort((a,b)=>Math.hypot(a.x-3.5,a.y-2)-Math.hypot(b.x-3.5,b.y-2))[0].id);
  const clip={ids,pitches,points:ids.map(i=>({x:lattice.nodes[i].x,y:lattice.nodes[i].y})),notes};
  if(name)clip.name=String(name).slice(0,40);
  return clip;
}
// What any clip sounds like, drawn or written, as notes within its bar.
const clipNotes=(project,t,b)=>{const clip=project.layers[t].clips[b];return clip?global.HI.clipEvents(clip,t,{...project.layers[t],volume:100},0).map(e=>({midi:e.note,start:e.beat,len:e.len,vel:clip.notes?round(Math.min(1,e.volume*.8)):.8})).sort((x,y)=>x.start-y.start||x.midi-y.midi):[]};
function put(project,touched,t,b,notes,name){
  project.layers[t].clips[b]=notes.length?noteClip(notes.map(n=>({midi:n.midi,start:round(n.start),len:round(n.len),vel:n.vel??.8})),name):null;
  touched.add(t+':'+b);
}

// ---- reading what an action points at
function trackOf(value,fallback){
  const name=String(value??fallback??'').toLowerCase(),t=TRACKS.indexOf(name);
  if(t<0)fail('Track must be one of '+TRACKS.join(', ')+(value===undefined?'':', not "'+value+'"'));
  return t;
}
function barNumber(value,fallback){
  const b=value===undefined?fallback:value;
  if(!Number.isInteger(b)||b<1||b>32)fail('Bar must be a whole number from 1 to 32');
  return b-1;
}
function grow(project,count){
  if(count>32)fail('A song can be at most 32 bars');
  while(project.bars<count){project.bars++;project.layers.forEach(l=>l.clips.push(null))}
}
// bars: 3, [2,5] meaning bars 2 to 5, or omitted for the whole song.
function range(project,bars){
  if(bars===undefined)return Array.from({length:project.bars},(_,i)=>i);
  const [from,to]=Array.isArray(bars)?bars:[bars,bars],a=barNumber(from),z=barNumber(to);
  if(z<a||z>=project.bars)fail('Bars '+from+' to '+to+' are outside the song, which has '+project.bars);
  return Array.from({length:z-a+1},(_,i)=>a+i);
}
const tracksOf=value=>value===undefined||value==='all'?[0,1,2,3]:[trackOf(value)];
// "bar 3" or "bars 3 to 6"; both arguments count from 1.
const span=(a,z)=>a===z?'bar '+a:'bars '+a+' to '+z;
const gridOf=value=>{
  if(value===undefined)return .25;
  const named={'off':0,'1/4':1,'1/8':.5,'1/16':.25,'1/32':.125,'1/8t':1/3,'1/16t':1/6};
  const g=Object.prototype.hasOwnProperty.call(named,value)?named[value]:Number(value);
  if(!(g>=0&&g<=4))fail('Grid must be 1/4, 1/8, 1/16, 1/32, 1/8t, 1/16t or off');
  return g;
};

// "E5:q G5:e r:e [C4 E4 G4]:h | ..." in sequence, or "E5@1+0.5" placed at a beat counted from 1.
// Returns one list of notes per bar.
function parseNotes(text){
  const tokens=String(text).match(/\[[^\]]*\](?::[^\s|]+)?|\||[^\s|\[\]]+/g)||[];
  const bars=[[]];let at=0,placed=false;
  const add=(midi,start,len,vel)=>{
    while(len>1e-6){
      const b=Math.floor(start/4+1e-6),part=Math.min(len,(b+1)*4-start);
      if(b>=32)fail('Too many bars');
      while(bars.length<=b)bars.push([]);
      bars[b].push({midi,start:Math.max(0,start-b*4),len:part,vel});start+=part;len-=part;
    }
  };
  let barStart=0;
  for(const token of tokens){
    if(token==='|'){
      if(placed){barStart+=4;at=barStart;placed=false}
      else{if(Math.abs(at/4-Math.round(at/4))>1e-3)fail('The notes before a "|" end '+round(at%4)+' beats into bar '+(Math.floor(at/4)+1)+', not on a bar line');barStart=at}
      continue;
    }
    const single=/^([A-Ga-g][#b♯♭]?-?\d)@([\d.]+)\+([\d.]+)(?:v([\d.]+))?$/.exec(token);
    if(single){
      const beat=Number(single[2]),len=Number(single[3]),vel=single[4]===undefined?.8:Number(single[4]);
      if(!(beat>=1&&beat<5&&len>0&&len<=64&&vel>=0&&vel<=1))fail('Check "'+token+'": beat is 1 to 4.99, length is in beats, velocity 0 to 1');
      add(midiOf(single[1]),barStart+beat-1,len,vel);placed=true;continue;
    }
    const m=/^(\[[^\]]*\]|[^:\[\]]+)(?::(.+))?$/.exec(token);
    if(!m)fail('Cannot read "'+token+'"');
    const len=durationOf(m[2]??'q');
    if(m[1]!=='r'){
      const pitches=m[1].startsWith('[')?m[1].slice(1,-1).trim().split(/[\s,]+/):[m[1]];
      for(const p of pitches)add(midiOf(p),at,len,.8);
    }
    at+=len;
  }
  for(const list of bars){if(list.length>256)fail('Too many notes in one bar');list.sort((a,b)=>a.start-b.start||a.midi-b.midi)}
  return bars;
}
// One entry per bar; a string such as "Am F" shares its bar between those chords.
function chordBars(action,project){
  const list=Array.isArray(action.chords)?action.chords:String(action.chords||'').split('|');
  const bars=list.map(entry=>String(entry).trim().split(/\s+/).filter(Boolean));
  if(!bars.length||bars.some(b=>!b.length||b.length>8))fail('Give chords as a list with one entry per bar, like ["Am7","Dm7 G7","Cmaj7"]');
  return bars.map(tokens=>tokens.map((token,i)=>({...chordFor(token,action.key),start:i*4/tokens.length,len:4/tokens.length})));
}
const gateOf=value=>{const g=value===undefined?.95:Number(value);if(!(g>=.05&&g<=1))fail('Gate must be from 0.05 to 1');return g};
const nameOf=chords=>chords.map(c=>c.name).join(' ');

const ACTIONS={
  newSong(p,a,c){
    p.bars=8;p.bpm=92;p.drums={kit:'RolandTR909',rows:{}};
    p.layers=[['felt',4],['glass',5],['pluck',4],['bass',2]].map(([voice,oct])=>({voice,oct,volume:75,mute:false,clips:Array(8).fill(null)}));
    for(let t=0;t<4;t++)for(let b=0;b<32;b++)c.touched.add(t+':'+b);
    return 'Started an empty song';
  },
  set(p,a,c){
    const done=[];
    if(a.bpm!==undefined){if(!(a.bpm>=40&&a.bpm<=220))fail('Tempo must be 40 to 220 BPM');p.bpm=Number(a.bpm);done.push('tempo '+p.bpm+' BPM')}
    if(a.bars!==undefined){
      const count=barNumber(a.bars)+1;grow(p,count);
      while(p.bars>count){p.bars--;p.layers.forEach((l,t)=>{l.clips.pop();c.touched.add(t+':'+p.bars)})}
      done.push(count+' bars');
    }
    if(!done.length)fail('set needs bpm or bars');
    return 'Set '+done.join(' and ');
  },
  track(p,a,c){
    const t=trackOf(a.track),l=p.layers[t],done=[];
    if(a.instrument!==undefined){if(!INSTRUMENTS.includes(a.instrument))fail('Instrument must be one of '+INSTRUMENTS.join(', '));l.voice=a.instrument;done.push(a.instrument)}
    if(a.octave!==undefined){if(!Number.isInteger(a.octave)||a.octave<2||a.octave>6)fail('Track octave must be 2 to 6');l.oct=a.octave;done.push('octave '+a.octave)}
    if(a.level!==undefined){if(!(a.level>=0&&a.level<=100))fail('Level must be 0 to 100');l.volume=Number(a.level);done.push('level '+a.level)}
    for(const flag of ['mute','solo'])if(a[flag]!==undefined){l[flag]=a[flag]===true;done.push((a[flag]===true?'':'un')+flag)}
    if(a.sample!==undefined){
      const found=a.sample===''?{id:''}:c.samples.find(s=>s.id===a.sample||s.label===a.sample);
      if(!found)fail('No saved sample called "'+a.sample+'"');
      c.sounds[t]=found.id;done.push(found.id?'sample '+found.label:'instrument sound');
    }
    if(!done.length)fail('track needs instrument, octave, level, mute, solo or sample');
    return TRACKS[t]+': '+done.join(', ');
  },
  chords(p,a,c){
    const t=trackOf(a.track,'harmony'),from=barNumber(a.bar,1),bars=chordBars(a,p),gate=gateOf(a.gate),octave=a.octave??p.layers[t].oct;
    grow(p,from+bars.length);
    let previous=from>0?clipNotes(p,t,from-1).map(n=>n.midi):null;
    bars.forEach((chords,i)=>{
      const notes=chords.flatMap(ch=>{previous=voice(ch,octave,a.voicing,previous);return previous.map(midi=>({midi,start:ch.start,len:ch.len*gate}))});
      put(p,c.touched,t,from+i,notes,nameOf(chords));
    });
    return 'Chords on '+TRACKS[t]+', '+span(from+1,from+bars.length)+': '+bars.map(nameOf).join(' | ');
  },
  arpeggio(p,a,c){
    const t=trackOf(a.track,'loop'),from=barNumber(a.bar,1),bars=chordBars(a,p),step=durationOf(a.rate??'e'),gate=gateOf(a.gate),octave=a.octave??p.layers[t].oct,shape=a.shape??'up';
    if(!['up','down','updown'].includes(shape))fail('Shape must be up, down or updown');
    if(step<.125)fail('Arpeggio rate is too fast');
    grow(p,from+bars.length);
    bars.forEach((chords,i)=>{
      const notes=chords.flatMap(ch=>{
        let tones=voice(ch,octave,'close');
        if(shape==='down')tones.reverse();else if(shape==='updown')tones=[...tones,...tones.slice(1,-1).reverse()];
        return Array.from({length:Math.max(1,Math.round(ch.len/step))},(_,k)=>({midi:tones[k%tones.length],start:ch.start+k*step,len:Math.min(step,ch.len-k*step)*gate})).filter(n=>n.len>0);
      });
      put(p,c.touched,t,from+i,notes,nameOf(chords));
    });
    return 'Arpeggio on '+TRACKS[t]+', '+span(from+1,from+bars.length);
  },
  bassline(p,a,c){
    const t=trackOf(a.track,'bass'),from=barNumber(a.bar,1),bars=chordBars(a,p),gate=gateOf(a.gate),octave=a.octave??p.layers[t].oct,style=a.style??'root';
    if(!['root','root-fifth','octaves'].includes(style))fail('Bass style must be root, root-fifth or octaves');
    grow(p,from+bars.length);
    bars.forEach((chords,i)=>{
      const notes=chords.flatMap(ch=>{
        const low=12*(octave+1)+(ch.bass??ch.root);
        if(style==='root')return [{midi:low,start:ch.start,len:ch.len*gate}];
        const step=style==='octaves'?.5:1,other=style==='octaves'?low+12:12*(octave+1)+ch.root+(ch.intervals.find(x=>x>=6&&x<=8)??7);
        return Array.from({length:Math.round(ch.len/step)},(_,k)=>({midi:k%2?other:low,start:ch.start+k*step,len:step*gate}));
      });
      put(p,c.touched,t,from+i,notes,nameOf(chords));
    });
    return 'Bass line on '+TRACKS[t]+', '+span(from+1,from+bars.length);
  },
  notes(p,a,c){
    const t=trackOf(a.track,'melody'),from=barNumber(a.bar,1),bars=parseNotes(a.notes);
    if(!bars.some(b=>b.length))fail('No notes given. To empty bars, use clear');
    grow(p,from+bars.length);
    bars.forEach((notes,i)=>put(p,c.touched,t,from+i,notes,a.name));
    return 'Wrote '+bars.flat().length+' notes on '+TRACKS[t]+', '+span(from+1,from+bars.length);
  },
  drums(p,a){
    const d=global.HIPattern.drumState(p);
    if(a.clear===true)d.rows={};
    if(a.kit!==undefined){const kit=KIT_NAMES[String(a.kit).replace(/^(Roland)?TR/i,'')];if(!kit)fail('Kit must be 909, 808 or 707');d.kit=kit}
    for(const [name,steps] of Object.entries(a.rows||{})){
      const row=DRUM_NAMES[name]||(global.HIPattern.SAMPLE.test(name)?name:null);
      if(!row)fail('Unknown drum "'+name+'". Use kick, snare, closedHat, openHat or clap');
      const text=String(steps).replace(/[\s|]/g,'');
      if(!/^[xX.\-]{16}$/.test(text))fail(name+' needs 16 steps of x (hit) and . (rest), like "x...x...x...x..."');
      d.rows[row]=[...text].map(ch=>ch==='x'||ch==='X');
    }
    p.drums=d;
    return 'Drums updated';
  },
  clear(p,a,c){
    const tracks=tracksOf(a.track),bars=range(p,a.bars);
    for(const t of tracks)for(const b of bars){p.layers[t].clips[b]=null;c.touched.add(t+':'+b)}
    return 'Cleared '+tracks.map(t=>TRACKS[t]).join(', ')+', '+span(bars[0]+1,bars.at(-1)+1);
  },
  copy(p,a,c){
    const tracks=tracksOf(a.track),bars=range(p,a.bars),to=barNumber(a.to),times=a.times??1;
    if(!Number.isInteger(times)||times<1||times>16)fail('times must be 1 to 16');
    const source=tracks.map(t=>bars.map(b=>p.layers[t].clips[b]));
    grow(p,to+bars.length*times);
    tracks.forEach((t,i)=>{for(let k=0;k<bars.length*times;k++){const clip=source[i][k%bars.length];p.layers[t].clips[to+k]=clip?JSON.parse(JSON.stringify(clip)):null;c.touched.add(t+':'+(to+k))}});
    return 'Copied '+span(bars[0]+1,bars.at(-1)+1)+' to bar '+(to+1)+(times>1?', '+times+' times':'');
  },
  transpose(p,a,c){
    const by=a.semitones;
    if(!Number.isInteger(by)||!by||Math.abs(by)>36)fail('semitones must be a whole number from -36 to 36');
    let count=0;
    for(const t of tracksOf(a.track))for(const b of range(p,a.bars)){
      const old=p.layers[t].clips[b];if(!old)continue;
      const notes=clipNotes(p,t,b).map(n=>({...n,midi:n.midi+by}));
      if(notes.some(n=>n.midi<0||n.midi>127))fail('That transposition goes out of range');
      const name=old.name?.replace(/(^|[\s\/])([A-G][#b]?)/g,(_,lead,root)=>lead+OUT[mod(LETTER[root[0]]+accidental(root[1])+by)]);
      put(p,c.touched,t,b,notes,name);count+=notes.length;
    }
    return 'Transposed '+count+' notes by '+by+' semitones';
  },
  quantize(p,a,c){
    const grid=gridOf(a.grid),strength=a.strength??1;
    if(!grid)fail('quantize needs a grid');
    if(!(strength>0&&strength<=1))fail('strength is from 0 to 1');
    for(const t of tracksOf(a.track))for(const b of range(p,a.bars)){
      if(!p.layers[t].clips[b])continue;
      const notes=clipNotes(p,t,b).map(n=>({...n,start:Math.min(3.875,Math.max(0,n.start+(Math.round(n.start/grid)*grid-n.start)*strength))}));
      put(p,c.touched,t,b,notes,p.layers[t].clips[b].name);
    }
    return 'Quantized';
  },
  // Moves the off-beat eighths (or sixteenths) later. amount is the position inside the pair: 0.5 is straight, 0.667 is triplet swing.
  swing(p,a,c){
    const amount=a.amount??.6,unit=gridOf(a.unit??'1/8');
    if(!(amount>=.5&&amount<=.75))fail('Swing amount is 0.5 (straight) to 0.75');
    for(const t of tracksOf(a.track))for(const b of range(p,a.bars)){
      if(!p.layers[t].clips[b])continue;
      const notes=clipNotes(p,t,b).map(n=>{
        const off=Math.abs(mod2(n.start,unit*2)-unit)<.02;
        return off?{...n,start:n.start-unit+unit*2*amount,len:Math.max(.0625,n.len-unit*(2*amount-1))}:n;
      });
      put(p,c.touched,t,b,notes,p.layers[t].clips[b].name);
    }
    return 'Swing '+amount;
  },
  // Small, exact edits to the notes already in one bar.
  edit(p,a,c){
    const t=trackOf(a.track),b=barNumber(a.bar);
    if(b>=p.bars||!p.layers[t].clips[b])fail(TRACKS[t]+' bar '+(b+1)+' is empty');
    const notes=clipNotes(p,t,b);
    const picked=notes.filter(n=>(a.pitch===undefined||n.midi===midiOf(a.pitch))&&(a.beat===undefined||Math.abs(n.start+1-a.beat)<.02));
    if(!picked.length)fail('No note matches in '+TRACKS[t]+' bar '+(b+1)+'. It has: '+describeNotes(notes));
    for(const n of picked){
      if(a.remove===true){notes.splice(notes.indexOf(n),1);continue}
      if(a.toPitch!==undefined)n.midi=midiOf(a.toPitch);
      if(a.toBeat!==undefined){if(!(a.toBeat>=1&&a.toBeat<5))fail('toBeat is 1 to 4.99');n.start=a.toBeat-1}
      if(a.nudge!==undefined)n.start=Math.min(3.999,Math.max(0,n.start+Number(a.nudge)));
      if(a.length!==undefined){if(!(a.length>0&&a.length<=4))fail('length is in beats, up to 4');n.len=Number(a.length)}
      if(a.velocity!==undefined){if(!(a.velocity>=0&&a.velocity<=1))fail('velocity is 0 to 1');n.vel=Number(a.velocity)}
      if(!Number.isFinite(n.start)||!Number.isFinite(n.len))fail('Edit values must be numbers');
    }
    notes.sort((x,y)=>x.start-y.start||x.midi-y.midi);
    const old=p.layers[t].clips[b];
    put(p,c.touched,t,b,notes,a.toPitch!==undefined||a.remove===true?undefined:old.name);
    return (a.remove===true?'Removed ':'Edited ')+picked.length+' note'+(picked.length>1?'s':'')+' in '+TRACKS[t]+' bar '+(b+1);
  },
  keepTake(p,a,c){
    const take=c.takes[(a.take??c.takes.length)-1];
    if(!take)fail('There is no take '+(a.take??'')+'. Takes on the play surface: '+c.takes.length);
    const t=trackOf(a.track,'melody'),from=barNumber(a.bar,1);
    const bars=global.HITake.toBars(global.HITake.prepare(take.notes.filter(n=>n.len>0),{grid:gridOf(a.snap),aligned:take.aligned}));
    if(!bars.length)fail('That take has no notes');
    grow(p,from+bars.length);
    bars.forEach((notes,i)=>put(p,c.touched,t,from+i,notes));
    return 'Put take '+(a.take??c.takes.length)+' on '+TRACKS[t]+', '+span(from+1,from+bars.length);
  }
};
const mod2=(n,m)=>((n%m)+m)%m;

// context: {takes, samples:[{id,label}], sounds:[4 sample ids or '']}
function apply(project,actions,context={}){
  if(!Array.isArray(actions)||!actions.length||actions.length>100)fail('Give a list of 1 to 100 actions');
  const copy=JSON.parse(JSON.stringify(project));
  const c={takes:context.takes||[],samples:context.samples||[],sounds:[...(context.sounds||['','','',''])],touched:new Set()};
  const summary=actions.map((a,i)=>{
    const name=a&&a.action;
    try{
      if(!Object.prototype.hasOwnProperty.call(ACTIONS,name))fail('Unknown action. Known: '+Object.keys(ACTIONS).join(', '));
      return ACTIONS[name](copy,a,c);
    }catch(e){throw Error('Action '+(i+1)+(name?' ('+name+')':'')+': '+e.message+'. Nothing was changed.')}
  });
  return {project:copy,sounds:c.sounds,touched:[...c.touched],summary};
}

const describeNotes=notes=>notes.map(n=>pitchName(n.midi)+'@'+round(n.start+1)+'+'+round(n.len)+(Math.abs((n.vel??.8)-.8)>.001?'v'+round(n.vel):'')).join(' ');
// The song as short text an agent can read, in the same notation the notes action accepts.
function describe(project,context={}){
  const lines=['Tempo '+project.bpm+' BPM, '+project.bars+' bars, 4/4. Notes are pitch@beat+length (beats; the first beat is 1).'];
  project.layers.forEach((l,t)=>{
    lines.push('',TRACKS[t].toUpperCase()+': '+l.voice+', octave '+l.oct+', level '+l.volume+(l.mute?', muted':'')+(l.solo?', solo':'')+(context.sounds?.[t]?', playing sample '+context.sounds[t]:''));
    const used=l.clips.map((clip,b)=>{
      if(!clip)return null;
      const label=clip.name||(!clip.notes&&t===0?(clip.chords?.length?clip.chords.map(global.HI.chord).join(' '):global.HI.chord(clip.pitches)):'');
      return '  bar '+(b+1)+(label?' ['+label+']':'')+(clip.notes?'':' (drawn)')+': '+describeNotes(clipNotes(project,t,b));
    }).filter(Boolean);
    lines.push(...(used.length?used:['  empty']));
  });
  const d=global.HIPattern.drumState(project),rows=Object.entries(d.rows).filter(([,r])=>r.some(Boolean));
  lines.push('','DRUMS ('+d.kit.replace('RolandTR','')+'): '+(rows.length?'':'empty'));
  for(const [name,row] of rows)lines.push('  '+(Object.keys(DRUM_NAMES).find(k=>DRUM_NAMES[k]===name)||name)+' '+row.map(on=>on?'x':'.').join(''));
  return lines.join('\n');
}
function describeTake(take){
  const notes=global.HITake.prepare(take.notes.filter(n=>n.len>0),{grid:0,aligned:take.aligned});
  return global.HITake.toBars(notes).map((bar,i)=>'bar '+(i+1)+': '+describeNotes(bar)).join(' | ');
}
global.HIActions={apply,describe,describeTake,noteClip,parseChord,parseNotes,romanToSymbol,midiOf,pitchName,TRACKS,NAMES:Object.keys(ACTIONS)};
})(typeof globalThis!=='undefined'?globalThis:window);
