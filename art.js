/* 화투 그림 (SVG, 100x160) */
const HW=(()=>{
const C={r:'#d42a1e',dr:'#9e1a12',k:'#161616',g:'#3a8a3c',dg:'#1f4f27',y:'#f2c12e',w:'#fbf4e2',b:'#1f4fa0',p:'#6a3aa0',pk:'#f5aec3',br:'#6e4220',o:'#ee7a1a'};
const f1=n=>+(+n).toFixed(1);
const B=f=>`<rect width="100" height="160" fill="${f}"/>`;
const L=(d,s,w,extra='')=>`<path d="${d}" stroke="${s}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const P=(d,f,extra='')=>`<path d="${d}" fill="${f}" ${extra}/>`;
const O=(x,y,r,f,extra='')=>`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${f}" ${extra}/>`;
const E=(x,y,rx,ry,f,rot=0,extra='')=>`<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="${f}" transform="rotate(${f1(rot)} ${f1(x)} ${f1(y)})" ${extra}/>`;
const T=(x,y,s,r,inner)=>`<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(r)}) scale(${s})">${inner}</g>`;
const Q=(x0,y0,cx,cy,x1,y1,n)=>{const a=[];for(let i=1;i<=n;i++){const t=i/(n+1),u=1-t;a.push([u*u*x0+2*u*t*cx+t*t*x1,u*u*y0+2*u*t*cy+t*t*y1])}return a};
const TX=(x,y,s,txt,f,w='900')=>`<text x="${x}" y="${y}" font-size="${s}" text-anchor="middle" fill="${f}" font-weight="${w}" font-family="'Noto Serif KR','Batang','Apple SD Gothic Neo',serif">${txt}</text>`;

/* ---------- 식물 ---------- */
const pine=(x,y,s)=>{let g=P('M-20 0 A20 15 0 0 1 20 0 Z',C.dg);for(let i=-16;i<=16;i+=4)g+=L(`M0 0 L${i} ${f1(-Math.sqrt(400-i*i)*.72)}`,'#4f9a52',1.1);return T(x,y,s,0,g)};
const bloss=(x,y,r,col,ctr)=>{let s='';for(let i=0;i<5;i++){const a=i*1.2566-1.5708;s+=O(x+Math.cos(a)*r*.62,y+Math.sin(a)*r*.62,r*.5,col)}return s+O(x,y,r*.28,ctr)};
const leaf=(x,y,s,r,col=C.dg)=>T(x,y,s,r,P('M0 0 C6 -8 16 -8 24 0 C16 8 6 8 0 0Z',col)+L('M2 0 L21 0',C.g,.8));
const iris=(x,y,s)=>T(x,y,s,0,P('M0 0 C-11 -3 -15 7 -9 13 C-5 9 -2 4 0 0Z',C.p)+P('M0 0 C11 -3 15 7 9 13 C5 9 2 4 0 0Z',C.p)+P('M0 1 C-5 -8 -3 -17 0 -20 C3 -17 5 -8 0 1Z','#9363cf')+O(-6,5,1.4,C.y)+O(6,5,1.4,C.y));
const peony=(x,y,r)=>{let s='';for(let i=0;i<9;i++){const a=i*.698;s+=E(x+Math.cos(a)*r*.55,y+Math.sin(a)*r*.42,r*.5,r*.34,'#d0204f',a*57.3,'stroke="#7e0030" stroke-width=".7"')}return s+O(x,y,r*.48,'#ef5b86','stroke="#7e0030" stroke-width=".7"')+O(x,y,r*.2,C.y)};
const mum=(x,y,r,col,c2)=>{let s='';for(let i=0;i<18;i++)s+=`<ellipse cx="${f1(x)}" cy="${f1(y-r*.55)}" rx="${f1(r*.17)}" ry="${f1(r*.46)}" fill="${col}" stroke="${c2}" stroke-width=".5" transform="rotate(${i*20} ${f1(x)} ${f1(y)})"/>`;return s+O(x,y,r*.34,c2)+O(x,y,r*.16,col)};
const maple=(x,y,s,r,col)=>T(x,y,s,r,P('M0 -11 L2.6 -4.5 L8.5 -7 L5.5 -.5 L11 2 L4.5 4 L5.5 10 L0 6.5 L-5.5 10 L-4.5 4 L-11 2 L-5.5 -.5 L-8.5 -7 L-2.6 -4.5Z',col)+L('M0 6 L0 13',col,1.2));
const pleaf=(x,y,s,r)=>T(x,y,s,r,P('M0 0 C-15 -2 -20 -20 0 -30 C20 -20 15 -2 0 0Z',C.k)+L('M0 -1 L0 -26 M0 -10 L-9 -19 M0 -10 L9 -19 M0 -18 L-6 -24 M0 -18 L6 -24',C.y,1));

function plant(m){
  switch(m){
  case 1:return B(C.w)+P('M0 160 L0 128 Q25 112 50 125 T100 117 L100 160Z',C.r)+L('M6 160 C14 130 2 110 22 92 S48 74 60 52',C.br,6)+L('M22 94 C34 96 44 104 60 98',C.br,3)+pine(60,54,1.25)+pine(26,88,1)+pine(62,100,.9)+pine(16,122,.8);
  case 2:{let s=B(C.w)+P('M0 160 L0 140 Q50 128 100 142 L100 160Z',C.r)+L('M10 160 C18 130 12 110 30 92 S62 72 58 42 S72 20 88 10',C.k,5)+L('M30 92 C42 96 52 104 68 100',C.k,3)+L('M58 44 C48 36 40 30 34 16',C.k,2.5);
    [[34,16],[88,10],[68,100],[46,62],[70,58],[20,124],[44,94],[78,30],[56,82]].forEach(([x,y])=>s+=bloss(x,y,7.5,C.r,C.y));return s}
  case 3:{let s=B(C.w)+P('M0 96 Q30 84 60 94 T100 88 L100 114 Q60 124 30 110 T0 118Z','#f6c4d2')+L('M4 30 C30 40 46 26 70 34 S96 22 100 26',C.k,3.5)+L('M40 32 C44 50 40 64 50 76',C.k,2);
    [[10,22],[24,36],[38,22],[52,40],[66,26],[80,36],[94,20],[48,70],[30,52],[72,50],[16,48],[60,58]].forEach(([x,y])=>s+=bloss(x,y,8,'#fbd3df','#e0457b'));return s}
  case 4:{let s=B(C.w)+P('M0 160 L0 142 Q50 134 100 144 L100 160Z',C.r);const xs=[12,26,40,54,68,82,94],len=[92,74,104,84,98,70,88];
    xs.forEach((x,i)=>{s+=L(`M${x} 0 Q${x+5} ${len[i]/2} ${x} ${len[i]}`,'#333',1);for(let y=5;y<len[i];y+=6.5)s+=E(x+Math.sin(y/11)*3,y,3.6,2.1,C.k,i%2?25:-25)});return s}
  case 5:{let s=B(C.w);[['M16 160 Q22 110 12 60',4],['M30 160 Q34 120 40 74',4],['M50 160 Q46 118 56 84',3.5],['M70 160 Q74 112 86 70',4],['M86 160 Q88 130 96 110',3]].forEach(([d,w])=>s+=L(d,C.g,w));
    return s+iris(12,58,1.3)+iris(42,72,1.2)+iris(86,68,1.3)}
  case 6:return B(C.w)+leaf(14,96,1.3,-30)+leaf(60,104,1.3,20)+leaf(30,120,1.2,10)+leaf(70,70,1,-40)+leaf(8,70,1,-60)+peony(44,74,26);
  case 7:{let s=B(C.w)+P('M0 160 L0 140 Q50 130 100 142 L100 160Z',C.r);[[8,0,44,44,30,112],[46,0,86,52,62,124],[92,0,62,40,80,100],[24,0,4,50,12,96]].forEach(b=>{s+=L(`M${b[0]} ${b[1]} Q${b[2]} ${b[3]} ${b[4]} ${b[5]}`,C.k,1.6);Q(...b,9).forEach(([x,y],i)=>{s+=E(x-3,y,3,1.7,C.r,-30)+E(x+3,y+1,3,1.7,C.r,30)})});return s}
  case 8:{let s=B(C.r)+P('M0 160 L0 96 Q50 50 100 96 L100 160Z',C.k);for(let i=0;i<18;i++){const x=6+i*5.2,y=96-Math.sin(i/17*Math.PI)*36;s+=L(`M${f1(x)} ${f1(y+8)} Q${f1(x+3)} ${f1(y-4)} ${f1(x+8)} ${f1(y-8)}`,'#fff',.9)}return s}
  case 9:return B(C.w)+leaf(20,120,1.3,-40,C.g)+leaf(56,124,1.3,-10,C.g)+leaf(6,96,1.1,-20,C.g)+L('M30 160 Q34 120 42 92 M60 160 Q60 130 74 108',C.g,2.5)+mum(42,84,26,C.y,'#e0611a')+mum(76,104,17,'#d93a1c',C.y)+mum(18,62,13,C.y,'#e0611a');
  case 10:{let s=B(C.w)+L('M100 18 C70 22 54 40 40 62 S18 96 6 120',C.k,3.5)+L('M54 42 C64 54 66 66 80 72',C.k,2)+L('M30 80 C40 92 50 96 62 98',C.k,2);
    [[96,14,1.3,10,C.r],[76,24,1.2,-20,C.o],[60,36,1.1,30,C.r],[46,54,1.3,-10,C.r],[80,70,1.2,20,C.o],[64,98,1.2,-30,C.r],[32,78,1.1,15,C.o],[18,100,1.3,-15,C.r],[8,124,1.1,25,C.o],[88,44,1,0,C.r]].forEach(a=>s+=maple(...a));return s}
  case 11:{let s=B(C.w)+P('M0 160 L0 120 Q50 108 100 122 L100 160Z','#f0c84a')+pleaf(22,44,1.2,-25)+pleaf(56,34,1.35,5)+pleaf(86,50,1.15,30)+pleaf(40,76,1,-5);
    for(let i=0;i<7;i++)s+=E(30+i*7,104-Math.abs(i-3)*4,3,6,'#8b5bbf',0)+O(30+i*7,98-Math.abs(i-3)*4,1.6,C.y);return s}
  case 12:{let s='';[[10,0,22,60,12,120],[30,0,46,50,36,96],[62,0,76,50,70,110],[88,0,98,60,90,128]].forEach(b=>{s+=L(`M${b[0]} ${b[1]} Q${b[2]} ${b[3]} ${b[4]} ${b[5]}`,C.dg,1.4);Q(...b,8).forEach(([x,y])=>s+=E(x+3,y,4,1.6,C.g,50)+E(x-3,y+2,4,1.6,C.g,-50))});return s}
  }
}

/* ---------- 동물·소품 ---------- */
const crane=`<g>${P('M72 98 L94 112 L86 102 L96 104Z',C.k)}${E(58,104,23,12.5,'#fff',-18,'stroke="#333" stroke-width=".8"')}${P('M46 96 Q60 84 78 96 Q62 92 46 100Z',C.k)}${L('M44 98 C37 85 29 78 33 63','#fff',5.5)}${L('M42 99 C35 86 27 78 31 65',C.k,2)}${O(34,61,5.2,'#fff','stroke="#333" stroke-width=".6"')}${O(35,57.5,2.6,C.r)}${P('M30 62 L17 65 L30 64.5Z','#444')}${O(32.5,60.5,.9,C.k)}${L('M60 113 L56 138 M67 111 L70 138',C.k,1.6)}</g>`;
const warbler=(x,y,s)=>T(x,y,s,0,E(0,0,13,8,'#8fae2e',-15)+P('M10 -4 L26 4 L10 4Z','#6d8a22')+O(-11,-6,6,'#a6c03a')+P('M-16 -7 L-22 -5 L-16 -4Z',C.k)+O(-12,-7,1.2,C.k)+E(-2,3,8,3,'#d8e070',-10)+L('M-2 8 L-4 14 M3 8 L3 14',C.k,1.2));
const cuckoo=(x,y,s)=>T(x,y,s,0,P('M-20 -6 Q-6 -20 4 -4 Q18 -22 30 -10 Q14 -2 6 4 L-6 6Z',C.k)+E(2,2,14,5,'#333',-8)+O(-12,-1,5,'#222')+P('M-17 -1 L-23 1 L-17 2Z',C.y)+O(-13,-2,1,C.r)+P('M14 2 L26 8 L14 6Z',C.k));
const crescent=(x,y,r)=>P(`M${x} ${y-r} A${r} ${r} 0 1 0 ${x} ${y+r} A${r*.75} ${r} 0 1 1 ${x} ${y-r}Z`,C.r);
const bridge=()=>{let s='';[[0,112,58,128],[42,128,100,144]].forEach(([x0,y0,x1,y1],k)=>{for(let i=0;i<8;i++){const t=i/8,x=x0+(x1-x0)*t,y=y0+(y1-y0)*t;s+=P(`M${f1(x)} ${f1(y)} l7 1.8 l0 9 l-7 -1.8Z`,'#8a5a2b','stroke="#4a2e12" stroke-width=".5"')}});return s+L('M2 108 L100 136',C.k,1)};
const butterfly=(x,y,s,c1,c2)=>T(x,y,s,0,E(-7,-5,8,6,c1,-30)+E(7,-5,8,6,c1,30)+E(-5,5,5,4,c2,30)+E(5,5,5,4,c2,-30)+E(0,0,1.6,7,C.k)+L('M-1 -7 Q-4 -13 -7 -14 M1 -7 Q4 -13 7 -14',C.k,.6));
const boar=`<g>${E(52,112,26,15,'#6b4a2e',-5)}${P('M28 104 Q16 106 14 114 Q22 120 32 118Z','#5a3c22')}${P('M15 113 L10 116 L15 117Z',C.k)}${L('M17 117 Q14 121 18 122','#fff',1.4)}${O(25,108,1.3,C.k)}${P('M30 100 L26 92 L34 98Z','#4a3018')}${L('M36 124 L32 140 M46 126 L46 142 M62 126 L66 142 M72 122 L80 138','#3e2914',3.5)}${L('M76 106 Q82 100 84 108','#3e2914',1.5)}${E(52,106,22,5,'#86603c',-5)}</g>`;
const geese=(x,y,s)=>T(x,y,s,0,P('M-16 -2 Q-6 -12 0 -1 Q8 -14 18 -6 Q8 0 2 3 L-4 3Z',C.k)+E(0,1,9,3.2,C.k,-5)+O(-9,0,2.6,C.k)+P('M-11 0 L-15 1 L-11 1.5Z',C.y));
const cup=`<g>${P('M30 104 L70 104 L60 134 L40 134Z',C.r,'stroke="#6b0f0a" stroke-width="1"')}${E(50,104,20,6,'#e04a36','0','stroke="#6b0f0a" stroke-width="1"')}${E(50,104,14,3.6,'#f2c12e')}${P('M42 134 L58 134 L62 142 L38 142Z','#9e1a12')}${TX(50,126,15,'壽',C.y)}</g>`;
const deer=`<g>${E(56,116,22,11,'#a8682e',-5)}${[48,56,64,52,60].map((x,i)=>O(x,112+(i%2)*5,1.5,'#f3d9a8')).join('')}${L('M38 110 Q30 96 32 84','#a8682e',7)}${E(30,80,7,5,'#a8682e',30)}${P('M24 82 L18 86 L25 86Z','#7a4a1f')}${O(30,78,1.1,C.k)}${L('M32 74 L30 62 L24 56 M30 62 L36 56 M28 74 L22 66 L16 64',C.br,1.6)}${L('M40 124 L36 142 M48 126 L48 142 M64 126 L68 142 M72 122 L78 138','#7a4a1f',3)}${P('M76 110 L84 106 L80 114Z','#fff')}</g>`;
const phoenix=`<g>${P('M60 160 Q50 130 62 104 Q70 90 64 70','none','stroke="#2c8a4a" stroke-width="10"')}${L('M60 160 Q50 130 62 104 Q70 90 64 70',C.y,3)}${P('M64 70 Q56 56 66 46 Q78 48 76 62 Z',C.r)}${O(68,54,2,'#fff')}${O(68,54,1,C.k)}${P('M60 50 L50 50 L60 56Z',C.y)}${P('M70 46 Q74 30 86 26 Q80 38 76 48Z','#2c8a4a')}${P('M74 48 Q88 40 96 44 Q86 50 76 52Z',C.b)}${P('M66 44 Q64 30 70 20 Q72 34 70 44Z',C.r)}${[0,1,2,3,4].map(i=>P(`M${60-i*4} ${150-i*16} q-14 -6 -24 4 q12 2 24 -4Z`,['#2c8a4a',C.r,C.b,C.y,'#2c8a4a'][i])).join('')}</g>`;
const rainman=`<g>${P('M0 128 Q40 118 100 130 L100 160 L0 160Z','#2b4f8f')}${L('M0 136 Q30 130 60 138 T100 140','#6fa0e0',1.2)}${P('M18 58 A30 30 0 0 1 78 58 Z',C.y,'stroke="#7a5a00" stroke-width="1"')}${[26,38,50,62,72].map(x=>L(`M48 30 L${x} 58`,'#9a7a10',.7)).join('')}${L('M48 30 L50 104',C.k,1.6)}${O(40,70,5.5,'#f2d5b0')}${P('M36 66 Q40 60 46 66Z',C.k)}${P('M30 76 L54 76 L62 120 L26 120Z',C.r)}${P('M38 76 L46 76 L50 120 L34 120Z','#fff')}${P('M26 120 L62 120 L58 126 L30 126Z',C.k)}${E(80,130,6,4,'#5ea52f')}${O(77,127,1.3,'#fff')}${L('M74 132 L70 136 M86 132 L90 136','#5ea52f',1.4)}</g>`;
const swallow=(x,y,s)=>T(x,y,s,0,P('M-22 -8 Q-4 -12 0 0 Q4 -14 24 -16 Q10 -2 4 4 L-6 4Z','#1b1b3a')+E(0,2,10,4.2,'#1b1b3a',10)+O(-10,0,4,'#1b1b3a')+O(-12,2,1.8,C.r)+P('M-14 0 L-18 1 L-14 2Z',C.k)+P('M9 3 L22 12 L12 4 L20 1Z','#1b1b3a')+E(0,4,5,1.6,'#fff',10));
const thunder=`<g>${O(30,44,15,C.r,'stroke="#fff" stroke-width="1.5"')}${O(70,38,13,C.r,'stroke="#fff" stroke-width="1.5"')}${O(30,44,6,C.k)}${O(70,38,5,C.k)}${P('M44 70 L60 70 L48 96 L64 96 L36 140 L46 106 L32 106Z',C.y,'stroke="#a07a00" stroke-width="1"')}${P('M60 100 Q74 92 84 104 Q78 118 66 116 Q60 110 60 100Z',C.r)}${L('M64 104 L80 108 M64 110 L76 112',C.k,1)}</g>`;
const gmark=O(14,14,10.5,C.r,'stroke="#fff" stroke-width="1.6"')+TX(14,19.5,14,'光','#fff');
const ribbon=(col,txt,ink)=>{let s=P('M38 28 L62 28 L60 120 L50 112 L40 120Z',col,'stroke="#0005" stroke-width=".8"')+P('M34 24 L66 24 L64 32 L36 32Z',col,'stroke="#0005" stroke-width=".8"');
  if(txt)[...txt].forEach((ch,i)=>s+=TX(50,58+i*24,17,ch,ink));return `<g transform="rotate(-10 50 80)">${s}</g>`};

function art(c){
  const m=c.m;let s=plant(m);
  if(m===12&&c.t==='g')s=B('#18202c')+plant(12)+rainman;
  else if(m===12&&c.t==='p')s=B(C.k)+thunder;
  else if(m===12)s=B(c.t==='y'?'#e8e2cc':C.w)+plant(12);
  else if(m===11&&c.pi===2)s=s.replace('#f0c84a',C.r);
  if(c.t==='g'){
    if(m===1)s+=O(70,36,21,C.r)+crane;
    if(m===3)s+=`<g>${P('M8 110 L92 110 L92 156 L8 156Z',C.w,'stroke="#222" stroke-width="1"')}${[0,1,2,3,4,5,6].map(i=>P(`M${8+i*12} 110 l6 0 l0 46 l-6 0Z`,C.r)).join('')}${P('M4 104 L96 104 L96 112 L4 112Z',C.k)}${O(30,132,7,'#fff','stroke="#222"')}${O(70,132,7,'#fff','stroke="#222"')}</g>`;
    if(m===8)s=B(C.r)+O(50,52,30,'#fff6d8')+plant(8).replace(B(C.r),'');
    if(m===11)s+=phoenix;
    s+=gmark;
  }
  if(c.t==='y'){
    if(m===2)s+=warbler(56,74,1.1);
    if(m===4)s+=crescent(76,30,12)+cuckoo(42,62,1.15);
    if(m===5)s+=bridge();
    if(m===6)s+=butterfly(30,30,1.3,'#3a6fd0','#f2c12e')+butterfly(78,40,1.1,'#f2c12e','#3a6fd0');
    if(m===7)s+=boar;
    if(m===8)s+=geese(30,34,1.1)+geese(62,22,.9)+geese(78,46,1);
    if(m===9)s+=cup;
    if(m===10)s+=deer;
    if(m===12)s+=swallow(52,78,1.4);
  }
  if(c.t==='t'){
    const k=c.s;s+=k==='hong'?ribbon(C.r,'홍단','#111'):k==='cheong'?ribbon(C.b,'청단','#fff'):ribbon(C.r,'');
  }
  return s;
}
function sprite(deck){return `<svg width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>${deck.map(c=>`<symbol id="hw${c.id}" viewBox="0 0 100 160">${art(c)}</symbol>`).join('')}</defs></svg>`}
return {sprite,art};
})();
