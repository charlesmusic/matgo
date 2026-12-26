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
const {MONTH,calc}=Engine;
const HOVER=typeof window!=='undefined'&&window.matchMedia?matchMedia('(hover:hover) and (pointer:fine)').matches:true;
/* 아이패드·아이폰: 웹 게임이 스스로 꺼질 수 없고 뒤로 버튼도 없다 (아이패드는 Macintosh 라고 알려 오기도 한다) */
const IPAD=typeof navigator!=='undefined'&&(/iPad/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1));
const IOS=IPAD||(typeof navigator!=='undefined'&&/iPhone/.test(navigator.userAgent));
let sel=null;
const ctx=()=>Game.ctx();

/* ---------- 상대 캐릭터 (1인용) ---------- */
const online=()=>typeof Net!=='undefined'&&Net.active();
const curChar=()=>online()?Net.oppChar():CHARS.find(c=>c.id===+Settings.get('opp'))||CHARS[0];
/* 내 캐릭터(1P)와 닉네임. 2인용에서는 고른 상대 캐릭터가 2P */
const meChar=()=>CHARS.find(c=>c.id===+Settings.get('me'))||CHARS[curChar().id===4?6:3];
const charOf=p=>p===0?meChar():curChar();
const clean=s=>String(s||'').replace(/[<>&"'`\\]/g,'').trim().slice(0,8);
const nick=k=>clean(Settings.get(k));
const nameOf=(mode,p)=>mode===1?(p===0?nick('nick')||'나':curChar().n):(p===0?nick('nick')||'나':'친구');
/* game.js 의 ['나','컴퓨터'] / ['1P','2P'] → 닉네임·고른 상대 이름 */
const fixN=N=>N&&N[1]==='컴퓨터'?[nameOf(1,0),nameOf(1,1)]:N;

/* 조커 그림. 미리 받아 두어야 처음 나올 때 깜빡이지 않는다 */
const jokerSrc=c=>`img/${c.art||Engine.JOKER_ART[c.pi][c.id===49?1:0]}.webp`;   // 그림이 안 적힌 패 = 예전 버전에서 치던 판
const jokerPics=[];
function loadJokers(){for(const a of Object.values(Engine.JOKER_ART).flat()){const i=new Image();i.src=`img/${a}.webp`;jokerPics.push(i)}}
function cardHTML(c,cls=''){
  if(c.t==='dummy')return `<div class="card dummy ${cls}" data-id="${c.id}">뒤집기<br>한 장</div>`;
  if(c.bonus)return `<div class="card f ${cls}" data-id="${c.id}" title="보너스 ${c.pi===3?'쓰리피':'쌍피'}"><img class="art" src="${jokerSrc(c)}" alt="보너스 ${c.pi===3?'쓰리피':'쌍피'}" decoding="sync" draggable="false"></div>`;
  const tip=MONTH[c.m].n+' '+(c.t==='g'?(c.s==='bi'?'비광':'광'):c.t==='y'?(c.s==='godori'?'고도리':c.s==='gukjin'?'국진':'열끗'):c.t==='t'?({hong:'홍단',cheong:'청단',cho:'초단',bi:'띠'}[c.s]):(c.pi===2?'쌍피':'피'));
  return `<div class="card f ${cls}" data-id="${c.id}" title="${tip}"><svg class="art" aria-label="${tip}"><use href="#hw${c.id}" width="100%" height="100%"/></svg></div>`;
}

/* ---------- 판 ---------- */
function capHTML(caps){
  const G={g:[],y:[],t:[],p:[]};caps.forEach(c=>G[c.t].push(c));
  G.p.sort((a,b)=>b.pi-a.pi);
  const lab={g:'광',y:'열끗',t:'띠',p:'피'};
  const cnt={g:G.g.length,y:G.y.length,t:G.t.length,p:G.p.reduce((a,c)=>a+c.pi,0)};
  const r=calc(caps),pt={g:r.gp,y:r.yp,t:r.tp,p:r.pp},sh={g:'광',y:'열',t:'띠',p:'피'};
  return ['g','y','t','p'].map(k=>`<div class="cg ${k}" data-n="${G[k].length}">${G[k].length?G[k].map(c=>cardHTML(c)).join('')+`<b class="cnt">${sh[k]} ${cnt[k]}${pt[k]?`<i>${pt[k]}점</i>`:''}</b>`:`<div class="ph">${lab[k]}</div>`}</div>`).join('');
}
/* 먹은 패가 자리에 꼭 맞게 겹치는 간격을 정한다 (자리가 남으면 넓게, 많아지면 좁게) */
function fitCaps(box){
  if(!box.querySelectorAll||!box.clientWidth)return;
  const cg=[...box.querySelectorAll('.cg')],one=box.querySelector('.cg');if(!one)return;
  const cw=one.offsetHeight/1.6;let used=0,u=0;
  cg.forEach(g=>{const n=+g.dataset.n;used+=n?cw:cw*.72;u+=Math.max(0,n-1)*(g.classList.contains('p')?.62:1)});
  const free=box.clientWidth-used-cw*.42*3-cw*.4,st=u?Math.max(6,Math.min(cw*1.03,free/u)):cw;
  box.style.setProperty('--st',st+'px');box.style.setProperty('--sp',Math.max(5,st*.62)+'px');
}
/* 바닥 패: 많아지면 한 줄 또는 두 줄에 들어가도록 줄인다 */
function fitFloor(f){
  if(!f.querySelectorAll||!f.clientWidth)return;
  f.style.removeProperty('--fw');
  const gs=[...f.querySelectorAll('.fg')],c=f.querySelector('.card');if(!c)return;
  const fw=c.offsetWidth,W=f.clientWidth-4,H=f.clientHeight-4;
  const w=gs.map(g=>1+(g.querySelectorAll('.card').length-1)*.4),sum=w.reduce((a,b)=>a+b,0)+.24*(gs.length-1);
  const s1=W/(sum*fw),s2=Math.min((H-4)/(3.2*fw),W*2/((sum+1.6)*fw)),k=Math.min(1,Math.max(s1,s2));
  if(k<1)f.style.setProperty('--fw',fw*k*.99+'px');
}
function fit(){fitCaps($('#oppCap'));fitCaps($('#myCap'));fitFloor($('#floor'))}
function infoHTML(p){
  const {S,isAI,names,mode,stake}=ctx(),far=mode===2&&p===1&&!TEST;
  const r=calc(S.cap[p]),tg=[];
  if(S.go[p])tg.push(S.go[p]+'고'+(S.go[p]>=3?' ×'+2**(S.go[p]-2):''));
  if(S.mult[p]>1)tg.push('흔들·폭탄 ×'+S.mult[p]);
  if(S.ppeokN&&S.ppeokN[p])tg.push('뻑'+S.ppeokN[p]);
  if(S.turn===p&&(isAI(p)||far)&&!S.over)tg.push('생각 중…');
  /* 피박·광박 위험: 상대 5점 이상 & 내 피 1~7장 / 상대 광 3장 이상 & 내 광 0장 */
  const ro=calc(S.cap[1-p]),myPi=S.cap[p].reduce((a,c)=>a+(c.t==='p'?c.pi:0),0),wb=[];
  if(ro.total>=5&&myPi>=1&&myPi<=7)wb.push('피박위험');
  if(ro.gN>=3&&r.gN===0)wb.push('광박위험');
  const mn=Money.get(mode,p),db=p===0?Money.debt():0;if(db)tg.push('빚 '+Money.fmt(db));
  if(far&&Net.versus())tg.push('내가 '+Net.versus());
  return `<div class="l1"><span class="nm${names()[p].length>8?' long':''}">${names()[p]}</span><span class="sc">${r.total}<span>점</span></span></div><div class="mn${mn<stake*20?' low':''}">${Money.fmt(mn)}</div>`+
    `<div class="tg">${wb.map(t=>`<b class="wb">${t}</b>`).join('')}${tg.join(' · ')}</div>`;
}
function render(){
  const {S,waiting,isAI,viewer,names,mode,isAuto}=ctx();
  if(!S)return;
  autoLab();
  Hooks.emitSync('beforeRender',{});
  const v=viewer(),o=1-v;
  for(const [id,q] of [['#oppChar',o],['#meChar',v]]){
    const oc=$(id);if(!oc||!oc.querySelector)continue;
    const ch=charOf(q),im=oc.querySelector('img');oc.hidden=false;
    const src=id==='#meChar'&&ch.back||ch.img;   // 나는 뒷모습, 뒷모습 그림이 없으면 앞모습
    if(id==='#meChar')oc.classList.toggle('front',!ch.back);
    if(im.getAttribute('src')!==src){im.src=src;im.alt=ch.n}
    oc.classList.toggle('turn',S.turn===q&&!S.over);
  }
  const mn=nick('nick')||charOf(v).n;$('#meName').textContent=mn;$('#meName').className=mn.length>9?'long two':mn.length>6?'long':'';
  $('#oppHand').innerHTML=S.hands[o].map(()=>'<div class="card back"></div>').join('');
  $('#oppCap').innerHTML=capHTML(S.cap[o]);
  $('#myCap').innerHTML=capHTML(S.cap[v]);
  const myTurn=waiting&&S.turn===v&&!isAI(v);
  const can=c=>c.t!=='dummy'&&S.floor.some(f=>f.m===c.m),anyCan=myTurn&&S.hands[v].some(can);
  $('#myHand').innerHTML=S.hands[v].map(c=>{
    let cls='';
    if(myTurn&&can(c))cls+=' mt';
    else if(anyCan&&c.t!=='dummy'&&!c.bonus)cls+=' no';
    if(sel===c.id)cls+=' sel';
    return cardHTML(c,cls);
  }).join('');
  $('#myHand').classList.toggle('active',myTurn);
  const groups=[],idx={};
  S.floor.forEach(c=>{if(!(c.m in idx)){idx[c.m]=groups.length;groups.push([])}groups[idx[c.m]].push(c)});
  /* 조커: 싸인 것은 뻑 더미에, 방금 뒤집은 것은 낸 패 위에 얹는다 (낸 패가 없으면 따로) */
  const jk=groups.map(g=>((S.stuck||{})[g[0].m]||[]).slice()),held=S.held||[];
  if(held.length){const i=S.last?idx[S.last.m]:undefined;if(i!==undefined)jk[i].push(...held);else{groups.push(held);jk.push([])}}
  const sc=sel!=null?S.hands[v].find(c=>c.id===sel):null,hm=sc?sc.m:-1;
  $('#floor').innerHTML=groups.map((g,i)=>`<div class="fg${g[0].m===hm?' hl':''}${myTurn&&S.hands[v].some(c=>c.t!=='dummy'&&c.m===g[0].m)?' can':''}" data-m="${g[0].m}">${S.ppeok.has(g[0].m)&&g.length===3?'<b class="pk">뻑</b>':''}${g.concat(jk[i]).map(c=>cardHTML(c,c===S.flipped||c===S.last?'new':'')).join('')}</div>`).join('');
  $('#pileN').textContent='남은 패 '+S.pile.length;
  $('#pile').style.visibility=S.pile.length?'visible':'hidden';
  $('#oppInfo').innerHTML=infoHTML(o);$('#myInfo').innerHTML=infoHTML(v);
  $('#oppInfo').classList.toggle('turn',S.turn===o&&!S.over);
  $('#myInfo').classList.toggle('turn',S.turn===v&&!S.over);
  $('#meRow').classList.toggle('turn',S.turn===v&&!S.over);
  fit();
  const tb=$('#turnBadge'),N=names();
  if(S.over){tb.textContent='';tb.className=''}
  else if(S.turn===v&&isAuto()){tb.textContent='자동 치는 중';tb.className='me'}
  else if(S.turn===v){tb.textContent='내 차례';tb.className='me'}
  else{tb.textContent=(N[o].length>8?'상대':N[o])+' 차례';tb.className='op'}
  Hooks.emitSync('afterRender',{});
}

/* ---------- 상대 말풍선·몸짓 (1인용) ---------- */
let sayT=0,moodT=0;
function say(key,mood,ms=2300){
  if(TEST)return;
  const L=curChar()[key],b=$('#oppSay'),oc=$('#oppChar');if(!L)return;
  b.hidden=true;void b.offsetWidth;b.textContent=L[Math.random()*L.length|0];b.hidden=false;
  clearTimeout(sayT);sayT=setTimeout(()=>{b.hidden=true},ms);
  if(mood){oc.classList.remove('joy','mad');void oc.offsetWidth;oc.classList.add(mood);clearTimeout(moodT);moodT=setTimeout(()=>oc.classList.remove('joy','mad'),1600)}
}
let meT=0;
function meMood(m){
  if(TEST)return;
  const e=$('#meChar');e.classList.remove('joy','mad');void e.offsetWidth;e.classList.add(m);clearTimeout(meT);meT=setTimeout(()=>e.classList.remove('joy','mad'),1600);
}
const josa=(w,a,b)=>{const c=w.charCodeAt(w.length-1)-0xAC00;return c>=0&&c<11172&&c%28?a:b};
function hush(){clearTimeout(sayT);$('#oppSay').hidden=true;for(const i of ['#oppChar','#meChar'])$(i).classList.remove('joy','mad')}
function bindTalk(){
  Hooks.on('deal',()=>{say('hi')});
  Hooks.on('turnStart',d=>{if(d.player===1&&Math.random()<.14)say('think','',1500)});
  Hooks.on('special',d=>{
    const me=d.player===1;
    if(d.kind==='뻑'){if(!me)meMood('mad');return say(me?'oops':'tease',me?'mad':'joy')}
    if(!me&&d.kind!=='보너스')meMood('joy');
    if(d.kind==='보너스'&&Math.random()<.6)return;
    say(me?'good':'bad',me?'joy':'mad');
  });
  Hooks.on('goDeclared',d=>{say(d.player===1?'go':'yougo',d.player===1?'joy':'')});
  Hooks.on('gameEnd',d=>{meMood(d.result.w===0?'joy':'mad');const w=d.result.w===1,b=d.pay&&d.pay.bust;say(w?(b?'youbroke':'win'):(b?'broke':'lose'),w?'joy':'mad',4000)});
}
/* ---------- 먹은 패 크게 보기 ---------- */
function openCaps(top){
  const {S,viewer,names,mode}=ctx();if(!S)return;
  const p=top?1-viewer():viewer(),cs=S.cap[p],ot=S.cap[1-p],r=calc(cs);
  const G=k=>cs.filter(c=>c.t===k),piN=cs.reduce((a,c)=>a+(c.t==='p'?c.pi:0),0);
  const set=(n,f)=>{const a=cs.filter(f).length,b=ot.filter(f).length;return `<span class="${a===3?'on':b?'x':a===2?'near':''}">${n} ${a}/3</span>`};
  const row=(k,n,cnt,pt)=>`<div><h4>${n} ${cnt}장<small>${pt}점</small></h4><div class="cs">${G(k).sort((a,b)=>b.pi-a.pi).map(c=>cardHTML(c)).join('')||'<small>아직 없어요</small>'}</div></div>`;
  panel(`<div class="shd"><h2>${p===0?'내가':names()[p]+josa(names()[p],'이','가')} 먹은 패 · ${r.total}점</h2><button type="button" class="sbtn gray" data-close>닫기</button></div>
<div class="sets">${set('고도리',c=>c.s==='godori')}${set('홍단',c=>c.s==='hong')}${set('청단',c=>c.s==='cheong')}${set('초단',c=>c.s==='cho')}</div>
<div class="cv">${row('g','광',r.gN,r.gp)}${row('y','열끗',G('y').length,r.yp)}${row('t','띠',r.tN,r.tp)}${row('p','피',piN,r.pp)}</div>`,[],'wide');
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
  closePanel();noteOff();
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
const won=n=>Money.fmt(n*ctx().stake);
/* 이벤트 판의 고·스톱: 지금 스톱하면 퀘스트 보상을 받는지 */
function questLine(S,p){
  const q=Quest.of(S);if(!q)return '';
  const ok=Quest.done(S,p),r=Quest.reward(q);
  return `<p class="gsl">퀘스트 ${q.name} ${ok?`<b>달성! ${r}</b>`:Quest.blocked(S,p)?'이제 못 채워요':q.go?`→ 고 하고 이기면 <b>${r}</b>`:`${Quest.count(S,p)}/${q.goal} → 채우고 이기면 <b>${r}</b>`}</p>`;
}
function askGo(sc,goN){
  const {S,names,nag,mode}=ctx(),p=S.turn,o=1-p,N=names();
  const nx=goN+1,opp=calc(S.cap[o]).total;
  let stop=null;try{stop=Engine.settle(S,p,{nag}).fin}catch(e){}
  const fs=stop!=null?stop:sc,lim=Money.limit(mode),capped=fs*ctx().stake>=lim,allin=lim===Money.get(mode,o);
  const add=nx>=3?`${nx}고: 점수 <b>×${2**(nx-2)}</b> (+${nx}점 포함)`:`${nx}고: <b>+${nx}점</b>`;
  const left=S.hands[p].length;
  const warn=opp>=5?`상대가 벌써 ${opp}점! 고 했다가 상대가 나면 <b>고박</b> — 내가 ×2로 물어요.`:`고 했다가 상대가 먼저 나면 <b>고박</b> — 상대 점수 ×2를 내가 물어요.`;
  return ask(`<h2>${sc}점! 고? 스톱?</h2>
<div class="gs"><div>지금 내 점수<b>${sc}점</b>${S.go[p]?`<small>${S.go[p]}고 중</small>`:'<small>&nbsp;</small>'}</div><div>스톱하면<b>${stop!=null?stop:sc}점</b><small>${capped?'+'+Money.fmt(lim)+(allin?' 올인!':' 한도'):'+'+won(fs)}</small></div><div class="opp">${N[o]} 점수<b>${opp}점</b><small>남은 패 ${left}장</small></div></div>
${questLine(S,p)}<p class="gsl">고 하면 → ${add}</p><div class="warn${opp>=5?' hi':''}">⚠ ${warn}</div>`,
    [{t:`고! (${nx}고)`,v:true,cls:'red'},{t:'스톱',v:false}]);
}
/* 네트워크: 끊긴 사이 컴퓨터가 대신 골랐으면 열려 있던 질문을 닫는다 */
function dropAsk(){const m=$('#modal');m.className='hide';m.innerHTML='';m.onclick=null}
function askGukjin(ch,N){
  N=fixN(N);
  const who=N[ch.holder],win=ch.holder===ch.pi.w;
  const line=r=>`${r.fin}점${r.pibak?' · 피박':''}${r.meong?' · 멍따':''}`;
  return ask(`<h2>🍶 9월 국진</h2><p>${who}님, 국진을 어떻게 셀까요? (${win?'이긴 쪽':'진 쪽'})</p><p>열끗으로: <b>${line(ch.yeol)}</b><br>쌍피로: <b>${line(ch.pi)}</b></p>`,
    [{t:'열끗',v:'yeol',cls:ch.best==='yeol'?'':'gray'},{t:'쌍피',v:'pi',cls:ch.best==='pi'?'':'gray'}]);
}
function countUp(el,to){
  if(TEST||!el||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const t0=performance.now(),D=900,sign=el.dataset.sign||'';
  const f=t=>{const k=Math.min(1,(t-t0)/D),v=Math.round(to*(1-Math.pow(1-k,3)));el.firstChild.nodeValue=sign+(el.dataset.won?Money.fmt(v*1e4):v);if(k<1)requestAnimationFrame(f)};
  requestAnimationFrame(f);
}
/* 이번 판에서 받은 상패 */
function newsHTML(){const f=TEST?[]:Hall.news();return f.length?` <div class="nb">🏅 새 상패 ${f.length>1?f.length+'개':`‘${f[0]}’`}</div>`:''}
function questNote(res){
  const r=res.quest,q=Quest.of({quest:r});if(!q)return '';
  return r.ok?` <div class="nb">🎯 퀘스트 달성! ${Quest.reward(q)}</div>`:`<div class="tot">퀘스트 실패 · ${q.name} ${r.n}/${q.goal}</div>`;
}
function showResult(res,N,pay,mode){
  N=fixN(N);
  const {w}=res,lose=w===1,who=N[1],ch=curChar();
  const title=w===0?(pay.bust?`${who} 파산!`:'이겼어요! 🎉'):(pay.bust?'파산했어요':'졌어요 😢');
  const sign=lose?'-':'+';
  const isBest=lastBest&&lastBest.fin===res.fin&&!lose;
  const mulX=res.mul.map(x=>'×'+x[1]).join(' ');
  const tbl=`<table class="res">${res.rows.map(x=>`<tr><td>${x[0]}</td><td>${x[1]}점</td></tr>`).join('')}`+
    (res.mul.length?`<tr class="sum"><td>기본 점수</td><td>${res.base}점</td></tr>${res.mul.map(x=>`<tr class="mul"><td>${x[0]}</td><td>×${x[1]}</td></tr>`).join('')}`:'')+
    `<tr class="eq"><td>${res.mul.length?`${res.base} ${mulX} =`:'최종'}</td><td>${res.fin}점</td></tr></table>`;
  const L=ch[lose?(pay.bust?'youbroke':'win'):(pay.bust?'broke':'lose')];
  const face=`<div class="rsC"><p>${L[0]}</p><img src="${ch.img}" alt="${ch.n}"></div>`;
  const html=`<div class="rs${face?' ch':''}">${face}<div class="rsL"><h2>${title}</h2><div class="big m${lose?' lose':''}" data-sign="${sign}" data-won="1">${sign}${Money.fmt(pay.pay)}</div><div class="won${lose?' lose':''}">${res.fin}점 × ${Money.fmt(pay.stake)}</div>${pay.bust?'<div class="ai">올인</div>':pay.capped?`<div class="ai lim">판 한도 ${Money.fmt(pay.pay)}</div>`:''}${isBest?' <div class="nb">🏆 최고 점수!</div>':''}${questNote(res)}${newsHTML()}</div>`+
    `<div class="rsR">${tbl}<div class="tot">남은 돈 · ${N[0]} <b>${Money.fmt(Money.get(mode,0))}</b><br>${N[1]} <b>${Money.fmt(Money.get(mode,1))}</b>${mode===2?`<br>${N[1]}님과 내 전적 <b>${Net.versus()}</b>`:''}${pay.repay?`<br>빚 갚음 <b>-${Money.fmt(pay.repay)}</b> · ${Money.debt()?'남은 빚 '+Money.fmt(Money.debt()):'다 갚았어요! 🎉'}`:''}</div>${!TEST&&!Game.leaving()&&!(pay.bust&&lose)&&(Money.canIn()||Money.canOut())?'<button type="button" class="sbtn gold" data-vault>🔐 금고</button>':''}</div></div>`;
  const next=!pay.bust||(mode===2&&!lose)?'다음 판':!lose?`${ch.n} 어쩌나…`:'이제 어쩌지…';
  const pr=ask(html,!TEST&&Game.leaving()?[{t:'로비로',v:0}]:[{t:next,v:1,cls:pay.bust&&lose?'red':''},{t:'메뉴',v:0,cls:'gray'}],false,'wide');
  const vb=TEST?null:$('#modal [data-vault]');if(vb)vb.onclick=e=>{e.stopPropagation();openVault()};
  if(!TEST)setTimeout(()=>countUp($('#modal .big'),pay.pay/1e4),60);
  return pr;
}
const showNagari=nag=>ask(`<h2>나가리</h2><p>아무도 점수를 내지 못했어요.<br>다음 판은 점수가 <b>×${2**nag}</b> 입니다.</p>`,!TEST&&Game.leaving()?[{t:'로비로',v:0}]:[{t:'다음 판',v:1},{t:'메뉴',v:0,cls:'gray'}]);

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
  const D=Settings.data;D.t1=[0,0];D.t2=[0,0];D.friends=[];const k=Money.reset();D.hall=null;Hall.badge();return k;
}

/* ---------- 설정 ---------- */
const ON=[[true,'켬'],[false,'끔']];
const OPTS=[
  ['stake','판돈 (1점당)','다음 판부터 적용',Money.STAKES],
  ['aiLevel','컴퓨터 난이도','바로 적용',[['easy','쉬움'],['normal','보통'],['hard','어려움']]],
  ['joker','조커(보너스패)','2장: 쌍피 2 · 3장: +쓰리피',[[0,'없음'],[2,'2장'],[3,'3장']]],
  ['jokerSteal','조커 먹으면 피 뺏기','오리지널: 뺏지 않음',[[true,'뺏기'],[false,'오리지널']]],
  ['speedMode','스피드 모드','애니메이션·대기 짧게',ON],
  ['view','화면 방향','자동: 휴대폰을 돌리는 대로',[['auto','자동'],['land','가로'],['port','세로']]],
  ['sfx','효과음','',ON],
  ['voice','음성','쪽·뻑·고 외침',ON],
  ['bgm','배경음악','',ON],
];
const SOUNDS=['sfx','voice','bgm'];
const soundOn=()=>SOUNDS.some(k=>Settings.get(k));
function setOpt(k,v){
  Settings.set(k,v);
  if(SOUNDS.includes(k)){const on=soundOn();if(Settings.get('snd')!==on)Settings.set('snd',on)}
  sndLab();if(k==='stake')stakeSeg();if(k==='view'){turn();fullscreen(true)}
}
const segHTML=(k,l,vals)=>`<div class="seg" role="group" aria-label="${l}" data-k="${k}">${vals.map(([v,t])=>`<button type="button" data-v='${JSON.stringify(v)}' aria-pressed="${Settings.get(k)===v}">${t}</button>`).join('')}</div>`;
function stakeSeg(){const e=$('#mStake');if(e)e.innerHTML='<span>1점당</span>'+segHTML('stake','판돈',Money.STAKES)}
function settingsHTML(){
  const inGame=!!(ctx().S&&$('#menu').style.display==='none');
  const rows=OPTS.filter(o=>o[0]!=='view'||canTurn()).map(([k,l,sub,vals])=>`<div class="so"><div class="lb">${l}${sub?`<small>${sub}</small>`:''}</div>${segHTML(k,l,vals)}</div>`).join('');
  const ch=curChar(),oppRow=`<div class="so"><div class="lb">상대 고르기<small>1인용 컴퓨터 캐릭터</small></div><button type="button" class="pickb" data-pick="settings"><img src="${ch.img}" alt="">${ch.n}</button></div>`;
  const mc=meChar(),meRow=`<div class="so"><div class="lb">내 모습<small>캐릭터·닉네임</small></div><button type="button" class="pickb" data-pickme><img src="${mc.img}" alt="">${nick('nick')||mc.n}</button></div>`;
  return `<div class="shd"><h2>설정</h2><button type="button" class="sbtn gray" data-close>닫기</button></div><div class="sg">${meRow}${oppRow}${rows}<div class="so"><div class="lb">기록 초기화<small>돈·기록·친구 전적·기록실</small></div><div class="rst" id="rstBox"><button type="button" id="rstGo">초기화</button></div></div></div>
<p class="snote">바뀐 설정은 바로 저장됩니다. 판돈·조커·피 뺏기는 ${inGame?'<b>다음 판부터</b>':'새 판부터'} 적용돼요.</p>`;
}
function openSettings(){
  return panel(settingsHTML(),[],'wide');
}
/* 자동 치기 버튼(1인용에서만 보임) */
/* 나가기: 판이 깔렸으면 자동으로 끝까지 치고 나간다 */
function askLeave(){
  if(!Game.playing())return Game.showMenu();
  if(Game.leaving())return note('이 판이 끝나면 로비로 나가요.');
  panel(`<h2>자동으로 치고 나갈까요?</h2><p>패가 깔린 판은 끝까지 쳐야 해요.<br>컴퓨터가 내 패로 이 판을 끝까지 치고 로비로 나가요. <b>고·스톱도 컴퓨터가 정하고, 되돌릴 수 없어요.</b></p><p>앱을 그냥 끄고 돌아오지 않으면 ${Flee.ruleText()}</p>`,[{t:'자동으로 치고 나가기',v:1,cls:'red'},{t:'계속 치기',v:0,cls:'gray'}]).then(v=>{if(v){Game.leaveGame();if(Game.leaving())note('컴퓨터가 이 판을 끝까지 치고 로비로 나가요.')}});
}
/* 단추 없는 기다림 창 */
function wait(t){const m=$('#modal');m.className='';m.onclick=null;m.innerHTML=`<div class="box"><h2>${t}</h2></div>`}
function autoLab(){
  const b=$('#bAuto');if(!b||!b.setAttribute)return;
  const {mode,isAuto}=ctx(),on=isAuto();
  const out=Game.leaving();b.hidden=mode!==1&&!out;b.disabled=out;b.textContent=out?'나가는 중':on?'자동 중':'자동';b.setAttribute('aria-pressed',on);
}
/* 자동 치기 중에는 결과 화면에서도 몇 초 뒤 다음 판으로 넘어간다 */
function autoNext(){
  const box=$('#modal .btns'),nx=box&&box.querySelector('button');if(!nx)return;
  const t0=nx.textContent;let n=5;
  const off=document.createElement('button');off.type='button';off.className='gray';off.textContent='자동 끄기';if(!Game.leaving())box.append(off);
  const stop=()=>{clearInterval(tm);off.remove();if(nx.isConnected)nx.textContent=t0};
  off.onclick=e=>{e.stopPropagation();Game.setAuto(false);autoLab();stop()};
  nx.textContent=`${t0} (${n})`;
  const tm=setInterval(()=>{
    if(!nx.isConnected||!nx.offsetWidth)return clearInterval(tm);
    if(document.hidden||!$('#sheet').classList.contains('hide'))return;
    if(--n<=0){clearInterval(tm);nx.click();return}
    nx.textContent=`${t0} (${n})`;
  },1000);
}
let pickFrom='menu';
/* 내 모습: 캐릭터와 닉네임 */
function openMe(){
  const cur=meChar().id,op=curChar().id;
  return panel(`<div class="shd"><h2>내 모습</h2>${nickBox(openMe)}<button type="button" class="sbtn" data-medone>완료</button></div>${nickTip()}<div class="pk-grid">${CHARS.map(c=>`<button type="button" data-me="${c.id}" aria-pressed="${c.id===cur}" ${c.id===op?'disabled':''}><img src="${c.img}" alt="">${c.id===op?'지금 상대':c.n}</button>`).join('')}</div>`,[],'wide');
}
/* 닉네임: 처음 정할 때(또는 짧거나 남과 겹쳐서 다시 정할 때)는 무료, 그다음부터는 Money.NICKFEE */
let nickBack=null;
const nickFree=()=>!!Settings.data.nickFree||!!Net.nameBad();
const FEE=()=>Money.fmt(Money.NICKFEE);
const nickIn=v=>`<label class="nick">닉네임<input id="nk1" maxlength="8" autocomplete="off" enterkeyhint="done" placeholder="세 글자 이상" value="${v}"></label>`;
function nickBox(back){
  nickBack=back;
  return nickFree()?nickIn(nick('nick')):`<div class="nick"><b>${nick('nick')}</b><button type="button" class="sbtn gray" data-renick>닉네임 바꾸기</button></div>`;
}
const nickTip=()=>nickFree()?`<p class="ntip">지금 정하는 닉네임은 <b>무료</b>예요. 나중에 바꾸면 ${FEE()}이 들어요.</p>`:'';
function saveNick(v){Settings.data.nickFree=false;Settings.set('nick',clean(v));refreshWho()}
const ro=w=>{const c=w.charCodeAt(w.length-1)-0xAC00;if(c<0||c>11171)return '(으)로';const f=c%28;return f&&f!==8?'으로':'로'};
function nickMsg(t){let e=$('#sheet .nmsg');if(!e){e=document.createElement('p');e.className='nmsg';e.setAttribute('role','alert');const h=$('#sheet .shd');h?h.after(e):$('#sheet .box').prepend(e)}e.textContent=t}
function meDone(){
  const i=$('#nk1');
  if(i&&clean(i.value)){
    const v=clean(i.value),bad=Net.nameBad(v);if(bad)return nickMsg(bad);
    if(v!==nick('nick')||Settings.data.nickFree){saveNick(v);note(`닉네임을 '${v}'${ro(v)} 정했어요.`)}
  }
  closePanel(0);
}
/* 돈 내고 닉네임 바꾸기 */
function openNick(){
  const back=nickBack,cur=nick('nick'),me=Money.get(1,0),lack=Money.lack(Money.NICKFEE);
  const go=()=>{closePanel(0);back&&back()};
  const head=`<div class="shd"><h2>닉네임 바꾸기</h2><button type="button" class="sbtn gray" id="nkNo">돌아가기</button></div>`;
  if(online()){panel(`${head}<p>친구와 치는 동안에는 닉네임을 바꿀 수 없어요.<br>방에서 나온 뒤에 바꿔 주세요.</p>`,[],'wide');$('#nkNo').onclick=go;return}
  if(lack){panel(`${head}<p>닉네임을 바꾸려면 <b>${FEE()}</b>이 들어요.<br>지금 내 돈은 <b>${Money.fmt(me)}</b>이에요. ${Money.vaultNet(Money.canOut())>=lack?'금고에서 돈을 꺼내면':`<b>${Money.fmt(lack)}</b>을 더 따면`} 바꿀 수 있어요.</p><p class="ntip">돈을 내고도 1만원은 남아 있어야 해요.</p>`,[],'wide');$('#nkNo').onclick=go;return}
  panel(`${head}<div class="nkp"><p>지금 닉네임 <b>${cur}</b></p>${nickIn('').replace('>닉네임<','>새 닉네임<')}<p>내 돈 ${Money.fmt(me)} → 바꾼 뒤 <b>${Money.fmt(me-Money.NICKFEE)}</b></p><button type="button" class="sbtn" id="nkPay">${FEE()} 내고 바꾸기</button></div>`,[],'wide');
  $('#nkNo').onclick=go;
  const b=$('#nkPay');
  b.onclick=async()=>{
    const v=clean($('#nk1').value),bad=Net.nameBad(v);
    if(bad)return nickMsg(bad);
    if(v===cur)return nickMsg('지금 쓰는 닉네임과 같아요. 돈은 내지 않았어요.');
    b.disabled=true;b.textContent='확인하는 중…';
    const r=await Net.checkName(v);
    if(!b.isConnected)return;                    // 기다리는 동안 창을 닫았으면 바꾸지 않고 돈도 내지 않는다
    b.disabled=false;b.textContent=`${FEE()} 내고 바꾸기`;
    if(r==='taken')return nickMsg(`'${v}' 닉네임은 다른 사람이 쓰고 있어요. 돈은 내지 않았어요.`);
    if(!Money.pay(Money.NICKFEE))return openNick();
    saveNick(v);go();note(`'${v}'${ro(v)} 바꿨어요. ${FEE()}을 내서 ${Money.fmt(Money.get(1,0))} 남았어요.`);
  };
}
/* 금고. 판을 치는 중에는 판 한도가 흔들리므로 열지 않는다 */
function openVault(){
  const m=Money,u=m.fmt(m.VUNIT),menu=$('#menu').style.display!=='none';
  if(Game.playing()||Flee.live()||(menu&&online()))return note('금고는 판이 끝난 뒤에 열 수 있어요.');
  const p=panel(`<div class="shd"><h2>🔐 금고</h2><button type="button" class="sbtn gray" data-close>닫기</button></div><div class="vw"><div>${VaultArt.html(m.canOut())}<p class="ntip">금고에 넣은 돈은 판에서 져도 잃지 않아요. 넣을 때는 공짜, 꺼낼 때는 수수료 10%를 떼요.</p></div><div class="vt"></div></div>`,[],'wide');
  const draw=msg=>{
    const i=m.canIn(),o=m.canOut(),b=(n,t,off)=>`<button type="button" class="sbtn${n<0?' out':''}" data-n="${n}" ${off?'disabled':''}>${t}</button>`;
    $('#sheet .vt').innerHTML=`<div class="vb"><div>내 돈<b>${m.fmt(m.get(1,0))}</b></div><div class="in">금고<b>${m.fmt(m.vault())}</b></div></div>
<div class="vg">${b(1,u+' 넣기<small>수수료 없음</small>',!i)}${b(-1,u+` 꺼내기<small>수수료 떼고 ${m.fmt(m.vaultNet(1))}</small>`,!o)}${i>1?b(i,`한꺼번에 넣기<small>${m.fmt(i*m.VUNIT)}</small>`):'<i></i>'}${o>1?b(-o,`모두 꺼내기<small>수수료 떼고 ${m.fmt(m.vaultNet(o))}</small>`):'<i></i>'}</div>
<p class="vm" role="status">${msg||(i?'':`내 돈이 ${m.fmt(m.VMIN)} 이상이면 넣을 수 있어요.`)}</p>`;
  };
  draw();VaultArt.open($('#sheet .vs'));
  $('#sheet .vt').onclick=e=>{
    const b=e.target.closest('button[data-n]'),n=b&&+b.dataset.n;if(!n)return;
    const ok=m.moveVault(n);draw(ok?`${n>0?`${m.fmt(n*m.VUNIT)}을 금고에 넣었어요`:`수수료 ${m.fmt(m.vaultFee(-n))} 떼고 ${m.fmt(m.vaultNet(-n))} 받았어요`} ✓`:'');
    if(ok)VaultArt.move($('#sheet .vs'),n,m.canOut());
    const f=$(`#sheet .vt button[data-n="${n>0?1:-1}"]`);if(f&&!f.disabled)f.focus();
    vaultBtn();if(menu)menuRecords();
    const r=$('#modal .tot b');if(r)r.textContent=m.fmt(m.get(1,0));   // 결과 화면의 '남은 돈'
    if(ctx().S)render();
  };
  return p;
}
function vaultBtn(){const b=$('#mVault');if(b)b.innerHTML=`🔐 금고<small>${Money.vault()?Money.fmt(Money.vault()):'비어 있음'}</small>`}
/* 화면 위쪽에 잠깐 뜨는 안내 */
let noteT=0;
const noteOff=()=>$('#note').classList.remove('on');   // 다른 창이 뜨면 지난 안내는 치운다
function note(t){const e=$('#note');e.textContent=t;e.classList.add('on');clearTimeout(noteT);noteT=setTimeout(()=>e.classList.remove('on'),4200)}
/* 이름이나 모습이 바뀌면 보이는 곳을 모두 새로 그린다 */
function refreshWho(){oppBtn();if($('#menu').style.display!=='none')menuRecords();if(ctx().S)render()}
/* 마침 화면의 캐릭터: 열 때마다 새 그림으로 바꿔 넣고, 글자와 함께 바로 그리게 한다. 못 받으면 한 번 더 받는다 */
function byePic(b){
  const i=new Image(),u=meChar().img;i.alt='';i.decoding='sync';
  i.onerror=()=>{i.onerror=null;i.src=u+'?r='+Date.now()};
  i.src=u;b.querySelector('img').replaceWith(i);
}
/* 게임 끝내기: 앱 창을 닫아 보고, 브라우저가 막으면 마침 화면을 보여 준다 */
async function exitGame(){
  /* 아이패드·아이폰은 어차피 손으로 쓸어 올려야 꺼지므로, 묻지 않고 바로 마침 화면으로 */
  if(!IOS&&!await panel('<h2>게임을 끝낼까요?</h2><p>돈과 기록은 저장되어 있어요.</p>',[{t:'끝내기',v:1,cls:'red'},{t:'계속하기',v:0,cls:'gray'}]))return;
  try{Sound.bgm(null)}catch(e){}
  const b=$('#bye');byePic(b);
  b.querySelector('p').innerHTML=`${nick('nick')?nick('nick')+'님, ':''}남은 돈 <b>${Money.fmt(Money.get(1,0))}</b>${Money.vault()?` · 금고 <b>${Money.fmt(Money.vault())}</b>`:''}`;$('#byEnd').disabled=false;
  if(IOS){
    $('#byEnd').hidden=true;b.classList.add('ios');
    b.querySelector('p').innerHTML+=`<br>${IPAD?'아이패드':'아이폰'}에서는 게임이 스스로 꺼질 수 없어요.<br>화면 <b>맨 아래에서 위로 쓸어 올리면</b> 나가져요.<br><small>홈 버튼이 있으면 홈 버튼을 누르세요.</small>`;
  }
  b.hidden=false;
  try{if(document.fullscreenElement)await document.exitFullscreen()}catch(e){}
  if(IOS)return;   // 여기서 window.close 를 부르면 꺼지지도 않으면서 사파리가 그림 받기와 그리기를 멈춘다
  try{await Promise.race([b.querySelector('img').decode(),sleep(1500)])}catch(e){}   // 안 꺼질 때를 위해 그림부터 받고 닫는다
  if(b.hidden)return;
  try{window.close()}catch(e){}
}
/* 게임 종료 버튼. 휴대폰이 스스로 닫는 것을 막으면 한 번에 나가는 방법을 알려 준다 */
async function endApp(){
  $('#byEnd').disabled=true;
  try{if(document.fullscreenElement)await document.exitFullscreen()}catch(e){}   // 아래쪽 뒤로·홈 버튼이 보이게
  try{window.close()}catch(e){}
  setTimeout(()=>{$('#bye p').innerHTML=HOVER?'브라우저가 스스로 닫는 것을 막아 놨어요.<br>창의 <b>✕</b>를 눌러 주세요.':'휴대폰이 앱이 스스로 꺼지는 것을 막아 놨어요.<br>화면 맨 아래 <b>〈 뒤로 버튼</b>을 누르면 꺼져요.';$('#byEnd').disabled=false},600);
}
function openPicker(from){
  pickFrom=from;const cur=curChar().id;
  return panel(`<div class="shd"><h2>상대 고르기</h2><button type="button" class="sbtn gray" data-close>닫기</button></div><div class="pk-grid">${CHARS.map(c=>`<button type="button" data-opp="${c.id}" aria-pressed="${c.id===cur}" ${c.id===meChar().id?'disabled':''}><img src="${c.img}" alt="">${c.id===meChar().id?'내 캐릭터':c.n}${Money.trophies()[c.id]?`<i class="tro" title="${c.item[1]}">${c.item[0]}</i>`:''}</button>`).join('')}</div>`,[],'wide');
}
const pickOpp=()=>openPicker('event');   // 고르면 1, 닫으면 0
function oppBtn(){const b=$('#mOpp');if(!b)return;const ch=curChar();b.innerHTML=`<img src="${ch.img}" alt=""><span>상대<small>${ch.n}</small></span>`;
  const m=meChar();$('#mMe').innerHTML=`<img src="${m.img}" alt=""><span>나<small>${nick('nick')||m.n}</small></span>`}
/* 내 캐릭터 바꾸기. 1인용 상대와 겹치면 상대를 바꾼다 */
function setMe(id){
  const was=meChar().id;if(!online()&&curChar().id===id)Settings.set('opp',was!==id?was:id%CHARS.length+1);
  Settings.set('me',id);
}
function settingsClick(e){
  if(e.target.closest('[data-close]'))return closePanel(0);
  if(e.target.closest('[data-medone]'))return meDone();
  if(e.target.closest('[data-renick]'))return openNick();
  {
    const pk=e.target.closest('[data-pick]');
    if(pk){openPicker(pk.dataset.pick);return}
    if(e.target.closest('[data-pickme]')){openMe();return}
    const mb=e.target.closest('[data-me]');
    if(mb){setMe(+mb.dataset.me);mb.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===mb));refreshWho();return}
    const op=e.target.closest('[data-opp]');
    if(op){Settings.set('opp',+op.dataset.opp);oppBtn();
      if($('#menu').style.display!=='none')menuRecords();
      if(ctx().S)render();
      if(pickFrom==='settings')openSettings();else closePanel(1);return}
    const b=e.target.closest('.seg button');
    if(b){const k=b.parentNode.dataset.k,v=JSON.parse(b.dataset.v);setOpt(k,v);
      b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));return}
    const box=$('#rstBox');if(!box)return;
    if(e.target.id==='rstGo'){box.innerHTML='<span>'+(Money.vault()?`<b>금고에 있는 ${Money.fmt(Money.vault())}도 없어져요.</b> `:'')+{free:'돈도 1,000만원으로 돌아가요.',refill:`돈이 1,000만원이 되고, 오늘 충전 1번을 써요(지금 ${Money.left()}번 남음).`,keep:'오늘 충전을 다 써서 돈과 빚은 그대로예요. 기록만 지워요.'}[Money.resetKind()]+' 지울까요?</span><button type="button" id="rstYes">지우기</button><button type="button" class="gray" id="rstNo">취소</button>';$('#rstNo').focus()}
    else if(e.target.id==='rstNo'){box.innerHTML='<button type="button" id="rstGo">초기화</button>'}
    else if(e.target.id==='rstYes'){const k=resetRecords();box.innerHTML=`<span>${k==='keep'?'기록을 지웠어요. 돈은 그대로예요 ✓':'초기화했어요 ✓'}</span>`;if($('#menu').style.display!=='none')menuRecords()}
  }
}
let sndLab=()=>{};

