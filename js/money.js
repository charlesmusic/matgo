/* money.js — 판돈과 지갑 (게임 안에서만 쓰는 가짜 돈, DOM 없음)
 * 처음에 1,000만원씩 갖고 시작. 한 판에 오가는 돈은 둘 중 적은 쪽이 가진 돈까지(limit). 0원이 되면 파산 이벤트(event.js)를 거쳐야 다시 칠 수 있다.
 * 저장: Settings.data.wallet = {me, opp:{캐릭터번호:돈}, seen:마지막으로 정산한 네트워크 판, ko:상대를 파산시킨 횟수, bust:내가 파산한 횟수,
 *   debt:꿔 쓴 빚(이길 때마다 딴 돈의 30%로 갚음), tro:{캐릭터번호:받은 물건 수},
 *   vault:금고에 넣어 둔 돈. 판에서 잃거나 벌금으로 나가지 않는다}
 *   Money.get(mode,p)  Money.stake()  Money.settle(mode,승자,점수,점당)  Money.canPlay(mode)  Money.refillOpp()  Money.loan()  Money.give(mode,p,원)  Money.fmt(원)
 * 내 돈(me)은 1인용·2인용이 함께 쓴다. 2인용 판에서는 두 기기가 똑같이 계산하도록, 판을 시작할 때 서로 알린 돈(T)으로 한도를 정한다.
 */
