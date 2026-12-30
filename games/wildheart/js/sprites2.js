'use strict';
/* ============ Wildheart sprites II: redesigned bear, act monsters, act bosses, camp NPCs ============ */
const BEARPAL={grizzly:['#9a6a3a','#2a1608','#8a5a2e','#c8a070','#ffd860'],cave:['#7a6c5c','#1e1812','#6a5c4c','#a89880','#ffc870'],moon:['#3e3a50','#08070e','#34304a','#8a86a0','#a8e0ff'],
  ember:['#b8542a','#2a0804','#9a4020','#e8a070','#ffb040'],spirit:['#c8f4ff','#2a7890','#aee8f8','#ffffff','#ffffff']};
function bearLeg(hx,hy,ph,front,far,fur,dark,raise){const k=Math.sin(ph),lift=Math.max(0,Math.cos(ph))*4;
  if(raise){const px=hx+14+raise*8,py=hy-16-raise*10;L([hx,hy,hx+8,hy-6,px,py],10,shade(fur,.62));E(px+2,py,6,5,shade(fur,.5),dark);for(let i=0;i<4;i++)L([px+5,py-3+i*2,px+11,py-5+i*2.6],1.6,'#f4ece0');return}
  const kx=hx+(front?3:-4)+k*5,ky=hy+12,fx=hx+k*9,fy=-1-lift;
  L([hx,hy,kx,ky,fx,fy],front?10:12,far?shade(fur,.34):shade(fur,.62));L([hx-2,hy+2,kx-2,ky],3,far?'rgba(0,0,0,.15)':'rgba(255,240,210,.12)');
  E(fx+3,fy+.5,7,3.2,far?shade(dark,1.4):shade(fur,.45),'#0e0804');for(let i=0;i<3;i++)L([fx+8,fy-1+i*1.3,fx+11,fy+i*1.5],1.3,far?'#8a8070':'#ece4d4')}
