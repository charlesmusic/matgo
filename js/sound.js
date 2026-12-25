/* sound.js — 효과음·음성 멘트·배경음악. 파일 없이 브라우저에서 전부 합성한다.
 *   효과음: Web Audio 합성 (카드 '착', 뒤집기, 먹기 '탁탁', 피 뺏기, 흔들기, 폭탄, 고=꽹과리, 스톱=징,
 *           특수 차임, 승리(가야금 오음계)/패배/나가리 '와와', 동전, 조커 반짝)
 *   음성:   speechSynthesis 한국어 목소리 (없으면 조용히 건너뜀). 짧은 시간에 몰린 멘트는 한 줄로 합침.
 *   배경음: 가야금풍 Karplus-Strong 뜯는 소리 + 거문고풍 저음 + 장구 + 은은한 지속음.
 *           메뉴 = 계면조·세마치(느리게), 게임 = 평조·굿거리. lookahead 스케줄러, 탭 숨기면 멈춤.
 * 모바일 오디오: AudioContext 는 첫 사용자 동작(pointerdown/touchend/keydown 등) 안에서
 * resume + 무음 버퍼 재생으로 잠금 해제한다 (iOS 음성도 이때 한 번 깨워 둔다).
 * 설정: Settings 'snd'(전체), 'sfx','voice','bgm' — 바뀌면 바로 반영 (bgm 끄면 즉시 멈춤).
 * API:  Sound.beep(k) Sound.unlock() Sound.ctx() Sound.play(name) Sound.say(text)
 *       Sound.bgm(mood|null) Sound.setVolume(kind,0..1) Sound.getVolume(kind)
 *       Sound.bgmPlaying() → 'menu'|'game'|null
 *       Sound.renderBgm(mood,secs) → Promise<AudioBuffer> (OfflineAudioContext, 점검용)
 * TEST(window.__TEST) 에서는 모두 아무 일도 하지 않는다.
 */
var Sound=(()=>{
const TEST=!!(typeof window!=='undefined'&&window.__TEST);
const NOOP=()=>{};
if(TEST||typeof window==='undefined'){
  return {beep:NOOP,unlock:NOOP,ctx:()=>null,play:NOOP,say:NOOP,bgm:NOOP,setVolume:NOOP,getVolume:()=>1,
    renderBgm:()=>Promise.resolve(null),renderFx:()=>Promise.resolve(null),stats:{},FX:{},bgmPlaying:()=>null};
}
const S_=k=>{try{return Settings.get(k)}catch(e){return undefined}};
const on=k=>S_('snd')!==false&&S_(k)!==false;
const VOL={sfx:1,bgm:1,voice:1};
try{for(const k in VOL){const v=Settings.data['vol_'+k];if(typeof v==='number')VOL[k]=Math.max(0,Math.min(1,v))}}catch(e){}
const stats={sfx:{},voice:[],bgmStarts:0};          // 점검용 카운터
const rnd=(a,b)=>a+Math.random()*(b-a);
const vary=(x,a=.06)=>x*(1+rnd(-a,a));
const mtof=m=>440*Math.pow(2,(m-69)/12);

/* ---------------- AudioContext + 잠금 해제 ---------------- */
let AC=null,lastGesture=0;
const EVTS=['pointerdown','touchstart','touchend','mousedown','keydown','click'];
function ctx(){
  try{
    if(!AC){const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;AC=new C();
      AC.onstatechange=()=>{if(AC.state==='running')bgmSync()}}
    if(AC.state==='suspended'||AC.state==='interrupted')AC.resume().catch(()=>{});
  }catch(e){return null}
  return AC;
}
let speechPrimed=false;
function unlock(){
  lastGesture=Date.now();
  primeSpeech();
  const a=ctx();if(!a)return;
  try{const b=a.createBuffer(1,1,22050),s=a.createBufferSource();s.buffer=b;s.connect(a.destination);s.start(0)}catch(e){}
  const done=()=>{EVTS.forEach(e=>document.removeEventListener(e,unlock,true));bgmSync()};
  if(a.state==='running')done();
  else if(a.resume)a.resume().then(()=>{if(a.state==='running')done()}).catch(()=>{});
}
if(document.addEventListener){
  EVTS.forEach(e=>document.addEventListener(e,unlock,{capture:true,passive:true}));
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){bgmStop(.15);try{SS&&SS.cancel()}catch(e){}}
    else{if(AC&&AC.state!=='running')AC.resume().catch(()=>{});bgmSync()}
  });
  window.addEventListener('pagehide',()=>bgmStop(.05));
}

