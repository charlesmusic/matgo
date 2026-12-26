/* quest.js — 이벤트 판의 퀘스트 (규칙만, DOM 없음. 화면은 questui.js)
 * 다섯 판에 한 판꼴(RATE)로 이벤트 판이 되고, 퀘스트가 하나 걸린다. 두 사람 모두 같은 퀘스트를 노리며,
 * 판이 끝났을 때 '이긴 사람'이 퀘스트를 채웠으면 보상을 받는다: add = 기본 점수에 더하기, x = 점수 배수.
 *   Quest.roll(seed) → {id, m?} | null   S.quest 에 넣어 둔다. seed 가 같으면 언제나 같다 → 2인용의 두 화면이 같다 (net.js)
 *   Quest.of(S) → 퀘스트 설명 {name, how, goal, cards, x|add} | null
 *   Quest.count(S,p,gkPi)  지금까지 모은 수 (gkPi: 국진을 쌍피로 셈)   Quest.done(S,p,gkPi)   Quest.blocked(S,p) 상대가 가져가서 이제 못 채움
 *   Quest.reward(q) → '점수 ×2' | '+5점'
 * S.did[p] = {쪽:1, …} 그 판에서 한 일의 횟수 (engine.js finishTurn 이 센다)
 */
var Quest=(()=>{
const RATE=.2;
const MON=['','1월 송학','2월 매조','3월 벚꽃','4월 흑싸리','5월 난초','6월 모란','7월 홍싸리','8월 공산','9월 국화','10월 단풍','11월 오동','12월 비'];
const set=s=>c=>c.s===s,G=c=>c.t==='g',Y=c=>c.t==='y',T=c=>c.t==='t';
/* 보상은 컴퓨터끼리 쳐서 이긴 쪽이 채운 비율에 맞췄다: 흔하면(40~80%) 더하기, 보통이면(10~50%) ×2, 드물면(10% 안팎) ×3 */
const LIST={
  hong:{name:'홍단 모으기',how:'1·2·3월 빨간 띠 3장',goal:3,f:set('hong'),x:3},
  cheong:{name:'청단 모으기',how:'6·9·10월 파란 띠 3장',goal:3,f:set('cheong'),x:3},
  cho:{name:'초단 모으기',how:'4·5·7월 띠 3장',goal:3,f:set('cho'),x:3},
  godori:{name:'고도리 잡기',how:'2·4·8월 새 3장',goal:3,f:set('godori'),x:3},
  gwang:{name:'광 3장 모으기',how:'광 다섯 장 중 아무거나 3장',goal:3,f:G,x:2},
  yeol3:{name:'멍텅구리 3장',how:'열끗 그림 3장',goal:3,f:Y,add:3},
  yeol5:{name:'멍텅구리 5장',how:'열끗 그림 5장',goal:5,f:Y,x:2},
  tti5:{name:'띠 5장 모으기',how:'어떤 띠든 5장',goal:5,f:T,add:5},
  pi:{name:'피 15장 모으기',how:'쌍피는 2장, 쓰리피는 3장으로 셈',goal:15,pi:true,add:3},
  month:{name:'네 장 싹 모으기',how:'같은 달 4장을 모두 내가',goal:4,x:3},
  jjok:{name:'쪽 하기',how:'낸 패가 뒤집은 패와 맞으면 쪽',goal:1,unit:'번',did:['쪽'],x:2},
  ppeok:{name:'뻑 먹기',how:'싸 놓은 뻑 가져가기 (자뻑도 돼요)',goal:1,unit:'번',did:['뻑먹기','자뻑'],x:2},
  shake:{name:'흔들기나 폭탄',how:'같은 달 3장으로 흔들거나 폭탄',goal:1,unit:'번',did:['흔들기','폭탄'],x:2},
  go:{name:'고 부르기',how:'고를 한 번 이상 부르고 이기기',goal:1,unit:'번',go:true,x:2},
};
function rng(seed){
  if(seed===undefined)return Math.random;
  let h=2166136261;for(const c of 'quest:'+seed)h=Math.imul(h^c.charCodeAt(0),16777619);
  return ()=>{h=Math.imul(h^h>>>15,2246822507);h=Math.imul(h^h>>>13,3266489909);h^=h>>>16;return (h>>>0)/4294967296};
}
function roll(seed){
  const r=rng(seed);if(r()>=RATE)return null;
  const ids=Object.keys(LIST),q={id:ids[r()*ids.length|0]};
  if(q.id==='month')q.m=1+(r()*12|0);
  return q;
}
function of(S){
  const q=S&&S.quest,L=q&&LIST[q.id];if(!L)return null;
  return q.id==='month'?{...L,name:`${MON[q.m]} 4장`,how:`${q.m}월 네 장을 모두 내가 가져오기`,f:c=>c.m===q.m}:L;
}
function count(S,p,gkPi){
  const q=of(S);if(!q)return 0;
  if(q.go)return S.go[p];
  if(q.did)return q.did.reduce((a,k)=>a+((S.did&&S.did[p][k])||0),0);
  const gk=c=>c.s==='gukjin';
  if(q.pi)return S.cap[p].reduce((a,c)=>a+(c.t==='p'?c.pi:gkPi&&gk(c)?2:0),0);
  return S.cap[p].filter(c=>q.f(c)&&!(gkPi&&q.f===Y&&gk(c))).length;
}
const done=(S,p,gkPi)=>{const q=of(S);return !!q&&count(S,p,gkPi)>=q.goal};
function blocked(S,p){
  const q=of(S);if(!q||!q.f)return false;
  const all=q.f===G?5:q.f===Y?9:q.f===T?10:q.goal;   // 판 전체에 있는 장수
  return all-count(S,1-p)<q.goal;
}
const reward=q=>q.x?`점수 ×${q.x}`:`+${q.add}점`;
return {RATE,LIST,roll,of,count,done,blocked,reward};
})();