Object.assign(SPR,{
 bear(t,mv,sw,ex){ex=ex||{};const lk=ex.lk||{},F=ex.form||'grizzly',[fur,dark,hump,muz,eye]=BEARPAL[F]||BEARPAL.grizzly;
  const ph=mv?t*9:0,br=Math.sin(t*2.5),lu=clamp(sw/.2,0,1),rear=lu>0?Math.sin((1-lu)*Math.PI)*.42:0,bob=mv?Math.abs(Math.sin(ph))*2:br*.6;
  if(F==='spirit'){C.globalAlpha*=.8;GL(-2,-34,56,'rgba(120,240,255,.35)')}
  C.save();C.translate(-20,-22);C.rotate(-rear);C.translate(20,22-bob);
  bearLeg(-22,-24,ph,false,true,fur,dark);bearLeg(12,-30,ph+Math.PI,true,true,fur,dark,rear>.15&&lu>0?0:0);
  PG([-38,-28,-34,-42,-18,-50,0,-58,14,-54,24,-44,26,-28,12,-18,-10,-16,-30,-18],fur,dark);
  E(-16,-34,24,15,shade(fur,1.05),dark);E(4,-42,19,17,hump,dark);E(-2,-52,13,7,shade(fur,1.18),hump);E(-24,-36,14,12,shade(fur,.95),dark);
  for(let k=0;k<16;k++){const u=k/15,x=lerp(-36,20,u),y=-30-Math.sin(u*Math.PI*.95)*26+(k%2)*2;L([x,y,x-5,y+6],1.5,'rgba(16,8,2,.5)');L([x+1,y-1,x-2,y+3],1,'rgba(255,236,200,.16)')}
  for(let k=0;k<6;k++){const x=-28+k*9;L([x,-22,x-3,-17],1.4,'rgba(16,8,2,.45)')}
  Qc(-38,-32,-12,-62,18,-52,2.2,F==='spirit'?'rgba(255,255,255,.5)':'rgba(255,230,190,.28)');E(-8,-19,20,4,'rgba(0,0,0,.28)');
  if(F==='moon')PG([16,-30,24,-38,22,-26,18,-22],'#f4f4ff','#a8a8c8');
  if(F==='ember'){for(const[x,y]of[[-20,-38],[-6,-48],[8,-34],[-28,-26],[2,-26]]){L([x,y,x+4,y+3,x+2,y+8],1.6,'#ffc050');GL(x+2,y+4,7,'rgba(255,140,40,.75)')}}
  const ar=lk.armor;if(ar){const c=ar.c,lt=shade(c,1.2),dk=shade(c,.45);
    if(ar.v==='plate'){E(-12,-46,11,7,lt,dk);E(6,-48,9,7,lt,dk);E(-28,-38,8,6,lt,dk);for(const[x,y]of[[-12,-46],[6,-48],[-28,-38]])E(x,y,1.2,1.2,'#f4f4f4')}
    else if(ar.v==='bone'){for(let k=0;k<6;k++){const x=-30+k*8,y=-46-Math.sin(k/5*Math.PI)*10;PG([x-3,y+4,x,y-8,x+3,y+4],'#f4ecd8','#8a8270')}}
    else if(ar.v==='chain'||ar.v==='scale'){PG([-30,-50,10,-56,16,-36,-34,-30],lt,dk);for(let y=-50;y<-34;y+=4)for(let x=-28;x<10;x+=4)E(x,y+(x+30)*.1,.8,.6,'rgba(255,255,255,.35)')}
    else if(ar.v==='bark'){PG([-30,-50,10,-56,14,-38,-32,-32],lt,dk);E(-14,-52,5,2,'#5a9a3a');E(4,-40,4,1.6,'#5a9a3a')}
    else if(ar.v==='robe'){PG([-32,-52,10,-58,16,-32,-36,-26],lt,dk);L([-36,-26,16,-32],1.8,'#d8b050')}
    else{PG([-26,-52,6,-56,10,-36,-28,-32],lt,dk);L([-8,-54,-8,-18],2.4,shade(c,.3))}
    if(ar.g)GL(-8,-42,24,ar.g)}
  bearLeg(-18,-22,ph+Math.PI,false,false,fur,dark);bearLeg(14,-28,ph,true,false,fur,dark,lu>0?lu:0);
  const clawC=lk.wpn&&lk.wpn.g;if(clawC)GL(30,-24,12,clawC);
  const hx=30+rear*4,hy=-38-rear*6;
  E(hx-7,hy-9,4.4,4.4,hump,dark);E(hx+2,hy-11,4.4,4.4,hump,dark);E(hx-7,hy-9,2,2,'#c89080');E(hx+2,hy-11,2,2,'#c89080');
  E(hx,hy,12.5,11,shade(fur,1.08),dark);E(hx+3,hy-6,8,3.6,shade(fur,1.22),shade(fur,.8));
  PG([hx+5,hy-3,hx+19,hy-1,hx+21,hy+5,hx+16,hy+9,hx+5,hy+7],muz,shade(muz,.45));E(hx+20,hy+1,3,2.4,'#3a3a3a','#000');
  L([hx+8,hy+8,hx+18,hy+7],1.2,'#1a0a04');
  if(lu>0){PG([hx+7,hy+8,hx+19,hy+7,hx+16,hy+10+5*lu,hx+8,hy+10+4*lu],'#5a0a0a','#1a0202');for(let i=0;i<3;i++)PG([hx+9+i*3,hy+8,hx+10+i*3,hy+11,hx+11+i*3,hy+8],'#fff')}
  E(hx+6,hy-3,2,1.5,eye,shade(eye,.5));GL(hx+6,hy-3,8,F==='moon'?'rgba(160,220,255,.8)':F==='spirit'?'rgba(220,255,255,.9)':'rgba(255,200,80,.7)');
  const hm=lk.helm;if(hm){const c=hm.c;
    if(hm.v==='horned'){Qc(hx-5,hy-8,hx-14,hy-14,hx-12,hy-26,2.8,'#ece4cc');Qc(hx+4,hy-10,hx+12,hy-18,hx+15,hy-26,2.8,'#ece4cc')}
    else if(hm.v==='antlers'){C.save();C.translate(hx-1,hy+50);drawAntlers(c);C.restore()}
    else if(hm.v==='crown'||hm.v==='circlet')PG([hx-7,hy-8,hx-7,hy-15,hx-3,hy-11,hx,hy-17,hx+3,hy-11,hx+7,hy-15,hx+7,hy-8],shade(c,1.2),shade(c,.5));
    else if(hm.v!=='pelt')PG([hx-9,hy-6,hx+7,hy-10,hx+12,hy-2,hx-6,hy+1],shade(c,1.2),shade(c,.45));
    if(hm.g)GL(hx,hy-9,13,hm.g)}
  C.restore()},
 dire(t,mv,sw){C.globalAlpha*=.88;SPR.bear(t,mv,sw,{form:'spirit',lk:{}});GL(-2,-34,56,'rgba(120,255,170,.25)')},
 snowWolf(t,mv,sw){const w=mv?Math.sin(t*16):0,lu=clamp(sw/.2,0,1);
  Qc(-14,-18,-22,-22,-26,-16,4,'#c8ccd4');L([-10,-13,-10-w*6,-1],3.2,'#8a8e98');L([8,-13,8+w*6,-1],3.2,'#8a8e98');
  E(-1,-18,15,7.5,'#e8ecf2','#6a6e7a');L([-6,-13,-6+w*6,-1],3.4,'#b8bcc6');L([11,-13,11-w*6,-1],3.4,'#b8bcc6');
  const hx=15+lu*4;E(hx,-22,7,6,'#f4f6fa','#7a7e88');E(hx+7,-19,5.5,3.2,'#e8ecf2','#6a6e7a');PG([hx-4,-26,hx-2,-33,hx+1,-27],'#d8dce4','#6a6e7a');PG([hx+1,-27,hx+3,-33,hx+5,-26],'#d8dce4','#6a6e7a');
  if(lu>0)PG([hx+3,-17,hx+12,-18,hx+8,-14],'#fff','#c0c0c8');E(hx+3,-23,1.4,1.2,'#7ad8ff');GL(hx+3,-23,6,'rgba(120,220,255,.7)')},
 yeti(t,mv,sw){const w=mv?Math.sin(t*7):0,lu=clamp(sw/.3,0,1);
  L([-9,-28,-9-w*5,-2],12,'#c8d0dc');L([9,-28,9+w*5,-2],12,'#d8e0ea');E(-9-w*5,-1,7,3,'#6a7a8a','#1a2028');E(9+w*5,-1,7,3,'#6a7a8a','#1a2028');
  E(0,-46,20,22,'#eef2f8','#7a8898');E(2,-40,11,11,'#dfe6ee','#9aa8b8');for(let k=0;k<10;k++){const a=k/9*Math.PI;L([Math.cos(a)*18,-46-Math.sin(a)*20,Math.cos(a)*21,-44-Math.sin(a)*23],1.4,'rgba(120,140,170,.4)')}
  E(6,-70,9,8,'#f4f8fc','#8a98a8');E(10,-68,5,4,'#7a8ca8','#2a3a52');E(11,-71,1.6,1.4,'#4ad8ff');GL(11,-71,7,'rgba(100,220,255,.8)');PG([8,-64,15,-64,12,-60],'#fff');
  L([-16,-58,-24,-32],10,'#e0e6ee');E(-24,-30,6,5,'#c8d0dc','#5a6a7a');C.save();C.translate(17,-58);C.rotate(-.5+lu*1.6);L([0,0,5,26],10,'#e8eef4');E(5,28,7,6,'#d0d8e2','#5a6a7a');for(let i=0;i<3;i++)L([2+i*3,32,3+i*3,36],1.6,'#fff');C.restore()},
 frostTroll(t,mv,sw){const w=mv?Math.sin(t*5):0,lu=clamp(sw/.3,0,1);
  L([-9,-26,-9-w*5,-2],12,'#3a5a7a');L([9,-26,9+w*5,-2],12,'#4a6a8a');E(0,-46,21,23,'#6a92b8','#1e3048');E(2,-40,12,12,'#8ab0d4','#3a5a7a');
  for(const[x,y]of[[-10,-60],[0,-66],[10,-60],[-14,-50]])PG([x-3,y+3,x,y-10,x+3,y+3],'#e8f8ff','#7ab8e0');
  E(8,-70,9,7.5,'#7aa2c8','#24384e');PG([10,-66,18,-64,12,-60],'#f4f4f4');E(11,-72,1.6,1.4,'#ffe060');GL(11,-72,6,'rgba(255,230,80,.6)');
  L([-18,-58,-24,-28],10,'#5a82a8');C.save();C.translate(18,-58);C.rotate(-.6+lu*1.7);L([0,0,5,24],10,'#6a92b8');L([5,28,5,-20],5,'#7a5a3a');E(5,-24,9,11,'#c8e8ff','#4a7aa8');GL(5,-24,14,'rgba(150,220,255,.5)');C.restore()},
 lizard(t,mv,sw){const w=mv?Math.sin(t*10):0,lu=clamp(sw/.22,0,1);
  Qc(-6,-18,-18,-14,-26,-6,4,'#3a6a2a');L([-4,-16,-4-w*5,-1],3.6,'#2a5020');L([4,-16,4+w*5,-1],3.6,'#3a6028');
  E(0,-28,8,12,'#5a9a3a','#1a3a10');for(let k=0;k<4;k++)L([-5,-34+k*5,5,-34+k*5],1,'#c8d880');PG([-8,-36,8,-36,9,-24,-9,-24],'#7a5a3a','#3a2a18');
  E(6,-44,6,5,'#6aaa48','#1e4012');PG([8,-46,18,-43,9,-40],'#6aaa48','#1e4012');E(9,-46,1.3,1,'#ffe040');PG([-2,-48,0,-54,3,-48],'#c84030');
  C.save();C.translate(7,-34);C.rotate(-.6+lu*1.4);L([0,0,4,10],3,'#5a9a3a');L([4,24,4,-30],2.2,'#6a4a2a');PG([4,-38,6.5,-30,4,-27,1.5,-30],'#d0d4dc','#545860');C.restore();E(-9,-30,5,8,'#8a6a3a','#3a2a10')},
 serpent(t,mv,sw){const lu=clamp(sw/.22,0,1),ph=t*6;for(let k=8;k>=0;k--){const x=-40+k*6,y=-6+Math.sin(ph+k*.8)*3-(k>6?(k-6)*5+lu*6:0);E(x,y,6+k*.25,5+k*.2,k%2?'#4a8a3a':'#5a9a44','#102a0c')}
  const hx=12+lu*6,hy=-20-lu*8;E(hx,hy,9,6,'#6aaa4a','#163a10');PG([hx+4,hy-2,hx+14,hy+1,hx+4,hy+4],'#5a9a3a','#163a10');E(hx+3,hy-3,1.6,1.4,'#ffe040');GL(hx+3,hy-3,6,'rgba(255,230,60,.6)');
  if(lu>0){L([hx+12,hy+1,hx+18,hy+3],1,'#ff4060');PG([hx+6,hy+2,hx+7,hy+6,hx+8,hy+2],'#fff')}},
 vine(t,mv,sw){const lu=clamp(sw/.3,0,1),f=Math.sin(t*3)*3;for(let k=0;k<5;k++){const a=-2.6+k*.5;Qc(0,-6,Math.cos(a)*14,-20+Math.sin(a)*8,Math.cos(a)*22+f,-34+Math.sin(a)*14,3,'#2a5a1a')}
  E(0,-8,14,7,'#3a2a18','#120a04');E(0,-30,11,14,'#3a7a2a','#0e2a08');for(const[x,y]of[[-6,-36],[6,-28],[-4,-22]])PG([x-2,y,x,y-6,x+2,y],'#c8e080','#4a6a20');
  E(0,-44-lu*4,9,8,'#c83a6a','#4a0a20');E(0,-42-lu*4,5,3+lu*3,'#2a0208');GL(0,-42,12,'rgba(160,255,90,.4)')},
 swamptoad(t,mv,sw){const lu=clamp(sw/.3,0,1),hop=mv?Math.abs(Math.sin(t*8))*5:0;C.translate(0,-hop);
  L([-10,-6,-16,0],5,'#3a5a1a');L([8,-6,14,0],5,'#4a6a22');E(0,-14,16,11,'#6a8a2a','#1e2a08');E(0,-10,12,6,'#c8c880','#6a6a30');for(const[x,y]of[[-8,-18],[4,-22],[10,-14],[-2,-24]])E(x,y,2,1.4,'#3a4a10');
  E(-6,-24,4,4,'#8aaa3a','#2a3a08');E(6,-24,4,4,'#8aaa3a','#2a3a08');E(-6,-25,1.6,1.6,'#ffd040');E(6,-25,1.6,1.6,'#ffd040');E(2,-12+lu*2,10,2+lu*3,'#4a1010');GL(0,-14,14,'rgba(160,255,90,.25)')},
 bigtoad(t,mv,sw){C.scale(2.3,2.3);SPR.swamptoad(t,mv,sw);PG([-6,-30,-6,-36,-3,-33,0,-38,3,-33,6,-36,6,-30],'#c8a040','#5a3a10')},
 hrimgar(t,mv,sw){C.scale(1.7,1.7);SPR.yeti(t,mv,sw);PG([-2,-80,-2,-90,2,-84,6,-94,10,-84,14,-90,14,-80],'#e8f8ff','#6aa8d8');for(const[x,y]of[[-14,-62],[-4,-70],[10,-58]])PG([x-3,y+3,x,y-12,x+3,y+3],'#f4fcff','#8ac8f0');GL(6,-70,40,'rgba(150,220,255,.3)')},
 ssaroth(t,mv,sw){const lu=clamp(sw/.3,0,1),ph=t*4;C.scale(2.1,2.1);for(let k=12;k>=0;k--){const x=-60+k*6.5,y=-8+Math.sin(ph+k*.6)*4-(k>8?(k-8)*7+lu*8:0);E(x,y,7+k*.3,6+k*.25,k%2?'#3a7a5a':'#4a8a64','#0a2416');if(k%3===0)E(x,y-4,3,1.6,'#e8d070')}
  const hx=22+lu*6,hy=-34-lu*8;PG([hx-14,hy-6,hx-4,hy-18,hx+6,hy-6],'#c8a040','#5a3a10');E(hx,hy,12,8,'#5a9a74','#0e2a1a');PG([hx+6,hy-3,hx+20,hy+1,hx+6,hy+5],'#4a8a64','#0e2a1a');
  E(hx+4,hy-4,2,1.6,'#ff5040');E(hx-2,hy-5,1.8,1.4,'#ff5040');GL(hx+2,hy-4,10,'rgba(255,80,60,.8)');if(lu>0){PG([hx+8,hy+3,hx+9,hy+10,hx+10,hy+3],'#fff');PG([hx+13,hy+3,hx+14,hy+9,hx+15,hy+3],'#fff')}GL(0,-20,60,'rgba(120,255,140,.18)')},
 belzarak(t,mv,sw){const w=mv?Math.sin(t*5):0,lu=clamp(sw/.3,0,1),f=Math.sin(t*3);C.scale(1.8,1.8);
  PG([-8,-70,-60,-110-f*8,-48,-60,-16,-52],'rgba(110,14,8,.95)','rgba(30,4,2,.8)');PG([8,-70,60,-110-f*8,48,-60,16,-52],'rgba(130,18,10,.95)','rgba(30,4,2,.8)');
  L([-48,-60,-60,-110-f*8],1.4,'#ff7a3a');L([48,-60,60,-110-f*8],1.4,'#ff7a3a');
  L([-10,-30,-10-w*5,-2],12,'#3a1410');L([10,-30,10+w*5,-2],12,'#4a1a14');E(0,-52,22,26,'#5a1a14','#120402');E(2,-46,14,14,'#7a2418','#2a0804');
  for(const[x,y]of[[-10,-58],[6,-48],[-4,-38],[10,-62],[-12,-44]]){L([x-4,y-2,x,y+2,x+4,y],2,'#ffb040');GL(x,y,9,'rgba(255,140,40,.85)')}
  E(4,-84,11,10,'#6a2418','#160402');Qc(-4,-90,-16,-104,-10,-118,4,'#2a1a14');Qc(12,-90,24,-104,20,-118,4,'#2a1a14');E(8,-85,2.2,1.8,'#ffe060');E(1,-85,2,1.6,'#ffe060');GL(5,-85,14,'rgba(255,200,60,.9)');
  for(let k=0;k<4;k++)flame(-6+k*5,-96,1,t,k);
  C.save();C.translate(20,-66);C.rotate(-.6+lu*1.7);L([0,0,5,26],9,'#5a1a14');L([5,34,5,-44],3,'#2a1a14');PG([5,-44,24,-58,28,-30,5,-34],'#2a2a30','#0a0a0e');L([24,-58,28,-30],1.6,'#ff6a2a');GL(16,-44,22,'rgba(255,100,30,.7)');C.restore();GL(0,-50,70,'rgba(255,80,30,.18)')},
 smith(t){L([-4,-14,-4,-1],5,'#2a2018');L([4,-14,4,-1],5,'#2a2018');E(0,-30,12,14,'#8a5a3a','#3a2010');PG([-9,-38,9,-38,10,-10,-10,-10],'#5a4030','#2a1a10');
  E(1,-48,6.5,7,'#e0b090','#8a5a3a');PG([-5,-44,7,-44,6,-38,-4,-38],'#6a4a2a','#3a2414');E(4,-49,1,1.1,'#1a1008');L([-10,-36,-14,-22],5,'#c89070');
  C.save();C.translate(10,-36);C.rotate(Math.sin(t*3)*.4-.4);L([0,0,4,12],5,'#c89070');L([4,14,4,-6],2.4,'#5a3a1a');PG([-2,-10,10,-10,10,-4,-2,-4],'#9aa0a8','#4a5058');C.restore();GL(-16,-6,16,'rgba(255,140,40,.4)')},
 ench(t){L([-3,-14,-3,-1],4,'#20182a');L([3,-14,3,-1],4,'#20182a');PG([-9,-42,9,-42,13,-4,-13,-4],'#3a6a8a','#0c1a2a');PG([-10,-26,10,-26,10,-23,-10,-23],'#c8a040','#5a4010');
  E(1,-48,6,6.5,'#f0d0b0','#9a6a50');PG([-8,-46,-7,-58,2,-62,10,-56,8,-46,4,-54,-3,-54],'#2a4a6a','#0c1a2a');E(4,-48,1,1.1,'#1a1008');
  const b=Math.sin(t*2.5)*2;E(14,-34+b,4,4,'#ffffff','#7ad8ff');GL(14,-34+b,18,'rgba(120,220,255,.8)');L([7,-36,12,-32],3,'#3a6a8a')},
});
/* outdoor obstacle art (cached like tiles) */
const OBS={};
function obsSprites(kind){const key=kind+'|'+RS;if(OBS[key])return OBS[key];const out=[];
  for(let v=0;v<4;v++){const c=document.createElement('canvas'),W0=80,H0=120;c.width=Math.ceil(W0*RS);c.height=Math.ceil(H0*RS);const g=c.getContext('2d');g.scale(RS,RS);g.translate(40,104);
    const R=mulberry(v*977+kind.length*31);withCtx(g,()=>{const s=.85+R()*.35;
      if(kind==='pine'){L([0,0,0,-14],5,'#4a3020');for(let k=0;k<4;k++){const y=-14-k*16*s,wd=(26-k*5)*s;PG([-wd,y,0,y-22*s,wd,y],'#2a5a3a','#0c2416');PG([-wd*.9,y-2,0,y-16*s,-wd*.2,y-4],'#f2f6fc','#b8c8dc')}}
      else if(kind==='palm'){Qc(0,0,4,-30,-2,-58*s,5,'#6a5030');for(let k=0;k<6;k++){const a=-Math.PI/2+(k-2.5)*.55;Qc(-2,-58*s,-2+Math.cos(a)*16,-58*s+Math.sin(a)*14-6,-2+Math.cos(a)*30,-58*s+Math.sin(a)*24+10,4,k%2?'#3a7a2a':'#2a6a20')}E(0,-8,18,6,'#2a5a1a','#0a2008')}
      else if(kind==='spire'){PG([-12*s,0,-4,-70*s,4,-64*s,12*s,0],'#2a2026','#08060a');for(let k=0;k<3;k++){const y=-12-k*20*s;L([-6+k*3,y,2+k,y-10],1.6,'#ff6a2a')}GL(0,-30,20,'rgba(255,90,30,.35)')}
      else if(kind==='grave'){if(v<2){PG([-9,0,-9,-22,-5,-28,5,-28,9,-22,9,0],'#8a8a8e','#3a3a40');L([-4,-18,4,-18],1.2,'rgba(0,0,0,.4)');L([0,-23,0,-12],1.2,'rgba(0,0,0,.4)')}else{L([0,0,-2,-40*s],4,'#3a2e24');L([-2,-26,-14,-38],2.4,'#3a2e24');L([-1,-32,10,-46],2.2,'#3a2e24');L([-14,-38,-18,-48],1.4,'#3a2e24');L([10,-46,16,-52],1.4,'#3a2e24')}}
      else{L([0,0,0,-20],6,'#4a3624');E(0,-34*s,18*s,16*s,'#3a6a2a','#102a0c')}
      E(0,2,16,5,'rgba(0,0,0,.35)')});
    out.push({c,W0,H0})}
  return OBS[key]=out}