/* ---------------- 오디오 그래프 (실시간·오프라인 공용) ---------------- */
function mkEnv(c){
  const E={c,ks:new Map()};
  E.comp=c.createDynamicsCompressor();
  try{E.comp.threshold.value=-16;E.comp.knee.value=10;E.comp.ratio.value=4;E.comp.attack.value=.003;E.comp.release.value=.22}catch(e){}
  E.master=c.createGain();E.master.gain.value=.85;
  E.master.connect(E.comp);E.comp.connect(c.destination);
  E.sfx=c.createGain();E.sfx.gain.value=.8*VOL.sfx;E.sfx.connect(E.master);
  E.duck=c.createGain();E.duck.connect(E.master);
  E.bgm=c.createGain();E.bgm.gain.value=.16*VOL.bgm;E.bgm.connect(E.duck);
  // 잔향: 생성한 임펄스 응답
  E.verb=c.createConvolver();
  const L=Math.floor(c.sampleRate*1.8),ir=c.createBuffer(2,L,c.sampleRate);
  for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<L;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/L,3.2)*(i<200?i/200:1)}
  E.verb.buffer=ir;
  E.verbRet=c.createGain();E.verbRet.gain.value=.22;E.verb.connect(E.verbRet);E.verbRet.connect(E.master);
  E.sfxSend=c.createGain();E.sfxSend.gain.value=.6*VOL.sfx;E.sfxSend.connect(E.verb);
  const nl=c.sampleRate*2,nb=c.createBuffer(1,nl,c.sampleRate),nd=nb.getChannelData(0);
  for(let i=0;i<nl;i++)nd[i]=Math.random()*2-1;
  E.nb=nb;
  return E;
}
let LE=null;
function live(){const c=ctx();if(!c)return null;if(!LE||LE.c!==c)LE=mkEnv(c);return LE}
function canPlay(E){
  if(!E)return false;const s=E.c.state;
  return s==='running'||(s==='suspended'&&Date.now()-lastGesture<1500);
}

