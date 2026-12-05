// SPDX-License-Identifier: AGPL-3.0-or-later
// A take is what was just played: notes with real pitch, start, length (in beats) and loudness.
// Pure functions only, so they can be tested and later driven by an agent.
(function(global){
const MAX_BARS=8,MIN_LEN=1/12;

// Moves the take to begin at its first bar line and optionally snaps it to a grid (in beats).
function prepare(notes,{grid=0,aligned=false}={}){
  if(!notes.length)return [];
  const first=Math.min(...notes.map(n=>n.start)),origin=aligned?Math.floor(first/4+1e-6)*4:first;
  const snap=v=>grid?Math.round(v/grid)*grid:v;
  return notes.map(n=>{
    const start=Math.max(0,snap(n.start-origin));
    const len=Math.max(grid||MIN_LEN,snap(n.len));
    return {midi:n.midi,start,len,vel:n.vel??.8};
  }).filter(n=>n.start<MAX_BARS*4).map(n=>({...n,len:Math.min(n.len,MAX_BARS*4-n.start)})).sort((a,b)=>a.start-b.start||a.midi-b.midi);
}
const barCount=notes=>notes.length?Math.min(MAX_BARS,Math.max(1,Math.ceil(Math.max(...notes.map(n=>n.start+n.len))/4-1e-6))):0;

// Cuts prepared notes into one list per bar. A note held over a bar line continues in the next bar.
function toBars(notes){
  return Array.from({length:barCount(notes)},(_,b)=>notes.flatMap(n=>{
    const from=Math.max(n.start,b*4),to=Math.min(n.start+n.len,(b+1)*4);
    return to-from>1e-6?[{midi:n.midi,start:from-b*4,len:to-from,vel:n.vel}]:[];
  }));
}
function validNotes(list){
  return Array.isArray(list)&&list.length>0&&list.length<=256&&list.every(n=>n&&Number.isInteger(n.midi)&&n.midi>=0&&n.midi<=127&&Number.isFinite(n.start)&&n.start>=0&&n.start<64&&Number.isFinite(n.len)&&n.len>0&&n.len<=64&&Number.isFinite(n.vel)&&n.vel>=0&&n.vel<=1);
}
global.HITake={prepare,barCount,toBars,validNotes,MAX_BARS};
})(typeof globalThis!=='undefined'?globalThis:window);
