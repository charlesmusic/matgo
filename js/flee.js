/* flee.js — 판이 깔린 뒤에는 그냥 나갈 수 없다
 *  · 메뉴의 나가기: 컴퓨터가 내 패로 그 판을 끝까지 치고 로비로 (game.js leaveGame)
 *  · 앱을 끄거나 새로고침해서 빠져나감: 다시 열면 '돌아가서 마저 치기' 또는 '벌금 내고 그만두기'.
 *    벌금 FINE 중 PAY 는 상대가 받는다. 돈이 모자라면 가진 만큼만. 판이 끝까지 진행되면(상대가 대신 치기로 끝낸 것 포함) 벌금은 없다
 * 저장: Settings.data.live = 치는 중인 판. 판이 끝나면 지운다
 *   1인용 {m:1, o:상대, s:판 상태, nag, starter, stake, mv:막 낸 패, out:나가는 중}
 *   2인용 {m:2, code, role, n:몇째 판, gid, opp:상대 돈, out}
 */
var Flee=(()=>{
const FINE=6000000,PAY=5000000;
const live=()=>Settings.data.live||null;
let free=null,watch=null;
/* 다른 창에서 치고 있는 판을 도망으로 보지 않도록, 치는 동안 자물쇠를 쥔다 */
function hold(){if(free||!navigator.locks)return;navigator.locks.request('matgo-live',()=>new Promise(r=>{free=r})).catch(()=>{})}
const taken=()=>navigator.locks?navigator.locks.request('matgo-live',{ifAvailable:true},l=>!l).catch(()=>false):Promise.resolve(false);
function set(L){Settings.data.live=L;Settings.save();hold()}
function patch(o){if(live()){Object.assign(live(),o);Settings.save()}}
function clear(){if(live()){delete Settings.data.live;Settings.save()}if(free){free();free=null}if(watch){watch.destroy();watch=null}}
const pack=S=>JSON.parse(JSON.stringify({...S,ppeok:[...S.ppeok]})),unpack=s=>{const S=JSON.parse(JSON.stringify(s));S.ppeok=new Map(S.ppeok);return S};
const won=n=>Money.fmt(n);
const ruleText=()=>`벌금 <b>${won(FINE)}</b>을 내고, 그중 <b>${won(PAY)}</b>은 상대가 받아요.`;

/* 벌금 내기. who: 상대 이름 */
async function pay(L,who,why){
  const p=Money.fine(L.m,L.o,FINE,PAY);clear();
  await UI.ask(`<h2>벌금 ${won(p)}</h2><p>${why}<br>그중 <b>${won(Math.min(PAY,p))}</b>은 ${who}에게 갔어요.</p><p>남은 돈 <b>${won(Money.get(1,0))}</b>${p<FINE?'<br>돈이 모자라서 가진 만큼만 냈어요.':''}</p>`,[{t:'알겠어요',v:1}]);
  Hooks.emitSync('menuShown',{});UI.menuRecords();
}
const got=(n,who)=>`${who}님이 도망갔어요!<small>벌금 중 ${won(n)}을 받았어요</small>`;
let busy=false;
/* 앱을 열 때, 그리고 새 판을 시작하려 할 때. 처리할 판이 있었으면 true */
async function check(){
  let L=live();if(!L||busy)return !!L;
  busy=true;
  try{
    if(await taken()){await new Promise(r=>setTimeout(r,600));if(await taken()){UI.note('다른 창에서 치고 있는 판이 있어요.');return true}}
    if(L.m===1){
      const c=CHARS.find(x=>x.id===L.o)||CHARS[0];
      const v=await UI.ask(`<h2>치던 판이 남아 있어요</h2><p>${c.n}와의 판이 아직 안 끝났어요.<br>그만두면 ${ruleText()}</p>`.replace(`${c.n}와`,c.n+(((c.n.charCodeAt(c.n.length-1)-0xAC00)%28)?'과':'와')),[{t:'돌아가서 마저 치기',v:1},{t:'벌금 내고 그만두기',v:0,cls:'red'}]);
      if(v&&L.s)Game.resume(L);else await pay(L,c.n,'치던 판을 두고 나갔어요.');
      return true;
    }
    for(;;){
      UI.wait('치던 판을 확인하는 중…');
      const r=await Net.peek(L),who=r.who||'상대';UI.dropAsk();
      if(r.st==='net'){
        const v=await UI.ask(`<h2>치던 판을 확인하지 못했어요</h2><p>친구와 치던 판이 남아 있는데, 인터넷 연결이 안 돼요.</p>`,[{t:'다시 확인',v:1},{t:'벌금 내고 그만두기',v:2,cls:'red'},{t:'나중에',v:0,cls:'gray'}]);
        if(v===1)continue;if(v===2)await pay(L,who,'치던 판을 두고 나갔어요.');return true;
      }
      if(r.st==='done'){
        const again=Money.absent(L.gid,r.d.me);clear();
        if(!again&&r.d.me)Net.record(r.d.me>0?0:1,Math.abs(r.d.me));
        await UI.ask(`<h2>자리를 비운 사이 판이 끝났어요</h2><p>${r.d.me===0?'나가리였어요.':`${who}님에게 ${r.d.me>0?'이겼어요! +':'졌어요. -'}${won(Math.abs(r.d.me))}`}</p><p>끝까지 친 판이라 벌금은 없어요.</p>`,[{t:'알겠어요',v:1}]);UI.menuRecords();return true;
      }
      if(r.st==='paid'){const n=Math.min(PAY,L.opp);Money.gain(n);clear();await UI.ask(`<h2>${got(n,who)}</h2>`,[{t:'알겠어요',v:1}]);UI.menuRecords();return true}
      if(r.st!=='open'){await pay(L,who+'님','치던 판에 돌아오지 않아서 판이 닫혔어요.');return true}
      const v=await UI.ask(`<h2>치던 판이 남아 있어요</h2><p>${who}님과의 판이 아직 안 끝났어요.<br>그만두면 ${ruleText()}</p>`,[{t:'돌아가서 마저 치기',v:1},{t:'벌금 내고 그만두기',v:0,cls:'red'}]);
      if(v){Net.join(L.code);return true}
      if(!await Net.flee(L))continue;
      await pay(L,who+'님','치던 판을 두고 나갔어요.');return true;
    }
  }finally{busy=false}
}
function init(){
  addEventListener('beforeunload',e=>{if(live()&&Game.playing()){e.preventDefault();e.returnValue=''}});
  /* 휴대폰 뒤로 가기로 게임이 꺼지지 않게 */
  addEventListener('popstate',()=>{if(Game.playing())back()});
}
function back(){watch=null;guard();if(document.querySelector('#sheet').classList.contains('hide'))UI.askLeave();else UI.closePanel(0)}
/* CloseWatcher 가 있으면 방문 기록을 쌓지 않는다. 기록이 쌓이면 '게임 종료' 버튼(window.close)이 막힌다 */
function guard(){
  if(matchMedia('(hover:hover) and (pointer:fine)').matches)return;
  if(window.CloseWatcher){if(!watch)try{watch=new CloseWatcher();watch.onclose=()=>{if(Game.playing())back();else watch=null}}catch(e){}return}
  try{if(!(history.state&&history.state.g))history.pushState({g:1},'')}catch(e){}}
return {FINE,PAY,live,set,patch,clear,pack,unpack,check,init,guard,ruleText,got};
})();
