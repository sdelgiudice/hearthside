'use strict';
/* ============ Wildheart music: procedural earthy medieval-folk score ============ */
const MUS={mode:'none',want:'none',next:0,step:0,timer:null,motif:null};
const mtof=m=>440*Math.pow(2,(m-69)/12);
function musicMode(m){MUS.want=m;if(!AC)return;if(MUS.mode===m)return;MUS.mode=m;MUS.step=0;MUS.next=AC.currentTime+.15;MUS.motif=null;if(!MUS.timer)MUS.timer=setInterval(musTick,50)}
function stopDrone(){}
function out(g,rev){g.connect(MUSG);if(REV&&rev){const s=AC.createGain();s.gain.value=rev;g.connect(s).connect(REV)}}
function vib(o,t,f,amt,rate=5,delay=.25,d=2){const l=AC.createOscillator(),g=AC.createGain();l.frequency.value=rate;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(f*amt,t+delay);l.connect(g).connect(o.frequency);l.start(t);l.stop(t+d+.1)}
/* instruments */
function cello(f,t,d,v=.05){const fl=AC.createBiquadFilter(),g=AC.createGain();fl.type='lowpass';fl.frequency.value=650;fl.Q.value=.7;
  for(const det of[-6,6]){const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=f;o.detune.value=det;vib(o,t,f,.004,4.5,.5,d);o.connect(fl);o.start(t);o.stop(t+d+.6)}
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.35);g.gain.setValueAtTime(v,t+Math.max(.36,d-.2));g.gain.exponentialRampToValueAtTime(.0005,t+d+.5);fl.connect(g);out(g,.45)}
function harp(f,t,v=.05,d=1.6){const g=AC.createGain(),fl=AC.createBiquadFilter();fl.type='lowpass';fl.frequency.setValueAtTime(3200,t);fl.frequency.exponentialRampToValueAtTime(900,t+d*.6);
  for(const[ty,m,vv]of[['triangle',1,1],['sine',2,.35]]){const o=AC.createOscillator(),og=AC.createGain();o.type=ty;o.frequency.value=f*m;og.gain.value=vv;o.connect(og).connect(fl);o.start(t);o.stop(t+d+.05)}
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.004);g.gain.exponentialRampToValueAtTime(.0005,t+d);fl.connect(g);out(g,.55)}
function lute(f,t,v=.04,d=.7){const g=AC.createGain(),fl=AC.createBiquadFilter();fl.type='lowpass';fl.Q.value=3;fl.frequency.setValueAtTime(2400,t);fl.frequency.exponentialRampToValueAtTime(500,t+d);
  for(const[ty,det]of[['square',0],['triangle',5]]){const o=AC.createOscillator();o.type=ty;o.frequency.value=f;o.detune.value=det;o.connect(fl);o.start(t);o.stop(t+d+.05)}
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.003);g.gain.exponentialRampToValueAtTime(.0005,t+d);fl.connect(g);out(g,.35)}
function flute(f,t,d,v=.045){const o=AC.createOscillator(),o2=AC.createOscillator(),g=AC.createGain(),fl=AC.createBiquadFilter();o.type='sine';o2.type='triangle';o.frequency.value=f;o2.frequency.value=f;fl.type='lowpass';fl.frequency.value=2600;
  const g2=AC.createGain();g2.gain.value=.25;o2.connect(g2).connect(fl);o.connect(fl);vib(o,t,f,.006,5.2,.3,d);vib(o2,t,f,.006,5.2,.3,d);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.07);g.gain.setValueAtTime(v*.85,t+d*.8);g.gain.exponentialRampToValueAtTime(.0005,t+d+.15);fl.connect(g);out(g,.6);o.start(t);o2.start(t);o.stop(t+d+.2);o2.stop(t+d+.2);
  const s=AC.createBufferSource(),bf=AC.createBiquadFilter(),bg=AC.createGain();s.buffer=NB;bf.type='bandpass';bf.frequency.value=f*2;bf.Q.value=4;bg.gain.setValueAtTime(0,t);bg.gain.linearRampToValueAtTime(v*.25,t+.05);bg.gain.exponentialRampToValueAtTime(.0005,t+Math.min(d,.5));s.connect(bf).connect(bg);out(bg,.3);s.start(t);s.stop(t+.6)}