/* ---------------- 합성 부품 ---------------- */
function envGain(E,t,a,peak,dur,dest){
  const g=E.c.createGain();
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(peak,.0002),t+a);
  g.gain.exponentialRampToValueAtTime(.0001,t+dur);g.connect(dest);return g;
}
function tone(E,t,{type='sine',f=440,f2=0,glide=0,dur=.2,peak=.3,a=.003,dest}){
  const o=E.c.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);
  if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+(glide||dur));
  o.connect(envGain(E,t,a,peak,dur,dest||E.sfx));o.start(t);o.stop(t+dur+.03);return o;
}
function noise(E,t,{type='bandpass',f=2000,f2=0,glide=0,q=1,dur=.1,peak=.3,a=.002,dest}){
  const s=E.c.createBufferSource();s.buffer=E.nb;
  const fl=E.c.createBiquadFilter();fl.type=type;fl.frequency.setValueAtTime(f,t);fl.Q.value=q;
  if(f2)fl.frequency.exponentialRampToValueAtTime(f2,t+(glide||dur));
  s.connect(fl);fl.connect(envGain(E,t,a,peak,dur,dest||E.sfx));
  s.start(t,Math.random()*1.5);s.stop(t+dur+.03);return s;
}
function bell(E,t,f,{peak=.2,dur=.7,dest,send=true}={}){
  [[1,1],[2.01,.45],[3.02,.22],[4.17,.12]].forEach(([r,a],i)=>{
    tone(E,t,{f:f*r,dur:dur/(1+i*.6),peak:peak*a,a:.002,dest:dest||E.sfx});
    if(send&&i===0)tone(E,t,{f,dur,peak:peak*.5,dest:E.sfxSend});
  });
}
/* Karplus-Strong 뜯는 현 (가야금/거문고 느낌). 음높이마다 버퍼를 한 번 만들어 둔다. */
function ks(E,midi,bright=.5,half=.4,len=1.8){
  const key=midi+'|'+bright+'|'+half;
  let r=E.ks.get(key);if(r)return r;
  const c=E.c,sr=c.sampleRate,f=mtof(midi),N=Math.max(2,Math.round(sr/f-.5)),L=Math.floor(sr*len);
  const b=c.createBuffer(1,L,sr),y=b.getChannelData(0);
  const dec=Math.pow(.5,1/(f*half));
  let lp=0,peak=0;
  for(let i=0;i<N;i++){lp+=((Math.random()*2-1)-lp)*bright;y[i]=lp}
  let m=0;for(let i=0;i<N;i++)m+=y[i];m/=N;for(let i=0;i<N;i++){y[i]-=m;peak=Math.max(peak,Math.abs(y[i]))}
  for(let i=N;i<L;i++)y[i]=dec*.5*(y[i-N]+(i-N-1>=0?y[i-N-1]:0));
  const k=1/(peak||1),fade=Math.floor(sr*.06);
  for(let i=0;i<L;i++)y[i]*=k*(i>L-fade?(L-i)/fade:1);
  r={b,rate:f*(N+.5)/sr,len};E.ks.set(key,r);return r;
}
function pluck(E,t,midi,{vel=.5,dest,dur=1.2,vib=false,bend=false,bright=.5,half=.4,lp=3200,pan=0}={}){
  const K=ks(E,midi,bright,half),s=E.c.createBufferSource();s.buffer=K.b;
  const r=K.rate,p=s.playbackRate;
  if(bend){p.setValueAtTime(r*.945,t);p.linearRampToValueAtTime(r,t+.09)}else p.setValueAtTime(r,t);
  const end=t+Math.min(dur,K.len-.05);
  if(vib&&dur>.45){   // 농현: 길게 끄는 음을 떨어 준다
    const v0=t+.22,n=Math.max(2,Math.floor((end-v0)*5.5));
    for(let i=0;i<n;i++){const tt=v0+i/5.5;if(tt>end)break;p.linearRampToValueAtTime(r*1.016,tt+.045);p.linearRampToValueAtTime(r*.99,tt+.136)}
  }
  const fl=E.c.createBiquadFilter();fl.type='lowpass';fl.frequency.value=lp;fl.Q.value=.6;
  const g=E.c.createGain();g.gain.setValueAtTime(vel,t);g.gain.setValueAtTime(vel,end-.04);g.gain.linearRampToValueAtTime(.0001,end);
  s.connect(fl);fl.connect(g);
  let out=g;
  if(pan&&E.c.createStereoPanner){const P=E.c.createStereoPanner();P.pan.value=pan;g.connect(P);out=P}
  out.connect(dest||E.sfx);s.start(t);s.stop(end+.02);return out;
}
/* 장구: kung(북편) / deok(채편) / deong(둘 다) / gi(채편 약하게) */
function janggu(E,t,k,vol,dest){
  if(k==='K'||k==='D'){tone(E,t,{f:vary(118,.03),f2:68,glide:.18,dur:.38,peak:.9*vol,a:.004,dest});
    noise(E,t,{type:'lowpass',f:320,dur:.12,peak:.25*vol,dest})}
  if(k==='d'||k==='D'||k==='g'){const s=k==='g'?.45:1;
    noise(E,t,{type:'bandpass',f:vary(2600,.08),q:1.4,dur:.06,peak:.55*vol*s,dest});
    tone(E,t,{type:'triangle',f:vary(430,.04),f2:300,dur:.06,peak:.3*vol*s,dest})}
}
/* 꽹과리 / 징 */
function kkwaeng(E,t,vol=.3){
  const g=envGain(E,t,.001,vol,.22,E.sfx),bp=E.c.createBiquadFilter();bp.type='bandpass';bp.frequency.value=vary(3100,.04);bp.Q.value=.9;bp.connect(g);
  [1500,2142,2783,3511].forEach(f=>{const o=E.c.createOscillator();o.type='square';o.frequency.value=vary(f,.01);o.connect(bp);o.start(t);o.stop(t+.25)});
}
function jing(E,t,vol=.45){
  const f=vary(165,.02);
  [[1,1,2.6],[1.012,.7,2.6],[2.0,.25,1.4],[2.77,.12,.9]].forEach(([r,a,d])=>tone(E,t,{f:f*r,dur:d,peak:vol*a,a:.03}));
  tone(E,t,{f,dur:2,peak:vol*.5,a:.03,dest:E.sfxSend});
}

