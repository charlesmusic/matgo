/* count.js — 몇 사람이 쓰는지만 센다 (1인용 포함)
 * 기기마다 하루 한 번, 서버의 숫자를 1 올린다. 닉네임·기기 번호 같은 것은 보내지도 남기지도 않는다.
 *   count/전체           지금까지 온 기기 수 (기기마다 처음 한 번)
 *   count/날짜별/{날짜}   그날 온 기기 수 (한국 날짜)
 * 이 기기가 이미 셌는지는 이 기기 안(matgoCount)에만 적는다. 숫자는 서버 규칙으로 막아 게임에서는 읽을 수 없고,
 * 주인이 Firebase 화면에서만 본다. 실패하면(인터넷 끊김 등) 적지 않고 다음에 다시 센다.
 */
var Count=(()=>{
const URL_='https://matgo-16f57-default-rtdb.asia-southeast1.firebasedatabase.app/count.json?print=silent',KEY='matgoCount';
const on=()=>location.hostname==='charlesmusic.github.io'&&!navigator.webdriver||!!window.__COUNT;   // 시험할 때는 __COUNT 에 시험 서버 주소를 넣는다
const today=()=>new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
let busy=false;
async function hit(){
  if(busy||document.hidden||!on())return;
  let was='';try{was=localStorage.getItem(KEY)||'';localStorage.setItem(KEY,was)}catch(e){return}   // 적어 둘 수 없으면 열 때마다 세게 되므로 세지 않는다
  const d=today();if(was===d)return;
  const up={'.sv':{increment:1}},v={['날짜별/'+d]:up};if(!was)v['전체']=up;
  busy=true;
  try{const r=await fetch(window.__COUNT||URL_,{method:'PATCH',body:JSON.stringify(v)});if(r.ok)localStorage.setItem(KEY,d)}catch(e){}
  busy=false;
}
function init(){hit();document.addEventListener('visibilitychange',hit)}   // 켜 둔 채 날이 바뀐 앱도 다시 볼 때 센다
return {init};
})();