function horn(f,t,d,v=.04){const fl=AC.createBiquadFilter(),g=AC.createGain();fl.type='lowpass';fl.frequency.setValueAtTime(500,t);fl.frequency.linearRampToValueAtTime(1300,t+.2);
  for(const det of[-4,4]){const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=f;o.detune.value=det;vib(o,t,f,.003,4.8,.4,d);o.connect(fl);o.start(t);o.stop(t+d+.4)}
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.15);g.gain.setValueAtTime(v*.9,t+Math.max(.16,d-.1));g.gain.exponentialRampToValueAtTime(.0005,t+d+.35);fl.connect(g);out(g,.5)}
function tom(t,v=.2,f=95){const o=AC.createOscillator(),g=AC.createGain();o.type='sine';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*.6,t+.3);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0005,t+.5);o.connect(g);out(g,.3);o.start(t);o.stop(t+.55);
  const s=AC.createBufferSource(),fl=AC.createBiquadFilter(),ng=AC.createGain();s.buffer=NB;fl.type='lowpass';fl.frequency.value=500;ng.gain.setValueAtTime(v*.5,t);ng.gain.exponentialRampToValueAtTime(.0005,t+.12);s.connect(fl).connect(ng);out(ng,.2);s.start(t);s.stop(t+.15)}
function tamb(t,v=.03){for(let i=0;i<3;i++){const s=AC.createBufferSource(),fl=AC.createBiquadFilter(),g=AC.createGain(),tt=t+i*.012;s.buffer=NB;fl.type='highpass';fl.frequency.value=7500;g.gain.setValueAtTime(v,tt);g.gain.exponentialRampToValueAtTime(.0005,tt+.09);s.connect(fl).connect(g);out(g,.15);s.start(tt);s.stop(tt+.1)}}
/* songs: beats = eighth-notes per bar */
const MAJ=[0,4,7],MIN=[0,3,7];
const SONG={
 dungeon:{sd:.22,beats:12,prog:[[0,MIN],[0,MIN],[10,MAJ],[0,MIN],[8,MAJ],[10,MAJ],[0,MIN],[7,MIN]],scale:[0,2,3,5,7,8,10]},
 town:{sd:.2,beats:6,prog:[[0,MIN],[5,MAJ],[0,MIN],[10,MAJ],[3,MAJ],[10,MAJ],[5,MAJ],[7,MIN]],scale:[0,2,3,5,7,9,10]},
 boss:{sd:.15,beats:8,prog:[[0,MIN],[0,MIN],[1,MAJ],[0,MIN],[8,MAJ],[7,MAJ],[1,MAJ],[7,MAJ]],scale:[0,1,3,5,7,8,10]},
 secret:{sd:.17,beats:6,prog:[[0,MAJ],[5,MAJ],[7,MAJ],[0,MAJ],[9,MIN],[5,MAJ],[2,MIN],[7,MAJ]],scale:[0,2,4,5,7,9,11]},
};
const ACTMUS=[{r:0,sd:1,sc:null,lead:'flute'},{r:2,sd:1.18,sc:[0,2,3,5,7,9,10],lead:'harp'},{r:-2,sd:.9,sc:[0,1,3,5,7,8,10],lead:'flute',drum:1},{r:-4,sd:1,sc:[0,1,3,5,7,8,11],lead:'horn',drum:1}];
const actM=()=>ACTMUS[G&&!G.secret?(G.act||0)%4:0];
function musRoot(m){const d=G&&!G.town?((G.depth-1)%15)+1:0;return actM().r+(m==='town'?50:m==='secret'?55:m==='boss'?45:47-Math.min(4,Math.floor(d/4)))}
function newMotif(beats){const ph=[];let n=ri(2,5);const len=beats*2;
  for(let p=0;p<len;){const dur=pick(beats===12?[1,2,2,3,3,4]:[1,1,2,2,3]);n=clamp(n+pick([-2,-1,-1,0,1,1,2]),0,9);ph.push({p,n,dur});p+=dur}
  const last=ph[ph.length-1];last.n=7*Math.round(last.n/7);return ph}
