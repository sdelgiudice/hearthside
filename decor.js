'use strict';
/* ============ Holiday decorations around the room (window.DECOR) ============
   PARTY (party.js) decides which holiday it is and draws the banner and what stands on the TV.
   This file dresses everything else: window, walls, shelf edge, floor, and one keepsake per person.
   Decorations never cover names, game covers or notes, and nothing here takes taps except the candy bowl and the eggs. */
(function(){
const rep=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const svg=(w,h,s,cls='')=>`<svg viewBox="0 0 ${w} ${h}" class="${cls}" aria-hidden="true">${s}</svg>`;
let seed=1;const R=(a,b)=>{seed=seed*16807%2147483647;return a+(b-a)*seed/2147483647};
const HEART='M0 9C-14-1-10-12-4-11-1-10 0-7 0-6 0-7 1-10 4-11 10-12 14-1 0 9z';
const star=(r,c)=>`<path d="${rep(10,i=>{const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.45:r;return(i?'L':'M')+(q*Math.cos(a)).toFixed(1)+' '+(q*Math.sin(a)).toFixed(1)})}z" fill="${c}"/>`;
const clover=(c,d)=>`<path d="M0 3q1 9 6 12" stroke="${d}" stroke-width="3" fill="none" stroke-linecap="round"/>`+[0,120,240].map(a=>`<path transform="rotate(${a}) translate(0 -9) scale(.95)" d="${HEART}" fill="${c}"/>`).join('')+`<circle r="2.500" fill="${d}"/>`;
const bat=c=>`<path d="M0-5l3-4 1 5q8-7 20-5-5 4-4 11-6-3-10 1-4-1-6 2-1 3-4 5-3-2-4-5-2-3-6-2-4-4-10-1 1-7-4-11 12-2 20 5l1-5z" fill="${c}" stroke="#c9b2ec" stroke-width="1.200"/><circle cx="-2" cy="-1" r="1" fill="#ffd34d"/><circle cx="2" cy="-1" r="1" fill="#ffd34d"/>`;

/* ---- outside the window (370 x 134; a laptop shows the middle, about 70 to 300) ---- */
const burst=(x,y,r,c,i)=>`<g class="boomf" style="animation-delay:${-i*1.13}s">${rep(14,k=>{const a=k*Math.PI/7,q=k%2?r*.7:r;return`<path d="M${(x+q*.3*Math.cos(a)).toFixed(1)} ${(y+q*.3*Math.sin(a)).toFixed(1)}L${(x+q*Math.cos(a)).toFixed(1)} ${(y+q*Math.sin(a)).toFixed(1)}" stroke="${c}" stroke-width="2.600" stroke-linecap="round"/>`})}<circle cx="${x}" cy="${y}" r="3" fill="#fff"/></g>`;
const fireworks=C=>[[98,34,24],[146,28,20],[262,40,25],[232,50,17],[214,20,14],[320,30,20],[40,40,20]].map(([x,y,r],i)=>burst(x,y,r,C[i%C.length],i)).join('');
const houseLights=C=>`<path d="M186 60l44-28 46 28" fill="none" stroke="#1f3a2a" stroke-width="1.500"/>`+rep(13,i=>{const t=i/6,x=186+i*7.5,y=i<6?60-t*28:32+(t-1)*28;return`<circle class="bulb" style="animation-delay:${-i*.5}s" cx="${x.toFixed(1)}" cy="${(y+2).toFixed(1)}" r="2.700" fill="${C[i%C.length]}"/>`});
const W={
 newyear:n=>n?fireworks(['#ffd34d','#ff8ad0','#7ab4ff','#fff2b8']):'',
 july4:n=>n?fireworks(['#ff6a5a','#fff2e0','#7ab4ff']):'',
 stpatrick:n=>n?'':`<g fill="none" stroke-width="5" opacity=".75">${['#e5484d','#f28c38','#f5d13d','#4fb56a','#4a90d9','#8a63c7'].map((c,i)=>`<path d="M${84+i*5} 96A${100-i*5} ${82-i*5} 0 0 1 ${284-i*5} 96" stroke="${c}"/>`).join('')}</g>`,
 halloween:()=>`<g class="ghost"><path d="M150 96V62q0-22 19-22t19 22v34l-6-6-6 6-7-6-7 6-6-6z" fill="#fff" opacity=".88"/><ellipse cx="163" cy="62" rx="3" ry="4.500" fill="#2a2338"/><ellipse cx="176" cy="62" rx="3" ry="4.500" fill="#2a2338"/><ellipse cx="169.500" cy="73" rx="3" ry="4" fill="#2a2338"/><path d="M150 70q-9 0-10-8M188 70q9 0 10-8" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".88"/></g>`,
 christmas:()=>houseLights(['#ff5a4a','#ffd34d','#5ad07a','#5ab4ff']),
};
const FRAME={valentine:['#ff5a7a','#ffb0c4'],stpatrick:['#5ad07a','#ffe07a'],halloween:['#ff9a3a','#b07bff'],christmas:['#ff5a4a','#ffd34d','#5ad07a','#5ab4ff']};
const frame=C=>{const P=[];for(let i=0;i<=10;i++)P.push([2+i*9.6,3]);for(let i=1;i<6;i++){P.push([2,3+i*17]);P.push([98,3+i*17])}return`<div class="fbulbs">${P.map(([x,y],i)=>`<i class="bulb" style="left:${x}%;top:${y}%;--c:${C[i%C.length]};animation-delay:${-i*.41}s"></i>`).join('')}</div>`};

/* ---- paper cutouts, taped only where the wall is empty: [x, y, size, turn] ---- */
const SPOT={wide:[[24,40,30,-12],[22,250,26,10],[24,400,30,-6],[428,166,24,8],[850,40,30,-10],[844,92,24,14],[716,156,24,-8],[1256,262,28,10],[1258,410,26,-12],[22,530,26,12],[406,206,24,-10],[640,158,22,4]],
 phone:[[30,34,32,-12],[84,76,26,10],[36,92,24,-4],[352,30,30,10],[304,74,26,-10],[356,92,24,8]]};
const HEARTS=['#d8365a','#f48aa8','#a82348'],CUT={
 valentine:i=>`<path transform="scale(1.300) translate(0 1)" d="${HEART}" fill="${HEARTS[i%3]}"/>`,
 stpatrick:i=>clover(['#3fae5a','#2f8a46'][i%2],'#1f6f3a'),
 halloween:i=>`<g transform="scale(.86)">${bat('#4b3570')}</g>`,
};
const cut=(id,wide)=>CUT[id]?SPOT[wide?'wide':'phone'].map(([x,y,s,r],i)=>`<svg class="snip" viewBox="-20 -20 40 40" aria-hidden="true" style="left:${x}px;top:${y}px;width:${s*(id==='halloween'?1.7:1)}px;--r:${r}deg">${CUT[id](i)}</svg>`).join(''):'';

/* ---- along the front of the game shelf (386 wide) ---- */
const swags=(n,c,w,d=17)=>{const s=386/n;return`<path d="M0 3${rep(n,()=>`q${(s/2).toFixed(1)} ${d*2-6} ${s.toFixed(1)} 0`)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`};
const along=(n,k,fn,d=17)=>{const s=386/n;return rep(n*k,i=>{const t=(i%k+.5)/k;return fn(Math.floor(i/k)*s+t*s,3+t*(1-t)*(d*4-12),i)})};
const EDGE={
 valentine:()=>swags(4,'#f3e2bd',1.500)+along(4,3,(x,y,i)=>`<path transform="translate(${x.toFixed(1)} ${(y+7).toFixed(1)}) scale(.75)" d="${HEART}" fill="${HEARTS[i%3]}"/>`),
 july4:()=>swags(4,'#f3e2bd',1.500)+along(4,3,(x,y,i)=>`<g transform="translate(${x.toFixed(1)} ${(y+5).toFixed(1)})">${star(9,['#cf2f3a','#fff6ea','#2f55b0'][i%3])}</g>`),
 halloween:()=>{const web=`<g fill="none" stroke="#f4efe8" stroke-width="1.300" opacity=".85"><path d="M0 0H62M0 0L52 20M0 0L30 32M0 0V38"/><path d="M50 0Q42 8 42 16 30 16 24 26 12 24 0 31M32 0Q27 5 27 10 19 11 16 17 8 16 0 20M16 0Q13 3 13 5 9 6 8 8 4 8 0 10"/></g>`;return web+`<g transform="translate(386 0) scale(-1 1)">${web}</g><g transform="translate(330 0)"><path d="M0 0V26" stroke="#f4efe8" stroke-width="1"/><circle cy="31" r="5.500" fill="#1f1728"/><path d="M-4 28l-7-4M-5 31h-8M-4 34l-7 4M4 28l7-4M5 31h8M4 34l7 4" stroke="#1f1728" stroke-width="1.600"/><circle cx="-2" cy="31" r="1" fill="#ffd34d"/><circle cx="2" cy="31" r="1" fill="#ffd34d"/></g>`},
 thanksgiving:()=>swags(4,'#6d4a2a',2)+along(4,5,(x,y,i)=>`<path transform="translate(${x.toFixed(1)} ${(y+1).toFixed(1)}) rotate(${i*47%70-35})" d="M0 0Q8 5 6 12 4 16 0 19-4 16-6 12-8 5 0 0zM0 4V20" fill="${['#c9512a','#e39a2e','#8f2f22','#d9762c','#b08a2c'][i%5]}" stroke="#5a2a14" stroke-width=".8"/>`),
 christmas:()=>swags(4,'#24603c',9)+swags(4,'#3b8a55',4)+along(4,4,(x,y,i)=>`<circle class="bulb" style="animation-delay:${-i*.6}s" cx="${x.toFixed(1)}" cy="${(y+3).toFixed(1)}" r="3.600" fill="${['#ff5a4a','#ffd34d','#8ad0ff','#ffd34d'][i%4]}"/>`)+[96.5,193,289.5].map(x=>`<path d="M${x} 4l-9-6v12zM${x} 4l9-6v12z" fill="#c22f34"/><circle cx="${x}" cy="4" r="3" fill="#e8555a"/>`).join(''),
};

/* ---- the floor ---- */
const tree=()=>{seed=5;const T=[[24,96,62],[62,150,84],[108,216,104]];return svg(220,280,`<ellipse cx="110" cy="266" rx="84" ry="11" fill="rgba(10,20,20,.4)"/><path d="M98 214h24v36H98z" fill="#6d4226"/><path d="M78 244h64l-8 24H86z" fill="#b5312a"/><path d="M76 240h68v9H76z" fill="#d5554c"/>`+
  T.slice().reverse().map(([t,b,w],i)=>`<path d="M110 ${t}Q${110+w*.45} ${b-22} ${110+w} ${b}q-${(w/3).toFixed(0)} 15-${(w/1.5).toFixed(0)} 3-${(w/3).toFixed(0)} 12-${(w*.66).toFixed(0)} 0-${(w/3).toFixed(0)} 10-${(w*.67).toFixed(0)}-3Q${110-w*.45} ${b-22} 110 ${t}z" fill="${['#1f6a41','#287a4c','#328c58'][i]}"/>`).join('')+
  T.map(([t,b,w])=>`<path d="M${110-w*.62} ${b-8}Q110 ${b+14} ${110+w*.55} ${b-20}" fill="none" stroke="#ffe9a8" stroke-width="2.200" opacity=".8"/>`).join('')+
  [[110,66],[92,88],[128,90],[78,120],[112,118],[140,136],[70,150],[100,150],[128,164],[58,190],[88,186],[118,196],[150,184],[44,214],[80,216],[112,222],[146,214],[172,212]].map(([x,y],i)=>`<circle class="${i%3?'bulb':''}" style="animation-delay:${-i*.7}s" cx="${x}" cy="${y}" r="${i%3?4:6.5}" fill="${['#c22f34','#ffd34d','#ff8a7a','#e8b93a','#8ad0ff','#ffd34d'][i%6]}"/>`).join('')+
  `<g transform="translate(110 22)">${star(19,'#ffd34d')}</g>`)};
const BOX=[['#c22f34','#ffe9b0'],['#2f7f4a','#ffd34d'],['#3f6fb0','#fff2e0'],['#e8b93a','#b5312a'],['#7a5ac8','#ffd0e4'],['#d9762c','#fff2e0']];
const gifts=(names,more)=>`<div class="gifts">${names.map((n,i)=>`<div style="--h:${[1,.8,1.15,.9,1.05,.85][i]}">${svg(60,60,`<path d="M4 14h52v46H4z" fill="${BOX[i][0]}"/><path d="M1 8h58v12H1z" fill="${BOX[i][0]}"/><path d="M1 18h58v3H1z" fill="rgba(0,0,0,.18)"/><path d="M25 8h10v52H25z" fill="${BOX[i][1]}"/><path d="M30 9Q10 6 14-3q8-5 16 12 8-17 16-12 4 9-16 12z" fill="${BOX[i][1]}"/>`)}<b>${esc(n)}</b></div>`).join('')}${more?`<div><b class="plus">+${more} more</b></div>`:''}</div>`;
const bowl=()=>`<button class="candy" data-act="candy" aria-label="Candy bowl. Take a piece">${svg(110,72,`<ellipse cx="55" cy="66" rx="42" ry="6" fill="rgba(10,20,20,.4)"/>${[[26,24,'#ff8a3a'],[44,16,'#b07bff'],[62,17,'#7fd36a'],[82,25,'#ff5a7a'],[34,30,'#ffd34d'],[54,27,'#ff5a7a'],[72,30,'#5ab4ff']].map(([x,y,c],i)=>`<g transform="translate(${x} ${y}) rotate(${i*53%60-30})"><path d="M-9 0l-7-6v12zM9 0l7-6v12z" fill="${c}" opacity=".75"/><circle r="9.500" fill="${c}"/><path d="M-6-4q5 4 0 9M3-7q5 7 0 14" stroke="#fff" stroke-width="2" fill="none" opacity=".7"/></g>`).join('')}<path d="M8 30h94q-2 34-32 36H40Q10 64 8 30z" fill="#ef7a1f"/><path d="M5 27h100v7H5z" fill="#ff9a4a"/><path d="M34 44l6-8 6 8zM64 44l6-8 6 8zM34 50q21 12 42 0-3 10-21 10T34 50z" fill="#3a1c10"/>`)}</button>`;
const cooler=()=>svg(120,92,`<ellipse cx="60" cy="86" rx="54" ry="6" fill="rgba(10,20,20,.4)"/>${[[34,14,'#cf2f3a'],[60,9,'#f0b63a'],[86,14,'#3f9a4c']].map(([x,y,c])=>`<path d="M${x-9} ${y}h18v30h-18z" fill="${c}"/><path d="M${x-9} ${y}h18v4h-18z" fill="#d8dee4"/><path d="M${x-9} ${y+10}q9-5 18 0v7q-9-5-18 0z" fill="#fff" opacity=".8"/>`).join('')}<path d="M10 36l8-8 9 6 8-7 10 7 9-6 10 6 9-7 10 7 9-6 10 8v6H10z" fill="#dff2fa"/><path d="M8 38h104l-5 48H13z" fill="#3a66b8"/><path d="M4 34h112v11H4z" fill="#f4f1ea"/><path d="M11 58h98l-1 9H12z" fill="#f4f1ea"/><path d="M42 48h36v6H42z" fill="#27488a"/>`);
const tulips=()=>svg(80,110,`<ellipse cx="40" cy="104" rx="28" ry="5" fill="rgba(10,20,20,.4)"/>${[[40,26,'#f48aa8'],[18,38,'#f0c94a'],[62,36,'#b07be0'],[29,16,'#ff7a6a'],[53,14,'#fff2d8']].map(([x,y,c])=>`<path d="M40 82Q${(40+x)/2} 60 ${x} ${y+8}" stroke="#3f8a3f" stroke-width="3" fill="none"/><path d="M${x-10} ${y-9}l5 6 5-9 5 9 5-6v12q-10 13-20 0z" fill="${c}"/>`).join('')}<path d="M36 80Q14 70 14 50q18 8 24 30zM44 80q22-10 22-30-18 8-24 30z" fill="#4f9a3e"/><path d="M20 76h40l-5 28H25z" fill="#3aa7b8"/><path d="M17 72h46v8H17z" fill="#5cc2d0"/>`);
const confetti=()=>{seed=23;return svg(700,200,rep(64,i=>{const x=R(70,630),y=R(14,190);return`<path transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${R(0,180).toFixed(0)})" d="${i%3?'M-4-2h8v4h-8z':'M-7 0q3.500-7 7 0t7 0'}" fill="${i%3?['#ffd34d','#fff2e0','#c9ced8','#ff8ad0'][i%4]:'none'}" stroke="${i%3?'none':'#ffd34d'}" stroke-width="2.500"/>`}),'conf')};

/* ---- one for each person ---- */
const stocking=(c,i)=>svg(56,84,`<path d="M12 18h26v30l12 10q7 9-2 16-10 6-20-1L14 58q-3-3-2-8z" fill="${c}"/><path d="M41 76q-3-12 8-18l1 0q7 9-2 16-3 2-7 2z" fill="#fff6ea" opacity=".9"/><path d="M8 8h34v14H8z" fill="#fff6ea"/><circle cx="25" cy="3" r="3.500" fill="#d9a441"/>${i%2?`<g transform="translate(25 40)">${star(8,'#ffe9b0')}</g>`:'<path d="M12 34h26M12 42h26" stroke="#ffe9b0" stroke-width="3"/>'}`);
const turkey=(c,i)=>svg(60,60,`<path d="M2 3l56-2 1 57-56 1z" fill="#fffaf0"/><g stroke-linecap="round" fill="none" stroke-width="8.500"><path d="M27 38L14 17" stroke="#c9512a"/><path d="M29 36L25 11" stroke="#e39a2e"/><path d="M33 36L37 11" stroke="#b5312a"/><path d="M36 38L48 18" stroke="#d9762c"/><path d="M26 42L13 34" stroke="#8a4a26" stroke-width="9"/></g><ellipse cx="32" cy="42" rx="12" ry="10" fill="#8a4a26"/><circle cx="10" cy="31" r="1.500" fill="#1f140c"/><path d="M7 33l-5 2 5 2z" fill="#f0b63a"/><path d="M9 37q2 5-1 6-3-2-1-6" fill="#d8365a"/><path d="M28 51v5M37 51v5" stroke="#d9762c" stroke-width="2"/><path d="M27 42q6 5 11-1" stroke="${c}" stroke-width="3" fill="none"/>`);
const KIN={christmas:(p,i)=>stocking(p.c,i),thanksgiving:(p,i)=>turkey(p.c,i)};
function kin(id,people,wide){if(!KIN[id])return'';const max=6,L=people.length>max?people.slice(0,max-1):people,more=people.length-L.length;
  const all=L.map((p,i)=>`<div class="k k${i}" style="--r:${[-3,3,2,-2,-2,3][i]}deg">${KIN[id](p,i)}<b>${esc(p.name)}</b></div>`);if(more)all.push(`<div class="k k${L.length}"><b class="plus">+${more}<br>more</b></div>`);return all.join('')}

/* ---- the egg hunt: five eggs, somewhere new every day. Each player's finds are kept on their own device. ---- */
const NEST={wide:[[258,560],[4,170],[386,186],[846,150],[1246,226],[270,700],[1004,590],[1232,640],[404,560],[860,556],[14,588],[1250,694],[700,150],[1190,742]],
 phone:[[8,96],[352,92],[60,16],[186,24,1],[150,84,1],[232,30,1],[340,196,1],[4,168,1],[196,150,1]]};// third number: measured up from the bottom
const EGG=['#f29ac0','#8fd0c0','#f0c94a','#a890e0','#ff9a7a'];
const eggKey=d=>`hub-eggs-${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
const found=d=>{try{return JSON.parse(localStorage.getItem(eggKey(d))||'[]').filter(n=>n>=0&&n<5)}catch(e){return[]}};
function find(d,n){const F=found(d);if(!F.includes(n))F.push(n);try{for(const k of Object.keys(localStorage))if(k.startsWith('hub-eggs-')&&k!==eggKey(d))localStorage.removeItem(k);localStorage.setItem(eggKey(d),JSON.stringify(F))}catch(e){}return F.length}
function eggs(d,wide){const P=NEST[wide?'wide':'phone'].slice(),F=found(d);seed=d.getFullYear()*372+d.getMonth()*31+d.getDate()+7;R(0,1);R(0,1);
  return rep(5,i=>{const[x,y,z]=P.splice(Math.floor(R(0,P.length)),1)[0];if(F.includes(i))return'';const c=EGG[i],pos=(z?'bottom:':'top:')+y+'px';
    return`<button class="egg" data-act="egg" data-i="${i}" aria-label="A painted egg" style="left:${x}px;${pos}">${svg(30,38,`<path d="M15 2q12 6 12 20 0 14-12 14T3 22Q3 8 15 2z" fill="${c}"/><path d="M4 18l4-4 4 4 4-4 4 4 4-4 3 4M4 26l4-4 4 4 4-4 4 4 4-4 3 4" stroke="#fff" stroke-width="2.400" fill="none"/><path d="M10 8q-4 5-4 11" stroke="#fff" stroke-width="2" fill="none" opacity=".5"/>`)}</button>`})}

const CANDY=['a peanut butter pumpkin','a caramel apple pop','a sour gummy worm','a tiny box of raisins. Sorry','a fun-size nougat bar','three pieces of candy corn','a grape taffy','a chocolate eyeball','a butterscotch from the bottom of the bowl','a glow-in-the-dark jawbreaker','a strawberry candy from Grandma\'s purse','a full-size bar. Jackpot'];

/* id: the holiday. people: [{name,c}] in a steady order. */
function dress(id,{wide,time,people,date}){if(!id)return{};const n=time==='night'||time==='evening',few=people.slice(0,people.length>6?5:6).map(p=>p.name),more=people.length-few.length;
  const o=W[id]?W[id](n):'',fl={valentine:'',halloween:bowl,july4:()=>`<div class="cooler">${cooler()}</div>`,easter:()=>`<div class="tulips">${tulips()}</div>`,christmas:()=>`<div class="bigtree">${tree()}</div>${gifts(few,more)}`}[id];
  return{win:(o?`<div class="wglass over"><svg viewBox="0 0 370 134" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${o}</svg></div>`:'')+(FRAME[id]?frame(FRAME[id]):''),
    cut:cut(id,wide),edge:EDGE[id]?svg(386,50,EDGE[id](),'edge'):'',floor:(fl?fl():''),rug:id==='newyear'?confetti():'',kin:kin(id,people,wide),eggs:id==='easter'?eggs(date,wide):'',hats:id==='newyear'}}
window.DECOR={dress,find,candy:()=>CANDY[Math.floor(Math.random()*CANDY.length)]};
})();
