/* version.js — 게임 버전. 새로 올릴 때마다 sw.js 의 CACHE 번호와 함께 올린다.
 * 메인 화면에 있을 때 서버의 이 파일을 다시 읽어, 번호가 더 크면 '새 버전' 버튼(#mUpd)을 보여 준다.
 */
var APPV=26;
var Update=(()=>{
const FILE='js/version.js',GAP=60000;let last=0,found=false;
const btn=()=>document.querySelector('#mUpd');
const inMenu=()=>{const m=document.querySelector('#menu');return m&&m.style.display!=='none'};
function show(){const b=btn();if(!b||!found)return;b.hidden=false;document.querySelector('#menu').classList.add('upd')}
async function check(){
  if(found)return show();
  if(!/github\.io$|^localhost$/.test(location.hostname)||!inMenu()||Date.now()-last<GAP)return;
  last=Date.now();
  try{
    const t=await fetch(FILE+'?t='+last,{cache:'no-store'}).then(r=>r.ok?r.text():''),m=/APPV=(\d+)/.exec(t);
    if(m&&+m[1]>APPV){found=true;show()}
  }catch(e){}   // 인터넷이 없으면 다음에 다시 본다
}
/* 옛 파일이 남지 않게 새로 받아 둔 뒤 다시 연다 */
async function apply(){
  const b=btn();b.disabled=true;b.textContent='새 버전을 받는 중…';
  const L=[location.pathname,...[...document.scripts].map(s=>s.src).filter(Boolean)];
  await Promise.race([Promise.all(L.map(u=>fetch(u,{cache:'reload'}).catch(()=>{}))),new Promise(r=>setTimeout(r,6000))]);
  location.reload();
}
function init(){
  const b=btn();if(!b)return;b.onclick=apply;
  Hooks.on('menuShown',()=>{check()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
  setInterval(()=>{if(!document.hidden)check()},5*60000);
  check();
}
return {init,check};
})();
