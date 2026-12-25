/* vault.js — 금고 창의 그림: 문이 열리는 금고, 쌓이는 돈다발·금괴, 금고지기 돼지 (돈 계산은 money.js, 창은 ui.js openVault)
 *   VaultArt.html(묶음 수)        처음 그림(문이 닫힌 모습)
 *   VaultArt.open(그림칸)         문이 열려 속을 보여 주고 잠시 뒤 닫힌다. 그림을 눌러도 다시 열린다
 *   VaultArt.move(그림칸, n, 남은 묶음 수)   n>0 넣기 · n<0 꺼내기: 문이 열리고, 돈다발이 날아가고, 문이 닫힌다. 돼지도 반응한다
 * 돈다발 하나 = 1,000만원, 금괴 하나 = 1억원. 움직임 줄이기를 켠 기기에서는 그림만 바뀐다
 * 그림은 img/vault-*.webp. 닫힌 금고와 열린 금고는 1200×800 으로 자리가 똑같아 겹쳐 쓴다
 */
var VaultArt=(()=>{
const pick=a=>a[Math.random()*a.length|0];
const snd=(n,o,d)=>{try{Sound.play(n,o,d)}catch(e){}};
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const src=n=>`img/vault-${n}.webp`;
const LINE={
  hi:['어서 오세요, 꿀! 한 푼도 안 빠졌어요.','졸지 않고 잘 지켰어요. 진짜예요, 꿀!','암호는 비밀이에요. 꿀꿀꿀… 앗!'],
  none:['텅 비었어요. 나방만 살아요, 꿀…','지킬 게 없어서 심심해요, 꿀.'],
  put:['꿀꺽! 잘 맡아 둘게요.','돈 냄새 최고예요, 꿀꿀!','제가 밤새 지킬게요, 꿀!'],
  gold:['금괴다, 금괴! 눈이 부셔요, 꿀!'],
  take:['수수료는 제 간식값이에요, 꿀!','세상에 공짜는 없어요, 꿀꿀!','꼭 따서 돌아오세요, 꿀!','아이고, 정들었는데… 꿀.','살살 쓰세요, 꿀!'],
  all:['다 가져가요? 흑흑, 꿀…','저 이제 뭐 지켜요? 꿀…','수수료로 붕어빵이나 사 먹을래요, 꿀…'],
};
/* 1200×800 그림 위의 자리를 % 로 */
const at=(x,y,w)=>`left:${(x/12).toFixed(2)}%;bottom:${(100-y/8).toFixed(2)}%;width:${(w/12).toFixed(2)}%`;
/* 금고 속: 위 칸은 금괴(최대 10개), 아래 칸은 돈다발. 아래 줄부터 채우고 위로 포갠다 */
function stuff(n){
  if(!n)return `<div class="moth"><img src="${src('moth')}" alt=""></div>`;
  const row=(k,cols,x,y,w,gap,up,art)=>Array.from({length:k},(_,i)=>`<img class="pop" src="${src(art)}" alt="" style="${at(x+(i%cols)*gap,y-Math.floor(i/cols)*up,w)};animation-delay:${i*.04}s">`).join('');
  return row(Math.min(10,Math.floor(n/10)),4,494,322,84,82,30,'gold')+row(n%10,3,490,553,112,110,26,'cash');
}
const pics=[];
function load(){if(!pics.length)for(const n of ['closed','open','pig-hi','pig-joy','pig-sad','cash','gold','moth','note']){const i=new Image();i.src=src(n);pics.push(i)}}
const say=(el,t)=>{const b=el.querySelector('.vsay');b.textContent=t;b.style.animation='none';void b.offsetWidth;b.style.animation=''};
function html(n){
  return `<div class="vs" aria-hidden="true"><img class="bgi" src="${src('open')}" alt=""><div class="stuff">${stuff(n)}</div><div class="vwall"></div><div class="vdoor"><i></i></div>
<div class="vpig">${['hi','joy','sad'].map(k=>`<img class="${k}" src="${src('pig-'+k)}" alt="">`).join('')}</div><div class="vfx"></div><div class="vsay">${pick(n?LINE.hi:LINE.none)}</div></div>`;
}
/* 문 여닫기: .on 이면 열림. 움직임은 index.html 의 스타일, 여는 데 SWING 밀리초 */
const SWING=850,PEEK=2600;
let seq=0,openAt=0,timers=[];
const reset=()=>{seq++;timers.forEach(clearTimeout);timers=[]};
const after=(el,ms,f)=>{timers.push(setTimeout(()=>{if(el.isConnected)f()},ms))};
/* 문을 열고, 다 열릴 때까지 남은 시간을 돌려준다 */
function unlock(el){
  if(!el.classList.contains('on')){void el.offsetWidth;el.classList.add('on');openAt=Date.now()+(calm()?0:SWING);snd('rattle');snd('heavy',{},.45)}
  return Math.max(0,openAt-Date.now());
}
const shut=(el,ms)=>after(el,ms,()=>{el.classList.remove('on');snd('heavy',{},calm()?0:.4)});
const peek=el=>{reset();shut(el,unlock(el)+PEEK)};
function open(el){el.onclick=()=>{if(!el.classList.contains('on'))peek(el)};peek(el)}
function move(el,n,left){
  reset();
  const put=n>0,gold=put&&Math.floor(left/10)>Math.floor((left-n)/10),k=Math.min(8,Math.abs(n)),still=calm();
  const pig=el.querySelector('.vpig'),fx=el.querySelector('.vfx'),fill=m=>{el.querySelector('.stuff').innerHTML=stuff(m)};
  const face=c=>{pig.className='vpig';void pig.offsetWidth;pig.className='vpig '+c};
  fx.innerHTML='';face('');fill(left-n);   // 앞의 움직임이 덜 끝났어도 그 결과부터 보여 준다
  const t0=unlock(el),fly=still?0:700+k*70;
  after(el,t0,()=>{
    face(put?'joy':left?'bye':'sad');say(el,pick(LINE[gold?'gold':put?'put':left?'take':'all']));
    if(!put||still)fill(left);
    if(!still)fx.innerHTML=Array.from({length:k},(_,i)=>`<img class="fly ${put?'in':'out'}${i%3===1?' note':''}" style="animation-delay:${i*.07}s" src="${src(i%3===1?'note':'cash')}" alt="">`).join('');
    snd('steal');snd('coin',{},put?.35:.15);if(gold)snd('sparkle',{},.6);
  });
  after(el,t0+fly,()=>{if(put&&!still)fill(left);fx.innerHTML=''});
  if(put)after(el,t0+2200,()=>face(''));   // 신나게 뛰고 나면 다시 제자리
  shut(el,t0+fly+(put?800:1300));
}
return {html,open,move,load};
})();