/* ---------- 메뉴·버튼 ---------- */
function recCard(title,sub,T,N,st,mode){
  const money=p=>`<span class="money pos">${Money.fmt(Money.get(mode,p))}</span>`,ms=Money.stats();
  const done=st.w[0]+st.w[1],rate=done?Math.round(st.w[0]/done*100)+'%':'-';
  const cells=[['판 수',st.n],['승 · 패',`${st.w[0]}·${st.w[1]}`],['승률',rate],['최고 점수',st.best[0]]];
  const f=mode===2&&Net.friends()[0];
  return `<div class="rec"${mode===2?' id="mFr" role="button" tabindex="0"':''}><h3>${title}<span>${sub}</span></h3>${mode===1?`<div>내 돈 ${money(0)} · 오늘 충전 ${Money.left()}/${Money.REFILL}번 남음</div><div>${N[1]} ${money(1)}</div><div>전리품 ${Object.keys(Money.trophies()).length}/${CHARS.length} · 상대 파산 ${ms.ko} · 내 파산 ${ms.bust}${Money.debt()?' · 빚 '+Money.fmt(Money.debt()):''}</div>`:`<div>${f?`${f.n}님과 <b>${Net.score(f)}</b>`:'친구와 치면 전적이 쌓여요'}</div>`}<div class="st">${cells.map(([a,b])=>`<div>${a}<b>${b}</b></div>`).join('')}</div></div>`;
}
function menuRecords(){
  vaultBtn();
  const D=Settings.data,st=loadStats();
  $('#mTot').innerHTML=recCard('1인용 기록',nameOf(1,0)+' vs '+curChar().n,D.t1,[nameOf(1,0),curChar().n],st[1],1)+recCard('2인용 기록','친구별 전적 보기 ›',D.t2,[nameOf(2,0),nameOf(2,1)],st[2],2);
}
function showMenu(){
  $('#modal').className='hide';$('#modal').innerHTML='';closePanel();$('#menu').style.display='flex';
  menuRecords();stakeSeg();hush();more(false);
  Hooks.emitSync('menuShown',{});
}
function more(on){const m=$('#more');if(on)turnLab();m.hidden=!on;$('#bMore').setAttribute('aria-expanded',on)}
function hideMenu(){$('#menu').style.display='none';closePanel();if(!HOVER)fullscreen(true)}
/* 화면 방향(휴대폰): land 가로 · port 세로 · auto 휴대폰을 돌리는 대로. 아이패드와 PC는 방향을 고정할 수 없어 버튼을 숨긴다 */
const canTurn=()=>!HOVER&&typeof screen!=='undefined'&&!!(screen.orientation&&screen.orientation.lock);
function turn(){
  if(!canTurn())return;
  const o=Settings.get('view');
  try{screen.orientation.lock(o==='auto'?'any':o==='port'?'portrait':'landscape').catch(()=>{})}catch(e){}   // any: 가로로 고정돼 설치된 예전 앱도 돌아가게
}
function turnLab(){for(const i of ['#bTurn','#mTurn']){const b=$(i);b.hidden=!canTurn();b.textContent=matchMedia('(orientation:portrait)').matches?'가로로 보기':'세로로 보기'}}
function fullscreen(onlyEnter){
  try{
    const d=document.documentElement;
    if(document.fullscreenElement||document.webkitFullscreenElement){if(onlyEnter)turn();else (document.exitFullscreen||document.webkitExitFullscreen).call(document);return}
    const rq=d.requestFullscreen||d.webkitRequestFullscreen;if(!rq)return;
    const pr=rq.call(d);
    if(pr&&pr.then)pr.then(turn).catch(()=>{});
  }catch(e){}
}
const RULES=()=>`<h2>맞고 규칙</h2><div class="rules"><p>한게임 신맞고 규칙을 기준으로 했어요.</p>
<h3>진행</h3><ul><li>각자 10장, 바닥 8장, 더미 20장으로 시작합니다.</li><li>내 패를 내서 바닥의 같은 달 패와 짝을 맞추면 가져오고, 더미를 한 장 뒤집어 한 번 더 맞춥니다.</li><li>7점 이상이 되면 <b>고</b>(계속) 또는 <b>스톱</b>(승리)을 고릅니다. 고를 한 뒤에는 점수가 더 올라야 다시 고·스톱을 할 수 있어요.</li><li>노란 테두리 패는 바닥에 짝이 있는 패입니다. 휴대폰에서는 한 번 눌러 고르고, 한 번 더 눌러 냅니다.</li></ul>
<h3>점수</h3><ul><li>광 3장 3점(비광 포함 2점), 4장 4점, 5장 15점</li><li>열끗 5장 1점부터 1장마다 +1, 고도리(2·4·8월 새) 5점</li><li>띠 5장 1점부터 +1, 홍단·청단·초단 각 3점</li><li>피 10장 1점부터 +1 (쌍피는 2장으로 셈)</li><li><b>9월 국진</b>은 판이 끝날 때 열끗 또는 쌍피 중 하나로 셉니다. 결과가 달라질 때만 물어보고, 컴퓨터는 유리한 쪽을 고릅니다.</li><li>고: 1고 +1, 2고 +2, 3고부터는 2배씩</li></ul>
<h3>특수</h3><ul><li><b>쪽</b>: 낸 패가 짝이 없었는데 뒤집은 패와 맞음 → 상대 피 1장</li><li><b>뻑</b>: 낸 패와 뒤집은 패가 같은 달 바닥 패에 겹침 → 3장이 바닥에 남고, 나중에 가져가는 사람이 피 1장 (<b>뻑 먹기</b>). 내가 싼 뻑을 내가 먹으면 <b>자뻑</b>(피 2장). 단, <b>마지막 턴</b>에 먹은 뻑은 피를 뺏지 않습니다.</li><li><b>쓰리뻑</b>: 한 판에 뻑을 3번 싸면 바로 10점으로 승리 (흔들기·폭탄·나가리 배수는 적용, 피박·광박은 없음)</li><li>첫뻑·첫따닥·연뻑 추가 점수는 없습니다.</li><li><b>따닥</b>: 바닥 2장 + 낸 패 + 뒤집은 패가 모두 같은 달 → 4장 + 피 1장</li><li><b>싹쓸이</b>: 바닥을 다 비움 → 피 1장</li><li><b>흔들기</b>: 같은 달 3장 보유 시 ×2 · <b>폭탄</b>: 3장 보유 + 바닥 1장 → 한꺼번에 가져오고 ×2 + 피 1장</li><li><b>총통</b>: 처음 받은 패에 같은 달 4장 → 바로 10점 승리. 조커를 내고 가져온 패로 4장이 되어도 총통입니다.</li><li><b>바닥 총통</b>: 처음 바닥에 같은 달 4장이 깔리면 선이 10점으로 승리합니다.</li></ul>
<h3>조커(보너스패)</h3><ul><li>설정에서 없음 / 2장(쌍피 2) / 3장(쌍피 2 + 쓰리피 1)을 고릅니다. 바꾼 규칙은 다음 판부터 적용돼요.</li><li>손에 든 조커를 내면 바로 내 피로 가져오고, 더미에서 한 장을 손으로 가져와 <b>한 번 더</b> 칩니다.</li><li>더미를 뒤집다 조커가 나오면 한 장 더 뒤집습니다. 싸지 않았으면 조커는 뒤집은 사람이 가져가고, <b>쌌으면 조커도 같이 싸여</b> 바닥에 남습니다. 나중에 그 뻑을 먹는 사람이 조커까지 가져가고, 조커 피도 그때 뺏습니다.</li><li>처음 바닥에 깔린 조커는 선이 가져갑니다.</li><li><b>조커 피 뺏기</b>(기본 켬): 조커를 가져갈 때마다 상대 피 1장을 뺏습니다. 처음 바닥 조커는 상대에게 피가 생기면 그때 뺏습니다. 설정에서 끄면 오리지널 규칙(뺏지 않음)입니다.${Settings.get('jokerSteal')?'':' <i>(지금: 꺼짐)</i>'}</li><li>피를 뺏길 때는 낱장 피부터 나가고, 없으면 쌍피·조커 순서로 나갑니다.</li></ul>
<h3>배수</h3><ul><li>피박(피로 났는데 상대 피 1~7장, 0장은 면제) ×2, 광박(광으로 났는데 상대 광 0장) ×2, 멍따(열끗 7장 이상) ×2, 고박(상대가 고 했다가 짐) ×2</li><li>나가리(아무도 못 남)가 되면 다음 판 ×2</li></ul>
<h3>이벤트 판</h3><ul><li>열 판에 두 판꼴로 <b>이벤트 판</b>이 나오고, 퀘스트가 하나 걸립니다. 두 사람이 같은 퀘스트를 노려요.</li><li>퀘스트를 채우고 <b>이기면</b> 점수를 더 받습니다. 채웠어도 지면 보상은 없고, 판 한도는 그대로예요.</li><li>${Object.values(Quest.LIST).map(q=>`${q.name} ${Quest.reward(q)}`).join(' · ')}</li></ul>
<h3>판돈</h3><ul><li>1점당 1만원 또는 10만원을 메뉴나 설정에서 고릅니다. 바꾸면 다음 판부터 적용돼요.</li><li>나와 상대 모두 1,000만원으로 시작합니다. 내 돈은 1인용과 2인용에서 함께 씁니다. 진 쪽은 가진 돈까지만 냅니다(<b>올인</b>).</li><li><b>판 한도</b>: 이긴 쪽도 자기가 가진 돈보다 많이 딸 수 없습니다. 한 판에 오가는 돈은 둘 중 적은 쪽이 가진 돈까지예요. 예) 상대가 10만원뿐이면 상대가 이겨도 10만원만 가져갑니다.</li><li>내 돈이 0원이 되면 게임을 할 수 없어요. <b>싹싹 빌기</b>(5초 연타, 200만~600만원), <b>마지막 한 장</b>(100만~1,000만원), <b>꿔 쓰기</b>(1,000만원) 중 하나로 돈을 마련합니다. 이 <b>충전</b>은 셋을 합쳐 <b>하루 7번</b>까지이고, 밤 12시가 지나면 다시 7번이 됩니다.</li><li><b>금고</b>: 내 돈이 2,000만원 이상이면 1,000만원 단위로 금고에 넣을 수 있고, 꺼내는 것은 언제든지 할 수 있어요. 넣을 때는 수수료가 없고, <b>꺼낼 때 10%</b>를 뗍니다(1,000만원을 꺼내면 900만원을 받아요). 메인 화면이나 판이 끝난 화면에서 엽니다. 금고에 넣은 돈은 판에서 져도 잃지 않고, 판 한도에도 들어가지 않아요. 파산하면 금고에서 꺼내 이어 칠 수 있고, 이때는 충전 횟수를 쓰지 않습니다.</li><li>닉네임은 처음 정할 때 무료이고, 바꿀 때마다 <b>700만원</b>이 듭니다.</li><li>꿔 쓰면 빚이 1,500만원이고, 이길 때마다 딴 돈의 30%로 갚습니다. 다 갚기 전에는 또 꿀 수 없어요.</li><li>상대가 파산하면 아끼는 물건을 받거나(<b>전리품</b>) 벌칙을 시킵니다. 그러면 상대는 1,000만원을 새로 들고 옵니다. 캐릭터 모두의 물건을 모두 모아 보세요.</li><li><b>나가기</b>: 패가 깔린 뒤에 나가면 컴퓨터가 그 판을 끝까지 치고 로비로 갑니다. 앱을 끄거나 새로고침해서 빠져나가면, 다시 열었을 때 돌아가서 마저 치거나 벌금 600만원을 내야 합니다. 벌금 중 500만원은 상대가 받습니다. 1인용과 2인용 모두 같아요.</li><li>게임 안에서만 쓰는 가짜 돈입니다.</li></ul></div>`;

