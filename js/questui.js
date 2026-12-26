/* questui.js — 이벤트 판 화면: 시작 알림(#qShow), 판 위 퀘스트 표시(#quest), 달성 도장
 * 규칙은 quest.js, 점수 계산은 engine.js settle. 여기서는 Game.state() 를 읽기만 한다.
 */
var QuestUI=(()=>{
if(typeof window==='undefined'||window.__TEST)return {};
const $=s=>document.querySelector(s);
const css=`
#quest{flex:none;position:relative;z-index:3;margin:4px 0 0;width:100%;min-height:44px;border:2px solid #ffd54f;border-radius:10px;background:linear-gradient(#b3261e,#7f1414);color:#fff;font:inherit;font-weight:800;font-size:clamp(12px,min(3.3vh,1.5vw),22px);line-height:1.25;padding:.15em .4em;text-align:center;word-break:keep-all;cursor:pointer}
#quest[hidden],#qShow[hidden]{display:none}
#quest b{color:#ffe14d;font-weight:900}#quest span{display:block}
#quest.ok{background:linear-gradient(#2e7d32,#1b5e20)}
#quest .x{opacity:.6;text-decoration:line-through}
#qShow{position:fixed;inset:0;z-index:25;display:flex;align-items:center;justify-content:center;gap:3vw;padding:12px;color:#fff;background:radial-gradient(ellipse 60% 70% at 50% 50%,rgba(150,30,16,.88),rgba(20,8,4,.9));cursor:pointer}
#qShow img.who{height:min(72vh,34vw);filter:drop-shadow(0 6px 14px #000);animation:qHop .5s ease-in-out 3}
#qShow .t{text-align:center;word-break:keep-all}
#qShow h2{margin:0;font-weight:900;font-size:clamp(34px,min(15vh,9vw),92px);line-height:1.05;color:#ffe14d;-webkit-text-stroke:.05em #7a0d0d;paint-order:stroke fill;text-shadow:0 .07em 0 #7a0d0d;animation:qIn .4s ease-out}
#qShow h3{margin:.3em 0 0;font-size:clamp(22px,min(8vh,5.4vw),48px);font-weight:900;line-height:1.2}
#qShow p{margin:.2em 0;font-size:clamp(14px,min(4.4vh,3.6vw),24px);line-height:1.35}
#qShow .rw{display:inline-block;margin-top:.3em;background:#ffd54f;color:#5a1408;border-radius:12px;padding:.1em .7em;font-weight:900;font-size:clamp(18px,min(6.4vh,4.6vw),36px)}
#qShow .cs{display:flex;justify-content:center;gap:6px;margin:.5em 0 .2em;--w:min(13vh,9vw,72px)}
@keyframes qIn{from{transform:scale(2.2);opacity:0}}
@keyframes qHop{40%{transform:translateY(-5%)}}
@media (orientation:portrait){
  #quest{grid-area:3/1/4/-1;align-self:start;margin:3px 8px 0;width:auto;min-height:0;height:32px;display:flex;align-items:center;justify-content:center;gap:.7em;font-size:clamp(13px,1.8vh,20px);padding:0 .4em;white-space:nowrap}
  #game.ev #midRow{padding-top:36px}
  #qShow{flex-direction:column}#qShow img.who{height:30vh}
}`;
const st=document.createElement('style');st.textContent=css;document.head.append(st);
const chip=document.createElement('button');chip.id='quest';chip.type='button';chip.hidden=true;$('#oppStage').before(chip);
const show=document.createElement('div');show.id='qShow';show.hidden=true;show.setAttribute('role','status');document.body.append(show);

/* 퀘스트를 그림으로: 모을 패, 또는 그 동작을 보여 주는 패 */
function cards(S,q){
  const D=Engine.newDeck(),m8=D.filter(c=>c.m===8);
  if(q.f)return D.filter(q.f).slice(0,q.goal);
  if(q.pi)return D.filter(c=>c.pi).sort((a,b)=>b.pi-a.pi).slice(0,5);
  return {jjok:m8.slice(2),ppeok:m8.slice(1),shake:m8.slice(1)}[S.quest.id]||[];
}
const pics=(S,q)=>{const c=cards(S,q);return c.length?`<div class="cs">${c.map(x=>UI.cardHTML(x)).join('')}</div>`:''};
const num=(S,p,q)=>`${Quest.count(S,p)}${q.unit||`/${q.goal}`}`;
function paint(){
  const S=Game.state(),q=Quest.of(S);
  chip.hidden=!q;$('#game').classList.toggle('ev',!!q);if(!q)return;
  const v=Game.ctx().viewer(),side=(p,n)=>`<i class="${Quest.blocked(S,p)?'x':''}" style="font-style:normal">${n} ${num(S,p,q)}</i>`;
  chip.classList.toggle('ok',Quest.done(S,v));
  chip.innerHTML=`<span><b>${Quest.reward(q)}</b> ${q.name}</span><span>${Quest.done(S,v)?'달성! 이기면 받아요':`${side(v,'나')} · ${side(1-v,'상대')}`}</span>`;
}
function info(){
  const S=Game.state(),q=Quest.of(S);if(!q)return;
  const v=Game.ctx().viewer(),no=p=>Quest.blocked(S,p)?' <small>(필요한 패를 빼앗겨 이제 못 채워요)</small>':'';
  UI.panel(`<h2>이벤트 판: ${q.name}</h2>${pics(S,q)}<p>${q.how}</p><p>퀘스트를 채우고 <b>이기면 ${Quest.reward(q)}</b></p><p>나 <b>${num(S,v,q)}</b>${no(v)} · 상대 <b>${num(S,1-v,q)}</b>${no(1-v)}</p>`);
}
chip.onclick=info;

/* 시작 알림. 누르면 바로 닫힌다 */
let close=()=>{};
function intro(S,q){
  return new Promise(res=>{
    show.innerHTML=`<img class="who" src="${UI.curChar().img}" alt=""><div class="t"><h2>이벤트 판!</h2><h3>${q.name}</h3>${pics(S,q)}<p>${q.how}</p><div class="rw">채우고 이기면 ${Quest.reward(q)}</div></div>`;
    show.hidden=false;try{Sound.play('sparkle')}catch(e){}
    const t=setTimeout(()=>close(),Settings.get('speedMode')||Game.leaving()?1500:3200);
    close=()=>{clearTimeout(t);close=()=>{};show.hidden=true;res()};
  });
}
show.onclick=()=>close();
Hooks.on('deal',async()=>{
  const S=Game.state(),q=Quest.of(S);if(!q)return;
  await FX.settle(3000);if(Game.state()===S)await intro(S,q);
});
Hooks.on('menuShown',()=>close());

/* 달성 도장은 한 사람에 한 번. 이어 치는 판이면 이미 채운 것은 다시 알리지 않는다 */
let cur=null,told=[false,false];
Hooks.on('afterRender',()=>{const S=Game.state();if(S!==cur){cur=S;told=[0,1].map(p=>Quest.done(S,p))}paint()});
const check=d=>{
  const S=Game.state(),q=Quest.of(S),p=d.player;if(!q||told[p]||!Quest.done(S,p))return;
  told[p]=true;try{Sound.play('sparkle')}catch(e){}
  return FX.stamp('퀘스트 달성!',{p,cls:'seal',sub:`${q.name} · 이기면 ${Quest.reward(q)}`,ms:Settings.get('speedMode')?800:1500});
};
Hooks.on('turnEnd',check);
Hooks.on('goDeclared',async d=>{const S=Game.state();await FX.wait(1000);if(Game.state()===S)return check(d)});
return {paint};
})();
