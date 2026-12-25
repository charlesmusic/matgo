/* net.js — 2인용 네트워크 대전 (Firebase Realtime Database)
 *
 * 두 기기가 같은 패 순서로 같은 엔진을 돌리고, 사람이 고른 것(낼 패·고/스톱·폭탄 …)만 순서대로 주고받는다.
 * 내 기기에서는 언제나 내가 0번, 상대가 1번이다. 손님(g) 쪽은 패 순서의 앞 20장을 맞바꿔 같은 판을 만든다.
 *
 *   rooms/{네 자리}: {t, h:{uid,nick,char}, g:{…}, set:{stake,joker,steal},
 *     on:{h,g} 접속 중, bye:{h,g} 나감, rd:{h,g:{n,m}} 다음 판 준비+가진 돈,
 *     done:{n, w:이긴 쪽(h/g/-), p:오간 돈} 끝까지 친 판의 결과, fine:{h,g} 그 판에서 도망간 쪽(flee.js),
 *     game:{n, deck:'12,3,…', st:선(h=0,g=1), nag, hm, gm}, mv:{m0:'c12', m1:'o1', …}}
 *
 *   names/{닉네임}: {uid, t}  겹치지 않게 하는 이름 명부. 30일 동안 안 쓰면 다른 사람이 쓸 수 있다
 *
 *   Net.open()  Net.join(번호)  Net.active()  Net.fast()  Net.decide(p,종류,묻기,AI)  Net.ready(안내)  Net.leave()
 * 끊겼다 들어오면 mv 를 처음부터 빠르게 되짚어 같은 자리로 돌아온다(fast).
 * 시험할 때는 window.__NETB 로 서버 대역을 끼운다.
 */
var Net=(()=>{
const CFG={apiKey:'AIzaSyCJrce9K5svXlkBm5VbMK8AoK0KapVpZRE',authDomain:'matgo-16f57.firebaseapp.com',
  databaseURL:'https://matgo-16f57-default-rtdb.asia-southeast1.firebasedatabase.app',projectId:'matgo-16f57',appId:'1:265071581917:web:ce1d75bee8857fb9c41934'};
const SITE='https://charlesmusic.github.io/matgo/',STALE=3*3600e3,KEY='matgoNet';
const VER=4;   // 두 기기의 진행 방식이 달라지는 수정을 하면 올린다. 다르면 함께 칠 수 없다
const $=s=>document.querySelector(s);
const clean=s=>String(s||'').replace(/[<>&"'`\\]/g,'').trim().slice(0,8);
const other=r=>r==='h'?'g':'h';

/* ---------- 서버 ---------- */
let B=null,uid='';
const script=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(Error('load'));document.head.append(s)});
async function firebaseBackend(){
  if(!window.firebase||!firebase.database)for(const n of ['app','auth','database'])await script(`lib/firebase-${n}-compat.js`);
  if(!firebase.apps.length)firebase.initializeApp(CFG);
  const cr=await firebase.auth().signInAnonymously(),db=firebase.database(),R=p=>db.ref(p);
  return {uid:cr.user.uid,now:()=>firebase.database.ServerValue.TIMESTAMP,
    get:p=>R(p).get().then(s=>s.val()),set:(p,v)=>R(p).set(v),update:(p,v)=>R(p).update(v),
    putNew:(p,v)=>R(p).transaction(c=>c===null?v:undefined,null,false),
    on(p,f,err){const r=R(p),h=s=>f(s.val());r.on('value',h,err);return()=>r.off('value',h)},
    presence(p,f){
      const c=R('.info/connected'),r=R(p),h=s=>{const on=!!s.val();f(on);if(on)r.onDisconnect().remove().then(()=>r.set(true)).catch(()=>{})};
      c.on('value',h);return()=>{c.off('value',h);r.onDisconnect().cancel()};
    }};
}
const limit=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(Error('time')),ms))]);
async function connect(){if(!B){B=await limit(window.__NETB?window.__NETB():firebaseBackend(),15000);uid=B.uid}return B}

