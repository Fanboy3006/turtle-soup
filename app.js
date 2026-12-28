{
const $ = id => document.getElementById(id), C = window.SOUP;
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
const cls = v => v === '是' || v === '对' || v === '还原成功' ? 'y' : v === '不是' || v === '错' ? 'n' : 'm';
const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 无痕模式 */ } } };
// 链接：#房间号，换设备是 #房间号.人.口令
const [room, uid, tok] = location.hash.slice(1).split('.'), KEY = 'soup:' + room;
if (uid && tok) { store.set(KEY, { id: uid, token: tok }); history.replaceState(null, '', '#' + room); }
let me = store.get(KEY) || (uid && tok ? { id: uid, token: tok } : null), B = null, ver = 0, skew = 0, book = false, pending = false, lastTick = 0, sent = '', wasMine = false, flash = '', gid = '';
const now = () => Date.now() + skew, name = id => B.players.find(p => p.id === id)?.name || '？', mine = () => B?.players.find(p => p.id === me?.id);

async function call(op, x = {}) {
  const r = await fetch(C.fn, { method: 'POST', headers: { 'content-type': 'application/json', apikey: C.key }, body: JSON.stringify({ room, op, ...me, ...x }) });
  return r.json();
}
async function press(op, x) {
  if (pending) return; pending = true; if (op === 'ask' && B?.G && !B.G.busy) { B.G.busy = { who: me.id, q: x.q, kind: B.G.mode }; B.G.stop = now(); } draw();
  try { const r = await call(op, x); if (r.err) { toast(r.err); if (r.who) { me = null; store.set(KEY, null); } } else if (op === 'ask') $('q').value = ''; if (r.err) ver = 0; await pull(); }
  catch { toast('没发出去，检查网络再点一次。'); ver = 0; }
  pending = false; draw();
}
let tt; function toast(s) { $('toast').textContent = s; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 5000); }

let failed = 0, due_ = 0, pulling = false;
async function pull() {
  const t0 = Date.now(), r = await fetch(C.board, { method: 'POST', headers: { 'content-type': 'application/json', apikey: C.key }, body: JSON.stringify({ p_room: room, p_ver: ver }) });
  if (!r.ok) throw new Error(r.status); const d = await r.json(); if (!d) { $('loadmsg').textContent = '没有这个房间，检查一下链接。'; return; }
  skew = d.now - (t0 + Date.now()) / 2; if (d.ver < ver) return; if (d.board) { ver = d.ver; B = d.board; draw(); }
}
async function loop() {
  if (pulling || Date.now() < due_) return; pulling = true; let wait = 1200;
  try { await pull(); failed = 0; const G = B?.G; wait = document.hidden && (!G || G.over) ? 15000 : !G || G.over && G.rate !== 'busy' ? 3000 : 1200; }
  catch { if (++failed > 2) toast('断线了，正在重连…'); wait = 3000; }
  pulling = false; due_ = Date.now() + wait;
}
// 到点了就提醒服务器走一步；谁的页面先到都行
function poke() {
  if (!B || !me || pending || Date.now() - lastTick < 2500) return; const G = B.G, t = now();
  const el_ = G && G.len - (G.endAt - t) / 1000;
  const due = B.startAt && t >= B.startAt || G && !G.over && !G.stop && (t >= G.until + 3000 || t >= G.endAt + 3000 || G.hintAt && el_ >= G.hintAt) || G?.busy && t - G.stop > 140000 || G?.over && G.rate === 'none' && !G.booked;
  if (due) { lastTick = Date.now(); call('tick').then(pull).catch(() => {}); }
  else if (G?.over && G.rate === 'need') { lastTick = Date.now() + 5000; call('rate').then(pull).catch(() => {}); }
}