/* ---------------- 효과음 ---------------- */
const PENTA=[0,2,4,7,9];
const pent=(root,i)=>root+12*Math.floor(i/5)+PENTA[((i%5)+5)%5];
const FX={
  slam(E,t,o={}){const k=o.k||1;           // '착'
    noise(E,t,{type:'bandpass',f:vary(1900,.12),q:.8,dur:.07,peak:.85*k});
    noise(E,t,{type:'lowpass',f:vary(520),dur:.12,peak:.45*k});
    tone(E,t,{f:vary(150,.08),f2:50,dur:.15,peak:.9*k,a:.002});
  },
  heavy(E,t){FX.slam(E,t,{k:1.15});tone(E,t,{f:95,f2:38,dur:.3,peak:.6})},
  flip(E,t){noise(E,t,{type:'bandpass',f:vary(650),f2:vary(3800),q:1.3,dur:.17,peak:.55,a:.06})},
  tak(E,t,o={}){const n=Math.max(2,Math.min(4,o.n||2));       // '탁탁'
    for(let i=0;i<n;i++){const tt=t+i*vary(.075,.1);
      noise(E,tt,{type:'bandpass',f:vary(3000,.1),q:2,dur:.035,peak:.5});
      tone(E,tt,{type:'triangle',f:vary(1050,.05),f2:720,dur:.05,peak:.22})}
  },
  steal(E,t){noise(E,t,{type:'bandpass',f:vary(2600),f2:380,q:.7,dur:.4,peak:.42,a:.12});
    noise(E,t+.05,{type:'highpass',f:6000,f2:1800,dur:.3,peak:.12,a:.1});
    tone(E,t+.28,{type:'triangle',f:vary(880),f2:1320,dur:.12,peak:.12})},
  rattle(E,t){let tt=t;for(let i=0;i<8;i++){tt+=rnd(.03,.06);
    noise(E,tt,{type:'bandpass',f:rnd(2300,4200),q:1.8,dur:.03,peak:rnd(.2,.4)})}
    kkwaeng(E,tt+.06,.18)},
  boom(E,t){tone(E,t,{f:vary(115,.05),f2:30,dur:.95,peak:1,a:.004});
    noise(E,t,{type:'lowpass',f:1000,f2:110,dur:.75,peak:.75,a:.004});
    noise(E,t,{type:'bandpass',f:2400,q:.8,dur:.08,peak:.55});
    noise(E,t,{type:'lowpass',f:600,dur:1.1,peak:.5,a:.01,dest:E.sfxSend})},
  go(E,t,o={}){const n=Math.max(1,Math.min(3,o.n||1));       // 고: 쿵 + 꽹과리 n번
    tone(E,t,{f:vary(190,.04),f2:62,dur:.2,peak:.95,a:.002});
    noise(E,t,{type:'bandpass',f:1800,q:.7,dur:.06,peak:.5});
    for(let i=0;i<n;i++)kkwaeng(E,t+.05+i*.13,.3)},
  stop(E,t){tone(E,t,{f:150,f2:48,dur:.25,peak:1,a:.002});
    noise(E,t,{type:'bandpass',f:1500,q:.7,dur:.07,peak:.55});
    tone(E,t+.11,{f:130,f2:45,dur:.25,peak:.9,a:.002});jing(E,t+.11,.42)},
  chime(E,t,o={}){const n=o.big?5:3,root=vary(o.big?79:84,.01);        // 특수 차임
    const st=Math.floor(rnd(0,3));
    for(let i=0;i<n;i++)bell(E,t+i*.065,mtof(pent(root,st+i*(o.big?1:2))),{peak:.22-i*.015,dur:.6});
    if(o.big)FX.sparkle(E,t+.3)},
  ppeok(E,t){FX.slam(E,t,{k:.8});                   // 뻑: 맥 빠지는 '뾰옹'
    tone(E,t+.04,{type:'triangle',f:420,f2:170,glide:.4,dur:.45,peak:.32});
    tone(E,t+.04,{type:'sine',f:630,f2:250,glide:.4,dur:.35,peak:.1})},
  win(E,t){const root=67;                           // 가야금 오음계 상행 + 꽹과리
    const seq=[0,1,2,3,4,5];seq.forEach((d,i)=>pluck(E,t+i*.085,pent(root,d),{vel:.7,half:.5,bright:.6}));
    const tc=t+seq.length*.085+.04;
    [pent(root,0),pent(root,3),pent(root,5),pent(root,7)].forEach((m,i)=>pluck(E,tc+i*.018,m,{vel:.6,dur:1.4,vib:i===3,half:.7}));
    janggu(E,tc,'D',.7,E.sfx);kkwaeng(E,tc,.25);kkwaeng(E,tc+.14,.2);kkwaeng(E,tc+.28,.28);
    bell(E,tc+.05,mtof(pent(root,10)),{peak:.15,dur:1.1})},
  lose(E,t){const root=57,seq=[4,3,2,1,0];          // 천천히 내려가며 끝음 떨기
    seq.forEach((d,i)=>pluck(E,t+i*.22,[57,60,62,64,67][d],{vel:.55,dur:i===seq.length-1?1.5:.5,vib:i===seq.length-1,bend:i===2,half:.55,lp:2000}));
    tone(E,t+.88,{type:'triangle',f:110,dur:1.4,peak:.12,a:.2})},
  nagari(E,t){                                       // '와와와와~'
    const notes=[[311,.28],[294,.28],[277,.28],[262,1.0]];let tt=t;
    for(const [f,d] of notes){
      const o=E.c.createOscillator();o.type='sawtooth';o.frequency.setValueAtTime(f,tt);
      if(d>.5){for(let i=0;i<8;i++){o.frequency.linearRampToValueAtTime(f*1.025,tt+.1+i*.11);o.frequency.linearRampToValueAtTime(f*.975,tt+.155+i*.11)}}
      const fl=E.c.createBiquadFilter();fl.type='lowpass';fl.Q.value=7;
      fl.frequency.setValueAtTime(350,tt);fl.frequency.linearRampToValueAtTime(1500,tt+d*.45);fl.frequency.linearRampToValueAtTime(400,tt+d*.95);
      o.connect(fl);fl.connect(envGain(E,tt,.03,.22,d,E.sfx));o.start(tt);o.stop(tt+d+.03);tt+=d+.04}
  },
  coin(E,t){for(let i=0;i<3;i++){const tt=t+i*vary(.09,.15),f=vary(2400,.05);    // 짤랑
    tone(E,tt,{f,dur:.28,peak:.16});tone(E,tt,{f:f*1.49,dur:.2,peak:.1});tone(E,tt+.012,{f:f*2.31,dur:.12,peak:.06})}},
  sparkle(E,t){for(let i=0;i<6;i++){const m=pent(84,Math.floor(rnd(0,7)));
    bell(E,t+i*.045,mtof(m),{peak:.12*(1-i*.1),dur:.45,send:i%2===0})}
    noise(E,t,{type:'highpass',f:7000,dur:.35,peak:.08,a:.05})},
  deal(E,t){for(let i=0;i<10;i++)noise(E,t+i*vary(.05,.15),{type:'bandpass',f:vary(2600,.15),q:1.2,dur:.03,peak:.22})},
  click(E,t){tone(E,t,{type:'triangle',f:vary(880,.03),f2:660,dur:.06,peak:.25})},
};
function play(name,o={},delay=0){
  if(!on('sfx'))return;const f=FX[name];if(!f)return;
  const E=live();if(!canPlay(E))return;
  stats.sfx[name]=(stats.sfx[name]||0)+1;
  try{f(E,E.c.currentTime+.005+delay,o)}catch(e){console.warn('[sound]',name,e)}
}
function duck(secs=1.5,to=.35){
  const E=LE;if(!E)return;const t=E.c.currentTime,g=E.duck.gain;
  try{g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(to,t+.08);g.setValueAtTime(to,t+secs);g.linearRampToValueAtTime(1,t+secs+.6)}catch(e){}
}
/* 기존 호출 호환: ui.js 의 소리 켬 버튼 등 */
function beep(k=1){k===2?play('tak',{n:2}):play('click')}

