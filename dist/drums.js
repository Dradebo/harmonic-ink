// SPDX-License-Identifier: AGPL-3.0-or-later
// Original procedural percussion. No recordings, external sample packs, or sampled hardware.
(function(global){
const RATE=22050, KITS=['RolandTR909','RolandTR808','RolandTR707'], SOUNDS=['bd','sd','hh','oh','cp'];
const enc=(v,o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
function create(kit,sound){
  const k=KITS.indexOf(kit),s=SOUNDS.indexOf(sound);
  if(k<0||s<0)throw Error('Unknown drum');
  const dur=[.36,.22,.075,.36,.19][s]*(k===1?1.35:k===2?.83:1);
  const n=Math.ceil(dur*RATE), out=new Uint8Array(44+n*2),v=new DataView(out.buffer);
  enc(v,0,'RIFF');v.setUint32(4,36+n*2,true);enc(v,8,'WAVE');enc(v,12,'fmt ');
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,RATE,true);
  v.setUint32(28,RATE*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
  enc(v,36,'data');v.setUint32(40,n*2,true);
  let seed=0x7a32c195+(k*17+s)*31,phase=0,lp=0,last=0;
  const noise=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/2147483648-1};
  const exp=(t,d)=>Math.exp(-t/d);
  for(let i=0;i<n;i++){
    const t=i/RATE,r=noise();lp+=.22*(r-lp);const hp=r-lp;let x=0;
    if(s===0){phase+=2*Math.PI*(48+15*k+120*exp(t,.022))/RATE;x=.82*Math.sin(phase)*exp(t,k===1?.12:.065)+.13*hp*exp(t,.009)}
    else if(s===1){phase+=2*Math.PI*(160+30*k)/RATE;x=.48*hp*exp(t,.055)+.27*Math.sin(phase)*exp(t,.045)+.14*r*exp(t,.011)}
    else if(s===2||s===3){const metallic=Math.sin(2*Math.PI*3917*t)*Math.sin(2*Math.PI*5173*t);x=(.60*hp+.20*metallic)*exp(t,s===2?.018:.11)}
    else{const bursts=exp(t,.009)+(t>.012?exp(t-.012,.009):0)+(t>.024?exp(t-.024,.009):0);x=.45*hp*bursts+.19*r*exp(t,.07)}
    x*=Math.min(1,i/12,(n-i)/64);x=Math.max(-1,Math.min(1,x));v.setInt16(44+2*i,Math.round(x*30000),true);
  }
  return out;
}
function sampleMap(makeUrl){return Object.fromEntries(KITS.flatMap(k=>SOUNDS.map(s=>[k+'_'+s,[makeUrl(create(k,s))]])))}
global.HIDrums={create,sampleMap,KITS,SOUNDS,RATE};
})(typeof globalThis!=='undefined'?globalThis:window);