const verdict = e => e.kind === 'solve' ? (e.won ? '还原成功' : `中 ${e.hits}/${e.of}`) : e.kind === 'ask' ? e.verdict : e.kind === 'hint' ? '提示' : e.kind === 'time' ? '超时' : '跳过';
const line = e => (e.kind === 'hint' ? '' : name(e.who) + '：') + (e.q || '没提问') + (e.links?.length ? '（' + e.links.map(l => l.text + ' ' + l.ok).join('；') + '）' : '');
const row = e => { const li = el('li'), v = verdict(e); li.append(el('span', 'v ' + cls(v), v), el('span', '', line(e))); return li; };
function draw() {
  if (!B) return; const G = B.G, m = mine(), v = !m ? 'join' : book ? 'book' : !G ? 'lobby' : G.over ? 'over' : 'game';
  for (const x of ['load', 'join', 'lobby', 'game', 'over', 'book']) $(x).hidden = x !== v;
  $('tabs').hidden = !m; $('tab-game').setAttribute('aria-pressed', !book); $('tab-book').setAttribute('aria-pressed', book);
  if (G && G.id !== gid) { gid = G.id; $('q').value = ''; sent = ''; }
  ({ join: drawJoin, lobby: drawLobby, game: drawGame, over: drawOver, book: drawBook })[v](G, m); beat();
}
function drawJoin() {
  $('names').replaceChildren(...B.players.filter(p => !p.taken).map(p => { const b = el('button', '', p.name); b.type = 'button'; b.onclick = () => join({ id: p.id }); return b; }));
}
async function join(x) {
  $('joinerr').textContent = '';
  try { const r = await call('join', { id: undefined, token: undefined, ...x }); if (r.err) { $('joinerr').textContent = r.err; return; } me = { id: r.id, token: r.token }; store.set(KEY, me); await pull(); draw(); }
  catch { $('joinerr').textContent = '没连上，再试一次。'; }
}
function drawLobby(_, m) {
  const on = B.players.filter(p => p.seat);
  $('seats').replaceChildren(...B.players.map(p => { const li = el('li', p.seat ? 'on' : ''); li.append(el('span', '', p.name), el('b', '', p.seat ? '坐下了' : '不在')); return li; }));
  $('sit').textContent = m.seat ? '起身' : '坐下'; $('sit').disabled = pending;
  $('start').hidden = $('practice').hidden = !!B.startAt; $('wait').hidden = !B.startAt;
  $('start').disabled = pending || !m.seat || on.length < 2 || !B.left; $('practice').disabled = pending || !m.seat;
  $('left').textContent = `题库还剩 ${B.left} 道没玩过。` + (!m.seat ? '先坐下。' : on.length < 2 ? '至少两个人坐下才能记分开局。' : '');
}
function drawGame(G, m) {
  const my = G.cur === m.id && !G.away[m.id] && !G.idle, inG = G.order.includes(m.id), out = !inG || G.away[m.id], solve = G.mode === 'solve', asked = G.log.some(e => e.kind === 'ask' || e.kind === 'solve');
  $('ptitle').textContent = (G.n ? `第 ${G.n} 题 · ` : '') + G.title + (G.scored ? '' : '（练手）'); $('surface').textContent = G.surface;
  $('now').textContent = G.idle ? '都离席了，停表' : my ? (solve ? '你来还原' : '轮到你了') : `轮到 ${name(G.cur)}${solve ? '，正在还原' : ''}`;
  const st = G.order.filter(x => G.skip[x] && !G.away[x]).map(name), aw = G.order.filter(x => G.away[x]).map(name);
  $('next').textContent = [G.next !== G.cur ? `下一个：${name(G.next)}` : '', st.length ? `停一轮：${st.join('、')}` : '', aw.length ? `离席：${aw.join('、')}` : ''].filter(Boolean).join('　');
  document.body.classList.toggle('mine', my); if (my && !wasMine) { navigator.vibrate?.(200); ding(); $('q').focus({ preventScroll: true }); } wasMine = my;
  $('m-ask').setAttribute('aria-pressed', !solve); $('m-solve').setAttribute('aria-pressed', solve);
  const lock = pending || !my || !!G.busy; $('m-ask').disabled = $('m-solve').disabled = $('skip').disabled = $('send').disabled = lock; $('q').readOnly = my && (pending || !!G.busy);
  $('q').placeholder = my ? (solve ? '把整件事的来龙去脉说一遍' : '问一句能用「是」或「不是」回答的话') : '可以先写好，轮到你再发';
  const shown = [...G.log].reverse(), e = shown[0], L = $('last');
  if (G.busy) L.replaceChildren(el('p', 'v m', G.busy.kind === 'again' ? '重判中…' : '裁判在想…'), el('p', 'q', `${name(G.busy.who)}：${G.busy.q}`));
  else if (!e) L.replaceChildren(el('p', 'v m', '开汤'), el('p', 'q', `答案已锁定，编号 ${G.hash.slice(0, 12)}`));
  else { const k = [el('p', 'v ' + cls(verdict(e)), verdict(e)), el('p', 'q', e.kind === 'hint' ? e.q : `${name(e.who)}：${e.q || '没提问'}`)];
    if (e.links?.length) { const u = el('ul', 'links'); u.append(...e.links.map(l => { const li = el('li'); li.append(el('b', 'v ' + cls(l.ok), l.ok), l.text); return li; })); k.push(u); }
    if (e.kind === 'solve') k.push(el('p', 'q', `说中 ${e.hits} 个关键点，共 ${e.of} 个。停一轮。`)); L.replaceChildren(...k); }
  $('log').replaceChildren(...(G.busy ? shown : shown.slice(1)).map(row));
  const la = G.log.filter(x => x.kind !== 'hint').at(-1), n = G.votes.length, here = G.order.filter(x => !G.away[x]).length;
  $('again').hidden = !(la?.kind === 'ask' && la.who === m.id && !la.re && (G.again[m.id] || 0) < 2); $('again').disabled = pending || !!G.busy;
  $('heard').hidden = asked || !inG || !!G.busy || !G.scored; $('skip').hidden = !my; $('leave').hidden = out; $('quit').hidden = out || !asked;
  $('enter').hidden = !out; $('enter').textContent = inG ? '我回来了' : '中途加入'; $('ask').hidden = out;
  $('quit').textContent = G.votes.includes(m.id) ? `收回散场（${n}/${here}）` : n ? `同意散场（${n}/${here}）` : '不玩了，散场'; $('msg').textContent = G.note || '';
}
function drawOver(G) {
  document.body.classList.remove('mine'); wasMine = false;
  $('ohead').textContent = G.winner ? `${name(G.winner)} 赢了` : '没人赢，流局'; const w = G.stake - 1;
  $('ores').textContent = !G.scored ? '练手局，不记分。' : G.winner && w > 0 ? `还原：${name(G.winner)} +${w}，其他人各 −1。` : '还原那份押的分退回。';
  const x = G.mvp, k = [];
  if (x) { const o = G.log[x.odd]; k.push(el('p', 'big', `MVP：${name(x.who)}`), el('p', '', x.why), el('p', '', `最关键的一问：「${G.log[x.best].q}」`)); if (o) k.push(el('p', '', `最离谱的一问，不算分：${name(o.who)}：${o.q}`)); if (G.scored && w > 0) k.push(el('p', '', `MVP：${name(x.who)} +${w}，其他人各 −1。`)); }
  else k.push(el('p', 'big', G.rate === 'none' ? '这局不评 MVP' : G.rate === 'fail' ? 'MVP 没评出来' : '裁判在评 MVP…'), el('p', '', G.rate === 'none' ? '在场的人都至少轮到过 2 次才评。MVP 那份退回。' : G.rate === 'fail' ? '试了三次都没成，MVP 那份退回。' : '遮住名字评三次，取多数，等一小会儿。'));
  $('mvp').replaceChildren(...k); $('truth').textContent = G.truth; $('okeys').replaceChildren(...G.keys.map(t => el('li', '', t)));
  $('osrc').replaceChildren(...G.sources.map(s => { const li = el('li'); if (/^https:\/\//.test(s.url)) { const a = el('a', '', s.title); a.href = s.url; a.target = '_blank'; a.rel = 'noopener'; li.append(a); } else li.textContent = s.title; return li; }));
  $('olog').replaceChildren(...G.log.map(row)); $('close').disabled = pending || !G.booked;
  crypto.subtle.digest('SHA-256', new TextEncoder().encode(G.sealed)).then(b => { const h = [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); $('ohash').textContent = h === G.hash ? `答案和开局时锁定的一致：${h.slice(0, 12)}` : '注意：答案和开局时锁定的不一致！'; });
}
function drawBook(_, m) {
  const ps = [...B.players].sort((a, b) => b.bal - a.bal), top = Math.max(8, ...ps.map(p => Math.abs(p.bal)));
  $('bal').replaceChildren(...ps.map(p => { const r = el('div', 'b'), i = el('i'), w = Math.abs(p.bal) / top * 50; i.style.setProperty('--w', w + '%'); i.style.setProperty('--l', (p.bal < 0 ? 50 - w : 50) + '%'); i.style.setProperty('--c', p.bal < 0 ? '#b3122b' : '#1f49c9');
    r.append(el('span', '', p.name + (p.mvp ? ` MVP×${p.mvp}` : '')), i, el('b', '', p.bal > 0 ? '+' + p.bal : String(p.bal).replace('-', '−'))); return r; }));
  $('settle').textContent = B.due ? `${name(B.due.from)} 该请 ${name(B.due.to)} 一整个 pizza。` : '有人满 +8，同时有人满 −8，才结算一整个 pizza。所有人的分加起来永远是 0。'; $('paid').hidden = B.due?.to !== m.id;
  $('led').replaceChildren(...[...B.ledger].reverse().map(e => el('li', '', `${new Date(e.at).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })} ${{ game: '还原', mvp: 'MVP', month: '月分', settle: '请 pizza', undo: '冲销' }[e.kind]}：` + Object.entries(e.d).map(([k, v]) => `${name(k)} ${v > 0 ? '+' + v : '−' + -v}`).join('，'))));
}
// 每 200 毫秒走一下表
function beat() {
  if (!B) return; const G = B.G, t = G?.stop || now(), live = G && !G.over;
  if (B.startAt) $('startmsg').textContent = `${Math.max(0, Math.ceil((B.startAt - now()) / 1000))} 秒后开局${B.practice ? '（练手）' : ''}`; else $('startmsg').textContent = '开一局';
  $('clock').textContent = live ? `还剩 ${mmss(Math.min(G.len, (G.endAt - t) / 1000))}` : '';
  const my = live && G.cur === me?.id && !G.away[me.id]; document.title = my ? '轮到你了！海龟汤' : '海龟汤';
  if (!live) return; const full = G.mode === 'solve' ? 120 : 60, s = Math.max(0, (G.until - t) / 1000), f = Math.min(1, s / full);
  $('sec').textContent = Math.ceil(s); $('broth').setAttribute('r', 70 * Math.sqrt(f)); $('broth').setAttribute('fill', s <= 10 ? '#d6293f' : '#e0912f');
  const h = G.hintAt - (G.len - (G.endAt - t) / 1000); $('hint').textContent = G.hintAt ? (G.endAt - t > h * 1000 ? `下个提示 ${mmss(h)}` : '') : '提示已全部揭开';
  // 时间到了，写好的自动发出去
  if (my && !G.stop && !pending && (s <= 0.4 || G.endAt - t <= 400) && $('q').value.trim() && sent !== G.id + G.log.length) { sent = G.id + G.log.length; press('ask', { q: $('q').value }); }
}
// 切到后台时浏览器会把计时器压慢，放进 worker 里就不会
const heart = () => { beat(); poke(); if (room) loop(); };
try { new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),200)'], { type: 'text/javascript' }))).onmessage = heart; } catch { setInterval(heart, 200); }
let ac; addEventListener('pointerdown', () => { try { ac ??= new AudioContext(); ac.resume(); } catch { /* 没声音也能玩 */ } });
function ding() { if (!ac) return; [[0, 660], [.16, 880]].forEach(([t, f]) => { const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t; o.frequency.value = f; g.gain.setValueAtTime(.18, s); g.gain.exponentialRampToValueAtTime(.001, s + .3); o.connect(g).connect(ac.destination); o.start(s); o.stop(s + .3); }); }

$('joinform').onsubmit = e => { e.preventDefault(); const n = $('newname').value.trim(); if (n) join({ name: n }); };
$('tab-game').onclick = () => { book = false; draw(); }; $('tab-book').onclick = () => { book = true; draw(); };
$('sit').onclick = () => press('seat', { on: !mine().seat }); $('start').onclick = () => press('start'); $('practice').onclick = () => press('start', { practice: true }); $('wait').onclick = () => press('wait');
$('m-ask').onclick = () => press('mode', { m: 'ask' }); $('m-solve').onclick = () => press('mode', { m: 'solve' });
$('ask').onsubmit = e => { e.preventDefault(); if ($('send').disabled) return; const q = $('q').value.trim(); if (!q) return toast('先写一句。'); press('ask', { q }); };
$('q').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('ask').requestSubmit(); } };
for (const x of ['skip', 'again', 'heard', 'enter', 'leave', 'close', 'paid']) $(x).onclick = () => press(x);
$('quit').onclick = () => press('quit', { on: !B.G.votes.includes(me.id) });
$('mylink').onclick = async () => { const u = location.href.split('#')[0] + '#' + [room, me.id, me.token].join('.'); try { await navigator.clipboard.writeText(u); toast('复制好了。'); } catch { toast('没复制成，再点一次。'); } };
document.addEventListener('visibilitychange', () => { if (!document.hidden) due_ = 0; });
if (!room) $('loadmsg').textContent = '要用完整的房间链接打开，去群里再点一次。';
}