/* ---------------- 음성 멘트 ---------------- */
let SS=null;try{SS=window.speechSynthesis||null}catch(e){SS=null}
let VO=null;
function pickVoice(){
  if(!SS)return;let vs=[];try{vs=SS.getVoices()||[]}catch(e){}
  const ko=vs.filter(v=>/^ko/i.test(v.lang||'')||/korean|한국/i.test(v.name||''));
  const pref=[/yuna/i,/google/i,/sunhi|heami|injoon/i,/natural|neural|online/i];
  let best=null;for(const re of pref){best=ko.find(v=>re.test(v.name||''));if(best)break}
  VO=best||ko.find(v=>v.localService)||ko[0]||null;
}
if(SS){pickVoice();try{SS.addEventListener?SS.addEventListener('voiceschanged',pickVoice):(SS.onvoiceschanged=pickVoice)}catch(e){}}
function primeSpeech(){
  if(speechPrimed||!SS)return;speechPrimed=true;
  try{const u=new SpeechSynthesisUtterance(' ');u.volume=0;SS.speak(u)}catch(e){}
}
let pend=[],pt=null;
function say(text){
  if(!SS||!on('voice')||!text)return;
  if(!pend.includes(text))pend.push(text);
  if(!pt)pt=setTimeout(flushSay,70);
}
function flushSay(){
  pt=null;const txt=pend.join(' ');pend=[];
  if(!txt||!on('voice')||document.hidden)return;
  if(!VO)pickVoice();if(!VO)return;
  try{
    if(SS.speaking||SS.pending)SS.cancel();
    if(SS.paused)SS.resume();
    const u=new SpeechSynthesisUtterance(txt);
    try{u.voice=VO}catch(e){}
    u.lang=VO.lang||'ko-KR';u.rate=1.2;u.pitch=1.25;u.volume=VOL.voice;
    SS.speak(u);stats.voice.push(txt);duck(.9+txt.length*.12,.45);
  }catch(e){}
}
const GO_WORD=['','일','이','삼','사','오','육','칠','팔','구','십'];
const SPEAK={'쪽':'쪽!','뻑':'뻑!','따닥':'따닥!','싹쓸이':'싹쓸이!','뻑먹기':'뻑 먹었다!','자뻑':'자뻑!',
  '흔들기':'흔들고!','폭탄':'폭탄!','보너스':'보너스!','쓰리뻑':'쓰리뻑!','총통':'총통!'};

