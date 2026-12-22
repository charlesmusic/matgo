/* game.js — 진행 컨트롤러: Engine(규칙) + AI + UI + Hooks 를 묶는다.
 * 모든 '보이는 순간'에 UI.render() 후 Hooks.emit(...) 을 기다린다 (이벤트 목록은 hooks.js 참고).
 * GID: 메뉴로 나가거나 새 판을 시작하면 증가 → 진행 중이던 비동기 턴은 스스로 멈춘다.
 * TEST(window.__TEST): 양쪽 모두 AI, 대화상자/알림/대기 즉시 통과, 매 턴 카드 보존 검사,
 *   판이 끝나면 window.__onEnd({w,fin,rows,mul,kind,result} | {nagari:true}) 호출.
 */
var Game=(()=>{
const TEST=!!(typeof window!=='undefined'&&window.__TEST);
const sleep=ms=>TEST?Promise.resolve():new Promise(r=>setTimeout(r,ms));
let S=null,mode=1,nag=0,starter=0,waiting=false,GID=0,nextDeck=null,stake=0;
const names=()=>mode===1?['나','컴퓨터']:['1P','2P'];
const isAI=p=>TEST||(mode===1&&p===1);
/* 자동 치기(1인용): 내 패를 컴퓨터가 대신 친다. 고·스톱만 나에게 묻는다 */
const isAuto=()=>!TEST&&mode===1&&Settings.get('auto')===true;
const bot=p=>isAI(p)||(p===0&&isAuto());
const viewer=()=>mode===1?0:S.turn;
const level=p=>p===0&&isAuto()?'hard':Settings.get('aiLevel')||'normal';
const ctx=()=>({S,mode,waiting,isAI,isAuto,viewer,names,nag,starter,stake:stake||Money.stake()});
async function emit(name,data){UI.render();await Hooks.emit(name,data)}

async function newGame(){
  const g=++GID,E=async(n,d)=>{await emit(n,d);return g===GID};
  S=Engine.deal({starter,deck:nextDeck});nextDeck=null;
  UI.sel=null;waiting=false;stake=Money.stake();   // 판돈은 판을 시작할 때 정해진다
  if(mode===2&&Settings.get('cover')&&!TEST){
    await UI.askCover(starter,names());
    if(g!==GID)return;
    S.lastView=starter;
  }
  if(!await E('deal',{starter,hands:S.hands,floor:S.floor,pile:S.pile.length,floorJokers:S.floorJokers}))return;
  if(S.floorJokers.length){
    if(!await E('capture',{player:starter,cards:S.floorJokers,source:'deal'}))return;
    if(!await E('special',{player:starter,kind:'보너스',from:'deal',stolen:0}))return;
  }
  if(S.chong){
    const c=S.chong;
    if(!await E('special',{player:c.p,kind:'총통',month:c.m,from:c.from}))return;
    return endGame(c.p,{kind:'chong',month:c.m,floor:c.from==='floor'});
  }
  nextTurn();
}
async function nextTurn(){
  if(!S||S.over)return;
  const g=GID;
  if(!S.hands[0].length&&!S.hands[1].length)return nagari();
  const p=S.turn;
  if(!S.hands[p].length){S.turn=1-p;return nextTurn()}
  if(mode===2&&Settings.get('cover')&&!TEST&&S.lastView!==p){
    UI.render();
    await UI.askCover(p,names());
    if(g!==GID)return;
  }
  S.lastView=p;
  await emit('turnStart',{player:p,ai:isAI(p)});if(g!==GID)return;
  if(bot(p)){await sleep(Settings.get('speedMode')?350:700);if(g!==GID)return;if(bot(p))return play(p,AI.choose(S,p,level(p)))}
  waiting=true;UI.render();
}
function humanCard(id){
  if(!S||!waiting)return null;
  const v=viewer();if(S.turn!==v||isAI(v))return null;
  return S.hands[v].find(x=>x.id===id)||null;
}
function setAuto(on){
  Settings.set('auto',!!on);
  if(!S||S.over)return;
  if(on&&waiting&&isAuto()&&S.turn===0){waiting=false;UI.sel=null;play(0,AI.choose(S,0,level(0)))}   // 내 차례에 켜면 바로 이어서 친다
  else UI.render();
}
function playHuman(c){if(!humanCard(c.id))return;waiting=false;play(viewer(),c)}

async function pick(p,opts,src){
  const [a,b]=opts;
  if(a.t===b.t&&a.pi===b.pi&&a.s===b.s)return a;
  if(bot(p))return AI.pick(S,p,opts,level(p));
  return UI.askPick(src,opts);
}
async function play(p,c){
  const g=GID,alive=()=>g===GID,E=async(n,d)=>{await emit(n,d);return alive()};
  const T=Engine.beginTurn(S,p);
  const emitNew=async from=>{for(const s of T.specials.slice(from))if(!await E('special',s))return false;return true};
  /* 조커 내기: 피로 가져오고(+피 뺏기), 더미에서 한 장 가져와 한 번 더 */
  if(c.bonus){
    const r=Engine.playJoker(S,T,c);
    if(!await E('cardPlayed',{player:p,card:c,cards:[c],joker:true,bomb:false}))return;
    if(!await E('capture',{player:p,cards:[c],source:'joker'}))return;
    if(r.stolen.length&&!await E('steal',{cards:r.stolen,from:1-p,to:p,reason:'joker'}))return;
    if(r.drawn&&!await E('draw',{player:p,card:r.drawn}))return;
    if(!await emitNew(0))return;
    if(TEST)Engine.checkCards(S);
    if(r.chong){
      if(!await E('special',{player:p,kind:'총통',month:r.chong,from:'draw'}))return;
      return endGame(p,{kind:'chong',month:r.chong});
    }
    S.lastView=p;
    return nextTurn();
  }
  const o=Engine.cardOptions(S,p,c);
  let bombed=false;
  if(o.bomb){
    const ok=bot(p)?AI.bomb(S,p,c):await UI.askBomb(c.m);
    if(!alive())return;
    if(ok){
      const n=T.specials.length,r=Engine.bomb(S,T,c);bombed=true;
      if(!await E('cardPlayed',{player:p,card:c,cards:r.cards,joker:false,bomb:true}))return;
      if(!await emitNew(n))return;
      if(!await E('cardsPlacedOnFloor',{player:p,cards:r.cards,month:c.m,source:'bomb'}))return;
    }
  }else if(o.shake){
    const ok=bot(p)?AI.shake(S,p,c):await UI.askShake(c.m);
    if(!alive())return;
    const n=T.specials.length;Engine.shake(S,T,c.m,ok);
    if(!await emitNew(n))return;
  }
  if(!bombed){
    const r=Engine.place(S,T,c);
    if(!await E('cardPlayed',{player:p,card:c,cards:[c],joker:false,bomb:false}))return;
    if(c.t!=='dummy'&&!await E('cardsPlacedOnFloor',{player:p,cards:[c],month:c.m,source:'hand'}))return;
    if(r.needPick){const s=await pick(p,r.needPick,c);if(!alive())return;Engine.choosePlace(T,s)}
  }
  /* 더미 뒤집기 (조커면 가져가고 한 장 더) */
  for(;;){
    const n=T.specials.length,f=Engine.flipOne(S,T);
    if(!f)break;
    if(!await E('flip',{player:p,card:f.card,joker:f.joker,pileLeft:S.pile.length}))return;
    if(f.joker){
      if(!await E('capture',{player:p,cards:[f.card],source:'joker'}))return;
      if(f.stolen.length&&!await E('steal',{cards:f.stolen,from:1-p,to:p,reason:'joker'}))return;
      if(!await emitNew(n))return;
      continue;
    }
    if(!await E('cardsPlacedOnFloor',{player:p,cards:[f.card],month:f.card.m,source:'pile'}))return;
    break;
  }
  let n=T.specials.length;
  Engine.resolvePair(S,T);
  if(!await emitNew(n))return;
  const G=Engine.flipNeeds(S,T);let pk=null;
  if(G){pk=await pick(p,G,T.f);if(!alive())return}
  n=T.specials.length;
  Engine.takeFlip(S,T,pk);
  if(!await emitNew(n))return;
  n=T.specials.length;
  const R=Engine.finishTurn(S,T);
  if(TEST)Engine.checkCards(S);
  if(R.take.length&&!await E('capture',{player:p,cards:R.take,source:'turn'}))return;
  if(R.stolen.length&&!await E('steal',{cards:R.stolen,from:1-p,to:p,reason:'turn'}))return;
  if(!await emitNew(n))return;
  if(!await E('turnEnd',{player:p,specials:R.specials.map(s=>s.kind),stolen:R.stolen.length,captured:R.take}))return;
  if(R.threePpeok){
    if(!await E('special',{player:p,kind:'쓰리뻑',count:S.ppeokN[p]}))return;
    return endGame(p,{kind:'threePpeok'});
  }
  const sc=Engine.goStopScore(S,p);
  if(sc){
    let go=false;
    if(S.hands[p].length>0){
      go=isAI(p)?AI.go(S,p,level(p)):await UI.askGo(sc,S.go[p]);
      if(!alive())return;
    }
    if(go){const k=Engine.declareGo(S,p);if(!await E('goDeclared',{player:p,count:k,score:sc}))return}
    else{if(!await E('stop',{player:p,score:sc}))return;return endGame(p)}
  }
  S.turn=1-p;
  nextTurn();
}
async function endGame(w,extra={}){
  const g=GID;
  S.over=true;waiting=false;
  const o={...extra,nag};
  let gk='auto';
  const ch=Engine.gukjinChoice(S,w,o);
  if(ch&&!ch.same){
    gk=bot(ch.holder)?ch.best:await UI.askGukjin(ch,names());
    if(g!==GID)return;
  }
  const res=Engine.settle(S,w,{...o,gukjin:gk});
  nag=0;starter=w;
  const D=Settings.data,Tt=mode===1?D.t1:D.t2;Tt[w]+=res.fin;Tt[1-w]-=res.fin;Settings.save();
  const pay=TEST?null:Money.settle(mode,w,res.fin,stake);
  UI.render();
  await Hooks.emit('gameEnd',{result:res,pay});
  if(g!==GID)return;
  if(TEST){window.__onEnd&&window.__onEnd({w,fin:res.fin,rows:res.rows,mul:res.mul,kind:res.kind,result:res});return}
  setTimeout(()=>{if(g!==GID)return;UI.showResult(res,names(),pay,mode).then(v=>{
    if(!v)return showMenu();
    if(pay.bust)return bustThen(mode,pay.loser,newGame);   // 파산 이벤트를 끝내야 다음 판
    newGame();
  });if(isAuto()&&!pay.bust)UI.autoNext()},600);
}
async function nagari(){
  const g=GID;
  S.over=true;waiting=false;nag++;UI.render();
  await Hooks.emit('nagari',{count:nag});
  if(g!==GID)return;
  if(TEST){window.__onEnd&&window.__onEnd({nagari:true});return}
  UI.showNagari(nag).then(v=>v?newGame():showMenu());
  if(isAuto())UI.autoNext();
}
function showMenu(){GID++;S=null;waiting=false;UI.showMenu()}
function bustThen(m,loser,next){
  const g=GID;
  return BustEvent.run(m,loser).then(v=>{
    if(g!==GID)return;
    if(!v)return showMenu();
    if(v==='switch'||!Money.canPlay(m))return start(m);   // 바꾼 상대도 파산해 있을 수 있음
    next();
  });
}
function start(m){
  if(!Money.canPlay(m))return bustThen(m,Money.broke(m),()=>start(m));
  mode=m;nag=0;starter=0;UI.hideMenu();newGame()}

const api={ctx,start,showMenu,newGame,humanCard,playHuman,setAuto,state:()=>S};
if(TEST)window.__api={newGame,setMode:m=>{mode=m},state:()=>S,calc:Engine.calc,Engine,Hooks,
  stack:d=>{nextDeck=d},setStarter:p=>{starter=p},setNag:n=>{nag=n},getNag:()=>nag};
return api;
})();
if(!(typeof window!=='undefined'&&window.__TEST)){UI.init();Game.showMenu()}
