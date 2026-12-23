/* hooks.js — 작은 비동기 이벤트 버스
 *
 *   const off = Hooks.on(name, fn)   // fn(data, name) may return a Promise
 *   Hooks.off(name, fn)
 *   await Hooks.emit(name, data)     // runs all listeners in parallel and awaits them all
 *                                    // (so an animation can finish before the game continues)
 *   Hooks.emitSync(name, data)       // fire-and-forget, used for render hooks
 *   Hooks.on('*', fn)                // wildcard: fn(data, name) for every event
 *
 * A listener that throws / rejects is logged and ignored; the game never stalls on it.
 * When an event fires, the game state (Game.state()) has ALREADY been changed and the
 * screen re-rendered (UI.render()). Card objects are the live engine objects
 * {id, m(month 1-12, 0=joker), t('g'|'y'|'t'|'p'|'dummy'), pi, s, bonus?}.
 * Players are 0/1. In mode 1, player 0 = human (bottom), 1 = computer.
 *
 * ---- Game events (emitted by js/game.js) --------------------------------------
 * deal            {starter, hands:[[c..],[c..]], floor:[c..], pile:n, floorJokers:[c..]}
 * turnStart       {player, ai:bool}
 * cardPlayed      {player, card, cards:[c..], joker:bool, bomb:bool}
 *                   card left the hand (cards = all cards that left: 3 for 폭탄, 1 otherwise)
 * draw            {player, card}            joker played from hand → 1 card drawn from the pile into the hand
 * cardsPlacedOnFloor {player, cards:[c..], month, source:'hand'|'bomb'|'pile'}
 * flip            {player, card, joker:bool, pileLeft}   top of the pile turned over
 * capture         {player, cards:[c..], source:'turn'|'joker'|'deal'}
 * steal           {cards:[c..], from, to, reason:'turn'|'joker'}   피 moved between captured piles
 * special         {player, kind, month?, count?, noSteal?, stolen?, from?:'hand'|'pile'|'deal'}
 *                   kind: '쪽' '뻑' '따닥' '싹쓸이' '뻑먹기' '자뻑' '싹쓸어오기' '폭탄' '흔들기'
 *                         '보너스' '쓰리뻑' '총통'
 *                   뻑: count = how many 뻑 this player made this game, jokers = jokers stuck in the stack with it.
 *                   A joker flipped from the pile waits on the floor; its capture/steal come after the next card.
 *                   뻑먹기/자뻑: noSteal=true when taken on the player's last turn (no 피 stolen).
 *                   총통: month, from:'hand'|'floor'|'draw'.
 * turnEnd         {player, specials:[kind..], stolen:n, captured:[c..]}   end of a normal turn
 * goDeclared      {player, count, score}
 * stop            {player, score}
 * gameEnd         {result}  result = Engine.settle() object:
 *                   {w, l, kind:'normal'|'chong'|'threePpeok', base, rows:[[label,pts]..],
 *                    mul:[[label,x]..], fin, gukjin:'pi'|'yeol'|null, nag}
 * nagari          {count}   count = consecutive nagari (next game ×2^count)
 *
 * ---- UI events (emitted by js/ui.js, synchronous via emitSync) ---------------
 * beforeRender    {}   about to rebuild the board DOM (record card rects for FLIP animations)
 * afterRender     {}   board DOM rebuilt
 * menuShown       {}
 */
var Hooks=(()=>{
  const L=new Map();
  const list=n=>L.get(n)||[];
  function on(name,fn){if(!L.has(name))L.set(name,[]);L.get(name).push(fn);return ()=>off(name,fn)}
  function off(name,fn){const a=L.get(name);if(!a)return;const i=a.indexOf(fn);if(i>=0)a.splice(i,1)}
  function call(fn,data,name){
    try{return Promise.resolve(fn(data,name)).catch(e=>{console.error('[hook '+name+']',e)})}
    catch(e){console.error('[hook '+name+']',e);return Promise.resolve()}
  }
  async function emit(name,data={}){
    const fns=list(name).concat(list('*'));
    if(!fns.length)return;
    await Promise.all(fns.map(fn=>call(fn,data,name)));
  }
  function emitSync(name,data={}){
    for(const fn of list(name).concat(list('*'))){try{fn(data,name)}catch(e){console.error('[hook '+name+']',e)}}
  }
  function clear(name){name?L.delete(name):L.clear()}
  return {on,off,emit,emitSync,clear};
})();
