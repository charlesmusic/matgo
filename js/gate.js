/* gate.js — 휴대폰·태블릿 브라우저로 링크를 열면 게임보다 먼저 나오는 '앱으로 설치' 화면
 *  · 홈 화면 앱으로 열었을 때, PC, Claude 아티팩트 안에서는 나오지 않는다
 *  · 갤럭시 등 안드로이드: 브라우저가 설치 창을 줄 수 있으면(beforeinstallprompt) 단추 하나로 설치. 아니면 순서를 안내
 *  · 아이폰·아이패드: 설치 창을 띄울 방법이 없어 홈 화면에 추가하는 순서를 안내
 *  · 카톡·네이버 같은 앱 안의 브라우저에서는 설치가 안 되므로 바깥 브라우저로 넘긴다
 *  · 설치가 끝나면 '앱 열기' 단추로 설치한 앱을 띄운다(안드로이드). 브라우저는 사람이 누르지 않은 앱 열기를 막고,
 *    아이폰·아이패드는 웹 화면에서 홈 화면 앱을 여는 방법이 아예 없어 여는 순서만 안내한다
 *  · 초대 링크(?r=1234): 방 번호를 matgoInvite 에 적어 두고, 설치한 앱을 열면 net.js fromLink 가 이어받는다.
 *    아이폰·아이패드는 브라우저와 앱의 저장 공간이 달라 이어받지 못하므로 번호를 직접 넣게 안내한다
 *   Gate.ready  게임으로 넘어가도 될 때 풀리는 약속      Gate.open()  메인 화면의 설치 단추
 */
