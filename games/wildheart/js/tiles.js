'use strict';
/* ============ Wildheart tile art ============ */
function tileSprites(){const pal=G.pal,key=pal.n+'|'+RS;if(TILE[key])return TILE[key];
  const mk=(w,h,fn)=>{const c=document.createElement('canvas');c.width=Math.ceil(w*RS);c.height=Math.ceil(h*RS);const g=c.getContext('2d');g.scale(RS,RS);fn(g);return c};
  const town=G.town,green=G.town||G.secret,floors=[],paths=[],walls=[];
  const fk=pal.kind||(green?'grass':'stone');for(let v=0;v<6;v++)floors.push(mk(66,34,g=>floorArt(g,pal.f,v,fk,pal)));
  if(town)for(let v=0;v<4;v++)paths.push(mk(66,34,g=>floorArt(g,pal.p,v,'dirt',pal)));
  for(let v=0;v<3;v++)walls.push(mk(66,36+WH,g=>wallArt(g,pal.w,v,town,pal)));
  const ao=[1,2].map(b=>mk(66,34,g=>{dia(g);g.clip();const lg=b===1?g.createLinearGradient(17,9,23,21):g.createLinearGradient(49,9,43,21);lg.addColorStop(0,'rgba(0,0,0,.55)');lg.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=lg;g.fillRect(0,0,66,34)}));
  return TILE[key]={floors,paths,walls,ao}}
function dia(g){g.beginPath();g.moveTo(33,1);g.lineTo(65,17);g.lineTo(33,33);g.lineTo(1,17);g.closePath()}
function floorArt(g,c,v,kind,pal){const R=mulberry(v*7919+13+kind.length*101+(pal.f[0]|0));
  g.save();dia(g);g.clip();
  const lg=g.createLinearGradient(1,1,65,33);lg.addColorStop(0,rgbS(c,1.12));lg.addColorStop(1,rgbS(c,.8));g.fillStyle=lg;g.fillRect(0,0,66,34);
  for(let i=0;i<240;i++){const dark=R()<.55;g.fillStyle=dark?`rgba(0,0,0,${R()*.13})`:`rgba(255,255,255,${R()*.06})`;g.fillRect(R()*66,R()*34,R()*2.5+.4,R()*1.4+.4)}
  if(kind==='stone'){const j=()=>R()*3-1.5;
    for(let s=0;s<4;s++){const cx=[33,49,33,17][s]+j(),cy=[9,17,25,17][s]+j();const sh=R()*.16-.08;g.fillStyle=sh>0?`rgba(255,255,255,${sh*.6})`:`rgba(0,0,0,${-sh})`;g.beginPath();g.ellipse(cx,cy,14,7,0,0,6.3);g.fill()}
    g.strokeStyle='rgba(0,0,0,.5)';g.lineWidth=1.1;g.beginPath();g.moveTo(17+j(),9+j());g.lineTo(49+j(),25+j());g.moveTo(49+j(),9+j());g.lineTo(17+j(),25+j());g.stroke();
    g.strokeStyle='rgba(255,255,255,.08)';g.lineWidth=.8;g.beginPath();g.moveTo(17,10.6);g.lineTo(49,26.6);g.moveTo(49,10.6);g.lineTo(17,26.6);g.stroke();
    if(v%3===1){g.strokeStyle='rgba(0,0,0,.4)';g.lineWidth=.7;g.beginPath();let x=20+R()*26,y=10+R()*14;g.moveTo(x,y);for(let k=0;k<5;k++){x+=R()*8-4;y+=R()*5-1.5;g.lineTo(x,y)}g.stroke()}
    if(v%2===0)for(let k=0;k<6;k++){g.fillStyle=`rgba(${pal.m},${.07+R()*.12})`;g.beginPath();g.ellipse(8+R()*50,6+R()*22,2+R()*5,1+R()*2.5,0,0,6.3);g.fill()}}
  if(kind==='grass'){for(let k=0;k<70;k++){const x=R()*66,y=R()*34;g.strokeStyle=R()<.5?'rgba(160,200,100,.35)':'rgba(20,40,10,.4)';g.lineWidth=.8;g.beginPath();g.moveTo(x,y);g.lineTo(x+R()*2-1,y-2-R()*3.5);g.stroke()}}
  if(kind==='snow'){for(let k=0;k<14;k++){g.fillStyle=`rgba(255,255,255,${.15+R()*.25})`;g.beginPath();g.ellipse(R()*66,R()*34,2+R()*6,1+R()*2.5,0,0,6.3);g.fill()}for(let k=0;k<20;k++){g.fillStyle='rgba(120,150,190,.25)';g.fillRect(R()*66,R()*34,1,1)}}
  if(kind==='jungle'){for(let k=0;k<55;k++){const x=R()*66,y=R()*34;g.strokeStyle=R()<.5?'rgba(120,200,90,.35)':'rgba(10,40,10,.45)';g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+2,y-2,x+R()*4-2,y-3-R()*4);g.stroke()}for(let k=0;k<4;k++){g.fillStyle='rgba(40,30,20,.35)';g.beginPath();g.ellipse(R()*66,R()*34,3+R()*4,1.5+R()*2,0,0,6.3);g.fill()}}
  if(kind==='ash'){for(let k=0;k<20;k++){g.fillStyle=`rgba(${R()<.5?'20,10,10':'120,110,100'},${.2+R()*.2})`;g.beginPath();g.ellipse(R()*66,R()*34,1+R()*3,.6+R()*1.4,0,0,6.3);g.fill()}if(v%2===0){g.strokeStyle='rgba(255,100,30,.55)';g.lineWidth=1.1;g.beginPath();let x=10+R()*40,y=8+R()*18;g.moveTo(x,y);for(let k=0;k<4;k++){x+=R()*10-3;y+=R()*5-2;g.lineTo(x,y)}g.stroke()}}
  if(kind==='dirt'){for(let k=0;k<16;k++){g.fillStyle=`rgba(${R()<.5?'40,30,20':'210,190,160'},${.2+R()*.2})`;g.beginPath();g.ellipse(R()*66,R()*34,.8+R()*1.6,.5+R()*.9,0,0,6.3);g.fill()}}
  g.restore();
  if(kind==='stone'){g.strokeStyle='rgba(0,0,0,.6)';g.lineWidth=1;dia(g);g.stroke();g.strokeStyle='rgba(255,255,255,.09)';g.beginPath();g.moveTo(3,17);g.lineTo(33,2.4);g.lineTo(63,17);g.stroke()}}
