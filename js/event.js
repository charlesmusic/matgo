/* event.js — 파산 이벤트 (게임 위에 덮는 장면)
 *   BustEvent.run(mode, loser) → 'again' 돈이 생겨 계속 칠 수 있음 · 'switch' 다른 상대를 고름 · 0 메뉴로
 * 상대 파산(1인용): 물건 받기(전리품) / 벌칙 시키기 / 다른 상대 부르기
 * 내 파산: 금고에서 꺼내기(금고에 돈이 있을 때만, 충전 횟수를 쓰지 않음) / 싹싹 빌기(5초 연타) / 꿔 쓰기(차용증, Money.loan) / 마지막 한 장 뽑기
 * 돈은 여기서 이벤트를 끝내야만 생긴다. 중간에 나가면 0원 그대로라 다음에 다시 이 장면이 나온다.
 */
var BustEvent=(()=>{
const el=()=>document.querySelector('#event'),$$=s=>el().querySelector(s);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const pick=a=>a[Math.random()*a.length|0];
const snd=(n,o)=>{try{Sound.play(n,o)}catch(e){}},say=t=>{try{Sound.say(t)}catch(e){}};
const W=1e4,char=()=>UI.curChar();

/* 장면 하나 그리기. btns: [{t,sub,v,cls,off}] */
function draw({tone='',me='',ch,mood='',line,title,body='',btns=[]}){
  UI.noteOff();const e=el();e.hidden=false;e.className=tone;
  e.innerHTML=`<div class="evL">${ch?`<div class="evSay">${line||''}</div><img class="${mood}" src="${ch.img}" alt="${ch.n}">${me?`<img class="evMe ${me}" src="${UI.meChar().img}" alt="나">`:''}`:`<div class="evBig">💸</div>`}</div>
<div class="evR"><h2>${title}</h2>${body}<div class="evB">${btns.map((b,i)=>`<button type="button" data-i="${i}" class="${b.cls||''}" ${b.off?'disabled':''}>${b.t}${b.sub?`<small>${b.sub}</small>`:''}</button>`).join('')}</div></div>`;
  return new Promise(res=>{e.onclick=x=>{const b=x.target.closest('.evB button');if(b&&!b.disabled){e.onclick=null;res(btns[+b.dataset.i].v)}}});
}
const talk=t=>{const s=$$('.evSay');if(s){s.textContent=t;s.style.animation='none';void s.offsetWidth;s.style.animation=''}};
const mood=m=>{const i=$$('.evL img');if(i){i.className='';void i.offsetWidth;i.className=m}};
function rain(sym,n=16){
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const f=document.createDocumentFragment();
  for(let i=0;i<n;i++){const s=document.createElement('i');s.className='evF';s.textContent=sym;s.style.cssText=`left:${Math.random()*100}%;animation-delay:${Math.random()*1.2}s;animation-duration:${1.8+Math.random()*1.4}s`;f.append(s)}
  el().append(f);
}
const close=v=>{const e=el();e.hidden=true;e.innerHTML='';e.onclick=null;return v};

/* ---------- 상대 파산 ---------- */
async function oppBust(){
  for(;;){
    const ch=char(),own=Money.trophies()[ch.id]||0;let live=true;
    const p=draw({tone:'win',ch,mood:'beg',line:ch.broke[0],title:`${ch.n} <b>파산!</b>`,
      body:`<p>${ch.n}의 돈이 바닥났어요. 어떻게 할까요?</p>`,
      btns:[{t:`${ch.item[0]} ${ch.item[1]} 받기`,sub:own?`또 하나! 지금 ${own}개 있어요`:'전리품으로 간직해요',v:'item'},
        {t:'벌칙 시키고 봐주기',sub:'벌칙 하나로 퉁쳐요',v:'pen'},{t:'다른 상대 부르기',v:'other',cls:'gray'},{t:'메뉴',v:0,cls:'gray'}]});
    snd('chime',{big:true});say('파산!');rain('💸');
    wait(2300).then(()=>{if(live)talk(ch.beg)});
    const v=await p;live=false;
    if(!v)return close(0);
    if(v==='other'){if(await UI.pickOpp()&&char().id!==ch.id)return close('switch');continue}
    if(v==='item'){
      Money.addTrophy(ch.id);Hall.trophy(ch.id);const n=Object.keys(Money.trophies()).length;
      const q=draw({tone:'win',ch,mood:'sad',line:ch.give,title:'전리품 획득!',
        body:`<div class="evItem">${ch.item[0]}</div><p><b>${ch.item[1]}</b><br>전리품 ${n} / ${CHARS.length}${n===CHARS.length?' · 동네를 평정했어요! 👑':''}</p>`,
        btns:[{t:'다시 붙기',sub:`${ch.n}이(가) 1,000만원을 새로 마련해 왔어요`.replace(/이\(가\)/,josa(ch.n,'이','가')),v:1}]});
      snd('sparkle');rain(ch.item[0],12);await q;
    }else{
      const q=draw({tone:'win',ch,mood:'dance',line:ch.pen[1],title:'벌칙 시간!',
        body:`<p class="evPen">${ch.pen[0]}</p>`,btns:[{t:'하하, 봐줬다! 다시 붙기',v:1}]});
      snd('chime');rain('🎵',14);await q;
    }
    Money.refillOpp();return close('again');
  }
}
const josa=(w,a,b)=>((w.charCodeAt(w.length-1)-0xAC00)%28)?a:b;

/* ---------- 내 파산 ---------- */
async function meBust(mode,p){
  const ch=char(),who='';
  let first=true;
  const vb=Money.canOut()?[{t:`🔐 금고에서 ${Money.fmt(Money.VUNIT)} 꺼내기`,sub:`수수료 떼고 ${Money.fmt(Money.vaultNet(1))} · 충전 횟수는 그대로`,v:'vault',cls:'wide'}]:[];
  const fromVault=()=>{Money.moveVault(-1);UI.note(`금고에서 꺼내 수수료 ${Money.fmt(Money.vaultFee(1))}을 떼고 ${Money.fmt(Money.vaultNet(1))}을 받았어요. 금고에 ${Money.fmt(Money.vault())} 남았어요.`);return close('again')};
  for(;;){
    const n=Money.left();
    if(!n){
      const q=draw({tone:'lose',me:'sad',ch,mood:'joy',line:'오늘은 그만하고 푹 쉬어. 내일 또 붙자고!',title:'오늘 충전은 <b>끝!</b>',
        body:`<p>돈이 한 푼도 없는데, 하루 ${Money.REFILL}번인 충전을 다 썼어요.</p><p>밤 12시가 지나면 다시 ${Money.REFILL}번 충전할 수 있어요.<br><b>${Money.untilMidnight()}</b> 남았어요.</p>`,btns:[...vb,{t:'메뉴로',v:0}]});
      if(first){snd('lose');rain('🍂',12)}
      return await q==='vault'?fromVault():close(0);
    }
    const debt=Money.debt();
    const q=draw({tone:'lose',me:'sad',ch,mood:'joy',line:ch?pick(ch.youbroke):'',title:`${who}<b>파산…</b>`,
      body:`<p>${who?who+'돈이':'돈이'} 한 푼도 없어요. 어떻게 마련할까요?<br>${n===1?'⚠️ <b>오늘 마지막 충전</b>이에요. 또 파산하면 밤 12시까지 기다려야 해요.':`오늘 충전 <b>${n}번</b> 남았어요. (하루 ${Money.REFILL}번)`}</p>`,
      btns:[...vb,{t:'🙏 싹싹 빌기',sub:'5초 연타! 200만~600만원',v:'beg'},
        {t:'🎴 마지막 한 장',sub:'운에 맡기기! 100만~1,000만원',v:'draw'},
        {t:'📜 꿔 쓰기',sub:debt?`빚 ${Money.fmt(debt)}부터 갚아야 해요`:'1,000만원 · 이자가 세요',v:'loan',off:!!debt},
        {t:'메뉴',v:0,cls:'gray'}]});
    if(first){snd('lose');say('파산!');rain('🍂',12);first=false}
    const v=await q;
    if(!v)return close(0);
    if(v==='vault')return fromVault();
    const got=v==='beg'?await beg(ch):v==='draw'?await lastCard(ch):await loan(ch);
    if(!got)continue;
    if(v==='loan')Money.loan();else Money.give(mode,p,got);
    UI.note(`${Money.fmt(got)}을 충전했어요. ${Money.left()?`오늘 ${Money.left()}번 더 충전할 수 있어요.`:'오늘 충전은 이게 마지막이에요!'}`);
    return close('again');
  }
}
/* 5초 동안 누른 횟수만큼 (200만 + 최대 400만) */
async function beg(ch){
  const N=40,D=5000;let n=0,t0=0,over=false;
  const amt=()=>200+Math.round(Math.min(N,n)/N*40)*10;
  const d=draw({tone:'lose',me:'bow',ch,line:ch?'어디 한번 빌어 봐~':'',title:'싹싹 빌기',
    body:`<button type="button" id="evTap">🙏<small>여기를 마구 누르세요!</small></button><div class="evBar"><i></i></div><p id="evT">누르기 시작하면 5초</p>`});
  const tap=$$('#evTap');
  await new Promise(done=>{
    const hit=()=>{
      if(over)return;
      if(!t0){t0=performance.now();requestAnimationFrame(function f(t){
        const left=Math.max(0,D-(t-t0));const x=$$('#evT');if(!x)return;
        x.innerHTML=`<b>${amt()}만원</b> · ${(left/1000).toFixed(1)}초`;
        if(left>0)requestAnimationFrame(f);else{over=true;done()}})}
      n++;tap.classList.toggle('a');$$('.evBar i').style.width=Math.min(100,n/N*100)+'%';
      if(n%4===1)snd('tak');
      if(ch){if(n===14)talk('어허, 이 사람 참…');if(n===28){talk('알았어, 알았어!');mood('joy')}}
    };
    tap.addEventListener('pointerdown',hit);
    tap.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&!e.repeat)hit()});
  });
  tap.disabled=true;await wait(350);
  const a=amt();
  const q=draw({tone:'win',ch,mood:'joy',line:ch?ch.alms:'',title:`+${a}만원`,
    body:`<p>${n}번이나 빌어서 ${a}만원을 받았어요${n>=N?'. 정성이 하늘에 닿았네요!':'.'}</p>`,btns:[{t:'다시 도전!',v:1}]});
  snd('sparkle');rain('💵',14);await q;return a*W;
}
const PRIZE={g:[1000,'광! 대박이에요!'],y:[500,'열끗! 쏠쏠해요.'],t:[300,'띠! 나쁘지 않아요.'],p:[100,'피… 그래도 밑천은 생겼어요.']};
/* 뒤집어 놓은 5장(광1·열끗1·띠1·피2) 중 하나 */
async function lastCard(ch){
  const D=Engine.newDeck(),take=(t,n)=>{const a=D.filter(c=>c.t===t&&(t!=='p'||c.pi===1)).sort(()=>Math.random()-.5);return a.slice(0,n)};
  const cs=[...take('g',1),...take('y',1),...take('t',1),...take('p',2)];
  for(let i=cs.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[cs[i],cs[j]]=[cs[j],cs[i]]}
  draw({tone:'lose',ch,line:ch?'딱 한 장이야. 잘 골라!':'',title:'마지막 한 장',
    body:`<div class="evCards">${cs.map((c,i)=>`<button type="button" data-c="${i}" aria-label="${i+1}번째 패"><span class="card back"></span></button>`).join('')}</div><p id="evT">광 1,000만 · 열끗 500만 · 띠 300만 · 피 100만</p>`});
  const box=$$('.evCards');
  const k=await new Promise(r=>{box.onclick=e=>{const b=e.target.closest('button');if(b){box.onclick=null;r(+b.dataset.c)}}});
  const B=[...box.children],open=i=>{B[i].innerHTML=UI.cardHTML(cs[i]);B[i].classList.add('open')};
  snd('flip');B[k].classList.add('sel');await wait(350);open(k);
  const [a,msg]=PRIZE[cs[k].t];snd(cs[k].t==='p'?'ppeok':'chime',{big:cs[k].t==='g'});
  await wait(900);B.forEach((b,i)=>{if(i!==k)open(i)});
  $$('#evT').innerHTML=`<b>+${a.toLocaleString()}만원</b> ${msg}`;if(ch)talk(a>=500?pick(ch.bad):pick(ch.tease));
  if(a>=500)rain('💵',14);
  const e=el();$$('.evB').innerHTML='<button type="button">다시 도전!</button>';
  await new Promise(r=>{e.onclick=x=>{if(x.target.closest('.evB button')){e.onclick=null;r()}}});
  return a*W;
}
async function loan(ch){
  const L=Money.LOAN;
  const v=await draw({tone:'lose',me:'bow',ch,mood:'joy',line:ch.lend,title:'차용증',
    body:`<div class="evNote"><p>일금 <b>${Money.fmt(L.get)}</b>을 빌립니다.</p><p>갚을 돈은 <b>${Money.fmt(L.owe)}</b>이고, 이길 때마다 딴 돈의 30%로 갚겠습니다.</p><span class="stamp" hidden>印</span></div>`,
    btns:[{t:'도장 찍기',v:1,cls:'red'},{t:'그만두기',v:0,cls:'gray'}]});
  if(!v)return 0;
  $$('.stamp').hidden=false;$$('.evB').innerHTML='';snd('heavy');await wait(1100);
  return L.get;
}
const run=(mode,loser)=>mode===1&&loser===1?oppBust():meBust(mode,loser);
return {run};
})();