var Gate=(()=>{
const UA=navigator.userAgent,SKIP='matgoWeb',INV='matgoInvite',TRY='matgoOpen',INV_MS=30*60000;
const MAC=/Macintosh/.test(UA)&&navigator.maxTouchPoints>1,IPAD=/iPad/.test(UA)||MAC,IOS=IPAD||/iPhone|iPod/.test(UA);
const AND=/Android/.test(UA)||(/Linux/.test(UA)&&navigator.maxTouchPoints>1&&matchMedia('(pointer:coarse)').matches);   // 뒤쪽: '데스크톱 버전'으로 보는 갤럭시 탭
const KAKAO=/KAKAOTALK/i.test(UA),INAPP=KAKAO||/NAVER|DaumApps|Instagram|FBAN|FBAV|FB_IAB|Line\/|; wv\)/i.test(UA),SAMSUNG=/SamsungBrowser/.test(UA);
const app=()=>navigator.standalone===true||['fullscreen','standalone','minimal-ui'].some(m=>matchMedia(`(display-mode:${m})`).matches);
const mobile=(IOS||AND)&&window.top===window&&/github\.io$|^localhost$/.test(location.hostname);
const room=(/[?&]r=(\d{4})\b/.exec(location.search)||[])[1]||'';
const get=(s,k)=>{try{return window[s].getItem(k)}catch(e){return null}},put=(s,k,v)=>{try{v===null?window[s].removeItem(k):window[s].setItem(k,v)}catch(e){}};
const el=document.getElementById('gate');
let ev=null,mode='wait',on=false,tried=false,pass;
const ready=new Promise(r=>{pass=r});

/* ---------- 그림 ---------- */
const svg=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const SHARE=svg('<path d="M12 15V3M8 6.5 12 2.5l4 4M8 10H5.5v11h13V10H16"/>'),PLUS=svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>'),
  DOTS=svg('<path d="M5 12h.01M12 12h.01M19 12h.01" class="d"/>'),VDOTS=svg('<path d="M12 5v.01M12 12v.01M12 19v.01" class="d"/>'),BARS=svg('<path d="M4 6h16M4 12h16M4 18h16"/>');
const steps=L=>`<ol>${L.map(s=>`<li><span>${s}</span></li>`).join('')}</ol>`;
const add=`${PLUS} <b>홈 화면에 추가</b>`;
function iosSteps(){
  const last='<b>웹 앱으로 열기</b>가 보이면 켜 두고, <b>추가</b>를 누르세요.',go='홈 화면에서 <b>찰스맞고</b>를 여세요.';
  if(/CriOS|EdgiOS|FxiOS/.test(UA))return steps([`주소창 옆이나 메뉴에 있는 ${SHARE} <b>공유</b>를 누르세요.`,`목록에서 ${add}를 누르세요.`,last,go]);
  return steps([IPAD?`화면 오른쪽 위 ${SHARE} <b>공유</b>를 누르세요.`:`화면 아래 ${SHARE} <b>공유</b>를 누르세요.<small>안 보이면 ${DOTS} 를 먼저 누르세요.</small>`,
    `${add}를 누르세요.<small>안 보이면 <b>더 보기</b>를 누르세요.</small>`,last,go]);
}
const andSteps=()=>SAMSUNG?steps([`화면 아래 ${BARS} <b>메뉴</b>를 누르세요.`,`${PLUS} <b>현재 페이지 추가</b>를 누르세요.`,'<b>홈 화면</b>을 고르고 <b>추가</b>를 누르세요.'])
  :steps([`브라우저의 ${VDOTS} <b>메뉴</b>를 누르세요.`,`${add} 또는 <b>앱 설치</b>를 누르세요.`,'<b>설치</b>를 누르세요.']);

/* ---------- 화면 ---------- */
const played=()=>!!get('localStorage','matgoStats');
const big=(id,t)=>`<button type="button" class="gBig" data-g="${id}">${t}</button>`;
const newMoney=w=>played()?`<p class="gNote">${w}에서 모은 돈과 기록은 옮겨지지 않아요. 앱은 새로 시작해요.</p>`:'';
function body(){
  const br=IOS?'사파리':'크롬';
  if(mode==='inapp')return `<p>이 화면에서는 설치할 수 없어요.<br>${br}로 열면 설치할 수 있어요.</p>${big('out',br+'로 열기')}<p class="gNote">안 열리면 화면 구석의 메뉴에서 <b>다른 브라우저로 열기</b>를 고르세요.</p>`;
  if(mode==='ios')return iosSteps()+newMoney('이 브라우저');
  if(mode==='wait')return big('none" disabled aria-busy="true','설치 준비 중…');
  if(mode==='prompt')return big('go','앱으로 설치');
  if(mode==='busy')return `<p class="gBusy" role="status">설치하고 있어요. 잠깐만 기다려 주세요…</p>`;
  if(mode==='done')return `<p role="status">${tried?'<b>여기서는 앱이 바로 열리지 않아요.</b><br>홈 화면에서 <b>찰스맞고</b> 그림을 눌러 주세요.':'<b>앱이 설치되어 있어요!</b>'}</p>${big('app',tried?'다시 열어 보기':'앱 열기')}${tried?'':'<p class="gNote">다음부터는 홈 화면의 <b>찰스맞고</b> 그림으로 여세요.</p>'}`;
  return andSteps()+(SAMSUNG?`<p class="gNote">잘 안 되면 크롬에서 설치해 보세요.</p><button type="button" class="gSub" data-g="chrome">크롬으로 열기</button>${newMoney('삼성 인터넷')}`:'');
}
function roomNote(){
  if(!room||mode==='inapp')return '';
  const auto=!IOS&&!(mode==='manual'&&SAMSUNG);
  return `<p class="gRoom"><span>초대받은 방 번호</span><b>${room}</b><small>${auto||mode==='done'?'앱을 열면 이 방으로 안내해요.':'앱을 열고 <b>2인용</b>을 누른 다음 이 번호를 넣으세요.'}</small></p>`;
}
function draw(){
  if(!on)return;
  el.innerHTML=`<div class="gBox"><div class="gHead"><img src="icon-192.png" alt=""><div><h1>찰스맞고</h1><p>${mode==='done'?'이제 앱으로 치세요':'앱으로 설치하고 치세요'}</p></div></div>
<div class="gMain">${body()}${roomNote()}</div><button type="button" class="gSkip" data-g="skip">${mode==='done'?'앱 없이':'설치하지 않고'} ${room?room+'번 방에 들어가기':'여기서 하기'}</button></div>`;
}
const set=m=>{mode=m;draw()};
function show(){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});   // 브라우저 메뉴가 보여야 안내대로 누를 수 있다
  on=true;el.hidden=false;document.documentElement.classList.add('gated');
  if(INAPP)return set('inapp');
  if(IOS)return set('ios');
  if(get('sessionStorage',TRY)){put('sessionStorage',TRY,null);tried=true;return set('done')}   // 앱이 안 열려서 이 화면으로 되돌아왔다
  if(ev)return set('prompt');
  set('wait');
  installed().then(y=>{if(y&&(mode==='wait'||mode==='manual'))set('done')});
  setTimeout(()=>{if(mode==='wait')set('manual')},4000);
}
function hide(){
  on=false;el.hidden=true;el.innerHTML='';document.documentElement.classList.remove('gated');pass();
  if(typeof Hooks!=='undefined')Hooks.emitSync('menuShown',{});   // 메인 화면 음악 시작
}
const installed=()=>navigator.getInstalledRelatedApps?navigator.getInstalledRelatedApps().then(a=>a.length>0).catch(()=>false):Promise.resolve(false);
async function install(){
  const e=ev;if(!e)return set('manual');ev=null;
  try{e.prompt();const c=await e.userChoice;if(mode!=='done')set(c&&c.outcome==='accepted'?'busy':'manual')}catch(x){set('manual')}
  for(let i=0;i<20&&mode==='busy';i++){   // 설치가 끝났다는 소식(appinstalled)을 안 주는 브라우저는 직접 물어본다
    await new Promise(r=>setTimeout(r,1000));
    if(mode==='busy'&&(i===19||await installed()))set('done');
  }
}
const chrome=()=>{location.href='intent://'+location.host+location.pathname+(room?'?r='+room:'')+'#Intent;scheme=https;package=com.android.chrome;end'};
/* 설치한 앱 열기. 같은 주소로 가는 보통 링크는 브라우저 안에 머문다. 받을 앱이 없는 주소로 보내면 크롬이 대신할 주소(browser_fallback_url)를
   맡은 설치된 앱을 찾아 띄운다. 못 찾으면 이 화면이 다시 열린다 (TRY 로 알아챈다) */
