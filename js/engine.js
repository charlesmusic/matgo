/* engine.js — 맞고 규칙 엔진 (DOM 없음)
 * 한게임 신맞고 기준. 상태 S 는 평범한 객체이고, 한 턴은 아래 순서의 동기 함수 호출로 진행된다.
 * 뒤집다 나온 조커는 다음 패가 정해질 때까지 S.held, 뻑에 함께 싸이면 S.stuck[월] 에 있다 (둘 다 S.floor 와 별개)
 * (game.js 가 사이사이에 선택 대화상자/애니메이션/이벤트를 끼워 넣는다)
 *
 *   S = Engine.deal({starter, deck?})          // S.chong 이 있으면 바로 총통 승리
 *   T = Engine.beginTurn(S, p)
 *   조커:  r = Engine.playJoker(S, T, card)     // {stolen, drawn, chong}
 *   일반:  o = Engine.cardOptions(S, p, card)   // {bomb, shake}
 *          Engine.bomb(S,T,card) | Engine.shake(S,T,month,accept) ; Engine.place(S,T,card) → {needPick:[a,b]}?
 *          Engine.choosePlace(T, pick)
 *          while((f = Engine.flipOne(S,T)) && f.joker) {...}
 *          Engine.resolvePair(S,T)
 *          J = Engine.takeJokers(S,T)          // {cards, stolen}: 뻑이면 조커도 함께 싸여 cards 가 빈다
 *          G = Engine.flipNeeds(S,T) → [a,b] | null ; Engine.takeFlip(S,T,pick)
 *          R = Engine.finishTurn(S,T)          // {take, stolen, specials, threePpeok}
 *   Engine.goStopScore(S,p) → 점수(고/스톱 가능) | 0 ; Engine.declareGo(S,p)
 *   이벤트 판의 퀘스트는 quest.js (S.quest, S.did)
 *   Engine.settle(S, w, {kind, month, floor, nag, gukjin:'auto'|'pi'|'yeol'})
 *   Engine.gukjinChoice(S, w, opts) → null | {holder, pi:result, yeol:result, best}
 */
