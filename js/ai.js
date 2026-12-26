/* ai.js — 컴퓨터 판단. level: 'easy' | 'normal'(기존 그대로) | 'hard'
 *   AI.choose(S,p,level) → 낼 카드     AI.pick(S,p,opts,level) → 가져갈 바닥 패
 *   AI.go(S,p,level) → 고(true)/스톱    AI.bomb(S,p,c,level) / AI.shake(S,p,c,level) → 폭탄·흔들기 여부
 *   level 을 생략하면 Settings 의 aiLevel 을 쓴다. 어떤 경우에도 예외를 던지지 않는다(실패 시 안전한 기본 수).
 *
 * 공정성: 컴퓨터는 사람이 볼 수 있는 정보만 쓴다 — 자기 손패, 바닥, 양쪽 먹은 패, 상대 손패 '장수',
 *   더미 '장수', 공개된 고/뻑/흔들기, 상대가 지금까지 낸 패. 상대 손패 내용과 더미 순서는 읽지 않는다.
 *
 * easy  : 대부분 아무 패나 낸다(먹을 수 있는 패도 자주 놓침). 바닥 고르기는 무작위. 7점 이상이면 거의 항상 스톱.
 * normal: 기존 휴리스틱 그대로.
 * hard  : 1수 기대값 탐색 — 낼 수 있는 패 × 더미 맨 위가 될 수 있는 모든 '안 보인 패'(확률 가중)를 실제 엔진으로
 *         한 턴씩 진행해 보고, 학습된 승리확률 평가함수로 점수를 매긴다. 평가에는
 *         · 족보 진행도(광/고도리/홍·청·초단/피/열끗/띠) — 상대가 이미 막은 족보는 가치 없음
 *         · 다음 상대 차례에 상대가 바닥에서 먹어갈 기대 손실(카드 카운팅: 그 달의 안 보인 패 수 →
 *           상대 손에 있을 확률·뒤집기로 나올 확률, 한 번에 하나만 먹는다는 점까지)
 *         · 내 다음 차례에 먹을 수 있는 기대 이득, 남은 패/더미 수, 고 횟수
 *         · 추론: 상대가 먹지 않고 버린 차례엔 그때 바닥에 있던 달이 손에 없다고 보고 확률을 낮춘다.
 *         고/스톱: 고 했을 때의 승리확률이 매우 높을 때만 고. 바닥 두 장 고르기는 내 가치 + 상대 차단 가치.
 */