const here=()=>location.origin+location.pathname+(room?'?r='+room:'');
function openApp(){
  put('sessionStorage',TRY,'1');
  location.href='intent://open/#Intent;scheme=charlesmatgo;S.browser_fallback_url='+encodeURIComponent(here())+';end';
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)setTimeout(()=>put('sessionStorage',TRY,null),800)});   // 앱이 떴다. 이 화면이 다시 열리는 중이면 그 전에 페이지가 사라져 지우지 않는다
function outside(){
  const u=here();
  if(KAKAO)location.href='kakaotalk://web/openExternal?url='+encodeURIComponent(u);
  else if(IOS)location.href='x-safari-'+u;
  else chrome();
}
addEventListener('beforeinstallprompt',e=>{
  e.preventDefault();ev=e;const b=document.getElementById('mInstall');if(b)b.hidden=false;
  if(on&&(mode==='wait'||mode==='manual'))set('prompt');
});
addEventListener('appinstalled',()=>{ev=null;const b=document.getElementById('mInstall');if(b)b.hidden=true;if(on)set('done')});
/* 이 화면을 누른 것이 뒤의 게임으로 전해져 전체 화면으로 바뀌면, 안내한 브라우저 단추가 사라진다 */
for(const t of ['pointerdown','pointerup','touchstart','touchend','click','keydown'])el.addEventListener(t,e=>e.stopPropagation(),{passive:true});
el.addEventListener('click',e=>{
  const b=e.target.closest('[data-g]');if(!b)return;
  ({go:install,app:openApp,chrome,out:outside,skip(){put('sessionStorage',SKIP,'1');put('localStorage',INV,null);hide()}}[b.dataset.g]||(()=>{}))();
});
/* 메인 화면의 설치 단추. PC 는 브라우저의 설치 창을 바로 띄운다 */
function open(){
  if(mobile)return show();
  if(ev){ev.prompt();ev=null;document.getElementById('mInstall').hidden=true}
}
/* 설치하기 전에 적어 둔 초대 방 번호를 한 번만 꺼낸다 */
function invite(){
  if(!app())return '';
  let v=null;try{v=JSON.parse(get('localStorage',INV))}catch(e){}
  put('localStorage',INV,null);
  return v&&/^\d{4}$/.test(v.r)&&Date.now()-v.t<INV_MS?v.r:'';
}
if(mobile&&!app()&&!get('sessionStorage',SKIP)){
  if(room)put('localStorage',INV,JSON.stringify({r:room,t:Date.now()}));
  show();
}else pass();
return {ready,open,shown:()=>on,invite,menu:()=>mobile&&!app()};
})();