/* ---------------- 배경음악 ---------------- */
const MOODS={
  menu:{scale:[0,3,5,7,10],root:57,step:.25,bar:9,vol:.8,drum:{0:'D',3:'D',5:'d',6:'K',7:'d'},drumVol:.28,
    drone:[45,52],droneVol:.05,rhythms:[[[0,3],[3,2],[5,1],[6,3]],[[0,2],[2,1],[3,3],[6,3]],[[0,6],[6,3]],[[0,3],[3,3],[6,2],[8,1]],[[0,3],[3,6]]],
    cad:[[0,3],[3,6]]},
  game:{scale:[0,2,4,7,9],root:62,step:.18,bar:12,vol:.85,drum:{0:'D',4:'g',5:'d',6:'K',9:'d',10:'g',11:'g'},drum2:{0:'K'},drumVol:.32,
    drone:[38,45],droneVol:.032,rhythms:[[[0,3],[3,3],[6,3],[9,3]],[[0,2],[2,1],[3,2],[5,1],[6,3],[9,2],[11,1]],[[0,4],[4,2],[6,6]],[[0,3],[3,2],[5,1],[6,2],[8,1],[9,3]],[[0,3],[3,3],[6,6]]],
    cad:[[0,3],[3,3],[6,6]]},
};
function compose(M){
  const bars=[],pick=a=>a[Math.floor(Math.random()*a.length)];
  let idx=5;
  for(let b=0;b<16;b++){
    const cad=b%4===3,rh=cad?M.cad:pick(M.rhythms),notes=[];
    rh.forEach(([s,d],i)=>{
      const last=cad&&i===rh.length-1;
      if(last)idx=b===7?7:b===15?5:pick([5,7,3]);
      else{idx+=pick([-2,-1,-1,0,1,1,2]);if(idx<2)idx=3;if(idx>11)idx=10}
      if(!last&&Math.random()<.08)return;            // 가끔 쉼
      const len=d*M.step;
      notes.push({s,d,idx,vib:len>.5,bend:Math.random()<.22,vel:(s===0?.62:.5)*rnd(.85,1.05)});
    });
    bars.push(notes);
  }
  return bars;
}
const deg=(M,i)=>M.root-12+12*Math.floor(i/5)+M.scale[((i%5)+5)%5];
function newRun(E,mood,dest,t0){
  const M=MOODS[mood],g=E.c.createGain();
  g.gain.setValueAtTime(.0001,t0);g.gain.linearRampToValueAtTime(M.vol,t0+1.4);
  g.connect(dest);
  const send=E.c.createGain();send.gain.value=.4;g.connect(send);send.connect(E.verb);
  // 지속음 (생황 느낌): 숨 쉬듯 천천히 흔들림
  const dg=E.c.createGain();dg.gain.value=M.droneVol;
  const lp=E.c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=650;lp.connect(dg);dg.connect(g);
  const lfo=E.c.createOscillator(),lg=E.c.createGain();lfo.frequency.value=.13;lg.gain.value=M.droneVol*.45;lfo.connect(lg);lg.connect(dg.gain);lfo.start(t0);
  const osc=[lfo];
  M.drone.forEach((m,i)=>[0,6].forEach(dt=>{const o=E.c.createOscillator();o.type=i?'sine':'triangle';o.frequency.value=mtof(m);o.detune.value=dt;o.connect(lp);o.start(t0);osc.push(o)}));
  return {E,M,mood,g,send,osc,song:compose(M),bar:0,st:0,nextT:t0+.05,loops:0};
}
function stepAt(R,t){
  const {E,M,g}=R,bar=R.song[R.bar],st=R.st;
  for(const n of bar)if(n.s===st)
    pluck(E,t,deg(M,n.idx),{vel:n.vel,dur:n.d*M.step+.25,vib:n.vib,bend:n.bend,dest:g,half:.45,bright:.55,lp:3000,pan:rnd(-.25,.25)});
  const dp=(R.bar%2&&M.drum2&&M.drum2[st])||M.drum[st];
  if(dp)janggu(E,t,dp,M.drumVol*(st===0?1:.85)*rnd(.9,1.05),g);
  // 거문고풍 저음: 마디 첫 박 (게임은 셋째 박도)
  if(st===0||(M.bar===12&&st===6&&R.bar%2===0)){
    const m=M.root-24+(R.bar%4===2?7:0);
    pluck(E,t,m,{vel:.5,dur:M.step*M.bar*.9,bright:.28,half:.7,lp:900,dest:g});
    noise(E,t,{type:'bandpass',f:1200,q:1,dur:.03,peak:.08,dest:g});
  }
}
function advance(R){
  R.nextT+=R.M.step;
  if(++R.st>=R.M.bar){R.st=0;if(++R.bar>=R.song.length){R.bar=0;if(++R.loops%2===0)R.song=compose(R.M)}}
}
function schedUntil(R,tEnd){while(R.nextT<tEnd){stepAt(R,R.nextT);advance(R)}}
function endRun(R,fade){
  const t=R.E.c.currentTime;
  try{R.g.gain.cancelScheduledValues(t);R.g.gain.setValueAtTime(R.g.gain.value,t);R.g.gain.linearRampToValueAtTime(.0001,t+fade)}catch(e){}
  R.osc.forEach(o=>{try{o.stop(t+fade+.05)}catch(e){}});
  setTimeout(()=>{try{R.g.disconnect();R.send.disconnect()}catch(e){}},(fade+1.6)*1000);
}
let RUN=null,timer=null,want=null;
const LOOK=.35;
function tick(){
  if(!RUN)return;const c=RUN.E.c;
  if(c.state!=='running')return;
  if(RUN.nextT<c.currentTime)RUN.nextT=c.currentTime+.05;   // 멈췄다 돌아온 경우 따라잡지 않음
  schedUntil(RUN,c.currentTime+LOOK);
}
function bgmStop(fade=.4){
  if(timer){clearInterval(timer);timer=null}
  if(RUN){endRun(RUN,fade);RUN=null}
}
function bgmSync(){
  const ok=want&&on('bgm')&&!document.hidden&&!(typeof Gate!=='undefined'&&Gate.shown());   // 설치 화면에서는 조용히
  if(!ok){bgmStop(.3);return}
  if(RUN&&RUN.mood===want)return;
  const c=AC;if(!c||c.state!=='running')return;            // 잠금 해제 후 onstatechange 가 다시 부른다
  const E=live();if(!E)return;
  bgmStop(.8);
  RUN=newRun(E,want,E.bgm,c.currentTime+.05);stats.bgmStarts++;
  timer=setInterval(tick,50);tick();
}
function bgm(mood){
  want=mood&&MOODS[mood]?mood:null;
  if(want&&!AC&&on('bgm'))ctx();     // 자동재생이 허용된 환경이면 바로 시작
  bgmSync();
}
function renderBgm(mood='game',secs=12){
  const O=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!O)return Promise.resolve(null);
  const oc=new O(2,Math.floor(44100*secs),44100),E=mkEnv(oc);
  const R=newRun(E,mood,E.bgm,0);schedUntil(R,secs);
  return oc.startRendering();
}
function renderFx(name,secs=2,o={}){
  const O=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!O||!FX[name])return Promise.resolve(null);
  const oc=new O(2,Math.floor(44100*secs),44100),E=mkEnv(oc);FX[name](E,.01,o);return oc.startRendering();
}

