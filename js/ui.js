/* ui.js — 화면 그리기, 입력, 대화상자, 메뉴, 설정 (DOM 담당)
 * Game(js/game.js) 의 상태를 Game.ctx() 로 읽기만 하고, 입력은 Game.* 함수로 넘긴다.
 *   UI.render()  UI.toast(msg,ms)  UI.ask(html,btns,cover)  UI.showMenu()  UI.hideMenu()
 *   UI.askBomb/askShake/askPick/askGo/askCover/askGukjin/showResult/showNagari
 *   UI.panel(html,btns)  — 게임을 멈추지 않는 위층 창(#sheet): 규칙·설정·나가기 확인
 *   UI.openSettings()  UI.stats()  (전적: localStorage 'matgoStats')
 * 설정 키(Settings): aiLevel joker jokerSteal speedMode sfx voice bgm cover.
 *   'snd' 는 호환용으로 (sfx||voice||bgm) 값을 따라간다. 판 위 '소리' 버튼은 세 가지를 한꺼번에 켜고 끈다.
 */
var UI=(()=>{
const TEST=!!(typeof window!=='undefined'&&window.__TEST);
const $=s=>document.querySelector(s);
const sleep=ms=>TEST?Promise.resolve():new Promise(r=>setTimeout(r,ms));
const POINT=100; // 점당 금액(원)
const {MONTH,calc}=Engine;
const HOVER=typeof window!=='undefined'&&window.matchMedia?matchMedia('(hover:hover) and (pointer:fine)').matches:true;
let sel=null;
const ctx=()=>Game.ctx();

/* ---------- 상대 캐릭터 (1인용) ---------- */
const CHARS=[['동네 아주머니'],['술꾼 아저씨'],['90년대 아가씨'],['수더분한 총각'],['동네 할아버지'],['복부인'],['동네 형님'],['동네 할머니'],['여대생'],['구멍가게 주인']]
  .map(([n],i)=>({id:i+1,n,img:`img/char${i+1}.webp`}));
const curChar=()=>CHARS.find(c=>c.id===+Settings.get('opp'))||CHARS[0];
const fixN=N=>N&&N[1]==='컴퓨터'?[N[0],curChar().n]:N;   // '컴퓨터' → 고른 상대 이름

function bonusSprite(){
  const card=(id,n,lab)=>`<symbol id="${id}" viewBox="0 0 153 238" preserveAspectRatio="none"><rect width="153" height="238" fill="#e8261c"/><rect x="8" y="8" width="137" height="222" rx="9" fill="#fff" stroke="#111" stroke-width="1.5"/><circle cx="76.5" cy="96" r="44" fill="#e8261c"/><circle cx="76.5" cy="96" r="36" fill="none" stroke="#fff" stroke-width="3"/><text x="76.5" y="118" font-size="62" text-anchor="middle" fill="#fff" font-weight="900" font-family="'Noto Serif KR','Batang',serif">${n}</text><text x="76.5" y="170" font-size="20" text-anchor="middle" fill="#111" font-weight="900" font-family="'Noto Serif KR','Batang',serif">${lab}</text><text x="76.5" y="206" font-size="19" text-anchor="middle" fill="#e8261c" font-weight="900" font-family="sans-serif" letter-spacing="2">JOKER</text></symbol>`;
  return `<svg style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>${card('hwb2','2','보너스 쌍피')}${card('hwb3','3','보너스 쓰리피')}</defs></svg>`;
}
function cardHTML(c,cls=''){
  if(c.t==='dummy')return `<div class="card dummy ${cls}" data-id="${c.id}">뒤집기<br>한 장</div>`;
  if(c.bonus)return `<div class="card f ${cls}" data-id="${c.id}" title="보너스 ${c.pi===3?'쓰리피':'쌍피'}"><svg class="art"><use href="#hwb${c.pi}" width="100%" height="100%"/></svg></div>`;
  const tip=MONTH[c.m].n+' '+(c.t==='g'?(c.s==='bi'?'비광':'광'):c.t==='y'?(c.s==='godori'?'고도리':c.s==='gukjin'?'국진':'열끗'):c.t==='t'?({hong:'홍단',cheong:'청단',cho:'초단',bi:'띠'}[c.s]):(c.pi===2?'쌍피':'피'));
  return `<div class="card f ${cls}" data-id="${c.id}" title="${tip}"><svg class="art" aria-label="${tip}"><use href="#hw${c.id}" width="100%" height="100%"/></svg></div>`;
}

/* ---------- 판 ---------- */
function capHTML(caps){
  const G={g:[],y:[],t:[],p:[]};caps.forEach(c=>G[c.t].push(c));
  G.p.sort((a,b)=>b.pi-a.pi);
  const lab={g:'광',y:'열끗',t:'띠',p:'피'};
  const cnt={g:G.g.length,y:G.y.length,t:G.t.length,p:G.p.reduce((a,c)=>a+c.pi,0)};
  return ['g','y','t','p'].map(k=>`<div class="cg ${k}">${G[k].length?G[k].map(c=>cardHTML(c)).join('')+`<b class="cnt">${cnt[k]}</b>`:`<div class="ph">${lab[k]}</div>`}</div>`).join('');
}
function infoHTML(p){
  const {S,isAI,names}=ctx();
  const r=calc(S.cap[p]),tg=[];
  if(S.go[p])tg.push(S.go[p]+'고'+(S.go[p]>=3?' ×'+2**(S.go[p]-2):''));
  if(S.mult[p]>1)tg.push('흔들·폭탄 ×'+S.mult[p]);
  if(S.ppeokN&&S.ppeokN[p])tg.push('뻑'+S.ppeokN[p]);
  if(S.turn===p&&isAI(p)&&!S.over)tg.push('생각 중…');
  /* 피박·광박 위험: 상대 5점 이상 & 내 피 1~7장 / 상대 광 3장 이상 & 내 광 0장 */
  const ro=calc(S.cap[1-p]),myPi=S.cap[p].reduce((a,c)=>a+(c.t==='p'?c.pi:0),0),wb=[];
  if(ro.total>=5&&myPi>=1&&myPi<=7)wb.push('피박위험');
  if(ro.gN>=3&&r.gN===0)wb.push('광박위험');
  const k=(l,v)=>`<span class="${v?'':'z'}">${l}<b>${v}</b></span>`;
  return `<div class="nm">${names()[p]}${S.turn===p&&!S.over?'<i>차례</i>':''}</div><div class="sc">${r.total}<span>점</span></div>`+
    `<div class="bk" title="광 ${r.gN}장 · 열끗 ${r.yN}장 · 띠 ${r.tN}장 · 피 ${r.piN}장">${k('광',r.gp)}${k('열',r.yp)}${k('띠',r.tp)}${k('피',r.pp)}</div><div class="tg">${wb.map(t=>`<b class="wb">${t}</b>`).join('')}${tg.join(' · ')}</div>`;
}
function render(){
  const {S,waiting,isAI,viewer,names,mode}=ctx();
  if(!S)return;
  Hooks.emitSync('beforeRender',{});
  const v=viewer(),o=1-v;
  const oc=$('#oppChar');
  if(oc&&oc.querySelector){const solo=mode===1;oc.hidden=!solo;
    if(solo){const ch=curChar(),im=oc.querySelector('img');
      if(im.getAttribute('src')!==ch.img){im.src=ch.img;im.alt=ch.n;oc.querySelector('span').textContent=ch.n}
      oc.classList.toggle('turn',S.turn===1&&!S.over)}}
  $('#oppHand').innerHTML=S.hands[o].map(()=>'<div class="card back"></div>').join('');
  $('#oppCap').innerHTML=capHTML(S.cap[o]);
  $('#myCap').innerHTML=capHTML(S.cap[v]);
  const myTurn=waiting&&S.turn===v&&!isAI(v);
  $('#myHand').innerHTML=S.hands[v].map(c=>{
    let cls='';
    if(myTurn&&c.t!=='dummy'&&S.floor.some(f=>f.m===c.m))cls+=' mt';
    if(sel===c.id)cls+=' sel';
    return cardHTML(c,cls);
  }).join('');
  $('#myHand').classList.toggle('active',myTurn);
  const groups=[],idx={};
  S.floor.forEach(c=>{if(!(c.m in idx)){idx[c.m]=groups.length;groups.push([])}groups[idx[c.m]].push(c)});
  const sc=sel!=null?S.hands[v].find(c=>c.id===sel):null,hm=sc?sc.m:-1;
  $('#floor').innerHTML=groups.map(g=>`<div class="fg${g[0].m===hm?' hl':''}" data-m="${g[0].m}">${S.ppeok.has(g[0].m)&&g.length===3?'<b class="pk">뻑</b>':''}${g.map(c=>cardHTML(c,c===S.flipped||c===S.last?'new':'')).join('')}</div>`).join('');
  $('#pileN').textContent='남은 패 '+S.pile.length;
  $('#pile').style.visibility=S.pile.length?'visible':'hidden';
  $('#oppInfo').innerHTML=infoHTML(o);$('#myInfo').innerHTML=infoHTML(v);
  $('#oppInfo').classList.toggle('turn',S.turn===o&&!S.over);
  $('#myInfo').classList.toggle('turn',S.turn===v&&!S.over);
  $('#oppRow').classList.toggle('turn',S.turn===o&&!S.over);
  $('#meRow').classList.toggle('turn',S.turn===v&&!S.over);
  const tb=$('#turnBadge'),N=names();
  if(S.over){tb.textContent='';tb.className=''}
  else if(S.turn===v){tb.textContent=myTurn?(mode===1?'내 차례':N[v]+' 차례'):(isAI(v)?N[v]+' 차례':(mode===1?'내 차례':N[v]+' 차례'));tb.className='me'}
  else{tb.textContent=N[o]+' 차례';tb.className='op'}
  Hooks.emitSync('afterRender',{});
}

/* ---------- 알림·대화상자 ---------- */
async function toast(msg,ms=950){
  if(TEST)return;
  const el=$('#toast');el.textContent=msg;el.classList.add('on');
  await sleep(ms);el.classList.remove('on');await sleep(150);
}
const btnsHTML=btns=>`<div class="btns">${btns.map((b,i)=>`<button type="button" data-i="${i}" class="${b.cls||''}">${b.t}</button>`).join('')}</div>`;
function focusFirst(el){if(HOVER)try{const b=el.querySelector('.btns button');b&&b.focus({preventScroll:true})}catch(e){}}
function ask(html,btns,cover=false,boxCls=''){
  if(TEST)return Promise.resolve(btns[0].v);
  return new Promise(res=>{
    const m=$('#modal');m.className=cover?'cover':'';
    m.innerHTML=`<div class="box ${cover?'cover ':''}${boxCls}">${html}${btnsHTML(btns)}</div>`;
    m.onclick=e=>{const b=e.target.closest('button[data-i]');if(!b)return;m.className='hide';m.innerHTML='';m.onclick=null;res(btns[+b.dataset.i].v)};
    focusFirst(m);
  });
}
/* 위층 창: 게임 진행(대화상자)과 겹쳐도 서로 지우지 않는다. 바깥을 누르거나 Esc 로 닫힘 */
let panelDone=null;
function panel(html,btns=[{t:'닫기',v:0}],boxCls=''){
  closePanel();
  return new Promise(res=>{
    const m=$('#sheet');m.className='';
    m.innerHTML=`<div class="box ${boxCls}">${html}${btns.length?btnsHTML(btns):''}</div>`;
    panelDone=v=>{m.className='hide';m.innerHTML='';m.onclick=null;panelDone=null;res(v)};
    m.onclick=e=>{
      if(e.target===m)return panelDone(btns.length?btns[btns.length-1].v:0);
      const b=e.target.closest('.btns>button[data-i]');if(b)panelDone(btns[+b.dataset.i].v);
    };
    focusFirst(m);
  });
}
function closePanel(v){if(panelDone)panelDone(v)}

const askBomb=m=>ask(`<h2>💣 폭탄</h2><p>${MONTH[m].n}(${m}월) 3장을 한꺼번에 내고 바닥의 같은 패까지 가져옵니다.</p><p>점수 ×2 · 상대 피 1장 · 손에 '뒤집기' 카드 2장</p>`,[{t:'폭탄!',v:true,cls:'red'},{t:'한 장만 내기',v:false,cls:'gray'}]);
const askShake=m=>ask(`<h2>👋 흔들기</h2><p>${MONTH[m].n}(${m}월) 패가 3장 있어요. 흔들면 이겼을 때 점수가 2배가 됩니다.</p>`,[{t:'흔들기',v:true,cls:'red'},{t:'그냥 내기',v:false,cls:'gray'}]);
const askPick=(src,opts)=>ask(`<h2>어느 패를 가져갈까요?</h2><p>${cardHTML(src)} 와 짝이 되는 패를 고르세요</p>`,opts.map(o=>({t:cardHTML(o),v:o,cls:'cardbtn'})));
const won=n=>(n*POINT).toLocaleString()+'원';
function askGo(sc,goN){
  const {S,names,nag}=ctx(),p=S.turn,o=1-p,N=names();
  const nx=goN+1,opp=calc(S.cap[o]).total;
  let stop=null;try{stop=Engine.settle(S,p,{nag}).fin}catch(e){}
  const add=nx>=3?`${nx}고: 점수 <b>×${2**(nx-2)}</b> (+${nx}점 포함)`:`${nx}고: <b>+${nx}점</b>`;
  const left=S.hands[p].length;
  const warn=opp>=5?`상대가 벌써 ${opp}점! 고 했다가 상대가 나면 <b>고박</b> — 내가 ×2로 물어요.`:`고 했다가 상대가 먼저 나면 <b>고박</b> — 상대 점수 ×2를 내가 물어요.`;
  return ask(`<h2>${sc}점! 고? 스톱?</h2>
<div class="gs"><div>지금 ${N[p]==='나'?'내':N[p]} 점수<b>${sc}점</b>${S.go[p]?`<small>${S.go[p]}고 중</small>`:'<small>&nbsp;</small>'}</div><div>스톱하면<b>${stop!=null?stop:sc}점</b><small>${won(stop!=null?stop:sc)}</small></div><div class="opp">${N[o]} 점수<b>${opp}점</b><small>남은 패 ${left}장</small></div></div>
<p class="gsl">고 하면 → ${add}</p><div class="warn${opp>=5?' hi':''}">⚠ ${warn}</div>`,
    [{t:`고! (${nx}고)`,v:true,cls:'red'},{t:'스톱',v:false}]);
}
const askCover=(p,N)=>(N=fixN(N),ask(`<h2>${N[p]} 차례</h2><p>${N[1-p]}님은 화면을 보지 말아 주세요.<br>${N[p]}님이 준비되면 아래 버튼을 누르세요.</p>`,[{t:`${N[p]} 패 보기`,v:1}],true));
function askGukjin(ch,N){
  N=fixN(N);
  const who=N[ch.holder],win=ch.holder===ch.pi.w;
  const line=r=>`${r.fin}점${r.pibak?' · 피박':''}${r.meong?' · 멍따':''}`;
  return ask(`<h2>🍶 9월 국진</h2><p>${who}님, 국진을 어떻게 셀까요? (${win?'이긴 쪽':'진 쪽'})</p><p>열끗으로: <b>${line(ch.yeol)}</b><br>쌍피로: <b>${line(ch.pi)}</b></p>`,
    [{t:'열끗',v:'yeol',cls:ch.best==='yeol'?'':'gray'},{t:'쌍피',v:'pi',cls:ch.best==='pi'?'':'gray'}]);
}
const fmt=n=>(n>0?'+':'')+n+'점('+(n>0?'+':'')+(n*POINT).toLocaleString()+'원)';
function countUp(el,to){
  if(TEST||!el||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const t0=performance.now(),D=Math.min(900,250+to*25),sign=el.dataset.sign||'';
  const f=t=>{const k=Math.min(1,(t-t0)/D),v=Math.round(to*(1-Math.pow(1-k,3)));el.firstChild.nodeValue=sign+v;if(k<1)requestAnimationFrame(f)};
  requestAnimationFrame(f);
}
function showResult(res,N,T,mode){
  N=fixN(N);
  const {w}=res,lose=mode===1&&w===1;
  const title=mode===1?(w===0?'이겼어요! 🎉':'졌어요 😢'):`${N[w]} 승리! 🎉`;
  const sign=lose?'-':'';
  const isBest=lastBest&&lastBest.fin===res.fin&&!lose;
  const mulX=res.mul.map(x=>'×'+x[1]).join(' ');
  const tbl=`<table class="res">${res.rows.map(x=>`<tr><td>${x[0]}</td><td>${x[1]}점</td></tr>`).join('')}`+
    (res.mul.length?`<tr class="sum"><td>기본 점수</td><td>${res.base}점</td></tr>${res.mul.map(x=>`<tr class="mul"><td>${x[0]}</td><td>×${x[1]}</td></tr>`).join('')}`:'')+
    `<tr class="eq"><td>${res.mul.length?`${res.base} ${mulX} =`:'최종'}</td><td>${res.fin}점</td></tr></table>`;
  const html=`<div class="rs"><div class="rsL"><h2>${title}</h2><div class="big${lose?' lose':''}" data-sign="${sign}">${sign}${res.fin}<small>점</small></div><div class="won${lose?' lose':''}">${sign}${won(res.fin)}</div>${isBest?'<div class="nb">🏆 최고 점수!</div>':''}</div>`+
    `<div class="rsR">${tbl}<div class="tot">누적 · ${N[0]} <b>${fmt(T[0])}</b><br>${N[1]} <b>${fmt(T[1])}</b></div></div></div>`;
  const pr=ask(html,[{t:'다음 판',v:1},{t:'메뉴',v:0,cls:'gray'}],false,'wide');
  if(!TEST)setTimeout(()=>countUp($('#modal .big'),res.fin),60);
  return pr;
}
const showNagari=nag=>ask(`<h2>나가리</h2><p>아무도 점수를 내지 못했어요.<br>다음 판은 점수가 <b>×${2**nag}</b> 입니다.</p>`,[{t:'다음 판',v:1},{t:'메뉴',v:0,cls:'gray'}]);

/* ---------- 전적 (판 수·승·최고 점수) ---------- */
const SKEY='matgoStats';
const blank=()=>({n:0,w:[0,0],nag:0,best:[0,0]});
let ST=null,lastBest=null;
function loadStats(){
  if(ST)return ST;
  try{ST=JSON.parse(localStorage.getItem(SKEY))||{}}catch(e){ST={}}
  for(const m of ['1','2']){ST[m]=Object.assign(blank(),ST[m]||{})}
  return ST;
}
function saveStats(){try{localStorage.setItem(SKEY,JSON.stringify(ST))}catch(e){}}
function recordGame(res){
  const st=loadStats()[ctx().mode],w=res.w;lastBest=null;
  st.n++;st.w[w]++;
  if(res.fin>st.best[w]){st.best[w]=res.fin;lastBest={w,fin:res.fin}}
  saveStats();
}
function recordNagari(){loadStats()[ctx().mode].n++;ST[ctx().mode].nag++;saveStats()}
function resetRecords(){
  ST={'1':blank(),'2':blank()};saveStats();
  const D=Settings.data;D.t1=[0,0];D.t2=[0,0];Settings.save();
}

/* ---------- 설정 ---------- */
const ON=[[true,'켬'],[false,'끔']];
const OPTS=[
  ['aiLevel','컴퓨터 난이도','바로 적용',[['easy','쉬움'],['normal','보통'],['hard','어려움']]],
  ['joker','조커(보너스패)','2장: 쌍피 2 · 3장: +쓰리피',[[0,'없음'],[2,'2장'],[3,'3장']]],
  ['jokerSteal','조커 먹으면 피 뺏기','오리지널: 뺏지 않음',[[true,'뺏기'],[false,'오리지널']]],
  ['speedMode','스피드 모드','애니메이션·대기 짧게',ON],
  ['sfx','효과음','',ON],
  ['voice','음성','쪽·뻑·고 외침',ON],
  ['bgm','배경음악','',ON],
  ['cover','2인용 패 가림 화면','차례마다 화면 가리기',ON],
];
const SOUNDS=['sfx','voice','bgm'];
const soundOn=()=>SOUNDS.some(k=>Settings.get(k));
function setOpt(k,v){
  Settings.set(k,v);
  if(SOUNDS.includes(k)){const on=soundOn();if(Settings.get('snd')!==on)Settings.set('snd',on)}
  sndLab();
}
function settingsHTML(){
  const inGame=!!(ctx().S&&$('#menu').style.display==='none');
  const rows=OPTS.map(([k,l,sub,vals])=>`<div class="so"><div class="lb">${l}${sub?`<small>${sub}</small>`:''}</div><div class="seg" role="group" aria-label="${l}" data-k="${k}">${vals.map(([v,t])=>`<button type="button" data-v='${JSON.stringify(v)}' aria-pressed="${Settings.get(k)===v}">${t}</button>`).join('')}</div></div>`).join('');
  const ch=curChar(),oppRow=`<div class="so"><div class="lb">상대 고르기<small>1인용 컴퓨터 캐릭터</small></div><button type="button" class="pickb" data-pick="settings"><img src="${ch.img}" alt="">${ch.n}</button></div>`;
  return `<div class="shd"><h2>설정</h2><button type="button" class="sbtn gray" data-close>닫기</button></div><div class="sg">${oppRow}${rows}<div class="so"><div class="lb">기록 초기화<small>누적 점수·판 수·최고 점수</small></div><div class="rst" id="rstBox"><button type="button" id="rstGo">초기화</button></div></div></div>
<p class="snote">바뀐 설정은 바로 저장됩니다. 조커·피 뺏기 규칙은 ${inGame?'<b>다음 판부터</b>':'새 판부터'} 적용돼요.</p>`;
}
function openSettings(){
  return panel(settingsHTML(),[],'wide');
}
let pickFrom='menu';
function openPicker(from){
  pickFrom=from;const cur=curChar().id;
  return panel(`<div class="shd"><h2>상대 고르기</h2><button type="button" class="sbtn gray" data-close>닫기</button></div><div class="pk-grid">${CHARS.map(c=>`<button type="button" data-opp="${c.id}" aria-pressed="${c.id===cur}"><img src="${c.img}" alt="">${c.n}</button>`).join('')}</div>`,[],'wide');
}
function oppBtn(){const b=$('#mOpp');if(!b)return;const ch=curChar();b.innerHTML=`<img src="${ch.img}" alt=""><span>상대<small>${ch.n}</small></span>`}
function settingsClick(e){
  if(e.target.closest('[data-close]'))return closePanel(0);
  {
    const pk=e.target.closest('[data-pick]');
    if(pk){openPicker(pk.dataset.pick);return}
    const op=e.target.closest('[data-opp]');
    if(op){Settings.set('opp',+op.dataset.opp);oppBtn();
      if($('#menu').style.display!=='none')menuRecords();
      if(ctx().S)render();
      if(pickFrom==='settings')openSettings();else closePanel(1);return}
    const b=e.target.closest('.seg button');
    if(b){const k=b.parentNode.dataset.k,v=JSON.parse(b.dataset.v);setOpt(k,v);
      b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));return}
    const box=$('#rstBox');if(!box)return;
    if(e.target.id==='rstGo'){box.innerHTML='<span>정말 지울까요?</span><button type="button" id="rstYes">지우기</button><button type="button" class="gray" id="rstNo">취소</button>';$('#rstNo').focus()}
    else if(e.target.id==='rstNo'){box.innerHTML='<button type="button" id="rstGo">초기화</button>'}
    else if(e.target.id==='rstYes'){resetRecords();box.innerHTML='<span>초기화했어요 ✓</span>';if($('#menu').style.display!=='none')menuRecords()}
  }
}
let sndLab=()=>{};

/* ---------- 메뉴·버튼 ---------- */
function recCard(title,sub,T,N,st,mode){
  const money=(n,cls)=>`<span class="money ${n>0?'pos':n<0?'neg':''}">${n>0?'+':''}${n}점 · ${n>0?'+':''}${(n*POINT).toLocaleString()}원</span>`;
  const done=st.w[0]+st.w[1],rate=done?Math.round(st.w[0]/done*100)+'%':'-';
  const cells=mode===1?[['판 수',st.n],['승 · 패',`${st.w[0]}·${st.w[1]}`],['승률',rate],['최고 점수',st.best[0]]]
    :[['판 수',st.n],['1P 승',st.w[0]],['2P 승',st.w[1]],['최고 점수',Math.max(st.best[0],st.best[1])]];
  return `<div class="rec"><h3>${title}<span>${sub}</span></h3>${mode===1?`<div>${N[0]} ${money(T[0])}</div>`:`<div>${N[0]} ${money(T[0])}</div><div>${N[1]} ${money(T[1])}</div>`}<div class="st">${cells.map(([a,b])=>`<div>${a}<b>${b}</b></div>`).join('')}</div></div>`;
}
function menuRecords(){
  const D=Settings.data,st=loadStats();
  $('#mTot').innerHTML=recCard('1인용 기록','나 vs '+curChar().n,D.t1,['나',curChar().n],st[1],1)+recCard('2인용 기록','1P vs 2P',D.t2,['1P','2P'],st[2],2);
}
function showMenu(){
  $('#modal').className='hide';$('#modal').innerHTML='';closePanel();$('#menu').style.display='flex';
  menuRecords();
  Hooks.emitSync('menuShown',{});
}
function hideMenu(){$('#menu').style.display='none';closePanel();if(!HOVER)fullscreen(true)}
function fullscreen(onlyEnter){
  try{
    const d=document.documentElement;
    if(document.fullscreenElement||document.webkitFullscreenElement){if(!onlyEnter)(document.exitFullscreen||document.webkitExitFullscreen).call(document);return}
    const rq=d.requestFullscreen||d.webkitRequestFullscreen;if(!rq)return;
    const pr=rq.call(d);
    if(pr&&pr.then)pr.then(()=>{try{screen.orientation.lock('landscape').catch(()=>{})}catch(e){}}).catch(()=>{});
  }catch(e){}
}
const RULES=()=>`<h2>맞고 규칙</h2><div class="rules"><p>한게임 신맞고 규칙을 기준으로 했어요.</p>
<h3>진행</h3><ul><li>각자 10장, 바닥 8장, 더미 20장으로 시작합니다.</li><li>내 패를 내서 바닥의 같은 달 패와 짝을 맞추면 가져오고, 더미를 한 장 뒤집어 한 번 더 맞춥니다.</li><li>7점 이상이 되면 <b>고</b>(계속) 또는 <b>스톱</b>(승리)을 고릅니다. 고를 한 뒤에는 점수가 더 올라야 다시 고·스톱을 할 수 있어요.</li><li>노란 테두리 패는 바닥에 짝이 있는 패입니다. 휴대폰에서는 한 번 눌러 고르고, 한 번 더 눌러 냅니다.</li></ul>
<h3>점수</h3><ul><li>광 3장 3점(비광 포함 2점), 4장 4점, 5장 15점</li><li>열끗 5장 1점부터 1장마다 +1, 고도리(2·4·8월 새) 5점</li><li>띠 5장 1점부터 +1, 홍단·청단·초단 각 3점</li><li>피 10장 1점부터 +1 (쌍피는 2장으로 셈)</li><li><b>9월 국진</b>은 판이 끝날 때 열끗 또는 쌍피 중 하나로 셉니다. 결과가 달라질 때만 물어보고, 컴퓨터는 유리한 쪽을 고릅니다.</li><li>고: 1고 +1, 2고 +2, 3고부터는 2배씩</li></ul>
<h3>특수</h3><ul><li><b>쪽</b>: 낸 패가 짝이 없었는데 뒤집은 패와 맞음 → 상대 피 1장</li><li><b>뻑</b>: 낸 패와 뒤집은 패가 같은 달 바닥 패에 겹침 → 3장이 바닥에 남고, 나중에 가져가는 사람이 피 1장 (<b>뻑 먹기</b>). 내가 싼 뻑을 내가 먹으면 <b>자뻑</b>(피 1장). 단, <b>마지막 턴</b>에 먹은 뻑은 피를 뺏지 않습니다.</li><li><b>쓰리뻑</b>: 한 판에 뻑을 3번 싸면 바로 10점으로 승리 (흔들기·폭탄·나가리 배수는 적용, 피박·광박은 없음)</li><li>첫뻑·첫따닥·연뻑 추가 점수는 없습니다.</li><li><b>따닥</b>: 바닥 2장 + 낸 패 + 뒤집은 패가 모두 같은 달 → 4장 + 피 1장</li><li><b>싹쓸이</b>: 바닥을 다 비움 → 피 1장</li><li><b>흔들기</b>: 같은 달 3장 보유 시 ×2 · <b>폭탄</b>: 3장 보유 + 바닥 1장 → 한꺼번에 가져오고 ×2 + 피 1장</li><li><b>총통</b>: 처음 받은 패에 같은 달 4장 → 바로 10점 승리. 조커를 내고 가져온 패로 4장이 되어도 총통입니다.</li><li><b>바닥 총통</b>: 처음 바닥에 같은 달 4장이 깔리면 선이 10점으로 승리합니다.</li></ul>
<h3>조커(보너스패)</h3><ul><li>설정에서 없음 / 2장(쌍피 2) / 3장(쌍피 2 + 쓰리피 1)을 고릅니다. 바꾼 규칙은 다음 판부터 적용돼요.</li><li>손에 든 조커를 내면 바로 내 피로 가져오고, 더미에서 한 장을 손으로 가져와 <b>한 번 더</b> 칩니다.</li><li>더미를 뒤집다 나온 조커는 뒤집은 사람이 가져가고 한 장 더 뒤집습니다.</li><li>처음 바닥에 깔린 조커는 선이 가져갑니다.</li><li><b>조커 피 뺏기</b>(기본 켬): 조커를 가져갈 때마다 상대 피 1장을 뺏습니다. 처음 바닥 조커는 상대에게 피가 생기면 그때 뺏습니다. 설정에서 끄면 오리지널 규칙(뺏지 않음)입니다.${Settings.get('jokerSteal')?'':' <i>(지금: 꺼짐)</i>'}</li><li>피를 뺏길 때는 낱장 피부터 나가고, 없으면 쌍피·조커 순서로 나갑니다.</li></ul>
<h3>배수</h3><ul><li>피박(피로 났는데 상대 피 1~7장, 0장은 면제) ×2, 광박(광으로 났는데 상대 광 0장) ×2, 멍따(열끗 7장 이상) ×2, 고박(상대가 고 했다가 짐) ×2</li><li>나가리(아무도 못 남)가 되면 다음 판 ×2</li><li>1점 = ${POINT}원으로 계산합니다.</li></ul></div>`;

function init(){
  const spr=document.createElement('div');spr.style.cssText='position:absolute;width:0;height:0;overflow:hidden';document.body.prepend(spr);document.body.insertAdjacentHTML('afterbegin',bonusSprite());
  fetch('hwatu.svg').then(r=>{if(!r.ok)throw 0;return r.text()}).then(t=>{spr.innerHTML=t}).catch(()=>{spr.innerHTML=HW.sprite(Engine.newDeck())});
  $('#fan').innerHTML=[[1,0],[3,0],[8,0],[11,0],[12,0]].map(([m],i)=>cardHTML(Engine.newDeck().find(c=>c.m===m&&c.t==='g'),'').replace('class="card f ','style="transform:rotate('+(i-2)*12+'deg)" class="card f ')).join('');
  $('#m1').onclick=()=>Game.start(1);
  $('#m2').onclick=()=>Game.start(2);
  $('#mRule').onclick=$('#bRule').onclick=()=>panel(RULES(),[{t:'닫기',v:1}]);
  $('#mSet').onclick=$('#bSet').onclick=()=>openSettings();
  $('#mOpp').onclick=()=>openPicker('menu');oppBtn();
  /* 홈 화면 앱 설치 버튼: Chrome이 설치 가능하다고 알려 줄 때만 보임 */
  let instEvt=null;const ib=$('#mInstall');
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();instEvt=e;if(ib)ib.hidden=false});
  addEventListener('appinstalled',()=>{instEvt=null;if(ib)ib.hidden=true});
  if(ib)ib.onclick=async()=>{if(!instEvt)return;instEvt.prompt();try{await instEvt.userChoice}catch(e){}instEvt=null;ib.hidden=true};
  /* fx.js 등 다른 화면도 Game.ctx().names() 로 이름을 읽으므로, 여기서 '컴퓨터'를 고른 상대 이름으로 바꿔 준다 */
  if(typeof Game!=='undefined'&&Game.ctx&&!Game.ctx.__opp){const raw=Game.ctx;Game.ctx=()=>{const c=raw(),n0=c.names;return Object.assign({},c,{names:()=>fixN(n0())})};Game.ctx.__opp=1}
  /* 판 위 '소리' 버튼: 효과음·음성·배경음악을 한꺼번에 끄고, 다시 켜면 끄기 전 상태로 */
  let memo=null;
  sndLab=()=>{const on=soundOn(),b=$('#bSnd');b.textContent=on?'소리 켬':'소리 끔';b.classList.toggle('off',!on);b.setAttribute('aria-pressed',on)};
  if(Settings.get('snd')===false&&soundOn())SOUNDS.forEach(k=>Settings.set(k,false)); // 예전 '소리 끔' 이어받기
  sndLab();
  $('#bSnd').onclick=()=>{
    if(soundOn()){memo={};SOUNDS.forEach(k=>memo[k]=Settings.get(k));SOUNDS.forEach(k=>Settings.set(k,false));Settings.set('snd',false)}
    else{const m=memo&&SOUNDS.some(k=>memo[k])?memo:{sfx:true,voice:true,bgm:true};Settings.set('snd',true);SOUNDS.forEach(k=>Settings.set(k,!!m[k]))}
    sndLab();if(typeof Sound!=='undefined'&&Sound.beep)try{Sound.beep()}catch(e){}
  };
  $('#bFull').onclick=()=>fullscreen(false);
  /* 휴대폰 브라우저 탭: 아무 곳이나 한 번 터치하면 전체 화면 (홈 화면 앱으로 열었을 때는 이미 전체 화면) */
  document.addEventListener('pointerup',()=>{
    try{if(HOVER||document.fullscreenElement||document.webkitFullscreenElement)return;
      if(matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches)return;
      fullscreen(true)}catch(e){}
  },{passive:true});
  $('#bMenu').onclick=()=>panel('<h2>메뉴로 나갈까요?</h2><p>지금 판은 기록되지 않아요.</p>',[{t:'나가기',v:1,cls:'red'},{t:'계속하기',v:0,cls:'gray'}]).then(v=>{if(v)Game.showMenu()});
  $('#sheet').addEventListener('click',settingsClick);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panelDone){e.preventDefault();closePanel(0)}});
  Hooks.on('gameEnd',d=>{try{recordGame(d.result)}catch(e){}});
  Hooks.on('nagari',()=>{try{recordNagari()}catch(e){}});
  const hand=$('#myHand');
  hand.addEventListener('click',e=>{
    const el=e.target.closest('.card');if(!el)return;
    const c=Game.humanCard(+el.dataset.id);if(!c)return;
    if(!HOVER&&sel!==c.id){sel=c.id;render();return}
    sel=null;Game.playHuman(c);
  });
  hand.addEventListener('mouseover',e=>{
    const el=e.target.closest('.card');const {S,waiting,viewer}=ctx();if(!el||!S||!waiting)return;
    const c=S.hands[viewer()].find(x=>x.id===+el.dataset.id);
    document.querySelectorAll('#floor .fg').forEach(f=>f.classList.toggle('hl',!!c&&+f.dataset.m===c.m));
  });
  hand.addEventListener('mouseleave',()=>document.querySelectorAll('#floor .fg.hl').forEach(f=>f.classList.remove('hl')));
}

return {init,render,toast,ask,panel,closePanel,openSettings,askBomb,askShake,askPick,askGo,askCover,askGukjin,showResult,showNagari,showMenu,hideMenu,fullscreen,cardHTML,RULES,fmt,POINT,HOVER,
  stats:()=>loadStats(),resetRecords,
  get sel(){return sel},set sel(v){sel=v}};
})();
