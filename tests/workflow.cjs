// SPDX-License-Identifier: AGPL-3.0-or-later
// Deterministic DOM-contract tests, not a real browser/visual test.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('dist/index.html','utf8'),elements={};
const ctx=new Proxy({},{get:(o,p)=>o[p]||(()=>{}),set:(o,p,v)=>(o[p]=v,true)});
function el(tag='div'){return {tagName:tag.toUpperCase(),style:{setProperty(k,v){this[k]=v}},attrs:{},children:[],events:{},value:'',textContent:'',checked:true,disabled:false,scrollLeft:0,setAttribute(k,v){this.attrs[k]=v},append(...n){this.children.push(...n)},replaceChildren(...n){this.children=n},addEventListener(k,v){this.events[k]=v},getContext(){return ctx},getBoundingClientRect(){return {width:850,height:350,left:0,top:0}},setPointerCapture(){}}}
for(let m of html.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"/g))elements[m[2]]=el(m[1]);
const store={};const doc={getElementById:i=>elements[i]||assert.fail('Missing DOM #'+i),createElement:el,createTextNode:t=>t,activeElement:null,addEventListener(){}};
const sandbox={document:doc,window:{},devicePixelRatio:1,localStorage:{getItem:k=>store[k],setItem:(k,v)=>store[k]=v},ResizeObserver:class{observe(){}},console,clearInterval(){},setInterval(){return 1},setTimeout(){},confirm:()=>true};vm.createContext(sandbox);
for(let f of ['dist/take.js','dist/music.js','dist/pattern.js','dist/actions.js','dist/app.js'])vm.runInContext(fs.readFileSync(f,'utf8'),sandbox,{filename:f});
function val(x){return JSON.parse(JSON.stringify(vm.runInContext(x,sandbox)))}
function click(id){assert(!elements[id].disabled,id+' unexpectedly disabled');elements[id].onclick()}
function point(i){return val('faces['+i+'].points.reduce((a,b)=>({x:a.x+b.x/3,y:a.y+b.y/3}),{x:0,y:0})')}
function event(type,p){elements.net.events[type]({button:0,pointerId:1,clientX:p.x,clientY:p.y})}
function drag(a,b){event('pointerdown',a);event('pointermove',b);event('pointerup',b)}
const f=point(0);drag(f,f);assert.equal(elements.chord.textContent,'C');assert.equal(val('project.layers[0].clips[0]'),null);assert.equal(elements.draftState.textContent,'● DRAFT');click('commit');assert.equal(val('HI.chord(project.layers[0].clips[0].pitches)'),'C');
const g=point(1);drag(g,g);assert.equal(val('HI.chord(project.layers[0].clips[0].pitches)'),'C');click('clearDraft');assert.equal(elements.chord.textContent,'C');
click('journeyMode');drag(f,point(4));assert(val('current().chords.length')>=3);assert.equal(val('project.layers[0].clips[0].pitches.length'),3);click('commit');
const old=val('project.layers[0].clips[0]');click('duplicate');assert.deepEqual(val('project.layers[0].clips[1]'),old);click('undo');assert.equal(val('project.layers[0].clips[1]'),null);click('redo');assert.deepEqual(val('project.layers[0].clips[1]'),old);
vm.runInContext('selectCell(1,0)',sandbox);drag(val('nodes[0]'),val('nodes[3]'));assert.deepEqual(val('current().pitches'),[0,7,2,9]);assert.equal(val('project.layers[1].clips[0]'),null);vm.runInContext('selectCell(0,0);selectCell(1,0)',sandbox);assert.deepEqual(val('current().pitches'),[0,7,2,9]);click('commit');assert.equal(val('validate(project)'),true);assert.equal(val('validate(JSON.parse(localStorage.getItem("harmonic-ink-v1")))'),true);
let model=val('model');assert.equal(model.triangles.length,70);for(let t of model.triangles){let ps=t.map(i=>model.nodes[i].p);assert.equal(new Set(ps).size,3);assert(!vm.runInContext('HI.chord('+JSON.stringify(ps)+')',sandbox).includes('·'))}
const events=val('HI.events(project)');assert(events.length>10);assert(events.every(e=>Number.isInteger(e.note)&&e.beat>=0&&e.len>0));let m=Buffer.from(val('Array.from(HI.midi(project))'));assert.equal(m.toString('ascii',0,4),'MThd');assert.equal(m.readUInt16BE(10),5);let i=14;for(let k=0;k<5;k++){assert.equal(m.toString('ascii',i,i+4),'MTrk');i+=8+m.readUInt32BE(i+4)}assert.equal(i,m.length);
console.log('PASS: DOM contract, draft/commit/discard, journey, duplicate/undo/redo, melody, draft across selection, storage, 70 triangles, event data, MIDI chunk structure');

// v3: draft survives reload, visible preview, commit-and-advance and cleanup.
vm.runInContext('selectCell(1,2)',sandbox);
drag(val('nodes[0]'),val('nodes[2]'));
assert.equal(val('project.layers[1].clips[2]'),null);
assert.equal(val('JSON.parse(localStorage.getItem(DRAFT_KEY))[0][0]'),'1:2');
assert(elements.timeline.children[0].children.some(x=>x.className?.includes('has-draft')));
vm.runInContext('drafts.clear();restoreDrafts();render()',sandbox);
assert.deepEqual(val('current().pitches'),[0,7,2]);
click('commitNext');
assert.equal(val('bar'),3);
assert.deepEqual(val('project.layers[1].clips[2].pitches'),[0,7,2]);
assert.equal(val('JSON.parse(localStorage.getItem(DRAFT_KEY)).length'),0);
console.log('PASS: v3 persisted draft restore, visible draft tile, commit and advance, draft cleanup');

// v4: drafts play but do not export; Undo restores drafts; hover names.
const run=x=>vm.runInContext(x,sandbox);
run('selectCell(0,5)');drag(point(0),point(0));
assert.equal(val('project.layers[0].clips[5]'),null);
assert.equal(val('HI.chord(playable().layers[0].clips[5].pitches)'),'C');
assert.equal(val('HI.events(project).filter(e=>e.beat>=20&&e.beat<24&&e.layer===0).length'),0);
assert.equal(val('HI.events(playable()).filter(e=>e.beat>=20&&e.beat<24&&e.layer===0).length'),3);
click('commit');click('undo');
assert.equal(val('project.layers[0].clips[5]'),null);assert.equal(val('drafts.has("0:5")'),true);
click('redo');assert.equal(val('drafts.has("0:5")'),false);assert.notEqual(val('project.layers[0].clips[5]'),null);
drag(point(1),point(1));const before=val('[...drafts]'),kept=val('project');
elements.new.onclick();assert.equal(val('drafts.size'),0);
click('undo');assert.deepEqual(val('[...drafts]'),before);assert.deepEqual(val('project'),kept);
click('redo');assert.equal(val('drafts.size'),0);click('undo');
assert.equal(val('hoverName({face:0})'),'C major');
assert.equal(val('hoverName(hoverAt(faces[0].points.reduce((a,p)=>({x:a.x+p.x/3,y:a.y+p.y/3}),{x:0,y:0})))'),'C major');
run("drawMode='chord'");assert.equal(val('hoverName(hoverAt(nodes[0]))'),'C');
assert.equal(elements.trackTabs.children.length,4);
console.log('PASS: v4 draft playback, committed-only export, draft undo, hover names, track tabs');

// v4 tidy-ups: single play/stop control, ghost-line key, track heading.
assert(!html.includes('id="stop"'));
run('stop();selectCell(0,0)');
assert.equal(elements.trackLabel.textContent,'HARMONY TRACK · ALL BARS');
assert(elements.ghostKey.children.some(x=>x.textContent.includes('Melody')));
run('selectCell(0,7)');assert.equal(elements.ghostKey.children.length,0);
assert(html.indexOf('CLIP SETTINGS')<html.indexOf('TRACK SETTINGS'));
console.log('PASS: v4 tidy-ups');

// Hybrid: lattice to Strudel translation, drum grid, and no code injection from loaded projects.
vm.runInContext(fs.readFileSync('dist/pattern.js','utf8'),sandbox,{filename:'dist/pattern.js'});
elements.demo.onclick();
let code=val('HIPattern.toStrudel(project)');
assert(code.startsWith('setcps(92/240)\nstack('));
assert(code.includes('[[c4,e4,g4]]'));
assert.equal((code.match(/note\(/g)||[]).length,4);
run("project.drums={kit:'RolandTR808',rows:{bd:[true,false,false,false,true]}}");
code=val('HIPattern.toStrudel(project)');
assert(code.includes('s("bd ~ ~ ~ bd ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~").bank("RolandTR808")'));
run("project.drums={kit:'\");alert(1)//',rows:{'x\");alert(1)//':[true],user1:[true]}}");
code=val("HIPattern.toStrudel(project,{sounds:['\");alert(1)//'],available:[]})");
assert(!code.includes('alert'));assert(!code.includes('user1'));
assert(val("HIPattern.toStrudel(project,{sounds:['user1'],available:['user1']})").includes('.s("user1_p")'));
run('project.layers.forEach(l=>l.mute=true);project.drums=undefined');
assert.equal(val('HIPattern.toStrudel(project)'),'');
console.log('PASS: hybrid pattern translation, drum grid, own samples, injection guard');

// Play surface: played notes keep their timing through clips, playback, MIDI and Strudel.
const played=val("HITake.prepare([{midi:60,start:101.02,len:.49,vel:.8},{midi:64,start:101.02,len:1.9,vel:.8},{midi:67,start:104.51,len:1,vel:.8}],{grid:.25})");
assert.deepEqual(played.map(n=>[n.midi,n.start,n.len]),[[60,0,.5],[64,0,2],[67,3.5,1]]);
const split=val('HITake.toBars('+JSON.stringify(played)+')');
assert.equal(split.length,2);assert.deepEqual(split[1],[{midi:67,start:0,len:.5,vel:.8}]);
assert.equal(val("HITake.prepare([{midi:60,start:9.5,len:1}],{aligned:true})[0].start"),1.5);
assert.equal(val('HITake.validNotes([{midi:200,start:0,len:1,vel:.8}])'),false);
run("project=fresh();project.drums=undefined;project.layers[1].clips[0]={ids:[0],pitches:[0,4],points:[{x:0,y:0}],notes:"+JSON.stringify(split[0])+"}");
assert.equal(val('validate(project)'),true);
assert.deepEqual(val('HI.events(project).map(e=>[e.note,e.beat,e.len])'),[[60,0,.5],[64,0,2],[67,3.5,.5]]);
const playedCode=val('HIPattern.toStrudel(project)');
assert(playedCode.includes('[c4@24 ~@144 g4@24, e4@96 ~@96]'),playedCode);
assert(playedCode.includes('.clip("<1 '));
run("project.layers[1].clips[0].notes[0].midi=999");assert.equal(val('validate(project)'),false);
console.log('PASS: play surface takes, note timing, bar split, MIDI events, Strudel lanes, validation');

// Agent actions: musical terms in, a valid song out, all or nothing.
run("project=fresh()");
const act=list=>val('HIActions.apply(project,'+JSON.stringify(list)+')');
const midis=(r,t,b)=>r.project.layers[t].clips[b].notes.map(n=>n.midi);
let r=act([{action:'set',bpm:84},{action:'chords',bar:1,chords:['Am7','Dm7 G7','Cmaj7/E','F']},{action:'bassline',bar:1,chords:['Am','Dm','C','F'],style:'root-fifth'},{action:'arpeggio',bar:1,chords:['Am'],rate:'s',shape:'updown'},{action:'drums',kit:808,rows:{kick:'x...x...x...x...'}}]);
assert.equal(r.project.bpm,84);
assert.deepEqual(midis(r,0,0),[69,72,76,79]);
assert.equal(r.project.layers[0].clips[1].name,'Dm7 G7');
assert.equal(midis(r,0,1).length,8);
assert.equal(Math.min(...midis(r,0,2))%12,4);
assert.deepEqual(midis(r,3,0),[45,52,45,52]);
assert.equal(midis(r,2,0).length,16);
assert.equal(r.project.drums.kit,'RolandTR808');
assert.equal(val('validate('+JSON.stringify(r.project)+')'),true);
assert.equal(val('project.bpm'),92,'apply must not touch the original');
r=act([{action:'chords',key:'A minor',chords:['i','iv','V7','bVII','ii7']}]);
assert.deepEqual(r.project.layers[0].clips.slice(0,5).map(c=>c.name),['Am','Dm','E7','G','Bm7']);
assert.equal(val("HIActions.romanToSymbol('#vii\u00b0','A minor')"),'Abdim');assert.equal(val("HIActions.romanToSymbol('bVII','C major')"),'Bb');
const smooth=act([{action:'chords',chords:['C','F','G','C'],voicing:'smooth'}]).project.layers[0].clips.slice(0,4).map(c=>c.notes.map(n=>n.midi));
assert.deepEqual(smooth,[[60,64,67],[60,65,69],[59,62,67],[60,64,67]]);
r=act([{action:'notes',track:'melody',bar:2,notes:'E5:q G5:e r:e [C4 E4]:h | A5@1+0.5 C6@2.5+1.5v0.6'}]);
assert.deepEqual(r.project.layers[1].clips[1].notes.map(n=>[n.midi,n.start,n.len]),[[76,0,1],[79,1,.5],[60,2,2],[64,2,2]]);
assert.deepEqual(r.project.layers[1].clips[2].notes.map(n=>[n.midi,n.start,n.len,n.vel]),[[81,0,.5,.8],[84,1.5,1.5,.6]]);
run('project='+JSON.stringify(r.project));
// What the agent reads back is what it can write.
const line=val('HIActions.describe(project)').split('\n').find(l=>l.startsWith('  bar 3: ')).slice(9);
assert.deepEqual(act([{action:'notes',bar:3,notes:line}]).project.layers[1].clips[2],r.project.layers[1].clips[2]);
r=act([{action:'edit',track:'melody',bar:2,pitch:'G5',toPitch:'A5',nudge:.02},{action:'transpose',semitones:-2,track:'melody'},{action:'copy',bars:[2,3],to:9,times:2,track:'melody'}]);
assert.deepEqual([r.project.layers[1].clips[1].notes[1].midi,r.project.layers[1].clips[1].notes[1].start],[79,1.02]);
assert.equal(r.project.bars,12);assert.deepEqual(r.project.layers[1].clips[10],r.project.layers[1].clips[1]);
assert.equal(act([{action:'chords',chords:['Am']},{action:'transpose',semitones:3}]).project.layers[0].clips[0].name,'Cm');
assert.equal(act([{action:'swing',amount:.66}]).project.layers[1].clips[1].notes.length,4);
const take={notes:[{midi:60,start:10.01,len:.4,vel:.8},{midi:64,start:11,len:.5,vel:.8}],aligned:false};
r=val('HIActions.apply(project,[{action:"keepTake",take:1,track:"loop",bar:4,snap:"1/8"}],{takes:['+JSON.stringify(take)+']})');
assert.deepEqual(r.project.layers[2].clips[3].notes.map(n=>[n.midi,n.start]),[[60,0],[64,1]]);
for(const bad of [[{action:'set',bpm:900}],[{action:'chords',chords:['Hm']}],[{action:'nope'}],[{action:'constructor'}],[{action:'notes',notes:'C4:q | D4'}],[{action:'chords',chords:['C']},{action:'edit',track:'bass',bar:1}],[{action:'chords',bar:32,chords:['C','F']}],[{action:'drums',rows:{kick:'xx'}}]])
  assert.throws(()=>act(bad),/Nothing was changed/,JSON.stringify(bad));
console.log('PASS: agent actions: chords, numerals, voice leading, bass, arpeggio, notation, edits, takes, rejection');

// Original drum synthesis: registered kit ids, valid, deterministic non-silent WAV files.
run(fs.readFileSync('dist/drums.js','utf8'));
const kitmap=val('HIDrums.sampleMap(bytes=>Array.from(bytes.slice(0,44)))');
assert.equal(Object.keys(kitmap).length,15);
for(const k of val('HIDrums.KITS'))for(const s of val('HIDrums.SOUNDS')){
  const bytes=Buffer.from(val('Array.from(HIDrums.create('+JSON.stringify(k)+','+JSON.stringify(s)+'))'));
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.toString('ascii',8,12),'WAVE');
  assert.equal(bytes.readUInt32LE(4),bytes.length-8);
  assert.equal(bytes.readUInt32LE(40),bytes.length-44);
  assert(bytes.subarray(44).some(b=>b!==0));
  assert.deepEqual(bytes,Buffer.from(val('Array.from(HIDrums.create('+JSON.stringify(k)+','+JSON.stringify(s)+'))')));
}
assert(!fs.readFileSync('dist/hybrid.js','utf8').includes('dough-samples'));
console.log('PASS: original procedural percussion, 15 valid deterministic WAV sounds and no external drum pack');
