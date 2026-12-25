/* hall.js — 기록실: 전리품 진열장 · 상패(업적) · 상대들의 한마디(푸념과 다짐) · 기록(통합/1인용/2인용)
 *   Hall.open(탭)  Hall.init()  Hall.badge()  Hall.trophy(캐릭터번호)  Hall.news() 방금 받은 상패 이름들(한 번 읽으면 비움)
 * 저장: Settings.data.hall = {m:{1:{s:지금 연승, ms:최다 연승, mp:한 판에 가장 많이 딴 돈}, 2:{…}},
 *   n:{업적용 횟수}, a:{상패:{t:받은 때(0=기록실이 생기기 전), m:1|2|0}}, ko:{캐릭터번호:{n,t}}, fk:[{n:이름,c:캐릭터,k:횟수,t}], tr:{캐릭터번호:처음 받은 때}, nu:안 본 상패 수}
 * 판이 끝난 순간의 판 상태로 세고, 새로고침 뒤 이미 정산한 판(pay.again)은 다시 세지 않는다.
 */
var Hall=(()=>{
const $=s=>document.querySelector(s),clean=s=>String(s||'').replace(/[<>&"'`\\]/g,'').slice(0,8);
/* 캐릭터별 [푸념, 다짐] */
const WORDS=[
['콩나물값 아껴서 모은 돈인데, 그걸 홀랑 다 가져가네!','내일부터 가계부 쓴다. 그리고 꼭 다시 온다!'],
['끅… 술은 깼는데 지갑이 비었어. 이게 더 무섭네.','오늘부터 술 끊는다! …아니, 반으로 줄인다!'],
['월급날이 어제였는데 벌써 빈털터리라니, 말도 안 돼.','다음엔 립스틱 바르고 제대로 상대해 줄게.'],
['라면 끓여 먹을 돈도 안 남았네요. 하하… 하.','연습 많이 해서 다시 도전하겠습니다!'],
['내가 이 동네에서 삼십 년을 쳤는데, 이런 망신이 있나.','돋보기 새로 맞추고 오마. 그때는 어림없다!'],
['빌딩은 팔아 봤어도 이렇게 털린 건 처음이야!','땅은 배신 안 해. 하나 팔아서 다시 올게, 호호!'],
['…동생들한테는 말하지 마라. 부탁이다.','형은 두 번 안 진다. 기다려라.'],
['손주 줄 용돈까지 다 따 가면 어쩌누, 야속하네.','할미가 오늘은 봐준 겨. 다음엔 국물도 없어!'],
['확률상 있을 수 없는 일인데… 논문감이에요.','경우의 수 다시 계산해서 올게요. 두고 봐요!'],
['이달 장사 다 한 걸 하룻저녁에 날렸네, 날렸어.','외상값 싹 걷어서 다시 오겠습니다!'],
['엄마한테 책 산다고 받은 돈인데… 큰일 났다.','이제 진짜 공부한다! …딱 한 판만 더 하고요.'],
['애 학원비 봉투가 왜 이렇게 가벼워졌을까…','애 숙제 봐 주고 올게요. 그때는 엄마의 힘을 보여 줄게요!'],
['내 인생에 이렇게 엉킨 스텝은 처음입니다.','구두 닦고 돌아오죠. 마지막 곡은 제 겁니다.'],
['굴비 값까지 다 털리다니, 수염이 축 처지는구먼옹.','낮잠 한숨 자고 오겠네. 발톱도 갈아 두겠다옹!'],
['츄르도 없고 돈도 없고… 오늘은 상자에서 안 나올 거다냥.','꾹꾹이 백 번 하고 힘내서 다시 올 거다냥!'],
];
const blank=()=>({m:{1:{s:0,ms:0,mp:0},2:{s:0,ms:0,mp:0}},n:{},a:{},ko:{},fk:[],tr:{},nu:0});
function H(){
  const D=Settings.data;
  if(!D.hall||!D.hall.m){
    D.hall=blank();
    for(const [id,n] of Object.entries(Money.trophies())){D.hall.ko[id]={n,t:0};D.hall.tr[id]=0}   // 예전에 받은 전리품
    award(0,0);
  }
  return D.hall;
}
const st=()=>UI.stats(),wins=()=>st()[1].w[0]+st()[2].w[0];
const kinds=()=>Object.keys(Money.trophies()).length;
const N=k=>Settings.data.hall.n[k]||0;
/* [이름표, 그림, 제목, 조건, 목표, 지금까지] */
const A=[
['w1','🥇','첫 승리','처음으로 이기기',1,wins],
['w10','🎖️','동네 선수','모두 10번 이기기',10,wins],
['w50','🏅','동네 고수','모두 50번 이기기',50,wins],
['w100','🏆','백전노장','모두 100번 이기기',100,wins],
['s3','🔥','3연승','세 번 내리 이기기',3,()=>Math.max(...[1,2].map(m=>Settings.data.hall.m[m].ms))],
['s7','⚡','7연승','일곱 번 내리 이기기',7,()=>Math.max(...[1,2].map(m=>Settings.data.hall.m[m].ms))],
['p100','💯','백 점 만점','한 판에 100점 이상으로 이기기',100,()=>Math.max(st()[1].best[0],st()[2].best[0])],
['go3','✊','쓰리고','3고 이상 부르고 이기기',3,()=>N('go')],
['go5','🚀','멈출 수 없어','5고 이상 부르고 이기기',5,()=>N('go')],
['godori','🐦','고도리','새 다섯 마리 모으기',1,()=>N('godori')],
['dan','🎀','삼색 띠','홍단·청단·초단 한 번씩 해 보기',3,()=>['hong','cheong','cho'].filter(N).length],
['g5','☀️','오광','광 다섯 장 모두 모으기',5,()=>N('gN')],
['pibak','🧨','피박 장인','피박 10번 씌우기',10,()=>N('pibak')],
['gwang','🌑','광박 장인','광박 5번 씌우기',5,()=>N('gwang')],
['bomb','💣','폭탄이다','폭탄 10번 터뜨리기',10,()=>N('bomb')],
['chong','🎯','하늘이 준 패','총통으로 이기기',1,()=>N('chong')],
['ko5','💸','큰손','상대를 5번 파산시키기',5,()=>Money.stats().ko+(Settings.data.hall.fk||[]).reduce((a,f)=>a+f.k,0)],
['tro5','🎁','수집가','전리품 5가지 모으기',5,kinds],
['troA','👑','동네 평정','전리품 모두 모으기',CHARS.length,kinds],
['rich','💰','억대 부자','금고까지 합쳐 1억원 모으기',1e8,()=>Math.max(N('rich'),Money.total())],
['debt','📜','빚 청산','꿔 쓴 돈 다 갚기',1,()=>N('debt')],
['up','🌱','칠전팔기','파산한 뒤 다시 이기기',1,()=>N('up')],
['f1','🤝','친구에게 첫 승','2인용에서 이기기',1,()=>st()[2].w[0]],
['fko','🫢','미안하다 친구야','2인용에서 친구 파산시키기',1,()=>(Settings.data.hall.fk||[]).length],
];
let fresh=[];
function award(t,m){
  const h=Settings.data.hall;
  for(const [id,,title,,goal,cur] of A)if(!h.a[id]&&cur()>=goal){h.a[id]={t,m};h.nu++;if(t)fresh.push(title)}
}
const news=()=>{const f=fresh;fresh=[];return f};

function onEnd({result:r,pay}){
  if(!pay||pay.again)return;
  const {S,mode}=Game.ctx(),h=H(),M=h.m[mode],win=r.w===0,n=h.n,add=k=>{n[k]=(n[k]||0)+1},t=Date.now();
  if(win){M.s++;M.ms=Math.max(M.ms,M.s);M.mp=Math.max(M.mp,pay.pay);n.go=Math.max(n.go||0,S.go[0]);
    if(r.pibak)add('pibak');if(r.gwangbak)add('gwang');if(r.kind==='chong')add('chong');if(n.down){add('up');n.down=0}
    if(pay.repay&&!Money.debt())add('debt')}
  else M.s=0;
  const c=Engine.calc(S.cap[0]);
  n.gN=Math.max(n.gN||0,c.gN);for(const k of ['godori','hong','cheong','cho'])if(c[k])add(k);
  n.rich=Math.max(n.rich||0,Money.total());
  if(pay.bust&&pay.loser===0)n.down=1;
  if(pay.bust&&pay.loser===1){
    const ch=UI.curChar();
    if(mode===1){const k=h.ko[ch.id]||(h.ko[ch.id]={n:0,t:0});k.n++;k.t=t}
    else{const nm=clean(Net.names()[1]),f=h.fk.find(x=>x.n===nm);if(f){f.k++;f.c=ch.id;f.t=t}else h.fk=[{n:nm,c:ch.id,k:1,t},...h.fk].slice(0,30)}
  }
  award(t,mode);Settings.save();
}
/* 파산 이벤트에서 물건을 받았을 때 */
function trophy(id){
  const h=H();if(h.tr[id]===undefined)h.tr[id]=Date.now();
  award(Date.now(),1);Settings.save();
  const f=news();if(f.length)UI.note(`🏅 새 상패: ${f.join(', ')}`);
}
function badge(){const b=$('#mHall');if(!b)return;const n=H().nu;b.innerHTML='🏆 기록실<small>전리품·상패·한마디</small>'+(n?`<i>${n}</i>`:'');b.setAttribute('aria-label','기록실'+(n?`, 새 상패 ${n}개`:''))}

/* ---------- 화면 ---------- */
const day=t=>{if(!t)return '예전에';const d=new Date(t);return `${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일`};
const TABS=[['tro','전리품'],['ach','상패'],['say','한마디'],['rec','기록']];
let tab='tro',scope='all';
const shelf=(cls,cells)=>`<div class="hShelf ${cls}">${cells.join('')}</div>`;
/* 마지막 줄의 빈칸을 채워 선반이 끝까지 이어지게 한다 */
function pad(){
  const s=$('#hall .hShelf');if(!s)return;
  s.querySelectorAll('.pad').forEach(e=>e.remove());
  const c=getComputedStyle(s).gridTemplateColumns.split(' ').length,n=(c-s.children.length%c)%c;
  s.insertAdjacentHTML('beforeend','<div class="hCell pad" aria-hidden="true"></div>'.repeat(n));
}
function troHTML(){
  const T=Money.trophies(),k=kinds();
  return `<p class="hSum">전리품 <b>${k} / ${CHARS.length}</b>${k===CHARS.length?' · 동네를 평정했어요! 👑':' · 상대를 파산시키고 물건을 받으면 여기에 놓여요'}</p>`+
    shelf('tr',CHARS.map(c=>{const n=T[c.id]||0;return `<button type="button" class="hCell${n?' on':''}" data-tro="${c.id}" aria-label="${n?`${c.item[1]}, ${c.n}, ${n}개`:`${c.n}의 물건, 아직 없음`}"><span class="hObj">${c.item[0]}</span>${n>1?`<span class="hN">×${n}</span>`:''}<span class="hBase"></span><span class="hTag">${c.n}</span></button>`}));
}
const prog=(id,cur,goal)=>id==='rich'?`${Money.fmt(Math.floor(cur/1e4)*1e4)} / 1억원`:`${Math.min(cur,goal)} / ${goal}`;
function achHTML(){
  const h=H(),got=A.filter(a=>h.a[a[0]]).length;
  return `<p class="hSum">상패 <b>${got} / ${A.length}</b> · 1인용과 2인용을 합쳐서 세요</p>`+
    shelf('ac',A.map(([id,ic,title,desc,goal,cur])=>{const a=h.a[id],v=cur();return `<button type="button" class="hCell${a?' on':''}" data-ach="${id}" aria-label="${title}, ${desc}, ${a?'받음':prog(id,v,goal)}"><span class="hPlq"><span class="hIc">${ic}</span><b>${title}</b>${a?'':`<span class="hBar"><i style="width:${Math.min(100,v/goal*100)}%"></i></span>`}</span></button>`}));
}
function sayHTML(){
  const h=H(),L=[];
  for(const c of CHARS){const k=h.ko[c.id];if(k)L.push({c,name:c.n,n:k.n,t:k.t})}
  for(const f of h.fk){const c=CHARS.find(x=>x.id===f.c)||CHARS[0];L.push({c,name:clean(f.n),sub:c.n,n:f.k,t:f.t})}
  L.sort((a,b)=>b.t-a.t);
  if(!L.length)return `<div class="hNone"><span>📌</span><p><b>아직 붙은 쪽지가 없어요.</b><br>상대의 돈을 모두 따서 파산시키면<br>푸념과 다짐을 여기에 남기고 가요.</p></div>`;
  return `<p class="hSum">파산한 상대 <b>${L.length}명</b>이 남긴 쪽지</p><div class="hNotes">${L.map(({c,name,sub,n,t})=>{const w=WORDS[c.id-1]||[c.broke[0],c.beg];return `<article><header><img src="${c.img}" alt=""><span><b>${name}</b><small>${sub?sub+' · ':''}${n}번 파산${t?' · '+day(t).slice(6):''}</small></span></header><p><i>푸념</i>${w[0]}</p><p class="vow"><i>다짐</i>${w[1]}</p></article>`}).join('')}</div>`;
}
function recHTML(){
  const h=H(),s=st(),ms=scope==='all'?[1,2]:[+scope],sum=f=>ms.reduce((a,m)=>a+f(m),0),max=f=>Math.max(...ms.map(f));
  const w=sum(m=>s[m].w[0]),l=sum(m=>s[m].w[1]),ko=(ms.includes(1)?Money.stats().ko:0)+(ms.includes(2)?h.fk.reduce((a,f)=>a+f.k,0):0);
  const C=[['친 판',sum(m=>s[m].n)+'판'],['이긴 판',w+'승'],['진 판',l+'패'],['승률',w+l?Math.round(w/(w+l)*100)+'%':'-'],
    ['최고 점수',max(m=>s[m].best[0])+'점'],['최다 연승',(max(m=>h.m[m].ms)||'-')+(max(m=>h.m[m].ms)?'연승':'')],['한 판에 가장 많이 딴 돈',max(m=>h.m[m].mp)?Money.fmt(max(m=>h.m[m].mp)):'-'],['파산시킨 상대',ko+'번']];
  if(scope!=='2')C.push(['내 파산 (모두 합쳐)',Money.stats().bust+'번']);
  if(Money.stats().flee)C.push(['도망 벌금 (모두 합쳐)',Money.stats().flee+'번']);
  if(scope!=='1')C.push(['함께 친 친구',Net.friends().length+'명']);
  return `<div class="hSeg" role="group" aria-label="기록 범위">${[['all','통합'],['1','1인용'],['2','2인용']].map(([v,t])=>`<button type="button" data-scope="${v}" aria-pressed="${scope===v}">${t}</button>`).join('')}</div>
<div class="hStats">${C.map(([a,b])=>`<div><small>${a}</small><b>${b}</b></div>`).join('')}</div><p class="hSum">연승과 가장 많이 딴 돈은 기록실이 생긴 날부터 세요.</p>${scope!=='1'?'<button type="button" class="hBtn" data-friends>친구별 전적 보기</button>':''}`;
}
function draw(){
  $('#hall .hTabs').innerHTML=TABS.map(([k,t])=>`<button type="button" role="tab" data-tab="${k}" aria-selected="${tab===k}">${t}</button>`).join('');
  const b=$('#hall .hBody');b.className='hBody t-'+tab;b.innerHTML={tro:troHTML,ach:achHTML,say:sayHTML,rec:recHTML}[tab]();b.scrollTop=0;pad();
  if(tab==='ach'&&H().nu){H().nu=0;Settings.save();badge()}
}
function open(t){
  tab=t||(H().nu?'ach':'tro');const n=clean(Settings.get('nick'));
  $('#hall h2').textContent=n?`${n}의 기록실`:'기록실';$('#hall').hidden=false;draw();$('#hall [data-back]').focus({preventScroll:true});
}
function close(){$('#hall').hidden=true;const b=$('#mHall');if(b&&b.offsetWidth)b.focus({preventScroll:true})}
function detail(img,title,body){UI.panel(`<div class="shd"><h2>${title}</h2><button type="button" class="sbtn gray" data-close>닫기</button></div><div class="hDet"><span class="hBig${img[1]?'':' off'}">${img[0]}</span><div>${body}</div></div>`,[])}
function click(e){
  const q=s=>e.target.closest(s);let b;
  if(q('[data-back]'))return close();
  if(b=q('[data-tab]')){tab=b.dataset.tab;draw();$(`#hall [data-tab="${tab}"]`).focus({preventScroll:true});return}
  if(b=q('[data-scope]')){scope=b.dataset.scope;draw();$(`#hall [data-scope="${scope}"]`).focus({preventScroll:true});return}
  if(q('[data-friends]'))return Net.openFriends();
  if(b=q('[data-tro]')){
    const c=CHARS.find(x=>x.id===+b.dataset.tro),n=Money.trophies()[c.id]||0;
    return detail([c.item[0],n],n?c.item[1]:'아직 비어 있어요',n?`<p><b>${c.n}</b>에게서 받았어요.</p><p class="hQ">“${c.give}”</p><p>${day(H().tr[c.id])} 처음 받음 · 지금 ${n}개</p>`:`<p><b>${c.n}</b>의 돈을 모두 따서 파산시킨 뒤 <b>물건 받기</b>를 고르면 이 자리에 놓여요.</p>`);
  }
  if(b=q('[data-ach]')){
    const [id,ic,title,desc,goal,cur]=A.find(x=>x[0]===b.dataset.ach),a=H().a[id];
    return detail([ic,a],title,`<p><b>${desc}</b></p>${a?`<p>${day(a.t)} 받았어요${a.m?` · ${a.m}인용`:''}</p>`:`<p>지금까지 ${prog(id,cur(),goal)}</p>`}`);
  }
}
function init(){
  H();badge();
  Hooks.on('gameEnd',d=>{try{onEnd(d)}catch(e){console.error(e)}});
  Hooks.on('special',d=>{if(d.player===0&&d.kind==='폭탄'){const n=H().n;n.bomb=(n.bomb||0)+1}});
  Hooks.on('menuShown',badge);
  $('#mHall').onclick=()=>open();$('#hall').onclick=click;
  addEventListener('resize',()=>{if(!$('#hall').hidden)pad()});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#hall').hidden&&$('#sheet').classList.contains('hide'))close()});
}
return {open,init,badge,trophy,news,A};
})();