/* ---------- 방 ---------- */
let code='',role='',room=null,offs=[],live=false,meOn=true;
let curN=0,K=0,log={},waits=[],cur=null,lounge=false,making=0,proxy=false,oppWas=true,since=0;
const path=x=>`rooms/${code}${x?'/'+x:''}`;
const opp=()=>(room&&room[other(role)])||{};
const me=()=>({uid,nick:clean(Settings.get('nick')),char:UI.meChar().id});
const oppChar=()=>CHARS.find(c=>c.id===+opp().char)||CHARS[0];
const names=()=>[clean(Settings.get('nick'))||'나',clean(opp().nick)||oppChar().n];
const save=v=>{try{v?localStorage.setItem(KEY,JSON.stringify(v)):localStorage.removeItem(KEY)}catch(e){}};
const saved=()=>{try{return JSON.parse(localStorage.getItem(KEY))}catch(e){return null}};
const fresh=r=>r&&r.t>Date.now()-STALE;

function enter(c,r){
  code=c;role=r;room=null;curN=0;K=0;log={};waits=[];cur=null;making=0;proxy=false;oppWas=true;live=true;lounge=true;
  save({code,role,uid});
  offs=[B.on(path(),onRoom,()=>gone('방에 연결할 수 없어요.',true)),B.presence(path('on/'+role),v=>{meOn=v;bar()})];
  const t=setInterval(bar,1000);offs.push(()=>clearInterval(t));
}
/* 닉네임: 세 글자 이상, 다른 사람과 겹치면 안 됨. again(안내) 은 보던 창을 다시 띄운다 */
const nameKey=n=>clean(n).replace(/[.#$\[\]\/\s]/g,'').toLowerCase();
const nameBad=(n=Settings.get('nick'))=>{n=clean(n);return !n?'닉네임을 먼저 적어 주세요.':nameKey(n).length<3?'닉네임은 세 글자 이상이어야 해요.':''};
async function claim(){
  const n=clean(Settings.get('nick')),r=await grab(n);
  if(r==='taken'){Settings.data.nickFree=true;Settings.save();return `'${n}' 닉네임은 다른 사람이 쓰고 있어요. 다른 이름을 적어 주세요. 이번에는 무료예요.`}
  return r?'서버가 대답하지 않아요. 잠시 뒤 다시 해 주세요.':'';
}
/* 이름 맡기: '' 됨 · 'taken' 남이 쓰는 중 · 'time' 서버 응답 없음 */
async function grab(n){
  const k=nameKey(n),old=Settings.data.netName;
  try{await limit(B.set('names/'+k,{uid,t:B.now()}),10000)}catch(e){return e&&e.message==='time'?'time':'taken'}
  if(old&&old!==k)B.set('names/'+old,null).catch(()=>{});
  Settings.data.netName=k;Settings.save();return '';
}
/* 돈을 내고 바꾸기 전에 겹치는지 먼저 본다. 인터넷이 안 되면 넘어가고, 나중에 겹치면 무료로 다시 정하게 한다 */
async function checkName(n){
  if(!okPlace())return '';
  try{await connect()}catch(e){return ''}
  return await grab(n)==='taken'?'taken':'';
}
async function create(){
  if(!await start(open))return;
  for(let i=0;i<30;i++){
    const c=String(1000+Math.random()*9000|0),old=await B.get('rooms/'+c).catch(()=>1);
    if(old===1||fresh(old))continue;
    const v={t:B.now(),h:me(),set:{v:VER,stake:Money.stake(),joker:Settings.get('joker')|0,steal:!!Settings.get('jokerSteal')},rd:{h:{n:1,m:Money.get(2,0)}}};
    try{await B.set('rooms/'+c,v)}catch(e){continue}
    enter(c,'h');return;
  }
  gone('방을 만들지 못했어요. 잠시 뒤 다시 해 주세요.');
}
async function join(c,again){
  c=String(c||'').replace(/\D/g,'');again=again||(m=>open(m,c));
  if(c.length!==4)return again('방 번호는 숫자 네 자리예요.');
  if(!await start(again))return;
  let r;
  try{r=await B.get('rooms/'+c)}catch(e){return gone('이미 두 사람이 치고 있는 방이에요.')}
  if(!fresh(r)||!r.h||(r.bye&&(r.bye.h||r.bye.g)))return gone(`${c}번 방이 없어요. 번호를 다시 확인해 주세요.`);
  if(!r.set||r.set.v!==VER)return gone('두 사람의 찰스맞고 버전이 달라요. 둘 다 앱을 완전히 껐다가 다시 열고, 방을 새로 만들어 주세요.');
  if(r.h.uid===uid)return enter(c,'h');
  if(r.g&&r.g.uid===uid)return enter(c,'g');
  if(r.g)return gone('이미 두 사람이 치고 있는 방이에요.');
  if(+r.h.char===UI.meChar().id&&!await otherChar(r.h))return leave(true);
  try{await B.set(`rooms/${c}/g`,me())}catch(e){return gone('방금 다른 사람이 먼저 들어갔어요.')}
  enter(c,'g');
  B.set(path('rd/g'),{n:1,m:Money.get(2,0)});
}
/* 연결 준비 + 내 돈이 없으면 먼저 파산 이벤트 */
async function start(again){
  const i=$('#sheet #nk1');if(i)UI.saveNick(i.value);
  const bad=nameBad();if(bad)return again(bad),false;
  UI.closePanel();
  if(Money.get(2,0)<=0&&!await BustEvent.run(2,0))return false;
  box('<h2>연결하는 중…</h2>',[{t:'취소',cls:'gray',f:()=>leave(true)}]);
  try{await connect()}catch(e){gone('서버에 연결하지 못했어요. 인터넷을 확인해 주세요.');return false}
  const m=await claim();
  if(m){boxClose();again(m);return false}
  return true;
}
/* 방장과 같은 캐릭터면 다른 것을 고르게 한다 */
function otherChar(h){
  return new Promise(res=>{
    const n=clean(h.nick)||'방장',c=CHARS.find(x=>x.id===+h.char);
    box(`<h2>다른 캐릭터를 골라 주세요</h2><p>${c?c.n:'이 캐릭터'}: ${n}님이 먼저 골랐어요.</p>${faces(+h.char)}`,[{t:'나가기',cls:'gray',f:()=>res(false)}]);
    $('#modal .nfaces').onclick=e=>{const b=e.target.closest('button[data-me]');if(b&&!b.disabled){UI.setMe(+b.dataset.me);boxClose();res(true)}};
  });
}
const faces=off=>`<div class="nfaces">${CHARS.map(c=>`<button type="button" data-me="${c.id}" aria-label="${c.n}" title="${c.n}" ${c.id===off?'disabled':''} aria-pressed="${!off&&c.id===UI.meChar().id}"><img src="${c.img}" alt=""></button>`).join('')}</div>`;

function onRoom(v){
  if(!live)return;
  if((!v||!v.h)&&!room){const c=code;setTimeout(()=>{if(live&&!room&&code===c)gone('방이 닫혔어요.',true)},4000);return}   // 막 들어온 방은 소식이 늦을 수 있어 잠깐 기다린다
  room=v;
  if(!v||!v.h)return gone('방이 닫혔어요.');
  log=v.mv||{};
  const on=!!(v.on&&v.on[other(role)]);
  if(on&&!oppWas)proxy=false;
  if(on!==oppWas){oppWas=on;since=Date.now()}
  if(byeCheck())return;
  const g=v.game;
  if(g&&g.n>curN)return begin(g);
  const w=waits;waits=[];
  for(const x of w)if(log[x.key]!==undefined)x.r(log[x.key]);else waits.push(x);
  if(lounge)waiting();
  deal();bar();
}
/* 두 사람이 준비되면 방장이 패를 섞어 새 판을 올린다 */
function deal(){
  if(role!=='h'||!room.g||!room.rd||!room.rd.h||!room.rd.g)return;
  const n=curN+1;if(room.rd.h.n!==n||room.rd.g.n!==n||making===n)return;
  making=n;
  const p=Game.netNext(),deck=Engine.shuffle(Engine.newDeck().concat(Engine.jokers(room.set.joker))).map(c=>c.id).join(',');
  B.update(path(),{t:B.now(),mv:null,done:null,fine:null,game:{n,deck,st:n===1?(Math.random()<.5?1:0):p.starter,nag:n===1?0:p.nag,hm:room.rd.h.m,gm:room.rd.g.m}}).catch(()=>{making=0});
}
const won=x=>Number.isFinite(+x)&&+x>0?Math.min(+x,1e13):Money.START;
function begin(g){
  curN=g.n;K=0;lounge=false;cur=null;waits=[];proxy=false;
  const all={};Engine.newDeck().concat(Engine.jokers(3)).forEach(c=>all[c.id]=c);
  let d=String(g.deck).split(',').map(i=>all[+i]);
  if(role==='g')d=d.slice(10,20).concat(d.slice(0,10),d.slice(20));
  const gid=[code,g.n,String(g.deck).slice(0,40)].join(':');
  boxClose();UI.closePanel();
  const money=role==='h'?[won(g.hm),won(g.gm),gid]:[won(g.gm),won(g.hm),gid],was=Flee.live(),out=!!(was&&was.gid===gid&&was.out);
  Game.startNet({artSeed:gid,out,live:{m:2,code,role,n:g.n,gid,opp:money[1],who:names()[1],out},deck:d,starter:role==='h'?+g.st:1-g.st,nag:g.nag|0,stake:+room.set.stake||Money.STAKES[0][0],
    joker:room.set.joker|0,jokerSteal:!!room.set.steal,money});
  bar();
}

/* ---------- 고른 것 주고받기 ----------
 * 종류: c 낼 패 · b 폭탄 · s 흔들기 · p 가져갈 패 · o 고 · k 국진. 먼저 올라간 값이 이긴다(putNew) */
const enc=v=>v===true?'1':v===false?'0':String(v);
const dec=(k,v)=>k==='c'||k==='p'?+v:k==='k'?v:v==='1';
const put=(key,v)=>B.putNew(path('mv/'+key),v).catch(()=>{});
async function decide(p,kind,ask,ai){
  const key='m'+K++;
  let v=log[key];
  if(v===undefined){
    let answered=false;
    const got=new Promise(r=>waits.push({key,r}));
    cur={p,key,kind,ai};since=Date.now();
    if(byeCheck())return new Promise(()=>{});
    if(p===0&&Game.leaving())put(key,kind+enc(ai()));
    else if(p===0)Promise.resolve(ask()).then(x=>{answered=true;if(log[key]===undefined&&live)put(key,kind+enc(x))});
    else if(proxy)act();
    bar();
    v=await got;
    if(p===0&&!answered)UI.dropAsk();
    cur=null;bar();
  }
  if(String(v)[0]!==kind){gone('두 화면이 서로 어긋났어요. 방을 새로 만들어 주세요.');return new Promise(()=>{})}
  return dec(kind,String(v).slice(1));
}
/* 상대가 끊기거나 오래 자리를 비우면 컴퓨터가 대신 친다 */
const autoMe=()=>{if(cur&&cur.p===0)put(cur.key,cur.kind+enc(cur.ai()))};   // 나가는 중: 지금 내 결정도 컴퓨터가
function act(){if(cur&&cur.p===1)put(cur.key,cur.kind+enc(cur.ai()))}
function bar(){
  const e=$('#netBar');if(!e)return;
  let t='',btn='',claim=false;
  if(live&&!lounge&&Game.leaving()&&cur&&cur.p===1&&meOn&&(Date.now()-since)/1000>(oppWas?60:5)){if(!oppWas)proxy=true;act()}   // 나가는 중인데 상대가 없으면 상대 몫도 컴퓨터가
  if(live&&!lounge){
    const n=names()[1],s=(Date.now()-since)/1000;
    if(!meOn)t='인터넷이 끊겼어요. 다시 연결하는 중…';
    else if(!oppWas){t=proxy?`${n}님이 돌아올 때까지 컴퓨터가 대신 쳐요`:`${n}님 연결이 끊겼어요. 기다리는 중…`;if(!proxy&&cur&&cur.p===1&&s>15)btn='컴퓨터가 대신 치기';if(!proxy&&s>120){t=`${n}님이 2분 넘게 안 돌아와요`;claim=true}}
    else if(cur&&cur.p===1&&s>60){t=`${n}님이 오래 생각하고 있어요`;btn='컴퓨터가 대신 치기'}
  }
  e.hidden=!t;const h=t?`<span>${t}</span>${btn?`<button type="button">${btn}</button>`:''}${claim?'<button type="button" data-claim>벌금 받고 끝내기</button>':''}`:'';
  if(e.dataset.h!==h){e.dataset.h=h;e.innerHTML=h;const b=e.querySelector('button');if(b)b.onclick=()=>{if(!oppWas)proxy=true;act();bar()};const c=e.querySelector('[data-claim]');if(c)c.onclick=claimFine}
}

/* ---------- 다음 판 준비 · 나가기 ---------- */
function ready(msg){
  if(!live)return;
  lounge=true;loungeMsg=msg||'';
  if(byeCheck())return;
  waiting();
  B.set(path('rd/'+role),{n:curN+1,m:Money.get(2,0)}).catch(()=>{});
}
function byeCheck(){
  if(!room||!room.bye||!room.bye[other(role)]||!(cur||lounge))return false;
  const L=Flee.live(),f=room.fine||{},who=names()[1];
  if(L&&L.m===2&&L.code===code){
    if(f[other(role)]){const n=Math.min(Flee.PAY,L.opp);Money.gain(n);gone(Flee.got(n,who));return true}
    if(room.done&&room.done.n===L.n)return false;   // 끝까지 친 판이 남아 있으면 그 결과부터 되짚는다
    if(f[role]){const n=Money.fine(2,0,Flee.FINE,Flee.PAY);gone(`벌금 ${Money.fmt(n)}<small>연결이 2분 넘게 끊겨서 ${who}님이 벌금을 받고 나갔어요</small>`);return true}
  }
  gone(`${names()[1]}님이 나갔어요.`);return true;
}
function leave(menu){
  if(live){
    live=false;offs.forEach(f=>{try{f()}catch(e){}});offs=[];
    const r=room||{},alone=!r.g||!!(r.bye&&r.bye[other(role)]);
    (alone&&r.h?B.set(path(),null):B.update(path(),{['bye/'+role]:true,['on/'+role]:null})).catch(()=>{});
  }
  save(null);Money.setTwo(null);cur=null;waits=[];lounge=false;boxClose();bar();
  if(menu)Game.showMenu();
}
/* 상대가 2분 넘게 안 돌아올 때: 벌금 몫을 받고 끝낸다 */
async function claimFine(){
  const L=Flee.live(),n=Math.min(Flee.PAY,L?L.opp:0),who=names()[1];
  if(!L||oppWas)return;
  try{await limit(B.update(path(),{['fine/'+other(role)]:true,['bye/'+role]:true}),10000)}catch(e){return UI.note('서버가 대답하지 않아요. 잠시 뒤 다시 눌러 주세요.')}
  if(!live||!Flee.live())return;
  Money.gain(n);gone(Flee.got(n,who));
}
/* 끝난 판의 결과를 남겨, 자리를 비운 상대가 나중에 보게 한다 */
function done(w,p){if(live&&!(room.done&&room.done.n===curN))B.set(path('done'),{n:curN,w:w<0?'-':w===0?role:other(role),p}).catch(()=>{})}
/* 다시 열었을 때 치던 방이 어떻게 됐는지 (flee.js) */
async function peek(L){
  const who=L.who;let r;
  try{await connect()}catch(e){return {st:'net',who}}
  try{r=await limit(B.get('rooms/'+L.code),10000)}catch(e){return {st:e&&e.message==='time'?'net':'gone',who}}
  const o=other(L.role),bye=(r&&r.bye)||{},f=(r&&r.fine)||{};
  if(!r||!r[L.role]||r[L.role].uid!==uid||!r.game||[L.code,r.game.n,String(r.game.deck).slice(0,40)].join(':')!==L.gid)return {st:'gone',who};
  code=L.code;role=L.role;room=r;                 // 친구 전적에 쓸 상대 정보
  if(r.done&&r.done.n===L.n)return {st:'done',who,d:{me:r.done.w==='-'?0:r.done.w===L.role?+r.done.p:-r.done.p}};
  return {st:f[o]?'paid':f[L.role]||bye[o]||!fresh(r)?'gone':'open',who};
}
/* 벌금을 내고 그만둔다고 상대에게 알린다 */
async function flee(L){
  try{await connect();await limit(B.update('rooms/'+L.code,{['fine/'+L.role]:true,['bye/'+L.role]:true}),10000);save(null);return true}
  catch(e){UI.note('서버가 대답하지 않아요. 다시 눌러 주세요.');return false}
}
/* 안내를 보여 주고 메뉴로. keep: 치던 판 표시를 남긴다(연결 문제) */
function gone(msg,keep){if(!keep&&live)Flee.clear();leave();box(`<h2>${msg}</h2>`,[{t:'메뉴로',f:()=>{boxClose();Game.showMenu()}}])}

/* ---------- 친구별 전적 ----------
 * Settings.data.friends = [{ids:[기기 번호…], n:이름, c:캐릭터, w:이긴 판, l:진 판, m:딴 돈-잃은 돈, t:마지막}]
 * 같은 기기이거나 닉네임이 같으면 같은 친구로 본다(친구가 휴대폰을 바꿔도 이어지게) */
const friends=()=>Array.isArray(Settings.data.friends)?Settings.data.friends:(Settings.data.friends=[]);
function friend(){
  const o=opp(),n=clean(o.nick),L=friends();
  return L.find(f=>f.ids.includes(o.uid))||(n&&L.find(f=>f.n===n))||null;
}
function record(w,pay){
  const o=opp();if(!o.uid)return;
  let f=friend();if(!f){f={ids:[],w:0,l:0,m:0};friends().push(f)}
  if(!f.ids.includes(o.uid))f.ids=f.ids.concat(o.uid).slice(-5);
  f.n=clean(o.nick)||oppChar().n;f.c=oppChar().id;f.t=Date.now();
  if(w===0){f.w++;f.m+=pay}else{f.l++;f.m-=pay}
  Settings.data.friends=friends().sort((a,b)=>b.t-a.t).slice(0,50);Settings.save();
}
const score=f=>f?`${f.w}승 ${f.l}패`:'';
const versus=()=>live?score(friend()):'';
function openFriends(){
  const L=friends(),sum=f=>`<b class="${f.m<0?'neg':'pos'}">${f.m>0?'+':''}${Money.fmt(f.m)}</b>`;
  const day=t=>{const d=new Date(t);return `${d.getMonth()+1}월 ${d.getDate()}일`};
  return UI.panel(`<div class="shd"><h2>친구별 전적</h2><button type="button" class="sbtn gray" data-close>닫기</button></div>${L.length?`<div class="frs">${L.map(f=>`<div><img src="${(CHARS.find(c=>c.id===f.c)||CHARS[0]).img}" alt=""><span><b>${clean(f.n)}</b><small>마지막 ${day(f.t)}</small></span><span class="fs"><b>${score(f)}</b>${sum(f)}</span></div>`).join('')}</div>`:'<p>아직 친구와 친 판이 없어요.<br>2인용에서 친구를 초대해 보세요.</p>'}`,[]);
}

/* ---------- 화면 ---------- */
let boxOn=false,loungeMsg='';
function box(html,btns){
  const m=$('#modal');boxOn=true;m.className='';
  m.innerHTML=`<div class="box">${html}<div class="btns">${btns.map((b,i)=>`<button type="button" data-n="${i}" class="${b.cls||''}">${b.t}</button>`).join('')}</div></div>`;
  m.onclick=e=>{const b=e.target.closest('button[data-n]');if(b)btns[+b.dataset.n].f(b)};
}
function boxClose(){if(!boxOn)return;boxOn=false;const m=$('#modal');m.className='hide';m.innerHTML='';m.onclick=null}
let shown='';
function waiting(){
  const out={t:'나가기',cls:'gray',f:()=>leave(true)},s=room&&room.set,has=room&&room[other(role)],k=[code,!!has,oppWas,loungeMsg,curN].join();
  if(boxOn&&shown===k)return;shown=k;
  if(!has)return box(`<h2>방 번호</h2><div class="ncode">${code}</div><p>친구가 이 번호로 들어오면 바로 시작해요.${s?`<br>1점당 ${Money.fmt(s.stake)} · 조커 ${s.joker?s.joker+'장':'없음'}`:''}</p>`,[{t:'카톡으로 초대',f:invite},out]);
  box(`<h2>${names()[1]}님을 기다리는 중…</h2><img class="nface" src="${oppChar().img}" alt=""><p>${!oppWas?'연결이 끊겼어요. 돌아오면 이어서 해요.':loungeMsg||'준비되면 바로 시작해요.'}${versus()?`<br>지금까지 내가 <b>${versus()}</b>`:''}</p>`,[out]);
}
async function invite(b){
  const url=SITE+'?r='+code,text=`찰스맞고 한 판 어때요? 방 번호 ${code}`;
  if(navigator.share){try{await navigator.share({title:'찰스맞고',text,url});return}catch(e){if(e&&e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(text+'\n'+url);b.textContent='복사했어요. 카톡에 붙여 넣으세요'}
  catch(e){b.textContent=url}
}
const okPlace=()=>!!window.__NETB||/github\.io$|^localhost$/.test(location.hostname);
const warn=m=>typeof m==='string'&&m?`<p class="nmsg" role="alert">${m}</p>`:'';
function open(msg,c0){
  if(!okPlace())return UI.panel(`<h2>친구와 2인용</h2><p>2인용은 인터넷 주소로 연 찰스맞고에서 할 수 있어요.<br><b>${SITE.replace('https://','')}</b></p>`);
  const s=saved();
  const p=UI.panel(`<div class="shd"><h2>친구와 2인용</h2>${UI.nickBox(()=>open('',c0))}<button type="button" class="sbtn gray" data-close>닫기</button></div>${warn(msg)}${UI.nickTip()}<div class="npick"><b>내 캐릭터</b>${faces()}</div>
<div class="nlob">${s?`<button type="button" class="sbtn nback" id="nBack">${s.code}번 방으로 돌아가기</button>`:''}
<div><h3>방 만들기</h3><p>번호를 친구에게 알려 주세요.<br>1점당 ${Money.fmt(Money.stake())}</p><button type="button" class="sbtn" id="nMake">방 만들기</button></div>
<div><h3>친구 방에 들어가기</h3><input id="nCode" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="방 번호 4자리" value="${/^\d{1,4}$/.test(c0)?c0:''}"><button type="button" class="sbtn" id="nJoin">들어가기</button></div></div>`,[],'wide');
  if(s)$('#nBack').onclick=()=>join(s.code);
  $('#nMake').onclick=()=>create();
  const go=()=>join($('#nCode').value);
  $('#nJoin').onclick=go;$('#nCode').onkeydown=e=>{if(e.key==='Enter')go()};
  return p;
}
/* 초대 링크(?r=1234)로 열었을 때 */
function fromLink(){
  const m=/[?&]r=(\d{4})\b/.exec(location.search),kept=Gate.invite(),r=m?m[1]:kept;if(!r||!okPlace())return;   // 뒤쪽: 앱을 설치하기 전에 받은 초대
  try{history.replaceState(null,'',location.pathname)}catch(e){}
  invited(r);
}
function invited(c,msg){
  UI.panel(`<div class="shd"><h2>찰스맞고 초대가 왔어요!</h2>${UI.nickBox(()=>invited(c))}</div>${warn(msg)}${UI.nickTip()}<div class="npick"><b>내 캐릭터</b>${faces()}</div><div class="btns"><button type="button" id="nGo">${c}번 방에 들어가기</button></div>`,[],'wide');
  $('#nGo').onclick=()=>join(c,m=>invited(c,m));
}
return {autoMe,done,peek,flee,nameBad,checkName,record,friends,score,versus,openFriends,open,join,fromLink,decide,ready,leave,names,oppChar,active:()=>live,fast:()=>live&&log['m'+K]!==undefined,
  _:{state:()=>({code,role,curN,K,cur:cur&&cur.kind,log,room})}};
})();
