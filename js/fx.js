/* fx.js — 화면 연출 (phase 2) + 게임 진행 속도(pacing)
 *
 * 게임은 각 이벤트 리스너가 끝날 때까지 기다린다(hooks.js) → 연출 시간 = 진행 속도.
 * 1) 카드 이동: FLIP. beforeRender 에서 [data-id] 카드 위치를 기억하고, afterRender 에서
 *    새 위치의 카드를 잠시 숨긴 뒤 고정 레이어(#fxL)의 복제본을 옛 위치→새 위치로 날린다.
 *    (행마다 overflow:hidden 이라 실제 요소 대신 복제본을 쓴다.) 처음 보이는 카드는
 *    더미(뒤집기)나 상대 손에서 날아온다. 새 판(상태 객체가 바뀜)이면 돌리기 연출.
 * 2) 도장 글씨/터짐/화면 흔들림: special, goDeclared, stop, capture(족보 완성), gameEnd, nagari.
 * 설정: Settings 'speedMode' → 대기 절반, 장식(입자·동전·먼지) 생략.
 * prefers-reduced-motion → 카드 이동 없음, 글씨만 잠깐.  TEST(window.__TEST) → 아무것도 안 함.
 * 취소: 메뉴(menuShown)나 새 판이면 모든 연출을 지우고 기다리던 약속을 즉시 풀어 준다.
 *   FX.clear()  FX.settle(ms)  FX.stamp(text,opt)  FX.sleep(ms)
 */
