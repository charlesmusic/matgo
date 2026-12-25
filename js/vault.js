/* vault.js — 금고 창의 그림: 문이 열리는 금고, 쌓이는 돈다발·금괴, 금고지기 돼지 (돈 계산은 money.js, 창은 ui.js openVault)
 *   VaultArt.html(묶음 수)        처음 그림. 닫힌 채로 시작해 저절로 열린다
 *   VaultArt.move(그림칸, n, 남은 묶음 수)   n>0 넣기 · n<0 꺼내기: 돈다발이 날아가고 돼지가 반응한다
 * 돈다발 하나 = 1,000만원, 금괴 하나 = 1억원. 움직임 줄이기를 켠 기기에서는 그림만 바뀐다
 */
var VaultArt=(()=>{
const pick=a=>a[Math.random()*a.length|0];
const snd=(n,o,d)=>{try{Sound.play(n,o,d)}catch(e){}};
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const LINE={
  hi:['어서 오세요, 꿀! 한 푼도 안 빠졌어요.','졸지 않고 잘 지켰어요. 진짜예요, 꿀!','암호는 비밀이에요. 꿀꿀꿀… 앗!'],
  none:['텅 비었어요. 나방만 살아요, 꿀…','지킬 게 없어서 심심해요, 꿀.'],
  put:['꿀꺽! 잘 맡아 둘게요.','돈 냄새 최고예요, 꿀꿀!','제가 깔고 앉아서 지킬게요!'],
  gold:['금괴다, 금괴! 눈이 부셔요, 꿀!'],
  take:['꼭 따서 돌아오세요, 꿀!','아이고, 정들었는데… 꿀.','살살 쓰세요, 꿀!'],
  all:['다 가져가요? 흑흑, 꿀…','저 이제 뭐 지켜요? 꿀…'],
};
const NOTE=`<rect width="22" height="12" rx="1.5" fill="#3f9a57" stroke="#1d5a30"/><rect x="2" y="2" width="18" height="8" rx="1" fill="none" stroke="#bfe6b9" stroke-width=".8"/><rect x="8.5" width="5" height="12" fill="#fff3c4" stroke="#b98a3c" stroke-width=".6"/>`;
const BAR=`<path d="M4 0h15l4 12H0z" fill="#ffcf3f" stroke="#a8700b"/><path d="M5 1.6h13l.8 2.4H4.2z" fill="#fff2b0"/>`;
/* 금고 속: 위 칸은 금괴, 아래 칸은 돈다발. 아래 줄부터 네 개씩(오른쪽은 돼지 자리) 쌓는다 */
function stuff(n){
  const g=Math.min(10,Math.floor(n/10)),b=n%10;let h='';
  const put=(k,y,art,cls)=>{for(let i=0;i<k;i++)h+=`<g transform="translate(${122+(i%4)*27} ${y-Math.floor(i/4)*15}) scale(1.15)"><g class="${cls}" style="animation-delay:${i*.04}s">${art}</g></g>`};
  put(g,85,BAR,'pop bar');put(b,161,NOTE,'pop');
  if(!n)h=`<g fill="none" stroke="#cfd6dc" stroke-width=".8" opacity=".75"><path d="M118 46l34 30M118 46l12 40M118 46l44 8M128 80q6-8 16-9q4-10 10-18M122 62q6-4 9-11"/></g><g class="moth"><g class="wing"><path d="M0 0q-9-9-11-1q0 7 11 3zM0 0q9-9 11-1q0 7-11 3z" fill="#d9c6a0" stroke="#7a6540" stroke-width=".7"/></g><ellipse cy="1.5" rx="1.4" ry="4" fill="#7a6540"/></g>`;
  return h;
}
const SAFE=n=>`<svg class="sc" viewBox="0 0 320 215" aria-hidden="true">
<rect width="320" height="215" fill="#7b4a26"/><path d="M0 172h320v43H0z" fill="#4c2b13"/><path d="M0 172h320" stroke="#2f1908" stroke-width="3"/>
<g stroke="#69401f" stroke-width="2"><path d="M40 0v172M84 0v172M268 0v172"/></g>
<ellipse cx="190" cy="198" rx="104" ry="9" fill="#0006"/>
<path d="M116 186h22v13h-22zM238 186h22v13h-22z" fill="#1b2b24"/>
<rect x="104" y="26" width="168" height="164" rx="12" fill="#25594a" stroke="#122f26" stroke-width="3"/>
<rect x="109" y="31" width="158" height="154" rx="8" fill="none" stroke="#e6b957" stroke-width="2"/>
<rect x="116" y="38" width="138" height="140" rx="4" fill="#101a1c" stroke="#0a1112" stroke-width="3"/>
<path d="M118 40h134l-10 9H128z" fill="#1d2d30"/>
<path d="M118 100h134v5H118z" fill="#5b7a72"/><path d="M118 105h134v3H118z" fill="#0008"/>
<g class="stuff">${stuff(n)}</g></svg>`;
const FRONT=`<svg viewBox="0 0 138 140"><rect x="1.5" y="1.5" width="135" height="137" rx="6" fill="#2f6f5c" stroke="#122f26" stroke-width="3"/><rect x="9" y="9" width="120" height="122" rx="5" fill="none" stroke="#e6b957" stroke-width="2"/>
<rect x="38" y="17" width="62" height="20" rx="4" fill="#e6b957" stroke="#8a5f14"/><text x="69" y="32" text-anchor="middle" font-size="14" font-weight="900" fill="#3a1c08">찰스 금고</text>
<g class="dial"><circle cx="69" cy="80" r="27" fill="#d9dee1" stroke="#5e6a70" stroke-width="3"/><g stroke="#5e6a70" stroke-width="2.5"><path d="M69 55v8M69 97v8M44 80h8M86 80h8M51.300 62.300l5.700 5.700M81 92l5.700 5.700M51.300 97.700l5.700-5.700M81 68l5.700-5.700"/></g><circle cx="69" cy="80" r="11" fill="#c62828" stroke="#7a1010" stroke-width="2"/><path d="M69 80V70" stroke="#fff" stroke-width="3"/></g>
<path d="M112 62v36" stroke="#e6b957" stroke-width="7" stroke-linecap="round"/></svg>`;
const BACK=`<svg viewBox="0 0 138 140"><rect x="1.5" y="1.5" width="135" height="137" rx="6" fill="#1f4a3d" stroke="#122f26" stroke-width="3"/><rect x="16" y="16" width="106" height="108" rx="5" fill="#2f6f5c" stroke="#122f26" stroke-width="2"/><path d="M30 38h78M30 70h78M30 102h78" stroke="#aebbb6" stroke-width="7" stroke-linecap="round"/></svg>`;
/* 금고지기 돼지: 경비 모자, 열쇠 */
const PIG=`<svg viewBox="0 0 100 112"><ellipse cx="50" cy="106" rx="36" ry="5" fill="#0005"/><g class="pg">
<path d="M80 78q14 2 12-9q-2-6-7-2" fill="none" stroke="#e58a9b" stroke-width="4" stroke-linecap="round"/>
<ellipse cx="50" cy="80" rx="33" ry="25" fill="#f7a8b6" stroke="#a34a5e" stroke-width="2"/><ellipse cx="50" cy="86" rx="21" ry="16" fill="#ffd0d8"/>
<path d="M33 101v5h11v-6M56 100v6h11v-5" fill="#f08fa1" stroke="#a34a5e" stroke-width="2"/>
<path class="ear" d="M24 31L16 14q14-1 20 9zM76 31l8-17q-14-1-20 9z" fill="#f08fa1" stroke="#a34a5e" stroke-width="2" stroke-linejoin="round"/>
<ellipse cx="50" cy="44" rx="31" ry="27" fill="#f7a8b6" stroke="#a34a5e" stroke-width="2"/>
<path d="M22 27q3-19 28-19t28 19z" fill="#24407a" stroke="#12244a" stroke-width="2"/><path d="M18 27q32-8 64 0q-2 7-9 6q-23-6-46 0q-7 1-9-6z" fill="#172c58" stroke="#12244a" stroke-width="1.500"/><circle cx="50" cy="17" r="5.500" fill="#ffd54f" stroke="#a8700b"/>
<g class="eyes" fill="#2b1216"><ellipse cx="37" cy="42" rx="3.600" ry="4.600"/><ellipse cx="63" cy="42" rx="3.600" ry="4.600"/><g fill="#fff"><circle cx="38.300" cy="40.300" r="1.300"/><circle cx="64.300" cy="40.300" r="1.300"/></g></g>
<g class="glad" fill="none" stroke="#2b1216" stroke-width="3" stroke-linecap="round"><path d="M32 44q5-7 10 0M58 44q5-7 10 0"/></g>
<g class="cry" fill="#6cc4ff" stroke="#2a7fb8" stroke-width=".8"><path d="M33 49q-4 7 0 9q4-2 0-9zM67 49q-4 7 0 9q4-2 0-9z"/></g>
<circle cx="29" cy="53" r="4.500" fill="#ff8095" opacity=".6"/><circle cx="71" cy="53" r="4.500" fill="#ff8095" opacity=".6"/>
<ellipse cx="50" cy="53" rx="12" ry="8.500" fill="#f08fa1" stroke="#a34a5e" stroke-width="2"/><ellipse cx="46" cy="53" rx="2" ry="3.200" fill="#8c3348"/><ellipse cx="54" cy="53" rx="2" ry="3.200" fill="#8c3348"/>
<path class="smile" d="M43 64q7 5 14 0" fill="none" stroke="#8c3348" stroke-width="2.200" stroke-linecap="round"/><path class="frown" d="M43 67q7-5 14 0" fill="none" stroke="#8c3348" stroke-width="2.200" stroke-linecap="round"/>
<g class="key" fill="none" stroke="#e0a81f" stroke-width="4"><circle cx="22" cy="78" r="6"/><path d="M22 84v18M22 94h6M22 100h6"/></g><circle cx="24" cy="86" r="6" fill="#f7a8b6" stroke="#a34a5e" stroke-width="2"/></g></svg>`;

const say=(el,t)=>{const b=el.querySelector('.vsay');b.textContent=t;b.style.animation='none';void b.offsetWidth;b.style.animation=''};
function html(n){
  return `<div class="vs" aria-hidden="true">${SAFE(n)}<div class="vdoor"><div>${FRONT}</div><div class="bk">${BACK}</div></div><div class="vfx"></div><div class="vpig">${PIG}</div><div class="vsay">${pick(n?LINE.hi:LINE.none)}</div></div>`;
}
/* 창이 뜬 뒤: 다이얼이 돌고 문이 열린다 */
function open(){if(calm())return;snd('rattle',{},.1);snd('heavy',{},.75)}
let seq=0;
function move(el,n,left){
  const me=++seq,put=n>0,gold=put&&Math.floor(left/10)>Math.floor((left-n)/10),k=Math.min(8,Math.abs(n)),still=calm();
  const pig=el.querySelector('.vpig'),fx=el.querySelector('.vfx'),fill=()=>{el.querySelector('.stuff').innerHTML=stuff(left)};
  pig.className='vpig';void pig.offsetWidth;pig.className='vpig '+(put?'joy':left?'bye':'sad');
  say(el,pick(LINE[gold?'gold':put?'put':left?'take':'all']));
  fx.innerHTML='';
  if(still)return fill();
  if(!put)fill();
  fx.innerHTML=Array.from({length:k},(_,i)=>`<svg class="fly ${put?'in':'out'}" style="animation-delay:${i*.07}s" viewBox="-1 -1 24 14">${NOTE}</svg>`).join('');
  snd('steal');snd('coin',{},put?.35:.15);if(gold)snd('sparkle',{},.6);
  setTimeout(()=>{if(me!==seq||!el.isConnected)return;if(put)fill();fx.innerHTML=''},560+k*70);
}
return {html,open,move};
})();