function init(){
  const spr=document.createElement('div');spr.style.cssText='position:absolute;width:0;height:0;overflow:hidden';document.body.prepend(spr);loadJokers();VaultArt.load();
  fetch('hwatu.svg').then(r=>{if(!r.ok)throw 0;return r.text()}).then(t=>{spr.innerHTML=t}).catch(()=>{spr.innerHTML=HW.sprite(Engine.newDeck())});
  $('#fan').innerHTML=[1,3,8,11,12].map((m,i)=>cardHTML(Engine.newDeck().find(c=>c.m===m&&c.t==='g'),'').replace('class="card f ','style="transform:rotate('+(i-2)*12+'deg)" class="card f ')).join('');
  if(Settings.get('stake')!==Money.stake())Settings.set('stake',Money.stake());
  $('#mStake').onclick=e=>{const b=e.target.closest('button[data-v]');if(b)setOpt('stake',JSON.parse(b.dataset.v))};
  $('#bMore').onclick=()=>more($('#more').hidden);
  document.addEventListener('click',e=>{if(!e.target.closest('#bMore'))more(false)});
  for(const [id,t] of [['#oppCap',true],['#myCap',false]]){const el=$(id);el.onclick=()=>openCaps(t);el.onkeydown=e=>{if(e.key==='Enter')openCaps(t)}}
  addEventListener('resize',()=>{if(ctx().S)fit()});
  bindTalk();
  $('#m1').onclick=()=>Game.start(1);
  $('#m2').onclick=()=>Game.start(2);
  $('#mRule').onclick=$('#bRule').onclick=()=>panel(RULES(),[{t:'닫기',v:1}]);
  $('#mSet').onclick=$('#bSet').onclick=()=>openSettings();
  if(!CHARS.some(c=>c.id===+Settings.get('me')))Settings.set('me',meChar().id);
  $('#mMe').onclick=()=>openMe();
  $('#mTot').onclick=e=>{if(e.target.closest('#mFr'))Net.openFriends()};
  $('#mTot').onkeydown=e=>{if(e.key==='Enter'&&e.target.id==='mFr')Net.openFriends()};
  $('#mVault').onclick=()=>openVault();
  $('#mExit').onclick=exitGame;
  $('#byEnd').onclick=endApp;
  const byGo=()=>{$('#bye').hidden=true;Hooks.emitSync('menuShown',{})};
  $('#byGo').onclick=byGo;
  /* 아이패드·아이폰: 나갔다가 다시 열면 마침 화면이 아니라 메인 화면부터 */
  if(IOS)document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('#bye').hidden)byGo()});
  $('#sheet').addEventListener('keydown',e=>{if(e.key==='Enter'&&/^nk/.test(e.target.id))e.target.blur()});
  $('#mOpp').onclick=()=>openPicker('menu');oppBtn();
  /* 앱 설치 단추: 누르면 설치 화면(gate.js). PC 는 브라우저가 설치할 수 있다고 알려 줄 때만 보인다 */
  const ib=$('#mInstall');if(Gate.menu())ib.hidden=false;ib.onclick=Gate.open;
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
  $('#bAuto').onclick=()=>{const on=!ctx().isAuto();Game.setAuto(on);autoLab()};
  $('#bTurn').onclick=$('#mTurn').onclick=()=>{setOpt('view',matchMedia('(orientation:portrait)').matches?'land':'port')};
  turn();turnLab();matchMedia('(orientation:portrait)').addEventListener('change',turnLab);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)turn()});
  $('#bFull').onclick=()=>fullscreen(false);
  /* 휴대폰 브라우저 탭: 아무 곳이나 한 번 터치하면 전체 화면 (홈 화면 앱으로 열었을 때는 이미 전체 화면) */
  document.addEventListener('pointerup',e=>{
    try{if(HOVER||e.target.closest('#mInstall')||!$('#bye').hidden||document.fullscreenElement||document.webkitFullscreenElement)return;
      if(matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches)return;
      fullscreen(true)}catch(e){}
  },{passive:true});
  $('#bMenu').onclick=askLeave;
  $('#sheet').addEventListener('click',settingsClick);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panelDone){e.preventDefault();closePanel(0)}});
  Hooks.on('gameEnd',d=>{if(d.pay&&d.pay.again)return;try{recordGame(d.result)}catch(e){}});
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

return {askLeave,wait,menuRecords,nickBox,nickTip,saveNick,note,noteOff,init,render,toast,ask,panel,closePanel,openSettings,askBomb,askShake,askPick,askGo,askGukjin,dropAsk,curChar,setMe,pickOpp,showResult,showNagari,autoNext,showMenu,hideMenu,nameOf,meChar,fullscreen,cardHTML,RULES,say,HOVER,
  stats:()=>loadStats(),resetRecords,
  get sel(){return sel},set sel(v){sel=v}};
})();
