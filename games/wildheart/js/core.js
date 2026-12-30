'use strict';
/* ============ Wildheart core: helpers, canvas, audio, shared state ============ */
const $=id=>document.getElementById(id);
const rnd=Math.random,ri=(a,b)=>a+Math.floor(rnd()*(b-a+1)),rf=(a,b)=>a+rnd()*(b-a),pick=a=>a[Math.floor(rnd()*a.length)];
const clamp=(v,a,b)=>v<a?a:v>b?b:v,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),lerp=(a,b,t)=>a+(b-a)*t;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mulberry=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const rgbS=(c,m)=>`rgb(${clamp(c[0]*m,0,255)|0},${clamp(c[1]*m,0,255)|0},${clamp(c[2]*m,0,255)|0})`;
let UID=Date.now()%1e9;
const HW=32,HH=16,WH=44;
const HUBK=window.ONLINE_KEYS||{},SAVE_KEY=HUBK.save||'wildheart-chars-v2',OLD_KEY=HUBK.old||'wildheart-save-v1',STASH_KEY=HUBK.stash||'wildheart-stash-v1';
function hubEvent(k,d){if(typeof dripHub==='function')dripHub(k,d||{});if(window.ONLINE)try{window.ONLINE.event(k,d||{})}catch(e){console.error(e)}}
const IS_TOUCH=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||('ontouchstart' in window&&navigator.maxTouchPoints>0);

/* ---------- canvas ---------- */
const cv=$('game'),ctx=cv.getContext('2d'),LB=document.createElement('canvas'),lbx=LB.getContext('2d');
let C=ctx,Z=1,DPR=1,VW=0,VH=0,RS=1,VIG=null;const TILE={};
function resize(){DPR=Math.min(2,devicePixelRatio||1);const port=innerHeight>innerWidth;Z=clamp(Math.min(innerWidth/1250,innerHeight/760)*1.2,IS_TOUCH?(port?.56:.62):.72,1.6);VW=innerWidth/Z;VH=innerHeight/Z;
  cv.width=Math.round(innerWidth*DPR);cv.height=Math.round(innerHeight*DPR);LB.width=Math.ceil(cv.width/2);LB.height=Math.ceil(cv.height/2);RS=Z*DPR;for(const k in TILE)delete TILE[k];
  VIG=ctx.createRadialGradient(innerWidth/2,innerHeight*.45,Math.min(innerWidth,innerHeight)*.28,innerWidth/2,innerHeight*.45,Math.hypot(innerWidth,innerHeight)*.62);VIG.addColorStop(0,'rgba(0,0,0,0)');VIG.addColorStop(1,'rgba(0,0,0,.72)');
  if(typeof checkOrient==='function')checkOrient()}
addEventListener('resize',resize);resize();
let camX=0,camY=0,camFX=0,camFY=0,camSnap=true;
const toS=(x,y)=>[(x-y)*HW+camX,(x+y)*HH+camY];
const toW=(sx,sy)=>{const a=(sx-camX)/HW,b=(sy-camY)/HH;return{x:(a+b)/2,y:(b-a)/2}};