/* ---------------- 설정 ---------------- */
function setVolume(kind,v){
  if(!(kind in VOL))return;v=Math.max(0,Math.min(1,+v||0));VOL[kind]=v;
  try{Settings.data['vol_'+kind]=v;Settings.save()}catch(e){}
  if(LE){if(kind==='sfx'){LE.sfx.gain.value=.8*v;LE.sfxSend.gain.value=.6*v}if(kind==='bgm')LE.bgm.gain.value=.16*v}
}
const getVolume=k=>VOL[k];
try{Settings.onChange(k=>{
  if(k==='bgm'||k==='snd')bgmSync();
  if((k==='voice'||k==='snd')&&!on('voice')){pend=[];try{SS&&SS.cancel()}catch(e){}}
})}catch(e){}

/* ---------------- 게임 이벤트 ---------------- */
const mode=()=>{try{return Game.ctx().mode}catch(e){return 1}};
Hooks.on('menuShown',()=>bgm('menu'));
Hooks.on('deal',()=>{bgm('game');play('deal')});
Hooks.on('turnStart',()=>{if(want!=='game')bgm('game')});
Hooks.on('cardPlayed',d=>{
  if(d.joker)play('sparkle');
  else if(d.card&&d.card.t==='dummy')play('slam',{k:.7});
});
Hooks.on('cardsPlacedOnFloor',d=>{
  if(d.source==='bomb')play('heavy');
  else play('slam',{k:d.source==='pile'?.8:1});
});
Hooks.on('flip',d=>{play('flip');if(d.joker)play('sparkle',{},.12)});
Hooks.on('capture',d=>{if(d.source==='turn')play('tak',{n:Math.ceil((d.cards||[]).length/2)+1})});
Hooks.on('steal',()=>play('steal',{},.08));
Hooks.on('special',d=>{
  switch(d.kind){
    case '흔들기':play('rattle');break;
    case '폭탄':play('boom');break;
    case '보너스':if(d.from!=='pile'&&d.from!=='hand')play('sparkle');break;   // 손·더미 조커는 이미 반짝
    case '뻑':play('ppeok');break;
    case '싹쓸이':case '쓰리뻑':play('chime',{big:true});break;
    case '총통':play('boom');play('chime',{big:true},.25);break;
    default:play('chime');
  }
  if(SPEAK[d.kind])say(SPEAK[d.kind]);
});
Hooks.on('goDeclared',d=>{play('go',{n:d.count});say((GO_WORD[d.count]||d.count)+'고!')});
Hooks.on('stop',()=>{play('stop');say('스톱!')});
Hooks.on('gameEnd',({result:r})=>{
  if(!r)return;
  const win=r.w===0;
  duck(3,.25);
  play(win?'win':'lose',{},.35);
  play('coin',{},win?1.5:2.0);
  const L=[];(r.mul||[]).forEach(([lab])=>{
    if(/^피박/.test(lab))L.push('피박!');else if(/^광박/.test(lab))L.push('광박!');else if(/^멍/.test(lab))L.push('멍박!')});
  if(L.length)setTimeout(()=>say(L.join(' ')),1100);
});
Hooks.on('nagari',()=>{duck(2.5,.25);play('nagari',{},.1);say('나가리')});

return {beep,unlock,ctx,play,say,bgm,setVolume,getVolume,renderBgm,renderFx,stats,FX,bgmPlaying:()=>RUN?RUN.mood:null};
})();
