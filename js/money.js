/* money.js — 판돈과 지갑 (게임 안에서만 쓰는 가짜 돈, DOM 없음)
 * 처음에 1,000만원씩 갖고 시작. 한 판에 오가는 돈은 둘 중 적은 쪽이 가진 돈까지(limit). 0원이 되면 파산 이벤트(event.js)를 거쳐야 다시 칠 수 있다.
 * 저장: Settings.data.wallet = {me, opp:{캐릭터번호:돈}, two:[1P,2P], ko:상대를 파산시킨 횟수, bust:내가 파산한 횟수,
 *   debt:꿔 쓴 빚(1인용, 이길 때마다 딴 돈의 30%로 갚음), tro:{캐릭터번호:받은 물건 수}}
 *   Money.get(mode,p)  Money.stake()  Money.settle(mode,승자,점수,점당)  Money.canPlay(mode)  Money.refillOpp()  Money.loan()  Money.give(mode,p,원)  Money.fmt(원)
 */
var Money=(()=>{
const START=10000000,STAKES=[[10000,'1만원'],[100000,'10만원']];
const ok=n=>Number.isFinite(n)&&n>=0;
function W(){
  const D=Settings.data;let w=D.wallet;
  if(!w||!ok(w.me)||!w.opp||!Array.isArray(w.two)||!w.two.every(ok))w=D.wallet={me:START,opp:{},two:[START,START],ko:0,bust:0};
  return w;
}
const oppId=()=>+Settings.get('opp')||1;
const stake=()=>{const s=+Settings.get('stake');return STAKES.some(x=>x[0]===s)?s:STAKES[0][0]};
function get(mode,p){const w=W();if(mode===2)return w.two[p];if(p===0)return w.me;const m=w.opp[oppId()];return ok(m)?m:START}
function put(mode,p,v){const w=W();if(mode===2)w.two[p]=v;else if(p===0)w.me=v;else w.opp[oppId()]=v}
/* 판 한도: 가진 돈보다 많이 잃지도, 많이 따지도 못한다 */
const limit=mode=>Math.min(get(mode,0),get(mode,1));
function settle(mode,win,fin,st){
  const l=1-win,want=fin*st,pay=Math.min(want,limit(mode));
  put(mode,l,get(mode,l)-pay);put(mode,win,get(mode,win)+pay);
  let repay=0;
  if(mode===1&&win===0&&debt()){repay=Math.min(debt(),Math.max(10000,Math.floor(pay*.3/10000)*10000));W().debt-=repay;put(1,0,get(1,0)-repay)}
  const bust=get(mode,l)===0;
  if(bust&&mode===1){if(l===1)W().ko++;else W().bust++}
  Settings.save();
  return {stake:st,want,pay,capped:pay<want,repay,bust,loser:l};
}
const canPlay=mode=>mode===2?get(2,0)>0&&get(2,1)>0:get(1,0)>0&&get(1,1)>0;
const broke=mode=>get(mode,0)<=0?0:1;   // 누가 파산했는지 (canPlay 가 거짓일 때)
/* 파산 이벤트에서 부르는 것들 */
const LOAN={get:10000000,owe:15000000};
const debt=()=>W().debt||0;
function loan(){W().me+=LOAN.get;W().debt=debt()+LOAN.owe;Settings.save()}
function give(mode,p,n){put(mode,p,get(mode,p)+n);Settings.save()}
function refillOpp(){W().opp[oppId()]=START;Settings.save()}
function setTwo(a){W().two=a.slice();Settings.save()}   // 2인용: [내 돈, 상대 돈] — 판마다 서로 알려 준 값
function addTrophy(id){const t=W().tro||(W().tro={});t[id]=(t[id]||0)+1;Settings.save()}
function reset(){Settings.data.wallet=null;W();Settings.save()}
function fmt(n){
  const s=n<0?'-':'';n=Math.abs(n);const e=Math.floor(n/1e8),m=Math.floor(n%1e8/1e4);
  return s+(e?e.toLocaleString()+'억':'')+(e&&m?' ':'')+(m||!e?(m?m.toLocaleString()+'만':'0'):'')+'원';
}
return {START,STAKES,stake,get,limit,settle,canPlay,reset,fmt,stats:()=>({ko:W().ko||0,bust:W().bust||0}),
  LOAN,debt,loan,give,broke,refillOpp,setTwo,trophies:()=>W().tro||{},addTrophy};
})();