/* ---------- audio ---------- */
let AC=null,NB=null,SFXG=null,MUSG=null,REV=null,sfxOn=true,musOn=true;const lastS={};
function initAudio(){if(AC){if(AC.state==='suspended')AC.resume().catch(()=>{});return}
  try{AC=new(window.AudioContext||window.webkitAudioContext)();NB=AC.createBuffer(1,AC.sampleRate*.8,AC.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=rnd()*2-1;
    SFXG=AC.createGain();SFXG.gain.value=sfxOn?1:0;SFXG.connect(AC.destination);MUSG=AC.createGain();MUSG.gain.value=musOn?.32:0;
    REV=AC.createConvolver();const L=AC.sampleRate*2.6,ir=AC.createBuffer(2,L,AC.sampleRate);for(let c=0;c<2;c++){const b=ir.getChannelData(c);for(let i=0;i<L;i++)b[i]=(rnd()*2-1)*Math.pow(1-i/L,2.6)}REV.buffer=ir;
    const wet=AC.createGain();wet.gain.value=.55;MUSG.connect(AC.destination);REV.connect(wet).connect(AC.destination);
  }catch(e){AC=null}}
function tone(f,dur,type='sine',vol=.15,slide=0,delay=0){if(!AC||!sfxOn)return;const t=AC.currentTime+delay,o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,f*slide),t+dur);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g).connect(SFXG);o.start(t);o.stop(t+dur+.02)}
function noise(dur,freq,vol=.2,q=1,type='lowpass'){if(!AC||!sfxOn)return;const t=AC.currentTime,s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();s.buffer=NB;f.type=type;f.frequency.value=freq;f.Q.value=q;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(f).connect(g).connect(SFXG);s.start(t);s.stop(t+dur)}
const SFXD={
  hit:()=>{noise(.12,900,.22);tone(110,.1,'square',.05,.5)},heavy:()=>{noise(.2,500,.35);tone(70,.18,'sine',.25,.5)},
  swing:()=>noise(.09,2600,.07,1,'highpass'),dash:()=>noise(.2,1600,.14,1.5,'bandpass'),
  fire:()=>{noise(.35,700,.14,2,'bandpass');tone(240,.3,'sawtooth',.03,.4)},boom:()=>noise(.25,500,.12),
  explode:()=>{noise(.6,300,.45);tone(60,.5,'sine',.3,.4)},
  drop:()=>tone(880,.12,'triangle',.06),rare:()=>{tone(660,.3,'triangle',.1);tone(990,.4,'triangle',.08,1,.08)},
  set:()=>{tone(523,.35,'triangle',.1);tone(784,.45,'triangle',.08,1,.1)},
  uniq:()=>{[523,659,784,1046].forEach((f,i)=>tone(f,.55,'triangle',.09,1,i*.09))},
  legend:()=>{[392,523,659,784,1046,1318].forEach((f,i)=>tone(f,.7,'triangle',.1,1,i*.08));noise(.8,4000,.06,1,'highpass')},
  gold:()=>{tone(1400,.07,'square',.025);tone(1800,.09,'square',.025,1,.05)},
  lvl:()=>{[392,523,659,784,1046].forEach((f,i)=>tone(f,.45,'triangle',.1,1,i*.1))},
  pot:()=>{tone(300,.25,'sine',.12,.5);tone(520,.2,'sine',.06,.6,.08)},hurt:()=>tone(140,.18,'square',.07,.5),
  roar:()=>{tone(95,.6,'sawtooth',.13,.55);noise(.6,380,.18)},die:()=>tone(200,.9,'sawtooth',.1,.2),mdie:()=>noise(.25,320,.14),
  howl:()=>{tone(400,.7,'sine',.07,1.6);tone(520,.5,'sine',.05,1.4,.25)},quake:()=>{noise(.8,170,.5);tone(58,.7,'sine',.28,.5)},
  open:()=>{noise(.2,600,.14);tone(180,.25,'triangle',.08,1.6)},portal:()=>{tone(300,.7,'sine',.1,3);tone(450,.7,'sine',.06,3,.1)},
  click:()=>tone(700,.04,'square',.025),arrow:()=>noise(.1,3000,.05,4,'bandpass'),gun:()=>{noise(.18,1200,.3);tone(90,.12,'square',.1,.4)},
  break:()=>{noise(.18,1400,.18);noise(.25,400,.12)},shrine:()=>{[440,554,659,880].forEach((f,i)=>tone(f,.6,'sine',.07,1,i*.07))},
  gate:()=>{noise(1,90,.5);tone(45,1,'sawtooth',.15,.7)},bossroar:()=>{tone(70,1.4,'sawtooth',.2,.5);noise(1.2,250,.3)},
  raven:()=>{tone(1200,.08,'square',.03,.6);tone(900,.1,'square',.03,.6,.08)},wind:()=>noise(.6,900,.12,3,'bandpass'),
  cauldron:()=>{for(let i=0;i<6;i++)tone(200+rnd()*300,.2,'sine',.05,1.6,i*.06)},sock:()=>{tone(1200,.06,'triangle',.06);tone(1600,.08,'triangle',.05,1,.05)},
  meteor:()=>{noise(.7,250,.35);tone(80,.5,'sine',.2,.4)},heal:()=>{tone(523,.5,'sine',.06,1.5);tone(659,.5,'sine',.05,1.5,.1)},
  fuse:()=>tone(900,.12,'square',.04,1.4),spike:()=>noise(.1,2500,.12,2,'bandpass'),
};
function SFX(k,gap=.05){if(!SFXD[k])return;const n=performance.now()/1000;if(lastS[k]&&n-lastS[k]<gap)return;lastS[k]=n;SFXD[k]()}

/* ---------- shared state ---------- */
let P=null,G=null,TOWN=null,held=null,started=false,paused=true,showMap=false,altDown=false,lastInput=IS_TOUCH?'touch':'kb',hitStop=0;
let shake=0,hurtFlash=0,saveT=0,exploreT=0,hoverM=null,LABELS=[],hoverLabel=null,prompt=null,BOSS=null;
let SAVE={chars:[],last:0},STASH=[],CI=-1;
const mouse={x:0,y:0,l:false,r:false,rep:0},KD={},JOY={on:false,id:null,ox:0,oy:0,x:0,y:0};
const isHeld=h=>h==='mL'?mouse.l:h==='mR'?mouse.r:!!KD[h];
const MOVEK={KeyW:[-1,-1],ArrowUp:[-1,-1],KeyS:[1,1],ArrowDown:[1,1],KeyA:[-1,1],ArrowLeft:[-1,1],KeyD:[1,-1],ArrowRight:[1,-1]};
function moveVec(){let x=0,y=0;for(const k in MOVEK)if(KD[k]){x+=MOVEK[k][0];y+=MOVEK[k][1]}
  if(JOY.on){const dx=JOY.x-JOY.ox,dy=JOY.y-JOY.oy,m=Math.hypot(dx,dy);if(m>10){x+=(dx+dy)/m;y+=(dy-dx)/m}}
  const d=Math.hypot(x,y);return d>.01?{x:x/d,y:y/d}:null}