function musTick(){if(!AC||!MUSG||MUS.mode==='none'||!musOn)return;const m=MUS.mode,S=SONG[m]||SONG.dungeon,deep=m==='dungeon'&&G&&G.depth>=10;
  const AM=actM(),sd=S.sd*(deep?1.1:1)*(m==='boss'?1:AM.sd),sc=m==='secret'?S.scale:AM.sc||(deep?[0,1,3,5,7,8,10]:S.scale),B=S.beats;
  while(MUS.next<AC.currentTime+.35){const t=MUS.next,s=MUS.step,st=s%B,bar=Math.floor(s/B),r=musRoot(m),[cr,cq]=S.prog[bar%8],cRoot=r+cr,cyc=bar%8;
    if(!MUS.motif||(st===0&&bar%16===0))MUS.motif=newMotif(B);
    if(m==='dungeon'){
      if(st===0){cello(mtof(cRoot-12),t,B*sd,.05);if(bar%2===0)cello(mtof(cRoot-5),t,B*sd*2,.03)}
      const arp=[0,1,2,3,2,1];if(st%2===0){const i=arp[(st/2)%6],note=cRoot+12+(i===3?12:cq[i]);harp(mtof(note),t,.04)}
      if(st===0)tom(t,.22,85);if(st===6)tom(t,.12,110);if(bar%4===3&&st===9)tom(t,.1,110);if(bar%4===3&&st===10)tom(t,.12,95);
      if(AM.drum&&st%3===1)tom(t,.07,150+st*4);if(cyc>=4&&bar>=4)playMotif(cyc-4,st,B,t,sd,r+24,sc,AM.lead)}
    else if(m==='town'){
      if(st===0){cello(mtof(cRoot-12),t,B*sd*.95,.035);lute(mtof(cRoot),t,.045,.9)}
      if(st===2||st===4)for(const i of cq)lute(mtof(cRoot+12+i),t+i*.004,.022,.5);
      if(st===2||st===4)tamb(t,st===2?.022:.015);if(st===5&&bar%2)harp(mtof(cRoot+24+cq[2]),t,.025);
      if(cyc>=2&&bar>=2)playMotif((cyc-2)%2,st,B,t,sd,r+24,sc,'flute')}
    else if(m==='boss'){
      const ost=[0,0,12,0,7,0,12,10];cello(mtof(cRoot-12+ost[st]),t,sd*.9,.045);
      if(st===0||st===3||st===6)tom(t,st===0?.3:.18,st===0?80:105);if(st===4)tom(t,.14,130);if(bar%2&&st===7)tom(t,.12,140);
      if(st===0&&bar%2===0)for(const i of cq)horn(mtof(cRoot+12+i),t,B*sd*1.9,.022);
      if(st%2===1)harp(mtof(cRoot+24+cq[(st>>1)%3]),t,.025,.6);
      if(cyc>=4)playMotif(cyc-4,st,B,t,sd,r+24,sc,'horn')}
    else{
      if(st===0)cello(mtof(cRoot-12),t,B*sd,.03);if(st%2===0)harp(mtof(cRoot+12+cq[(st/2)%3]),t,.035,.35);if(st===3)tamb(t,.02);
      playMotif(cyc%2,st,B,t,sd,r+24,sc,'flute')}
    MUS.step++;MUS.next+=sd}}
function playMotif(half,st,B,t,sd,base,sc,inst){const local=(half%2)*B+st;for(const nn of MUS.motif)if(nn.p===local){const deg=sc[nn.n%sc.length]+12*Math.floor(nn.n/sc.length),f=mtof(base+deg),d=nn.dur*sd*.95;
  if(inst==='horn')horn(f,t,d,.03);else flute(f,t,d,.04)}}