var Money=(()=>{
const START=10000000,STAKES=[[10000,'1만원'],[100000,'10만원']];
const ok=n=>Number.isFinite(n)&&n>=0;
function W(){
  const D=Settings.data;let w=D.wallet;
  if(!w||!ok(w.me)||!w.opp)w=D.wallet={me:START,opp:{},ko:0,bust:0};
  return w;
}
const oppId=()=>+Settings.get('opp')||1;
const stake=()=>{const s=+Settings.get('stake');return STAKES.some(x=>x[0]===s)?s:STAKES[0][0]};
let T=null;                          // [내 돈, 상대 돈, 판 이름]
function get(mode,p){const w=W();if(mode===2)return T?T[p]:p===0?w.me:START;if(p===0)return w.me;const m=w.opp[oppId()];return ok(m)?m:START}
function put(mode,p,v){const w=W();if(mode===2){if(T)T[p]=v;if(p===0)w.me=v}else if(p===0)w.me=v;else w.opp[oppId()]=v}
/* 판 한도: 가진 돈보다 많이 잃지도, 많이 따지도 못한다 */
const limit=mode=>Math.min(get(mode,0),get(mode,1));
function settle(mode,win,fin,st){
  const l=1-win,want=fin*st,pay=Math.min(want,limit(mode));
  let repay=0,bust,again=false;
  if(mode===2){
    T[l]-=pay;T[win]+=pay;bust=T[l]===0;
    again=W().seen===T[2];               // 새로고침하고 돌아와 이미 정산한 판을 다시 보는 중
    if(!again){W().seen=T[2];W().me=Math.max(0,W().me+(win===0?pay:-pay))}
    T[0]=W().me;
  }else{put(mode,l,get(mode,l)-pay);put(mode,win,get(mode,win)+pay);bust=get(mode,l)===0}
  if(win===0&&debt()&&!again){repay=Math.min(debt(),Math.max(10000,Math.floor(pay*.3/10000)*10000));W().debt-=repay;put(mode,0,get(mode,0)-repay)}
  if(bust&&!again){if(l===0)W().bust++;else if(mode===1)W().ko++}
  Settings.save();
  return {stake:st,want,pay,capped:pay<want,repay,bust,again,loser:l};
}
const canPlay=mode=>get(mode,0)>0&&get(mode,1)>0;
const broke=mode=>get(mode,0)<=0?0:1;   // 누가 파산했는지 (canPlay 가 거짓일 때)
/* 파산 이벤트에서 부르는 것들 */
const LOAN={get:10000000,owe:15000000};
const debt=()=>W().debt||0;
/* 하루 충전 제한: 파산해서 돈을 마련할 때마다 1번. 기록 초기화로도 돈이 늘면 1번으로 센다. 밤 12시(기기 시각)에 새로 시작 */
const REFILL=7,NICKFEE=7000000;
const today=()=>{const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};
function R(){const D=Settings.data;if(!D.refill||D.refill.d!==today())D.refill={d:today(),n:0};return D.refill}
const left=()=>Math.max(0,REFILL-R().n);
const use=()=>{R().n++};
function untilMidnight(){const n=new Date(),m=Math.max(1,Math.ceil((new Date(n.getFullYear(),n.getMonth(),n.getDate()+1)-n)/6e4)),h=Math.floor(m/60);return (h?h+'시간 ':'')+(m%60?m%60+'분':'').trim()}
/* 닉네임 값처럼 내 지갑에서 쓰는 돈. 0원이 되면 파산이라 1만원은 남아야 한다 */
const lack=n=>Math.max(0,n+10000-W().me);
function pay(n){if(lack(n))return false;W().me-=n;Settings.save();return true}
function loan(){if(left()<=0)return;use();W().me+=LOAN.get;if(T)T[0]=W().me;W().debt=debt()+LOAN.owe;Settings.save()}
function give(mode,p,n){if(p===0){if(left()<=0)return;use()}put(mode,p,get(mode,p)+n);Settings.save()}
/* 금고: VUNIT 단위로만 넣고 꺼낸다. 넣기는 가진 돈이 VMIN 이상일 때만(한 묶음 넣을 때마다 따짐), 꺼내기는 언제든지.
 * 넣을 때는 수수료가 없고, 꺼낼 때 1/VCUT 을 뗀다. 금고에서는 묶음 그대로 빠지고 받는 돈에서 떼므로 금고 돈은 늘 VUNIT 단위로 남는다 */
const VUNIT=10000000,VMIN=20000000,VCUT=10;
const vaultFee=n=>n*VUNIT/VCUT,vaultNet=n=>n*VUNIT-vaultFee(n);   // n묶음 꺼낼 때의 수수료 · 받는 돈
const vault=()=>W().vault||0,total=()=>W().me+vault();
const canIn=()=>Math.max(0,Math.floor((W().me-VMIN)/VUNIT)+1),canOut=()=>Math.floor(vault()/VUNIT);   // 묶음 수
/* n묶음 넣기(+) · 꺼내기(-) */
function moveVault(n){
  if(!Number.isInteger(n)||!n||n>canIn()||-n>canOut())return false;
  const w=W();w.me+=n>0?-n*VUNIT:vaultNet(-n);w.vault=vault()+n*VUNIT;if(T)T[0]=w.me;Settings.save();return true;
}
/* 도망 벌금(flee.js): 가진 돈까지만 낸다. 1인용이면 상대 캐릭터에게 몫을 준다 */
function fine(mode,id,all,share){
  const w=W(),p=Math.min(all,w.me);w.me-=p;w.flee=(w.flee||0)+1;if(p&&!w.me)w.bust++;
  if(mode===1){const m=w.opp[id];w.opp[id]=(ok(m)?m:START)+Math.min(share,p)}
  Settings.save();return p;
}
function gain(n){W().me+=n;Settings.save()}
/* 자리를 비운 사이 끝난 2인용 판의 돈. 이미 정산했으면 true */
function absent(gid,d){const w=W();if(w.seen===gid)return true;w.seen=gid;w.me=Math.max(0,w.me+d);if(d<0&&!w.me)w.bust++;Settings.save();return false}
function refillOpp(){W().opp[oppId()]=START;Settings.save()}
function setTwo(a){T=a&&a.slice()}   // 2인용 판 시작: [내 돈, 상대 돈, 판 이름] · 방을 나가면 null
function addTrophy(id){const t=W().tro||(W().tro={});t[id]=(t[id]||0)+1;Settings.save()}
/* 기록 초기화. 금고도 비운다. 돈이 늘어나는 초기화는 충전 1번으로 세고, 오늘 충전을 다 썼으면 돈과 빚은 그대로 둔다 */
const resetKind=()=>total()>=START?'free':left()>0?'refill':'keep';
function reset(){
  const k=resetKind(),{me,debt:d}=W();if(k==='refill')use();
  Settings.data.wallet=null;W();if(k==='keep'){W().me=me;W().debt=d||0}
  Settings.save();return k;
}
function fmt(n){
  const s=n<0?'-':'';n=Math.abs(n);const e=Math.floor(n/1e8),m=Math.floor(n%1e8/1e4);
  return s+(e?e.toLocaleString()+'억':'')+(e&&m?' ':'')+(m||!e?(m?m.toLocaleString()+'만':'0'):'')+'원';
}
return {START,STAKES,stake,get,limit,settle,canPlay,reset,fmt,stats:()=>({ko:W().ko||0,bust:W().bust||0,flee:W().flee||0}),
  VUNIT,VMIN,vault,total,canIn,canOut,moveVault,vaultFee,vaultNet,REFILL,NICKFEE,left,untilMidnight,lack,pay,resetKind,LOAN,debt,loan,give,fine,gain,absent,broke,refillOpp,setTwo,trophies:()=>W().tro||{},addTrophy};
})();