var FX=(()=>{
const TEST=!!(typeof window!=='undefined'&&window.__TEST);
const sleep=ms=>TEST?Promise.resolve():new Promise(r=>setTimeout(r,ms));
const LABEL={'쪽':'쪽!','뻑':'뻑!','따닥':'따닥!','싹쓸이':'싹쓸이!','뻑먹기':'뻑 먹기!','자뻑':'자뻑!','싹쓸어오기':'싹 쓸어오기!','폭탄':'폭탄!','흔들기':'흔들기!','보너스':'보너스!','쓰리뻑':'쓰리뻑!','총통':'총통!'};
if(TEST||typeof document==='undefined'||!document.createElement)return {sleep,LABEL,clear(){},settle:()=>Promise.resolve(),stamp:()=>Promise.resolve()};

const $=s=>document.querySelector(s);
const RMQ=window.matchMedia?matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
const RM=()=>RMQ.matches;
const SP=()=>!!Settings.get('speedMode')||(typeof Game!=='undefined'&&Game.leaving());   // 나가는 중에는 빠르게
const K=()=>SP()?.5:1;
const P=ms=>Math.round(ms*K());
const deco=()=>!SP()&&!RM();
const rnd=(a,b)=>a+Math.random()*(b-a);

/* ---------- CSS ---------- */
const css=`
#fxL{position:fixed;inset:0;pointer-events:none;z-index:20;overflow:hidden}
#fxL>.card{position:fixed;margin:0!important;will-change:transform,opacity;z-index:1}
#game .card.new{animation:none}
.fx-c{position:fixed;width:0;height:0;display:flex;align-items:center;justify-content:center;z-index:3}
.fx-c>*,.fx-tags>*{flex:none}
.fx-st{font-weight:900;white-space:nowrap;line-height:1;text-align:center;will-change:transform,opacity;
  font-size:clamp(34px,15vh,96px);color:#ffe14d;-webkit-text-stroke:.05em #7a0d0d;paint-order:stroke fill;
  text-shadow:0 .07em 0 #7a0d0d,0 0 .35em rgba(0,0,0,.75)}
.fx-st small{display:block;font-size:.34em;margin-top:.25em;color:#fff;-webkit-text-stroke:0;text-shadow:0 2px 4px #000,0 0 8px #000}
.fx-st.red{color:#ff5a4a;-webkit-text-stroke-color:#3a0000;text-shadow:0 .07em 0 #3a0000,0 0 .35em rgba(0,0,0,.75)}
.fx-st.gray{color:#e6e6e6;-webkit-text-stroke-color:#263238;text-shadow:0 .07em 0 #263238,0 0 .35em rgba(0,0,0,.75)}
.fx-st.seal{font-family:'Noto Serif KR','Batang','Nanum Myeongjo',serif;color:#c81414;-webkit-text-stroke:0;text-shadow:none;
  background:rgba(255,246,226,.94);border:.08em solid #c81414;border-radius:.16em;padding:.08em .32em .1em;
  box-shadow:inset 0 0 0 .04em rgba(255,246,226,.94),inset 0 0 0 .07em #c81414,0 .1em .4em rgba(0,0,0,.55);font-size:clamp(34px,14vh,90px)}
.fx-st.seal.blue{color:#1c4fb8;border-color:#1c4fb8;box-shadow:inset 0 0 0 .04em rgba(255,246,226,.94),inset 0 0 0 .07em #1c4fb8,0 .1em .4em rgba(0,0,0,.55)}
.fx-st.seal small{color:#5d4037;text-shadow:none;font-family:inherit}
.fx-st.mega{font-size:clamp(46px,24vh,150px);color:#ffd23f;-webkit-text-stroke:.045em #5a0000;text-shadow:0 .06em 0 #5a0000,0 0 .3em #ff6f00,0 0 .7em rgba(0,0,0,.8)}
.fx-st.tag{font-size:clamp(15px,5.2vh,32px);color:#fff;background:#c62828;-webkit-text-stroke:0;text-shadow:none;border-radius:.35em;padding:.15em .55em;box-shadow:0 2px 8px rgba(0,0,0,.6)}
.fx-tags{position:fixed;left:0;right:0;display:flex;justify-content:center;gap:1.4vw;flex-wrap:wrap;z-index:4}
.fx-p{position:fixed;width:clamp(6px,2.2vh,12px);height:clamp(6px,2.2vh,12px);margin:calc(clamp(6px,2.2vh,12px)/-2);border-radius:50%;background:#ffe14d;box-shadow:0 0 6px #ffb300;will-change:transform,opacity}
.fx-ring{position:fixed;width:clamp(60px,30vh,180px);height:clamp(60px,30vh,180px);margin:calc(clamp(60px,30vh,180px)/-2);border-radius:50%;border:4px solid #ffe14d;will-change:transform,opacity}
.fx-dust{position:fixed;border-radius:50%;border:2px solid rgba(255,255,255,.7);will-change:transform,opacity}
.fx-bg{position:fixed;inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(60,0,0,.35),rgba(0,0,0,.72))}
.fx-flash{position:fixed;inset:0;background:radial-gradient(circle at 50% 45%,#fff 0%,#ffd54f 25%,rgba(255,87,34,.75) 55%,rgba(255,87,34,0) 80%);mix-blend-mode:screen}
.fx-fan{position:fixed;width:0;height:0;z-index:2}
.fx-fan>.card{position:absolute;left:0;top:0;transform-origin:50% 115%;box-shadow:0 4px 14px rgba(0,0,0,.7)}
.fx-coin{position:fixed;top:-8vh;width:clamp(16px,6vh,34px);height:clamp(16px,6vh,34px);border-radius:50%;
  background:radial-gradient(circle at 35% 30%,#fff7c2,#ffd54f 40%,#e0a800 75%,#a87400);box-shadow:inset 0 0 0 2px #b8860b,0 2px 4px rgba(0,0,0,.4);will-change:transform}
.fx-coin::after{content:'';position:absolute;inset:32%;border:2px solid #b8860b;border-radius:2px}
.fx-plus{position:fixed;font-weight:900;font-size:clamp(14px,5vh,28px);color:#ffeb3b;text-shadow:0 2px 0 #b71c1c,0 0 6px #000;white-space:nowrap;transform:translate(-50%,-50%);will-change:transform,opacity}
`;
const st=document.createElement('style');st.id='fxCSS';st.textContent=css;document.head.appendChild(st);
let L=null;
function layer(){
  if(L&&L.isConnected)return L;
  L=document.createElement('div');L.id='fxL';L.setAttribute('aria-hidden','true');document.body.appendChild(L);return L;
}
function mk(cls,html,style){const e=document.createElement('div');e.className=cls;if(html!=null)e.innerHTML=html;if(style)e.style.cssText=style;layer().appendChild(e);return e}

/* ---------- 타이머 / 취소 ---------- */
const timers=new Set();
function wait(ms){
  if(!(ms>0))return Promise.resolve();
  return new Promise(r=>{const o={r};o.t=setTimeout(()=>{timers.delete(o);r()},ms);timers.add(o)});
}
const anims=new Set();   // 장식 애니메이션 (취소용)
function play(el,kf,opt){
  if(!el.animate)return null;
  const a=el.animate(kf,opt);anims.add(a);
  const fin=()=>anims.delete(a);a.finished.then(fin,fin);
  return a;
}
const temps=new Set();   // 잠깐 붙였다 떼는 요소
function temp(el,ms){temps.add(el);const o={r(){}};o.t=setTimeout(()=>{temps.delete(el);el.remove();timers.delete(o)},ms);timers.add(o);return el}

/* ---------- FLIP 카드 이동 ---------- */
const flights=new Map(); // key → {key,id,cl,el,a,box,done}
let snap=null;
const prev={S:null,v:-1,opp:new Set(),pile:new Set(),sc:['','']};
const boxOf=el=>{const b=el.closest('#myHand,#oppHand,#floor,#myCap,#oppCap');return b?b.id:''};
const R=el=>{const r=el.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}};
const T=(x,y,s,sx=1)=>`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(s*sx).toFixed(3)},${s.toFixed(3)})`;

function endFlight(f){
  if(flights.get(f.key)===f)flights.delete(f.key);
  f.cl.remove();
  if(f.el)f.el.style.opacity='';
  f.res();
}
function cancelFlights(){for(const f of [...flights.values()]){try{f.a&&f.a.cancel()}catch(e){}endFlight(f)}}

/* el(실제 카드)을 숨기고 복제본을 from→to 로 날린다 */
function fly(key,el,from,kind,opt={}){
  const to=R(el);if(!to.width)return;
  const old=flights.get(key);if(old){try{old.a&&old.a.cancel()}catch(e){}endFlight(old)}
  const cl=el.cloneNode(true);cl.classList.remove('sel','new','mt');cl.removeAttribute('title');
  cl.style.cssText=`left:${to.left}px;top:${to.top}px;width:${to.width}px;height:${to.height}px;--w:${to.width}px;transform:none`;
  layer().appendChild(cl);
  el.style.opacity='0';
  const s=from.width/to.width||1;
  const dx=from.left+from.width/2-(to.left+to.width/2),dy=from.top+from.height/2-(to.top+to.height/2);
  let kf,dur,ease='cubic-bezier(.25,.7,.35,1)';
  switch(kind){
    case 'play':kf=[{transform:T(dx,dy,s)},{transform:T(0,0,1.22),offset:.72},{transform:T(0,0,1)}];dur=400;break;
    case 'reveal':kf=[{transform:T(dx,dy,s,.05)},{transform:T(dx*.7,dy*.7,(s+1.2)/2),offset:.28},{transform:T(0,0,1.22),offset:.74},{transform:T(0,0,1)}];dur=450;break;
    case 'flip':kf=[{transform:T(dx,dy,s,.04)},{transform:T(dx,dy,s*1.1),offset:.3},{transform:T(dx,dy,s*1.1),offset:.42},{transform:T(0,0,1.15),offset:.82},{transform:T(0,0,1)}];dur=500;break;
    case 'cap':kf=[{transform:T(dx,dy,s)},{transform:T(dx*.5,dy*.5-to.height*.35,(s+1)*.6),offset:.45},{transform:T(0,0,1)}];dur=400;ease='ease-in-out';break;
    case 'steal':kf=[{transform:T(dx,dy,s)},{transform:T(dx*.5,dy*.5-to.height*.8,(s+1)*.75),offset:.5},{transform:T(0,0,1)}];dur=450;ease='ease-in-out';break;
    case 'fade':kf=[{transform:T(0,0,.6),opacity:0},{transform:T(0,0,1),opacity:1}];dur=250;break;
    case 'deal':kf=[{transform:T(dx,dy,s),opacity:0},{opacity:1,offset:.12},{transform:T(0,0,1),opacity:1}];dur=opt.dur||300;ease='cubic-bezier(.2,.8,.3,1)';break;
    default:kf=[{transform:T(dx,dy,s)},{transform:T(0,0,1)}];dur=260;
  }
  dur=opt.dur||P(dur);const delay=opt.delay||0;
  const f={key,id:opt.id,cl,el,box:boxOf(el),kind};
  f.done=new Promise(r=>f.res=r);
  f.a=cl.animate(kf,{duration:dur,delay,easing:ease,fill:'both'});
  flights.set(key,f);
  const fin=()=>{if(flights.get(key)!==f)return;endFlight(f);if(opt.land)opt.land(el,to)};
  f.a.finished.then(fin,()=>{});
  // 안전장치: 백그라운드 탭 등에서 finished 가 늦어도 반드시 정리
  const o={r(){}};o.t=setTimeout(()=>{timers.delete(o);if(flights.get(key)===f){try{f.a.cancel()}catch(e){}endFlight(f)}},dur+delay+400);timers.add(o);
}
/* 내려놓을 때 '탁': 바닥 묶음 흔들기 + 먼지 고리 */
function slam(el,to){
  const fg=el.isConnected&&el.closest('.fg');
  if(fg)play(fg,[{transform:'none'},{transform:'translate(-2px,2px)'},{transform:'translate(2px,-1px)'},{transform:'none'}],{duration:140});
  if(!deco())return;
  const d=mk('fx-dust',null,`left:${to.left+to.width/2}px;top:${to.top+to.height/2}px;width:${to.width*1.1}px;height:${to.width*1.1}px;margin:${-to.width*.55}px`);
  temp(d,400);
  play(d,[{transform:'scale(.5)',opacity:.9},{transform:'scale(1.7)',opacity:0}],{duration:320,easing:'ease-out',fill:'forwards'});
}

function settle(max=1800){
  const ps=[...flights.values()].map(f=>f.done);
  if(!ps.length)return Promise.resolve();
  return Promise.race([Promise.all(ps),wait(max)]);
}

function cardMap(S){
  const m=new Map();
  for(const a of [S.hands[0],S.hands[1],S.floor,S.cap[0],S.cap[1],S.held||[],...Object.values(S.stuck||{})])for(const c of a)m.set(c.id,c);
  return m;
}
function remember(S,v){
  prev.S=S;prev.v=v;
  prev.opp=new Set(S.hands[1-v].map(c=>c.id));
  prev.pile=new Set(S.pile.map(c=>c.id));
}

function beforeRender(){
  snap=null;
  const S=Game.state();
  if(!S||RM()||S!==prev.S)return;
  const rects=new Map();
  for(const f of flights.values())if(f.id!=null)rects.set(f.id,{r:R(f.cl),box:f.box});
  cancelFlights();
  document.querySelectorAll('#game [data-id]').forEach(el=>{const id=+el.dataset.id;if(!rects.has(id))rects.set(id,{r:R(el),box:boxOf(el)})});
  const ob=document.querySelectorAll('#oppHand .card');
  const pile=$('#pile');
  snap={rects,opp:ob.length?R(ob[ob.length>>1]):null,pile:pile?R(pile):null};
}

function afterRender(){
  const S=Game.state();if(!S)return;
  const v=Game.ctx().viewer();
  if(S!==prev.S){clear();remember(S,v);if(!RM())dealFx();scorePulse(true);return}
  const sn=snap;snap=null;
  if(v!==prev.v||!sn||RM()){cancelFlights();remember(S,v);scorePulse(true);return}
  const cm=cardMap(S),pileR=sn.pile||(()=>{const p=$('#pile');return p?R(p):null})();
  let capI=0;
  document.querySelectorAll('#game [data-id]').forEach(el=>{
    const id=+el.dataset.id,o=sn.rects.get(id),box=boxOf(el);
    if(o){
      const to=R(el);
      const dx=Math.abs(o.r.left-to.left),dy=Math.abs(o.r.top-to.top),dw=Math.abs(o.r.width-to.width);
      if(dx<1.5&&dy<1.5&&dw<1.5)return;
      if(box==='myHand'&&o.box==='myHand'&&dx<1.5)return; // 선택(살짝 올림)은 CSS 에 맡김
      if(box===o.box&&dx<6&&dy<6&&dw<2)return;              // 몇 px 밀림은 그냥 둔다(복제본 낭비 방지)
      const hand=o.box==='myHand'||o.box==='oppHand',cap=box==='myCap'||box==='oppCap';
      let kind='move';
      if(hand&&box==='floor')kind='play';
      else if(cap&&o.box!==box)kind=(o.box==='myCap'||o.box==='oppCap')?'steal':'cap';
      const delay=(kind==='cap'||kind==='steal')?P(55)*capI++:0;
      fly(id,el,o.r,kind,{id,delay,land:kind==='play'?slam:null});
    }else{
      const c=cm.get(id);if(!c)return;
      if(c.t==='dummy'){fly(id,el,R(el),'fade',{id});return}
      const fromOpp=prev.opp.has(id)&&sn.opp;
      const from=fromOpp?sn.opp:pileR;if(!from)return;
      const kind=fromOpp?'reveal':'flip';
      fly(id,el,from,kind,{id,land:box==='floor'?slam:null});
    }
  });
  remember(S,v);
  scorePulse(false);
}

/* 점수 숫자가 바뀌면 톡 튀기기 */
function scorePulse(reset){
  const a=[$('#myInfo .sc'),$('#oppInfo .sc')];
  a.forEach((el,i)=>{
    if(!el)return;const t=el.textContent;
    if(!reset&&prev.sc[i]!==''&&t!==prev.sc[i]&&!RM())play(el,[{transform:'scale(1.55)',color:'#fff'},{transform:'none'}],{duration:P(450),easing:'ease-out'});
    prev.sc[i]=t;
  });
}

/* 새 판: 더미에서 한 장씩 */
function dealFx(){
  const pile=$('#pile');if(!pile)return;
  const from=R(pile);
  const opp=[...document.querySelectorAll('#oppHand .card')],fl=[...document.querySelectorAll('#floor [data-id]')],
        me=[...document.querySelectorAll('#myHand [data-id]')],caps=[...document.querySelectorAll('#myCap [data-id],#oppCap [data-id]')];
  const seq=[];
  const take=(a,n)=>a.splice(0,n);
  for(let r=0;r<2;r++){seq.push(...take(opp,5),...take(fl,4),...take(me,5))}
  seq.push(...opp,...fl,...me,...caps);
  const step=SP()?22:45,dur=SP()?220:320;
  seq.forEach((el,i)=>{
    const id=el.dataset.id!=null?+el.dataset.id:null;
    fly(id!=null?id:'o'+i,el,from,'deal',{id,delay:i*step,dur});
  });
}

/* ---------- 도장 글씨 / 입자 ---------- */
function center(p){
  const f=$('#floor')||$('#midRow');
  if(!f)return {x:innerWidth/2,y:innerHeight*.45};
  const r=f.getBoundingClientRect();
  let y=r.top+r.height/2;
  if(p!=null&&Game.ctx){const v=Game.ctx().viewer();y+=(p===v?1:-1)*r.height*.12}
  return {x:r.left+r.width/2,y};
}
function burst(x,y,n=14,color){
  if(!deco())return;
  const ring=temp(mk('fx-ring',null,`left:${x}px;top:${y}px;${color?'border-color:'+color:''}`),700);
  play(ring,[{transform:'scale(.2)',opacity:1},{transform:'scale(1.6)',opacity:0}],{duration:520,easing:'ease-out',fill:'forwards'});
  const u=Math.min(innerHeight,innerWidth)*.38;
  for(let i=0;i<n;i++){
    const a=i/n*Math.PI*2+rnd(-.2,.2),d=u*rnd(.55,1);
    const p=temp(mk('fx-p',null,`left:${x}px;top:${y}px;${color?`background:${color};box-shadow:0 0 6px ${color}`:''}`),900);
    play(p,[{transform:'translate(0,0) scale(1.2)',opacity:1},{transform:`translate(${Math.cos(a)*d}px,${Math.sin(a)*d}px) scale(.2)`,opacity:0}],{duration:rnd(480,720),easing:'cubic-bezier(.1,.7,.3,1)',fill:'forwards'});
  }
}
function shakeScreen(px=6,ms=380){
  if(!deco())return;
  const g=$('#game');if(!g)return;
  const kf=[];for(let i=0;i<7;i++)kf.push({transform:`translate(${rnd(-px,px).toFixed(1)}px,${rnd(-px,px).toFixed(1)}px)`});
  kf.unshift({transform:'none'});kf.push({transform:'none'});
  play(g,kf,{duration:ms});
}
/* 큰 글씨: cls = ''|'red'|'gray'|'seal'|'seal blue'|'mega' */
function stamp(text,o={}){
  const ms=o.ms||P(1000),c=o.at||center(o.p);
  const box=temp(mk('fx-c',`<div class="fx-st ${o.cls||''}">${text}${o.sub?`<small>${o.sub}</small>`:''}</div>`,`left:${c.x}px;top:${c.y}px`),ms+60);
  const el=box.firstChild;
  const rot=o.rot!=null?o.rot:(o.cls||'').includes('seal')?-9:0;
  if(RM()){play(el,[{opacity:0},{opacity:1,offset:.1},{opacity:1,offset:.85},{opacity:0}],{duration:ms,fill:'forwards'})}
  else{
    const big=o.from||2.4;
    play(el,[
      {transform:`rotate(${rot}deg) scale(${big})`,opacity:0},
      {transform:`rotate(${rot}deg) scale(.9)`,opacity:1,offset:.16},
      {transform:`rotate(${rot}deg) scale(1.04)`,opacity:1,offset:.24},
      {transform:`rotate(${rot}deg) scale(1)`,opacity:1,offset:.8},
      {transform:`rotate(${rot}deg) scale(1.08)`,opacity:0}],{duration:ms,easing:'ease-out',fill:'forwards'});
    if(o.burst!==false){const t=setTimeout(()=>burst(c.x,c.y,o.n||14,o.color),ms*.15);timers.add({t,r(){}})}
    if(o.shake){const t=setTimeout(()=>shakeScreen(o.shake),ms*.15);timers.add({t,r(){}})}
  }
  return wait(ms);
}
function fan(cards,c,w,spread=14){
  const n=cards.length,el=mk('fx-fan',cards.map((x,i)=>UI.cardHTML(x).replace('class="card','style="--w:'+w+'px;width:'+w+'px;height:'+(w*1.6)+'px;margin-left:'+(-w/2+(i-(n-1)/2)*w*.55)+'px;margin-top:'+(-w*1.1)+'px;transform:rotate('+((i-(n-1)/2)*spread)+'deg)" class="card')).join(''),`left:${c.x}px;top:${c.y}px`);
  return el;
}
const cardW=()=>{const f=document.querySelector('#floor .card');return f?f.getBoundingClientRect().width*1.25:Math.min(innerHeight*.17,90)};
function plus(p,text){
  const v=Game.ctx().viewer(),box=$(p===v?'#myCap':'#oppCap');if(!box)return;
  const r=box.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height*(p===v?.2:.8);
  const e=temp(mk('fx-plus',text,`left:${x}px;top:${y}px`),P(900)+50);
  play(e,[{transform:'translate(-50%,-30%) scale(.6)',opacity:0},{transform:'translate(-50%,-80%) scale(1.1)',opacity:1,offset:.25},{transform:'translate(-50%,-150%) scale(1)',opacity:0}],{duration:P(900),fill:'forwards',easing:'ease-out'});
}

/* ---------- 이벤트별 연출 ---------- */
function special(d){
  const k=d.kind,p=d.player,S=Game.state();
  switch(k){
    case '흔들기':{
      const ms=P(1200),c=center(p);
      const cards=S?S.hands[p].filter(x=>x.m===d.month):[];
      if(cards.length&&!RM()){
        const f=temp(fan(cards,{x:c.x,y:c.y+cardW()*.5},cardW()),ms+60);
        play(f,[{transform:'scale(.4)',opacity:0},{transform:'scale(1)',opacity:1,offset:.15},
          {transform:'rotate(-7deg)',offset:.27},{transform:'rotate(7deg)',offset:.39},{transform:'rotate(-6deg)',offset:.51},{transform:'rotate(5deg)',offset:.63},
          {transform:'rotate(0)',opacity:1,offset:.85},{transform:'scale(.9)',opacity:0}],{duration:ms,fill:'forwards'});
        return stamp('흔들기!',{p,ms,at:{x:c.x,y:c.y-cardW()*.95},cls:'red',from:1.8,n:10});
      }
      return stamp('흔들기!',{p,ms,cls:'red'});
    }
    case '폭탄':{
      const ms=P(1200);
      if(deco()){
        const fl=temp(mk('fx-flash'),500);
        play(fl,[{opacity:0},{opacity:.95,offset:.25},{opacity:0}],{duration:420,fill:'forwards'});
      }
      return stamp('폭탄!',{p,ms,cls:'red',shake:9,n:20,color:'#ff7043'});
    }
    case '쓰리뻑':case '총통':{
      const ms=P(1500),c=center();
      const bg=temp(mk('fx-bg'),ms+60);
      play(bg,[{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.85},{opacity:0}],{duration:ms,fill:'forwards'});
      let text=k==='쓰리뻑'?'쓰리뻑!':(d.from==='floor'?'바닥 총통!':'총통!'),sub=k==='쓰리뻑'?'뻑 3번 · 10점 승리':`${d.month}월 4장 · 10점 승리`;
      if(k==='총통'&&S&&!RM()){
        const cards=S.hands[0].concat(S.hands[1],S.floor,S.cap[0],S.cap[1]).filter(x=>x.m===d.month&&x.t!=='dummy'&&!x.bonus).slice(0,4);
        const w=cardW()*.9;
        if(cards.length){const f=temp(fan(cards,{x:c.x,y:c.y+w*.9},w,10),ms+60);
          play(f,[{transform:'translateY(30%) scale(.5)',opacity:0},{transform:'none',opacity:1,offset:.2},{opacity:1,offset:.85},{opacity:0}],{duration:ms,fill:'forwards'});
          c.y-=w*.75;}
      }
      const t=setTimeout(()=>burst(c.x,c.y,18,'#ffffff'),ms*.45);timers.add({t,r(){}});
      return stamp(text,{ms,at:c,cls:'mega',sub,shake:7,n:22});
    }
    case '보너스':{
      if(d.from==='deal')return stamp('보너스!',{p,ms:P(800),sub:'첫 바닥 조커',n:10});
      const sub=(d.from==='hand'?'한 번 더':'한 장 더 뒤집기')+(d.stolen?` · 피 +${d.stolen}`:'');
      return stamp('보너스!',{p,ms:P(d.from==='hand'?1000:850),sub,n:10});
    }
    case '뻑':return stamp(d.count>1?d.count+'뻑!':'뻑!',{p,sub:d.jokers?'조커도 같이 쌌어요':'',cls:'red',shake:5,color:'#ff7043'});
    case '뻑먹기':case '자뻑':return stamp(LABEL[k],{p,sub:d.noSteal?'마지막 턴 · 피 없음':''});
    default:return stamp(LABEL[k]||k,{p});
  }
}

/* 족보 완성 → 잠깐 크게 */
const GL=(r)=>r.gN>=5?'오광':r.gN===4?'사광':r.bi3?'비삼광':'삼광';
function setCheck(d){
  const S=Game.state();if(!S||d.source!=='turn')return;
  const caps=S.cap[d.player],before=caps.filter(c=>!d.cards.includes(c));
  const a=Engine.calc(before),b=Engine.calc(caps),labs=[],ids=new Set();
  if(b.gN>=3&&b.gN>a.gN){const g=caps.filter(c=>c.t==='g');labs.push(b.gN===3&&g.some(c=>c.s==='bi')?'비삼광':GL(b));g.forEach(c=>ids.add(c.id))}
  if(b.godori&&!a.godori){labs.push('고도리');caps.filter(c=>c.s==='godori').forEach(c=>ids.add(c.id))}
  for(const [s,n] of [['hong','홍단'],['cheong','청단'],['cho','초단']])if(b[s]&&!a[s]){labs.push(n);caps.filter(c=>c.t==='t'&&c.s===s).forEach(c=>ids.add(c.id))}
  if(!labs.length)return;
  const ms=P(1200),c=center(d.player),cards=caps.filter(x=>ids.has(x.id));
  if(!RM()){
    const w=Math.min(cardW()*1.1,innerWidth*.8/(cards.length*.9+.4));
    cards.forEach((x,i)=>{
      const el=document.querySelector(`#game [data-id="${x.id}"]`);if(!el)return;
      const fr=R(el),cl=el.cloneNode(true);
      const tx=c.x+(i-(cards.length-1)/2)*w*.92,ty=c.y+w*.35;
      cl.style.cssText=`left:${tx-w/2}px;top:${ty-w*.8}px;width:${w}px;height:${w*1.6}px;--w:${w}px;z-index:2;box-shadow:0 0 0 2px #ffe14d,0 0 18px #ffb300`;
      layer().appendChild(cl);temp(cl,ms+60);
      const s=fr.width/w,dx=fr.left+fr.width/2-tx,dy=fr.top+fr.height/2-ty;
      play(cl,[{transform:T(dx,dy,s)},{transform:T(0,0,1.08),offset:.22},{transform:T(0,0,1),offset:.3},{transform:T(0,0,1),offset:.78},{transform:T(dx,dy,s),opacity:.3}],{duration:ms,delay:0,easing:'ease-in-out',fill:'forwards'});
    });
    return stamp(labs.join(' · ')+'!',{ms,at:{x:c.x,y:c.y-w*.75},from:1.6,n:12,color:'#ffe14d'});
  }
  return stamp(labs.join(' · ')+'!',{ms,p:d.player});
}

/* 판 끝 */
function ending(r){
  const ms=P(2000),{mode,names}=Game.ctx(),N=names(),c=center();
  let text,cls='';
  if(r.kind==='nagari'){text='나가리';cls='gray'}
  else{text=r.w===0?'승리!':'패배…';cls=r.w===0?'':'gray'}
  const win=r.w===0;
  const tags=(r.mul||[]).map(m=>m[0].split(' (')[0].replace(' 누적','')+(m[1]>1?` ×${m[1]}`:''));
  if(tags.length){
    const box=temp(mk('fx-tags',tags.map(t=>`<div class="fx-st tag">${t}</div>`).join(''),`top:${c.y+Math.min(innerHeight*.14,90)}px`),ms+60);
    [...box.children].forEach((e,i)=>play(e,RM()?[{opacity:0},{opacity:1}]:[{transform:'scale(2.2) rotate(-6deg)',opacity:0},{transform:'scale(1) rotate(-6deg)',opacity:1}],{duration:P(260),delay:P(350+i*170),fill:'both',easing:'ease-out'}));
    play(box,[{opacity:1},{opacity:1,offset:.86},{opacity:0}],{duration:ms,fill:'forwards'});
  }
  if(win&&deco())coins(ms);
  return stamp(text,{ms,at:{x:c.x,y:c.y-(tags.length?Math.min(innerHeight*.06,40):0)},cls:cls||'',sub:`${r.fin}점`,shake:false,n:18,burst:win});
}
function coins(ms){
  const n=innerWidth<700?18:28;
  for(let i=0;i<n;i++){
    const x=rnd(.04,.96)*innerWidth,dl=rnd(0,ms*.45),du=rnd(900,1400);
    const e=temp(mk('fx-coin',null,`left:${x}px`),dl+du+80);
    play(e,[{transform:`translateY(0) rotateY(0deg) rotate(${rnd(-30,30)}deg)`},{transform:`translateY(${innerHeight*1.2}px) rotateY(${rnd(540,1080)}deg) rotate(${rnd(-90,90)}deg)`}],{duration:du,delay:dl,easing:'cubic-bezier(.4,0,.8,.6)',fill:'both'});
  }
}
function nagariFx(){
  const ms=P(1500);
  if(!RM()){
    cancelFlights();
    const els=[...document.querySelectorAll('#floor .card,#myHand .card,#oppHand .card,#pile')];
    els.forEach((el,i)=>play(el,[{transform:'none',opacity:1},{transform:`translate(${rnd(-45,45)}vw,${rnd(-40,40)}vh) rotate(${rnd(-300,300)}deg) scale(.7)`,opacity:0}],
      {duration:P(800),delay:P(200)+i*P(12),easing:'cubic-bezier(.3,.1,.6,1)',fill:'forwards'}));
  }
  return stamp('나가리',{ms,cls:'seal blue',sub:'다음 판 ×2',burst:false,from:2});
}

/* ---------- 모두 지우기 ---------- */
function clear(){
  cancelFlights();
  for(const a of [...anims]){try{a.cancel()}catch(e){}}anims.clear();
  for(const o of [...timers]){clearTimeout(o.t);o.r()}timers.clear();
  for(const e of temps)e.remove();temps.clear();
  if(L)L.textContent='';
  snap=null;
}

/* ---------- 연결 ---------- */
Hooks.on('beforeRender',beforeRender);
Hooks.on('afterRender',afterRender);
Hooks.on('menuShown',()=>{clear();prev.S=null});
Hooks.on('deal',()=>settle(3000));
Hooks.on('cardPlayed',()=>settle());
Hooks.on('draw',()=>settle());
Hooks.on('flip',()=>settle());
Hooks.on('cardsPlacedOnFloor',d=>settle().then(()=>wait(P(d.source==='pile'?220:d.source==='bomb'?150:60))));
Hooks.on('capture',d=>settle().then(()=>wait(P(80))).then(()=>setCheck(d)));
Hooks.on('steal',d=>{const n=d.cards.reduce((a,c)=>a+(c.pi||1),0);plus(d.to,`피 +${n}`);return settle().then(()=>wait(P(250)))});
Hooks.on('special',d=>settle().then(()=>special(d)));
Hooks.on('turnEnd',()=>settle().then(()=>wait(P(250))));
Hooks.on('goDeclared',d=>stamp(d.count+'고!',{p:d.player,cls:'seal',sub:d.score+'점',n:12}));
Hooks.on('stop',d=>stamp('스톱!',{p:d.player,cls:'seal blue',sub:d.score+'점',n:12,color:'#90caf9'}));
Hooks.on('gameEnd',d=>settle().then(()=>ending(d.result)));
Hooks.on('nagari',()=>settle().then(nagariFx));

return {sleep,LABEL,clear,settle,stamp,wait};
})();