function wallArt(g,c,v,town,pal){const R=mulberry(v*104729+77+(pal.w[0]|0)),H=WH;
  const face=(pts,top,bot,fn)=>{g.save();g.beginPath();g.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.closePath();g.clip();
    let y0=1e9,y1=-1e9;for(let i=1;i<pts.length;i+=2){y0=Math.min(y0,pts[i]);y1=Math.max(y1,pts[i])}const lg=g.createLinearGradient(0,y0,0,y1);lg.addColorStop(0,rgbS(c,top));lg.addColorStop(1,rgbS(c,bot));g.fillStyle=lg;g.fillRect(0,0,66,90);
    for(let i=0;i<160;i++){g.fillStyle=R()<.55?`rgba(0,0,0,${R()*.14})`:`rgba(255,255,255,${R()*.06})`;g.fillRect(R()*66,y0+R()*(y1-y0),R()*2+.4,R()*1.5+.4)}
    fn&&fn();g.restore()};
  const Lf=[1,17,33,33,33,33+H,1,17+H],Rf=[33,33,65,17,65,17+H,33,33+H],Tf=[33,1,65,17,33,33,1,17];
  const bricks=(sx,ex,sy0,slope)=>{g.lineWidth=1;for(let r=0;r<=4;r++){const yo=r*11;g.strokeStyle='rgba(0,0,0,.45)';g.beginPath();g.moveTo(sx,sy0+yo);g.lineTo(ex,sy0+yo+(ex-sx)*slope);g.stroke();g.strokeStyle='rgba(255,255,255,.07)';g.beginPath();g.moveTo(sx,sy0+yo+1.2);g.lineTo(ex,sy0+yo+1.2+(ex-sx)*slope);g.stroke();
      g.strokeStyle='rgba(0,0,0,.4)';for(let x=sx+(r%2)*7+R()*2;x<ex;x+=13+R()*3){const y=sy0+yo+(x-sx)*slope;g.beginPath();g.moveTo(x,y);g.lineTo(x,y+11);g.stroke()}}
    for(let k=0;k<3;k++){const x=sx+R()*(ex-sx),y=sy0+(x-sx)*slope;const lg=g.createLinearGradient(0,y,0,y+H);lg.addColorStop(0,'rgba(0,0,0,.25)');lg.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=lg;g.fillRect(x,y,1.5+R()*2,H*R())}};
  const logs=(sx,ex,sy0,slope)=>{for(let x=sx;x<ex;x+=5.33){const y=sy0+(x-sx)*slope;const lg=g.createLinearGradient(x,0,x+5.33,0);lg.addColorStop(0,'rgba(0,0,0,.35)');lg.addColorStop(.4,'rgba(255,230,190,.12)');lg.addColorStop(1,'rgba(0,0,0,.4)');g.fillStyle=lg;g.fillRect(x,y-4,5.33,H+8)}};
  face(Lf,1,.5,()=>town?logs(1,33,17,.5):bricks(1,33,17,.5));
  face(Rf,.72,.36,()=>town?logs(33,65,33,-.5):bricks(33,65,33,-.5));
  face(Tf,1.35,1.05,()=>{if(!town){g.strokeStyle='rgba(0,0,0,.3)';g.beginPath();g.moveTo(17,9);g.lineTo(49,25);g.stroke()}else{for(let i=0;i<6;i++){g.fillStyle='rgba(0,0,0,.25)';g.beginPath();g.ellipse(8+i*10,10+i*3.5,3,1.8,0,0,6.3);g.fill()}}});
  g.strokeStyle='rgba(255,240,210,.22)';g.lineWidth=1;g.beginPath();g.moveTo(1,17);g.lineTo(33,1);g.lineTo(65,17);g.stroke();
  g.strokeStyle='rgba(255,240,210,.12)';g.beginPath();g.moveTo(1,17);g.lineTo(33,33);g.lineTo(65,17);g.moveTo(33,33);g.lineTo(33,33+H);g.stroke();
  g.strokeStyle='rgba(0,0,0,.6)';g.beginPath();g.moveTo(1,17+H);g.lineTo(33,33+H);g.lineTo(65,17+H);g.stroke()}