var Engine=(()=>{
const MONTH=[null,
 {n:'송학',p:'🌲',c:'#2e7d32'},{n:'매조',p:'🌺',c:'#c2185b'},{n:'벚꽃',p:'🌸',c:'#ec407a'},
 {n:'흑싸리',p:'🌿',c:'#37474f'},{n:'난초',p:'🌷',c:'#5e35b1'},{n:'모란',p:'🌹',c:'#ad1457'},
 {n:'홍싸리',p:'🍂',c:'#bf360c'},{n:'공산',p:'🌾',c:'#455a64'},{n:'국화',p:'🌼',c:'#f9a825'},
 {n:'단풍',p:'🍁',c:'#e64a19'},{n:'오동',p:'🌳',c:'#4e342e'},{n:'비',p:'🌧️',c:'#1e88e5'}];
// [종류, 특수, 그림]  g=광 y=열끗 t=띠 p=피 p2=쌍피  (순서 = hwatu.svg 의 hw0..hw47)
const SPEC={
 1:[['g','','🦢'],['t','hong'],['p'],['p']],
 2:[['y','godori','🐦'],['t','hong'],['p'],['p']],
 3:[['g','','🎏'],['t','hong'],['p'],['p']],
 4:[['y','godori','🐤'],['t','cho'],['p'],['p']],
 5:[['y','','🌉'],['t','cho'],['p'],['p']],
 6:[['y','','🦋'],['t','cheong'],['p'],['p']],
 7:[['y','','🐗'],['t','cho'],['p'],['p']],
 8:[['g','','🌕'],['y','godori','🦆'],['p'],['p']],
 9:[['y','gukjin','🍶'],['t','cheong'],['p'],['p']],
 10:[['y','','🦌'],['t','cheong'],['p'],['p']],
 11:[['g','','🦚'],['p2'],['p'],['p']],
 12:[['g','bi','☔'],['y','','🕊️'],['t','bi'],['p2','','⚡']]};
const SETS=['hong','cheong','cho'];

/* ---------- 설정 (localStorage 'matgo1' 에 저장) ---------- */
const DEFAULTS={joker:3,jokerSteal:true,speedMode:false,aiLevel:'normal',sfx:true,voice:true,bgm:true,snd:true,auto:false,view:'auto'};
const store=(()=>{try{return typeof localStorage!=='undefined'?localStorage:null}catch(e){return null}})();
let SAVE={};
try{SAVE=JSON.parse(store&&store.getItem('matgo1'))||{}}catch(e){SAVE={}}
if(SAVE.orient==='port'&&!SAVE.view)SAVE.view='port';delete SAVE.orient;   // 예전 '화면 방향' 값(처음 값이 가로였음)
SAVE.t1=SAVE.t1||[0,0];SAVE.t2=SAVE.t2||[0,0];
for(const k in DEFAULTS)if(SAVE[k]===undefined)SAVE[k]=DEFAULTS[k];
const listeners=[];
const Settings={
  data:SAVE,                          // t1/t2 누적 점수 포함 전체 저장 객체
  defaults:{...DEFAULTS},
  get:k=>SAVE[k],
  set(k,v){SAVE[k]=v;Settings.save();listeners.forEach(f=>{try{f(k,v)}catch(e){}});return v},
  all:()=>{const o={};for(const k in DEFAULTS)o[k]=SAVE[k];return o},
  onChange:f=>{listeners.push(f)},
  save(){try{store&&store.setItem('matgo1',JSON.stringify(SAVE))}catch(e){}}
};

/* ---------- 패 ---------- */
function newDeck(){
  let id=0;const d=[];
  for(let m=1;m<=12;m++)for(const [k,s='',e=''] of SPEC[m]){
    const c={id:id++,m,s,e};
    if(k==='p'||k==='p2'){c.t='p';c.pi=k==='p2'?2:1}else{c.t=k;c.pi=0}
    d.push(c);
  }
  return d;
}
function jokers(n=SAVE.joker){
  const j=n|0,a=[];
  if(j>=1)a.push({id:48,m:0,t:'p',pi:2,s:'',bonus:true});
  if(j>=2)a.push({id:49,m:0,t:'p',pi:2,s:'',bonus:true});
  if(j>=3)a.push({id:50,m:0,t:'p',pi:3,s:'',bonus:true});
  return a;
}
/* 조커 그림(img/joker*.webp): 쌍피 넷 중 둘, 쓰리피 둘 중 하나. 판마다 새로 뽑아 패에 적어 두므로(c.art) 그 판 동안은 안 바뀐다.
   seed 를 주면 언제나 같은 그림이 나온다 → 2인용의 두 화면이 같다 (net.js) */
const JOKER_ART={2:['joker2-tiger','joker2-pouch','joker2-bird','joker2-man'],3:['joker3-tiger','joker3-dragon']};
function dressJokers(cards,seed){
  let h=2166136261;const rnd=seed===undefined?Math.random:()=>{h=Math.imul(h^h>>>15,2246822507);h=Math.imul(h^h>>>13,3266489909);h^=h>>>16;return (h>>>0)/4294967296};
  if(seed!==undefined)for(const x of String(seed))h=Math.imul(h^x.charCodeAt(0),16777619);
  const left={2:JOKER_ART[2].slice(),3:JOKER_ART[3].slice()};
  cards.filter(c=>c.bonus).sort((a,b)=>a.id-b.id).forEach(c=>{const L=left[c.pi];c.art=L.splice(rnd()*L.length|0,1)[0]});
  return cards;
}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}
const byM=(a,b)=>(a.t==='dummy'?99:a.m)-(b.t==='dummy'?99:b.m)||a.id-b.id; // 조커는 m=0 → 맨 앞
const real=c=>c.t!=='dummy'&&!c.bonus;
function fourOf(cards){
  const cnt={};cards.filter(real).forEach(c=>cnt[c.m]=(cnt[c.m]||0)+1);
  const m=Object.keys(cnt).find(k=>cnt[k]===4);return m?+m:0;
}

/* ---------- 점수 ---------- */
// asPi: undefined → 유리한 쪽 자동, true → 국진을 쌍피로, false → 열끗으로
function calc(caps,asPiForce){
  const g=caps.filter(c=>c.t==='g'),y0=caps.filter(c=>c.t==='y'),t=caps.filter(c=>c.t==='t'),p0=caps.filter(c=>c.t==='p');
  const gk=y0.find(c=>c.s==='gukjin');
  let best=null;
  const opts=!gk?[false]:asPiForce===undefined?[false,true]:[!!asPiForce];
  for(const asPi of opts){
    const y=asPi?y0.filter(c=>c!==gk):y0;
    const piN=p0.reduce((a,c)=>a+c.pi,0)+(asPi?2:0);
    const gp=g.length>=5?15:g.length===4?4:g.length===3?(g.some(c=>c.s==='bi')?2:3):0;
    const godori=[2,4,8].every(m=>y.some(c=>c.m===m&&c.s==='godori'));
    const yp=(y.length>=5?y.length-4:0)+(godori?5:0);
    const st={};SETS.forEach(s=>st[s]=t.filter(c=>c.s===s).length===3);
    const tp=(t.length>=5?t.length-4:0)+SETS.reduce((a,s)=>a+(st[s]?3:0),0);
    const pp=piN>=10?piN-9:0;
    const total=gp+yp+tp+pp;
    const r={total,gp,yp,tp,pp,gN:g.length,yN:y.length,tN:t.length,piN,godori,...st,asPi,hasGukjin:!!gk};
    if(!best||total>best.total)best=r;
  }
  return best;
}
const piCount=(caps,gkAsPi=true)=>caps.reduce((a,c)=>a+(c.t==='p'?c.pi:(c.s==='gukjin'&&gkAsPi)?2:0),0);
const maxPi=caps=>piCount(caps,true);

/* 상대에게서 피 n장 뺏기 (낱장 피부터) → 뺏은 카드 배열 */
function steal(S,p,n){
  const o=1-p,got=[];
  for(let i=0;i<n;i++){
    const cs=S.cap[o];let k=-1;
    cs.forEach((c,i)=>{if(c.t==='p'&&(k<0||c.pi<cs[k].pi))k=i});
    if(k<0)break;
    const c=cs.splice(k,1)[0];S.cap[p].push(c);got.push(c);
  }
  return got;
}
/* 조커 피 뺏기 + 밀린 빚(처음 바닥 조커) 회수 */
function stealWithDebt(S,p,n){
  const want=n+S.debt[p],got=steal(S,p,want);
  S.debt[p]=Math.max(0,S.debt[p]-Math.max(0,got.length-n));
  return got;
}

/* ---------- 판 시작 ---------- */
function deal(o={}){
  const starter=o.starter|0;
  const rules={joker:o.joker!==undefined?o.joker:SAVE.joker,jokerSteal:o.jokerSteal!==undefined?!!o.jokerSteal:!!SAVE.jokerSteal};
  const deck=o.deck?o.deck.slice():shuffle(newDeck().concat(jokers(rules.joker)));
  dressJokers(deck,o.artSeed);
  const total=deck.length;
  const hands=[deck.splice(0,10).sort(byM),deck.splice(0,10).sort(byM)];
  const floor=deck.splice(0,8);
  const fb=[];
  for(let i=floor.length-1;i>=0;i--)if(floor[i].bonus){fb.unshift(floor[i]);floor.splice(i,1)}
  while(floor.length<8&&deck.length){const c=deck.shift();if(c.bonus)fb.push(c);else floor.push(c)}
  const S={hands,floor,pile:deck,cap:[[],[]],total,rules,starter,
    go:[0,0],goScore:[0,0],mult:[1,1],shook:[[],[]],turn:starter,
    ppeok:new Map(),ppeokN:[0,0],debt:[0,0],
    held:[],stuck:{},did:[{},{}],quest:null,flipped:null,last:null,over:false,dId:900,lastView:-1,floorJokers:fb,chong:null};
  if(fb.length){S.cap[starter].push(...fb);if(rules.jokerSteal)S.debt[starter]+=fb.length}
  // 총통: 선 손패 → 바닥(선 승) → 후 손패
  let m;
  if((m=fourOf(hands[starter])))S.chong={p:starter,m,from:'hand'};
  else if((m=fourOf(floor)))S.chong={p:starter,m,from:'floor'};
  else if((m=fourOf(hands[1-starter])))S.chong={p:1-starter,m,from:'hand'};
  if(!S.chong)S.quest=o.quest!==undefined?o.quest:Quest.roll(o.artSeed);   // 이벤트 판 (quest.js)
  return S;
}

/* ---------- 한 턴 ---------- */
const sp=(T,kind,x={})=>{const s={player:T.p,kind,...x};T.specials.push(s);return s};
function beginTurn(S,p){S.held=S.held||[];S.stuck=S.stuck||{};S.flipped=null;S.last=null;return {p,take:[],stealN:0,specials:[],pair:null,f:null,c:null}}
const isLastTurn=(S,p)=>S.hands[p].length===0||S.pile.length===0;

function playJoker(S,T,c){
  const p=T.p,hand=S.hands[p];
  hand.splice(hand.indexOf(c),1);
  S.cap[p].push(c);
  const stolen=S.rules.jokerSteal?stealWithDebt(S,p,1):[];
  let drawn=null,chong=0;
  if(S.pile.length){drawn=S.pile.shift();hand.push(drawn);hand.sort(byM);chong=fourOf(hand)}
  sp(T,'보너스',{from:'hand',stolen:stolen.length});
  return {stolen,drawn,chong};
}
function cardOptions(S,p,c){
  if(c.t==='dummy'||c.bonus)return {bomb:false,shake:false};
  const F=S.floor.filter(x=>x.m===c.m),same=S.hands[p].filter(x=>x.m===c.m&&x!==c);
  return {bomb:same.length===2&&F.length===1,shake:same.length===2&&F.length===0&&!S.shook[p].includes(c.m)};
}
function shake(S,T,m,accept){
  const p=T.p;
  if(!S.shook[p].includes(m))S.shook[p].push(m);
  if(accept){S.mult[p]*=2;return sp(T,'흔들기',{month:m})}
  return null;
}
function bomb(S,T,c){
  const p=T.p,hand=S.hands[p];
  const F=S.floor.filter(x=>x.m===c.m),same=hand.filter(x=>x.m===c.m&&x!==c);
  [c,...same].forEach(x=>hand.splice(hand.indexOf(x),1));
  S.floor.push(c,...same);T.take=[c,...same,F[0]];T.stealN++;S.mult[p]*=2;
  hand.push({id:S.dId++,t:'dummy',m:0},{id:S.dId++,t:'dummy',m:0});
  S.last=c;T.c=c;T.bombed=true;
  sp(T,'폭탄',{month:c.m});
  return {cards:[c,...same],target:F[0]};
}
/* 패 한 장을 바닥에 놓기. 바닥에 같은 달 2장이면 {needPick:[a,b]} */
function place(S,T,c){
  const p=T.p,hand=S.hands[p];
  hand.splice(hand.indexOf(c),1);T.c=c;
  if(c.t==='dummy')return {};
  const F=S.floor.filter(x=>x.m===c.m);
  S.floor.push(c);S.last=c;
  if(F.length===0)T.pair={m:c.m,n:0};
  else if(F.length===1)T.pair={m:c.m,n:1,cards:[c,F[0]]};
  else if(F.length===2){T.pair={m:c.m,n:2,cards:[c,F[0]],F};return {needPick:F}}
  else T.pair={m:c.m,n:3,cards:[c,...F]};
  return {};
}
function choosePlace(T,s){T.pair.cards=[T.c,s]}
/* 더미 한 장 뒤집기. 조커면 일단 바닥에 두고(S.held) {joker:true}, 더미가 비면 null */
function flipOne(S,T){
  if(!S.pile.length)return null;
  const f=S.pile.shift();
  if(f.bonus){
    S.held.push(f);
    sp(T,'보너스',{from:'pile'});
    return {card:f,joker:true};
  }
  S.floor.push(f);S.flipped=f;T.f=f;
  return {card:f,joker:false};
}
function takePile3(S,T,m){
  const mk=S.ppeok.get(m);
  if(mk!==undefined){
    const last=isLastTurn(S,T.p);
    if(!last)T.stealN+=mk===T.p?2:1;   // 자뻑은 피 2장
    sp(T,mk===T.p?'자뻑':'뻑먹기',{month:m,noSteal:last});
  }else{T.stealN++;sp(T,'싹쓸어오기',{month:m})}
}
function resolvePair(S,T){
  const {pair}=T,p=T.p;let f=T.f;
  if(!pair)return;
  if(f&&f.m===pair.m){
    if(pair.n===0){T.take.push(T.c,f);T.stealN++;sp(T,'쪽',{month:pair.m})}
    else if(pair.n===1){S.ppeok.set(pair.m,p);S.ppeokN[p]++;sp(T,'뻑',{month:pair.m,count:S.ppeokN[p],jokers:S.held.length});if(S.held.length){S.stuck[pair.m]=S.held;S.held=[]}}
    else if(pair.n===2){T.take.push(T.c,...pair.F,f);T.stealN++;sp(T,'따닥',{month:pair.m})}
    else T.take.push(...pair.cards,f); // (바닥 3장+낸 패+뒤집은 패: 일어날 수 없음)
    T.f=null;
  }else if(pair.n>0){
    T.take.push(...pair.cards);
    if(pair.n===3)takePile3(S,T,pair.m);
  }
}
/* 이번에 뒤집다 나온 조커 가져가기 (+피 뺏기). 쌌으면 이미 뻑 더미로 갔다 */
function takeJokers(S,T){
  const cards=S.held;S.held=[];S.cap[T.p].push(...cards);
  return {cards,stolen:cards.length&&S.rules.jokerSteal?stealWithDebt(S,T.p,cards.length):[]};
}
const flipGroup=(S,T)=>T.f?S.floor.filter(x=>x.m===T.f.m&&x!==T.f&&!T.take.includes(x)):[];
function flipNeeds(S,T){const G=flipGroup(S,T);return G.length===2?G:null}
function takeFlip(S,T,pick){
  const f=T.f;if(!f)return;
  const G=flipGroup(S,T);
  if(G.length===1)T.take.push(f,G[0]);
  else if(G.length===2)T.take.push(f,pick||G[0]);
  else if(G.length===3){T.take.push(f,...G);takePile3(S,T,f.m)}
}
function finishTurn(S,T){
  const p=T.p,take=T.take;
  take.forEach(x=>{if(!S.floor.some(y=>y.m===x.m&&!take.includes(y)))S.ppeok.delete(x.m)});
  S.floor=S.floor.filter(x=>!take.includes(x));
  // 뻑 더미에 함께 싸인 조커도 따라온다. 조커 피는 이때 뺏는다
  for(const m of new Set(take.map(x=>x.m)))if(S.stuck[m]&&!S.floor.some(x=>x.m===m)){
    const J=S.stuck[m];delete S.stuck[m];take.push(...J);if(S.rules.jokerSteal)T.stealN+=J.length;
  }
  S.cap[p].push(...take);
  if(take.length&&!S.floor.length&&S.pile.length){T.stealN++;sp(T,'싹쓸이')}
  const stolen=T.stealN||S.debt[p]?stealWithDebt(S,p,T.stealN):[];
  if(S.did)for(const s of T.specials)S.did[p][s.kind]=(S.did[p][s.kind]||0)+1;
  S.flipped=null;S.last=null;
  return {take,stolen,specials:T.specials,threePpeok:S.ppeokN[p]>=3};
}
function goStopScore(S,p){const sc=calc(S.cap[p]).total;return sc>=7&&sc>S.goScore[p]?sc:0}
function declareGo(S,p){S.go[p]++;S.goScore[p]=calc(S.cap[p]).total;return S.go[p]}

/* ---------- 정산 ---------- */
const gukjinHolder=S=>S.cap[0].some(c=>c.s==='gukjin')?0:S.cap[1].some(c=>c.s==='gukjin')?1:-1;
function settleWith(S,w,o,asPi){
  const l=1-w,rows=[],mul=[],h=gukjinHolder(S);let base,kind=o.kind||'normal',flags={};
  if(kind==='chong'||kind==='threePpeok'){
    base=10;
    rows.push([kind==='threePpeok'?'쓰리뻑 (뻑 3번)':`${o.floor?'바닥 총통':'총통'} (${o.month}월 4장)`,10]);
    if(S.mult[w]>1)mul.push(['흔들기·폭탄',S.mult[w]]);
  }else{
    const r=calc(S.cap[w],h===w?asPi:undefined),lr=calc(S.cap[l]);
    if(r.gp)rows.push([`광 ${r.gN}장`,r.gp]);
    if(r.yp)rows.push([`열끗 ${r.yN}장${r.godori?' · 고도리':''}`,r.yp]);
    if(r.tp)rows.push([`띠 ${r.tN}장${[r.hong&&'홍단',r.cheong&&'청단',r.cho&&'초단'].filter(Boolean).map(s=>' · '+s).join('')}`,r.tp]);
    if(r.pp)rows.push([`피 ${r.piN}장${h===w&&r.asPi?' (국진 쌍피)':''}`,r.pp]);
    base=r.total;
    if(S.go[w]){rows.push([`${S.go[w]}고 보너스`,S.go[w]]);base+=S.go[w]}
    if(S.go[w]>=3)mul.push([`${S.go[w]}고`,2**(S.go[w]-2)]);
    if(S.mult[w]>1)mul.push(['흔들기·폭탄',S.mult[w]]);
    const lp=piCount(S.cap[l],h===l?asPi!==false:true);
    if(r.pp>0&&lp>0&&lp<=7){mul.push([`피박 (상대 피 ${lp}장)`,2]);flags.pibak=true}
    if(r.gp>0&&lr.gN===0){mul.push(['광박',2]);flags.gwangbak=true}
    if(r.yN>=7){mul.push(['멍따 (열끗 7장 이상)',2]);flags.meong=true}
    if(S.go[l]>0)mul.push(['고박 (상대가 고 했다가 짐)',2]);
    flags.score=r.total;
  }
  const Q=Quest.of(S);
  if(Q){
    const gkPi=kind==='normal'&&h===w&&asPi,ok=Quest.done(S,w,gkPi);
    flags.quest={...S.quest,ok,n:Quest.count(S,w,gkPi)};
    if(ok&&Q.add){rows.push([`퀘스트: ${Q.name}`,Q.add]);base+=Q.add}
    if(ok&&Q.x)mul.push([`퀘스트: ${Q.name}`,Q.x]);
  }
  const nag=o.nag|0;
  if(nag)mul.push([`나가리 ${nag}판 누적`,2**nag]);
  const fin=base*mul.reduce((a,m)=>a*m[1],1);
  return {w,l,kind,base,rows,mul,fin,nag,gukjin:h<0||kind!=='normal'?null:(asPi?'pi':'yeol'),gukjinHolder:h,...flags};
}
function gukjinChoice(S,w,o={}){
  if((o.kind||'normal')!=='normal')return null;
  const h=gukjinHolder(S);if(h<0)return null;
  const pi=settleWith(S,w,o,true),yeol=settleWith(S,w,o,false);
  const same=pi.fin===yeol.fin&&!!pi.pibak===!!yeol.pibak&&!!pi.meong===!!yeol.meong&&pi.base===yeol.base;
  const best=h===w?(yeol.fin>pi.fin?'yeol':'pi'):(yeol.fin<pi.fin?'yeol':'pi');
  return {holder:h,pi,yeol,best,same};
}
function settle(S,w,o={}){
  let g=o.gukjin||'auto';
  if(g==='auto'){const ch=gukjinChoice(S,w,o);g=ch?ch.best:'pi'}
  return settleWith(S,w,o,g==='pi');
}

function checkCards(S){
  const all=S.hands[0].concat(S.hands[1],S.floor,S.pile,S.cap[0],S.cap[1],S.held,...Object.values(S.stuck)).filter(c=>c.t!=='dummy');
  const ids=new Set(all.map(c=>c.id));
  if(all.length!==S.total||ids.size!==S.total)throw new Error('card count '+all.length+' / '+ids.size+' / '+S.total);
}

return {MONTH,SPEC,SETS,Settings,newDeck,jokers,JOKER_ART,dressJokers,shuffle,byM,fourOf,calc,piCount,maxPi,steal,
  deal,beginTurn,playJoker,cardOptions,shake,bomb,place,choosePlace,flipOne,resolvePair,takeJokers,flipNeeds,takeFlip,finishTurn,
  isLastTurn,goStopScore,declareGo,gukjinHolder,gukjinChoice,settle,checkCards};
})();
var Settings=Engine.Settings;