var AI=(()=>{
const E=Engine,{SETS,maxPi,calc}=E;
const LV=l=>l||(E.Settings&&E.Settings.get('aiLevel'))||'normal';
// 조정값 (테스트에서 AI.CFG 로 바꿔 볼 수 있다)
const CFG={easyRand:.8,easyMiss:.4,easyGo:.1,
  goP:.93,goMinLeft:3,exclW:.1,finW:.002,jokerV:.025,questV:.08,stealV:.4,
  // 학습된 로지스틱 평가 가중치 (test/train_eval.js, normal 대 normal 15000판): 조커 있음 / 조커 없음
  W3:[-0.9946,0.1577,0.0276,0.1996,0.07,-0.013,1.3771,-0.1204,0.0556,0.2674,0.3014,0.1434,0.1203,0.0019,0.0213,-0.0121,0.1945,0.4836,-0.1754,-0.1306,-0.0488,-0.6445,-0.3174,-0.1255,-1.0849,0.109,-0.1188,-0.0705,-0.2363,-0.0781,-0.144,0.0481,-0.0446,0.0419,-0.0093,-0.3047,0.1867,0.3155,-1.8544,0.3695,1.5961,-0.31,-1.1459,-0.1481],
  W0:[-1.0837,0.1578,0.0957,0.3766,0.256,0.1252,1.3301,-0.0614,0.1132,0.395,0.4057,0.1716,0.1578,0.0274,0.0752,0.0035,0.4487,0.693,-0.5244,-0.0889,-0.1557,-1.1222,-0.5658,-0.1819,-1.1235,0.151,-0.179,-0.2515,-0.4602,-0.1805,-0.3498,-0.083,-0.1963,-0.0374,-0.2591,-0.4864,0.6851,0.251,-1.5411,0.4821,3.5133,-2.8258,0.2292,-0.1058],
  W:null};

/* ================= normal (기존 동작) ================= */
function val(S,c,p){
  if(!c||c.t==='dummy')return 0;
  const mine=S.cap[p],opp=S.cap[1-p];
  let v=c.t==='g'?(c.s==='bi'?4:7):c.t==='y'?3:c.t==='t'?2:c.pi===2?3.2:1.2;
  if(c.s==='gukjin')v=3.6;
  if(c.t==='g')v+=mine.filter(x=>x.t==='g').length*1.5+(opp.filter(x=>x.t==='g').length>=2?2.5:0);
  if(c.s==='godori')v+=2+mine.filter(x=>x.s==='godori').length*2+(opp.filter(x=>x.s==='godori').length>=2?3:0);
  if(SETS.includes(c.s))v+=1.2+mine.filter(x=>x.s===c.s).length*1.5+(opp.filter(x=>x.s===c.s).length>=2?3:0);
  const Q=Quest.of(S);if(Q&&Q.f&&Q.f(c)&&!Quest.blocked(S,p))v+=1.5;   // 이벤트 판: 퀘스트에 드는 패
  if(c.t==='p'){const n=maxPi(mine);if(n>=7)v+=1;if(maxPi(opp)>=8)v+=.6}
  return v;
}
function chooseNormal(S,p){
  const hand=S.hands[p];
  let best=null;
  for(const c of hand){
    let s;
    if(c.t==='dummy')s=.4;
    else if(c.bonus)s=50;
    else{
      const F=S.floor.filter(x=>x.m===c.m),same=hand.filter(x=>x.m===c.m).length;
      if(same===3&&F.length===1)s=20;
      else if(F.length===0){s=-val(S,c,1-p)*.6;if(same>1)s+=1.5;const seen=S.cap[0].concat(S.cap[1]).filter(x=>x.m===c.m).length;if(seen>=2)s+=1.5}
      else if(F.length===3)s=val(S,c,p)+F.concat((S.stuck||{})[c.m]||[]).reduce((a,x)=>a+val(S,x,p),0)+(S.ppeok.get(c.m)===p?5.2:4);
      else s=val(S,c,p)+Math.max(...F.map(x=>val(S,x,p)))+1;
    }
    s+=Math.random()*.4;
    if(!best||s>best.s)best={c,s};
  }
  return best.c;
}
const pickNormal=(S,p,opts)=>opts.reduce((a,b)=>val(S,b,p)>val(S,a,p)?b:a);
function goNormal(S,p){
  const opp=calc(S.cap[1-p]).total,left=S.hands[p].length;
  if(left<=2||opp>=5)return false;
  if(S.go[p]>=2&&opp>=3)return false;
  return opp<=2||Math.random()<.4;
}

/* ================= easy ================= */
function chooseEasy(S,p){
  const hand=S.hands[p];
  if(Math.random()<CFG.easyRand)return hand[Math.random()*hand.length|0];
  // 초보 방식: 조커는 바로, 먹을 수 있으면 손에 잡힌 순서대로 먹고(가끔 놓침), 못 먹으면 비싼 패를 그냥 버린다
  const j=hand.find(c=>c.bonus);if(j)return j;
  const cap=hand.filter(c=>c.t!=='dummy'&&S.floor.some(x=>x.m===c.m));
  if(cap.length&&Math.random()>=CFG.easyMiss)return cap[0];
  let best=hand[0],bv=-1;
  for(const c of hand){const v=c.t==='dummy'?0:val(S,c,p)+Math.random();if(v>bv){bv=v;best=c}}
  return best;
}
const pickEasy=(S,p,opts)=>opts[Math.random()*opts.length|0];
const goEasy=(S,p)=>S.hands[p].length>4&&calc(S.cap[1-p]).total===0&&Math.random()<CFG.easyGo;

/* ================= hard ================= */
const ALL=E.newDeck().concat(E.jokers(3));          // id → 카드 원형 (규칙상 같은 카드)

/* 아직 안 보인 패 = 전체 − 내 손패 − 바닥 − 양쪽 먹은 패  (= 상대 손패 + 더미) */
function unseen(S,p){
  const seen=new Uint8Array(64);
  for(const a of [S.hands[p],S.floor,S.cap[0],S.cap[1],S.held||[],...Object.values(S.stuck||{})])for(const c of a)if(c.t!=='dummy'&&c.id>=0&&c.id<64)seen[c.id]=1;
  const u=[];for(let i=0;i<S.total&&i<ALL.length;i++)if(!seen[i])u.push(ALL[i]);
  return u;
}
function cloneS(S){
  return {hands:[S.hands[0].slice(),S.hands[1].slice()],floor:S.floor.slice(),pile:[],cap:[S.cap[0].slice(),S.cap[1].slice()],
    total:S.total,rules:S.rules,starter:S.starter,go:S.go.slice(),goScore:S.goScore.slice(),mult:S.mult.slice(),
    shook:[S.shook[0].slice(),S.shook[1].slice()],turn:S.turn,ppeok:new Map(S.ppeok),ppeokN:S.ppeokN.slice(),debt:S.debt.slice(),
    held:(S.held||[]).slice(),stuck:{...S.stuck},quest:S.quest,did:(S.did||[{},{}]).map(d=>({...d})),
    flipped:null,last:null,over:false,dId:S.dId,lastView:-1,floorJokers:[],chong:null};
}
/* 한 턴을 끝까지 진행 (game.js play() 와 같은 순서). 끝났으면 {w,kind,month}, 아니면 null */
function simTurn(X,p,c){
  const T=E.beginTurn(X,p);
  if(c.bonus){
    const r=E.playJoker(X,T,c);
    return r.chong?{w:p,kind:'chong',month:r.chong}:null;
  }
  const o=E.cardOptions(X,p,c);let bombed=false;
  if(o.bomb){E.bomb(X,T,c);bombed=true}
  else if(o.shake)E.shake(X,T,c.m,true);
  if(!bombed){const r=E.place(X,T,c);if(r.needPick)E.choosePlace(T,pickHard(X,p,r.needPick))}
  for(;;){const f=E.flipOne(X,T);if(!f||!f.joker)break}
  E.resolvePair(X,T);E.takeJokers(X,T);
  const G=E.flipNeeds(X,T);
  E.takeFlip(X,T,G?pickHard(X,p,G):null);
  const R=E.finishTurn(X,T);
  if(R.threePpeok)return {w:p,kind:'threePpeok'};
  if(E.goStopScore(X,p))return {w:p,kind:'normal'};   // 탐색 안에서는 바로 스톱(=승리)으로 본다
  X.turn=1-p;
  return null;
}

/* ---- 족보 진행도 ---- */
const KIND=ALL.map(c=>c.bonus?{pi:c.pi}:c.t==='g'?{g:1,bi:c.s==='bi'?1:0}:c.t==='y'?{y:1,god:c.s==='godori'?1:0,gk:c.s==='gukjin'?1:0}:
  c.t==='t'?{t:1,set:SETS.indexOf(c.s)}:{pi:c.pi});
function add(a,id){const k=KIND[id];if(!k)return;
  if(k.g){a.g++;a.bi+=k.bi}else if(k.y){a.y++;a.god+=k.god;a.gk+=k.gk}else if(k.t){a.t++;if(k.set>=0)a['s'+k.set]++}else a.pi+=k.pi}
function summ(caps){const a={g:0,bi:0,y:0,god:0,gk:0,t:0,s0:0,s1:0,s2:0,pi:0};for(const c of caps)if(c.id>=0)add(a,c.id);return a}
const SETV=[0,.6,1.5,3],GODV=[0,.9,2.4,5];
// 점수 가능성(점수 환산): a=나, b=상대 (b 가 가져간 패는 내 족보를 막는다)
function V(a,b){
  let v=0;const g=a.g,gA=5-b.g;
  if(g>=3)v+=(g>=5?15:g===4?4:a.bi?2:3)+(g<5&&gA>g?.8:0);
  else if(g===2)v+=gA>=3?2:.3;
  else if(g===1)v+=gA>=3?.8:.15;
  v+=b.god?a.god*.25:GODV[a.god];
  for(let s=0;s<3;s++){const n=a['s'+s];v+=b['s'+s]?n*.15:SETV[n]}
  const gkPi=a.gk&&a.pi>=6&&a.y<5,y=a.y-(gkPi?1:0),pi=a.pi+(gkPi?2:0);
  v+=y>=5?y-4:y*.12;
  v+=a.t>=5?a.t-4:a.t*.12;
  v+=pi>=10?pi-9+2.8:pi*.28+(pi>=7?.3*(pi-6):0);
  if(pi<=5&&b.pi>=8)v-=.5;                   // 피박 위험
  return v;
}
function marg(a,b,ids){const a2={...a};for(const id of ids)add(a2,id);return V(a2,b)-V(a,b)}
function bestOf(a,b,F){return F.length===2?[marg(a,b,[F[0]])>=marg(a,b,[F[1]])?F[0]:F[1]]:F}

/* ---- 공개 정보로 하는 추론 ----
   상대가 바닥과 맞는 패가 없어서 '버린' 차례(또는 폭탄 후 더미패를 낸 차례)라면 그때 바닥에 있던 달의 패는
   손에 없다. 손패는 조커를 내고 한 장 받을 때만 늘어나므로 그때 초기화한다. 사람이 일부러 안 먹을 수도
   있으니 확률을 0 이 아니라 CFG.exclW 배로만 낮춘다. */
const INFO={excl:[new Uint8Array(13),new Uint8Array(13)]};
function curS(){try{if(typeof Game!=='undefined'&&Game.ctx)return Game.ctx().S}catch(e){}return null}
if(typeof Hooks!=='undefined'){
  Hooks.on('deal',()=>{INFO.excl=[new Uint8Array(13),new Uint8Array(13)]});
  Hooks.on('draw',d=>{if(d&&(d.player===0||d.player===1))INFO.excl[d.player]=new Uint8Array(13)});
  Hooks.on('cardPlayed',d=>{
    const S=curS();if(!S||!d||d.joker||d.bomb||!d.card)return;
    const c=d.card,ex=INFO.excl[d.player];if(!ex)return;
    if(c.t==='dummy'){for(const x of S.floor)if(x.m)ex[x.m]=1;return}
    if(S.floor.some(x=>x!==c&&x.m===c.m))return;          // 먹는 수였다
    for(const x of S.floor)if(x!==c&&x.m)ex[x.m]=1;
  });
}
// 안 보인 패 각각이 상대 손에 있을 확률
function handProbs(S,p,U){
  const o=1-p,ex=INFO.excl[o]||new Uint8Array(13);let h=0;for(const c of S.hands[o])if(c.t!=='dummy')h++;
  const pc=new Float32Array(64);let sw=0;
  for(const c of U)sw+=c.m&&ex[c.m]?CFG.exclW:1;
  for(const c of U)pc[c.id]=sw?Math.min(1,h*(c.m&&ex[c.m]?CFG.exclW:1)/sw):0;
  return pc;
}
// 턴이 끝난 뒤 아직 안 보인 패로 달별 (상대 손에 있을 확률 ph, 다음 뒤집기에 나올 확률 pf)
function unkFrom(U,pc,X,p){
  const vis=new Uint8Array(64);
  for(const a of [X.floor,X.cap[0],X.cap[1],X.hands[p],...Object.values(X.stuck)])for(const c of a)if(c.id>=0&&c.id<64)vis[c.id]=1;
  const q=new Float64Array(13).fill(1),pf=new Float64Array(13);let tp=0;
  for(const c of U){if(vis[c.id])continue;q[c.m]*=1-pc[c.id];const w=1-pc[c.id];pf[c.m]+=w;tp+=w}
  const ph=new Float64Array(13);for(let i=0;i<13;i++){ph[i]=1-q[i];pf[i]=tp?pf[i]/tp:0}
  return {ph,pf};
}

/* ---- 평가: 상대 차례 직전 상태에서 p 가 이길 확률 ---- */
function evalParts(X,p,unk){
  const o=1-p,A=summ(X.cap[p]),B=summ(X.cap[o]);
  const fl=[[],[],[],[],[],[],[],[],[],[],[],[],[]];for(const c of X.floor)if(c.m)fl[c.m].push(c.id);
  const mine=new Int8Array(13);for(const c of X.hands[p])if(c.m)mine[c.m]++;
  const T=[],M=[];let flipT=0;
  for(let m=1;m<=12;m++){
    const F=fl[m];if(!F.length)continue;
    const ph=unk.ph[m],pf=unk.pf[m];
    const J=(X.stuck[m]||[]).map(c=>c.id);   // 함께 싸인 조커
    const sv=q=>F.length===3?CFG.stealV*((X.ppeok.get(m)===q?2:1)+(X.rules.jokerSteal?J.length:0)):0;   // q 가 먹을 때 뺏는 피 (자뻑은 2장)
    const gainO=marg(B,A,bestOf(B,A,F).concat(J))+sv(o);
    T.push([gainO,ph]);flipT+=pf*gainO;
    if(mine[m])M.push([marg(A,B,bestOf(A,B,F).concat(J))+sv(p),Math.min(1,ph+pf)]);
  }
  // 상대(그리고 나)는 한 번에 하나만 먹는다 → 기대 최대값
  T.sort((x,y)=>y[0]-x[0]);let thr=0,rest=1;for(const [g,q] of T){thr+=g*q*rest;rest*=1-q}
  M.sort((x,y)=>y[0]-x[0]);let opp=0;rest=1;for(const [g,q] of M){opp+=g*(1-q)*rest;rest*=q}
  return {A,B,va:V(A,B),vb:V(B,A),thr,flipT,opp};
}
function feats(X,p,P){
  const o=1-p,f=[1];
  for(const [q,a,b,v] of [[p,P.A,P.B,P.va],[o,P.B,P.A,P.vb]]){
    const s=calc(X.cap[q]).total,need=Math.max(0,Math.max(7,X.goScore[q]+1)-s);
    const pi=a.pi+(a.gk?2:0);
    let s2=0,s1=0;for(let i=0;i<3;i++)if(!b['s'+i]){if(a['s'+i]===2)s2++;else if(a['s'+i]===1)s1++}
    f.push(v,Math.min(s,10),need<=1?1:0,need===2?1:0,need===3?1:0,Math.min(pi,14)/10,pi>=10?1:0,pi>=8?1:0,
      a.g>=3?1:0,a.g===2&&5-b.g>=3?1:0,a.g===1&&5-b.g>=3?1:0,
      !b.god&&a.god===2?1:0,!b.god&&a.god===1?1:0,s2,s1,a.y/5,a.t/5,X.go[q]);
  }
  const left=X.pile.length/30;
  f.push(P.thr,P.flipT,P.opp,X.hands[p].length/10,X.hands[o].length/10,left,(P.va-P.vb)*left);
  return f;
}
const weights=S=>CFG.W||(S.rules&&S.rules.joker>0?CFG.W3:CFG.W0);
function winProb(X,p,unk,w){
  const f=feats(X,p,evalParts(X,p,unk));let z=0;for(let i=0;i<f.length;i++)z+=w[i]*f[i];
  return 1/(1+Math.exp(-z));
}

/* 이벤트 판: 퀘스트에 가까워진 만큼 조금 더, 상대가 가까워진 만큼 덜 */
function questGain(S,X,p){
  const Q=Quest.of(S);if(!Q)return 0;
  const step=q=>Quest.blocked(X,q)?0:(Math.min(Q.goal,Quest.count(X,q))-Math.min(Q.goal,Quest.count(S,q)))/Q.goal;
  return CFG.questV*(step(p)-step(1-p));
}
function chooseHard(S,p){
  const hand=S.hands[p];
  if(hand.length<=1)return hand[0];
  const cands=[];let jk=false,dm=false;           // 조커·더미패는 하나만 보면 된다
  for(const c of hand){
    if(c.bonus){if(jk)continue;jk=true}
    if(c.t==='dummy'){if(dm)continue;dm=true}
    cands.push(c);
  }
  if(cands.length===1)return cands[0];
  const U=unseen(S,p),o=1-p,pc=handProbs(S,p,U),w=weights(S);
  // 더미 맨 위 후보와 그 확률 (상대 손에 있을 법한 패일수록 더미 위일 확률이 낮다)
  let tops=[null],tw=[1];
  if(S.pile.length&&U.length){tops=U;let z=0;tw=U.map(c=>{const x=1-pc[c.id];z+=x;return x});tw=tw.map(x=>z?x/z:1/U.length)}
  const oppHand=S.hands[o].map(()=>({t:'dummy',m:0,id:-1}));   // 상대 손패는 장수만 쓴다
  let best=cands[0],bs=-1e18;
  for(const c of cands){
    let sum=0;
    for(let i=0;i<tops.length;i++){
      if(!tw[i])continue;
      const f=tops[i],X=cloneS(S);X.hands[o]=oppHand.slice();
      if(f){const rest=[];for(let j=1;j<U.length&&rest.length<S.pile.length-1;j++){const x=U[(i+j)%U.length];if(!x.bonus)rest.push(x)}X.pile=[f,...rest]}
      let v;
      const res=simTurn(X,p,c);
      if(res)v=res.w===p?1+CFG.finW*E.settle(X,res.w,{kind:res.kind,month:res.month}).fin:0;
      else v=winProb(X,p,unkFrom(U,pc,X,p),w)+(c.bonus?CFG.jokerV:0)+questGain(S,X,p);
      sum+=tw[i]*v;
    }
    if(sum>bs){bs=sum;best=c}
  }
  return best;
}
// 고: 고 했을 때의 승리확률이 아주 높을 때만 (스톱하면 확실히 이긴다)
function goHard(S,p){
  if(S.hands[p].length<CFG.goMinLeft)return false;
  const X=cloneS(S);X.pile=S.pile.map(()=>({t:'dummy',m:0,id:-1}));X.hands[1-p]=S.hands[1-p].map(()=>({t:'dummy',m:0,id:-1}));
  E.declareGo(X,p);
  const U=unseen(S,p),pc=handProbs(S,p,U);
  return winProb(X,p,unkFrom(U,pc,X,p),weights(S))>CFG.goP;
}
// 바닥 두 장 중 고르기: 내 가치 + 상대에게 안 주는 가치
function pickHard(S,p,opts){
  const o=1-p;let best=opts[0],bs=-1e9;
  for(const c of opts){const s=val(S,c,p)+.7*val(S,c,o);if(s>bs){bs=s;best=c}}
  return best;
}

/* ================= 공개 API ================= */
function safe(fn,fb){return function(...a){try{return fn(...a)}catch(e){try{console.error('[AI]',e)}catch(_){}try{return fb(...a)}catch(_){return undefined}}}}
const choose=safe((S,p,level)=>{const l=LV(level);return l==='easy'?chooseEasy(S,p):l==='hard'?chooseHard(S,p):chooseNormal(S,p)},
  (S,p)=>S.hands[p][0]);
const pick=safe((S,p,opts,level)=>{const l=LV(level);return l==='easy'?pickEasy(S,p,opts):l==='hard'?pickHard(S,p,opts):pickNormal(S,p,opts)},
  (S,p,opts)=>opts[0]);
const go=safe((S,p,level)=>{const l=LV(level);return l==='easy'?goEasy(S,p):l==='hard'?goHard(S,p):goNormal(S,p)},()=>false);
const bomb=safe((S,p,c,level)=>true,()=>true);
const shake=safe((S,p,c,level)=>true,()=>true);
return {val,choose,pick,go,bomb,shake,CFG,_:{evalParts,feats,unseen,handProbs,unkFrom,INFO,winProb}};
})();
