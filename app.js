{
const $ = id => document.getElementById(id), C = window.SOUP;
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
const cls = v => v === '是' || v === '对' || v === '还原成功' ? 'y' : v === '不是' || v === '错' ? 'n' : 'm';
const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 无痕模式 */ } } };
const room = location.hash.slice(1).split('.')[0], KEY = 'soup:' + room, DONE = KEY + ':done';
let me = store.get(KEY), B = null, seen = {}, ver = 0, skew = 0, book = false, pending = false, lastTick = 0, sent = '', wasMine = false, gid = '', force = '', lastBack = 0;
const now = () => Date.now() + skew, name = id => B.players.find(p => p.id === id)?.name || '？', mine = () => B?.players.find(p => p.id === me?.id), isOn = id => now() - (seen[id] || 0) < 40000;

async function call(op, x = {}) {
  const r = await fetch(C.fn, { method: 'POST', headers: { 'content-type': 'application/json', apikey: C.key }, body: JSON.stringify({ room, op, ...me, ...x }) });
  return r.json();
}
async function press(op, x) {
  if (pending) return; pending = true; if (op === 'ask' && B?.G && !B.G.busy) { B.G.busy = { who: me.id, q: x.q, kind: B.G.mode }; B.G.stop = now(); } draw();
  try { const r = await call(op, x); if (r.err) { toast(r.err); if (r.who) { me = null; store.set(KEY, null); $('joinerr').textContent = r.err; } } else if (op === 'ask') $('q').value = ''; if (r.err) ver = 0; await pull(); }
  catch { toast('没发出去，检查网络再点一次。'); ver = 0; }
  pending = false; draw();
}
let tt; function toast(s) { $('toast').textContent = s; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 5000); }

let failed = 0, due_ = 0, pulling = false;
async function pull() {
  const t0 = Date.now(), r = await fetch(C.board, { method: 'POST', headers: { 'content-type': 'application/json', apikey: C.key }, body: JSON.stringify({ p_room: room, p_ver: ver, p_me: me?.id ?? null }) });
  if (!r.ok) throw new Error(r.status); const d = await r.json(); if (!d) { $('loadmsg').textContent = '没有这个房间，检查一下链接。'; return; }
  skew = d.now - (t0 + Date.now()) / 2; const was = B && B.players.map(p => isOn(p.id)).join(); seen = d.seen || {}; if (d.ver < ver) return; if (d.board) { ver = d.ver; B = d.board; draw(); } else if (B && was !== B.players.map(p => isOn(p.id)).join()) draw();
}
async function loop() {
  if (pulling || Date.now() < due_) return; pulling = true; let wait = 1200;
  try { await pull(); failed = 0; const G = B?.G; wait = document.hidden && !B?.startAt && (!G || G.over) ? 15000 : !B?.startAt && (!G || G.over && G.rate !== 'busy') ? 2500 : 1200; }
  catch { if (++failed > 2) toast('断线了，正在重连…'); wait = 3000; }
  pulling = false; due_ = Date.now() + wait;
}
// 到点了就提醒服务器走一步；谁的页面先到都行
function poke() {
  if (!B || !me || pending || Date.now() - lastTick < 2500) return; const G = B.G, t = now();
  const due = B.startAt && t >= B.startAt || G && !G.over && !G.stop && (t >= G.until + 3000 || t >= G.endAt + 3000) || G?.poll && t >= G.poll.until || G?.busy && t - G.stop > 140000 || G?.over && G.rate === 'none' && !G.booked;
  if (due) { lastTick = Date.now(); call('tick').then(pull).catch(() => {}); }
  else if (G?.over && G.rate === 'need') { lastTick = Date.now() + 5000; call('rate').then(pull).catch(() => {}); }
}

const verdict = e => e.kind === 'solve' ? (e.won ? '还原成功' : `中 ${e.hits}/${e.of}`) : e.kind === 'ask' ? e.verdict : e.kind === 'hint' ? '提示' : e.kind === 'time' ? '超时' : '跳过';
const line = e => (e.kind === 'hint' ? '' : name(e.who) + '：') + (e.q || '没提问') + (e.links?.length ? '（' + e.links.map(l => l.text + ' ' + l.ok).join('；') + '）' : '');
const row = e => { const li = el('li'), v = verdict(e); li.append(el('span', 'v ' + cls(v), v), el('span', '', line(e))); return li; };
function draw() {
  if (!B) return; const G = B.G, m = mine();
  // 有人开了新局：不管在看什么，都带回牌桌
  if (G && G.id !== gid) { if (!G.over) { book = false; if (gid) $('q').value = ''; } gid = G.id; sent = ''; }
  const result = G?.over && (force === G.id || store.get(DONE) !== G.id && m && G.order.includes(m.id)), v = !m ? 'join' : book ? 'book' : G && !G.over ? 'game' : result ? 'over' : 'lobby';
  for (const x of ['load', 'join', 'lobby', 'game', 'over', 'book']) $(x).hidden = x !== v;
  $('tabs').hidden = $('whoami').hidden = !m; $('whoami').textContent = m ? `${m.name} · 换人` : ''; $('tab-game').setAttribute('aria-pressed', !book); $('tab-book').setAttribute('aria-pressed', book);
  $('bar').hidden = !m || !B.startAt || v === 'lobby'; $('barwatch').textContent = m?.watch ? '我也玩' : '这局我先看'; if (v !== 'game') { document.body.classList.remove('mine'); wasMine = false; }
  ({ join: drawJoin, lobby: drawLobby, game: drawGame, over: drawOver, book: drawBook })[v](G, m); beat();
}
const state = G => { const on = B.players.filter(p => isOn(p.id)).map(p => p.name); return (on.length ? `现在在线：${on.join('、')}。` : '现在没人在线。') + (G && !G.over ? '正在玩一局，进去就能看，也能中途加入。' : '还没开局。'); };
function drawJoin(G) {
  $('jroom').textContent = state(G);
  $('names').replaceChildren(...B.players.map(p => { const li = el('li'), b = el('button', '', p.name); b.type = 'button'; b.append(el('small', '', isOn(p.id) ? '在线' : '')); b.onclick = () => join({ id: p.id }); li.append(b); return li; }));
}
function ask(text, y = '是我', n = '点错了') { $('yes').textContent = y; $('no').textContent = n; return new Promise(r => { const d = $('dlg'), end = v => { d.oncancel = null; d.close(); r(v); }; $('dtext').textContent = text; $('yes').onclick = () => end(true); $('no').onclick = () => end(false); d.oncancel = () => r(false); d.showModal(); }); }
async function join(x) {
  $('joinerr').textContent = '';
  try { const r = await call('join', { id: undefined, token: undefined, ...x });
    if (r.ask) { if (await ask(`「${name(x.id)}」正在另一台设备上开着。是你换了设备吗？`)) return join({ ...x, sure: true }); return; }
    if (r.err) { $('joinerr').textContent = r.err; return; } me = { id: r.id, token: r.token }; store.set(KEY, me); ver = 0; await pull(); draw(); }
  catch { $('joinerr').textContent = '没连上，再试一次。'; }
}
function drawLobby(G, m) {
  const on = B.players.filter(p => isOn(p.id) && !p.watch), boss = B.boss === m.id, has = B.boss && isOn(B.boss), soon = !!B.startAt, rank = p => isOn(p.id) ? (p.watch ? 1 : 0) : 2;
  $('seats').replaceChildren(...[...B.players].sort((a, b) => rank(a) - rank(b)).map(p => { const li = el('li', rank(p) ? '' : 'on'); li.append(el('span', '', p.name + (p.id === m.id ? '（我）' : '') + (p.id === B.boss ? ' · 房主' : '')), el('b', '', ['上桌', '这局先看', '不在'][rank(p)])); return li; }));
  $('sit').textContent = m.watch ? '我也玩' : '这局我先看'; $('sit').disabled = pending;
  $('bossmsg').textContent = boss ? '你是房主，人齐了就开局。' : has ? `等房主 ${name(B.boss)} 开局。` : B.boss ? `房主 ${name(B.boss)} 不在，谁都可以接手。` : '还没有房主。当了房主才能开局。';
  $('boss').hidden = boss || has; $('start').hidden = $('practice').hidden = !boss || soon; $('unboss').hidden = !boss || soon; $('wait').hidden = !boss || !soon; $('lastgame').hidden = !G?.over || soon;
  const rating = G?.over && !G.booked; $('start').disabled = pending || on.length < 2 || !B.left || rating; $('practice').disabled = pending || !on.length || rating; $('boss').disabled = $('wait').disabled = pending;
  $('left').textContent = `题库还剩 ${B.left} 道没玩过。` + (rating ? '上一局还在评 MVP，等一下。' : on.length < 2 ? '至少两个人上桌才能记分开局。' : '') + (B.note && !soon ? B.note : '');
}
// 还有几个人轮到我
function ahead(G, id) { let i = G.order.indexOf(G.cur), n = 0; const s = { ...G.skip }; if (i < 0) return 0; for (let k = 0; k < G.order.length * 3; k++) { i = (i + 1) % G.order.length; const x = G.order[i]; if (G.away[x]) continue; if (s[x]) { delete s[x]; continue; } n++; if (x === id) return n; } return 0; }
function drawGame(G, m) {
  if (G.away[m.id] === 'off' && !document.hidden && Date.now() - lastBack > 5000) { lastBack = Date.now(); setTimeout(() => press('enter')); }
  const my = G.cur === m.id && !G.away[m.id] && !G.idle && !G.poll, inG = G.order.includes(m.id), out = !inG || G.away[m.id], solve = G.mode === 'solve', asked = G.log.some(e => e.kind === 'ask' || e.kind === 'solve');
  $('ptitle').textContent = (G.n ? `第 ${G.n} 题 · ` : '') + G.title + (G.scored ? '' : '（练手）'); $('surface').textContent = G.surface;
  $('now').textContent = G.idle ? '都离席了，停表' : G.poll ? '停表，先定停不停一轮' : my ? (solve ? '你来还原' : '轮到你了') : `轮到 ${name(G.cur)}${solve ? '，正在还原' : ''}`;
  const st = G.order.filter(x => G.skip[x] && !G.away[x]).map(name), aw = G.order.filter(x => G.away[x] || !isOn(x)).map(x => name(x) + (G.away[x] && G.away[x] !== 'off' ? '' : '（掉线）'));
  const wait = out || my || G.idle ? 0 : ahead(G, m.id);
  $('next').textContent = [out && !G.idle ? '你在旁观' : wait === 1 ? '下一个就是你' : wait ? `再过 ${wait - 1} 个人轮到你` : G.next !== G.cur ? `下一个：${name(G.next)}` : '', st.length ? `停一轮：${st.join('、')}` : '', aw.length ? `离席：${aw.join('、')}` : ''].filter(Boolean).join('　');
  document.body.classList.toggle('mine', my); if (my && !wasMine) { navigator.vibrate?.(200); ding(); $('q').focus({ preventScroll: true }); } wasMine = my;
  $('m-ask').setAttribute('aria-pressed', !solve); $('m-solve').setAttribute('aria-pressed', solve);
  const lock = pending || !my || !!G.busy; $('m-ask').disabled = $('m-solve').disabled = $('skip').disabled = $('send').disabled = lock; $('q').readOnly = my && (pending || !!G.busy);
  $('q').placeholder = my ? (solve ? '把整件事的来龙去脉说一遍' : '问一句能用「是」或「不是」回答的话') : '可以先写好，轮到你再发';
  const shown = [...G.log].reverse(), e = shown[0], L = $('last');
  if (G.busy) L.replaceChildren(el('p', 'v m', G.busy.kind === 'again' ? '重判中…' : '裁判在想…'), el('p', 'q', `${name(G.busy.who)}：${G.busy.q}`));
  else if (!e) L.replaceChildren(el('p', 'v m', '开汤'), el('p', 'q', `答案已锁定，编号 ${G.hash.slice(0, 12)}`));
  else { const k = [el('p', 'v ' + cls(verdict(e)), verdict(e)), el('p', 'q', e.kind === 'hint' ? e.q : `${name(e.who)}：${e.q || '没提问'}`)];
    if (e.links?.length) { const u = el('ul', 'links'); u.append(...e.links.map(l => { const li = el('li'); li.append(el('b', 'v ' + cls(l.ok), l.ok), l.text); return li; })); k.push(u); }
    if (e.kind === 'solve') k.push(el('p', 'q', `说中 ${e.hits} 个关键点，共 ${e.of} 个。${e.stop ? '停一轮。' : e.stop === false ? '不停，照常轮。' : ''}`)); L.replaceChildren(...k); }
  $('log').replaceChildren(...(G.busy ? shown : shown.slice(1)).map(row));
  const la = G.log.filter(x => x.kind !== 'hint').at(-1), n = G.votes.length, here = G.order.filter(x => !G.away[x]).length;
  $('again').hidden = !(la?.kind === 'ask' && la.who === m.id && !la.re && (G.again[m.id] || 0) < 2); $('again').disabled = pending || !!G.busy;
  $('heard').hidden = asked || B.boss !== m.id || !!G.busy || !G.scored; $('gboss').hidden = asked || !G.scored || B.boss && isOn(B.boss); $('skip').hidden = !my; $('leave').hidden = out || !!G.poll; $('quit').hidden = out || !asked || !!G.poll;
  $('hintbtn').hidden = out; $('hintbtn').disabled = pending || !!G.busy || !!G.poll || G.idle || !G.hintsLeft; $('hint').textContent = G.hintsLeft ? `还有 ${G.hintsLeft} 个提示没揭` : '提示已全部揭开';
  $('poll').hidden = !G.poll; if (G.poll) { const v = G.poll.votes, can = G.poll.of.includes(m.id), y = Object.values(v).filter(Boolean).length, n = Object.values(v).length - y; $('pmsg').textContent = `${name(G.poll.who)} 没说全，要不要停一轮？` + (can ? '' : G.poll.who === m.id ? '由别人定。' : '等在玩的人定。');
    $('pyes').hidden = $('pno').hidden = !can; $('pyes').disabled = $('pno').disabled = pending; $('pyes').textContent = `停一轮（${y}）`; $('pno').textContent = `不停（${n}）`; $('pyes').setAttribute('aria-pressed', v[m.id] === true); $('pno').setAttribute('aria-pressed', v[m.id] === false); }
  $('enter').hidden = !out; $('enter').textContent = inG ? '我回来了' : '我也玩'; $('ask').hidden = out || !!G.poll;
  $('quit').textContent = G.votes.includes(m.id) ? `收回散场（${n}/${here}）` : n ? `同意散场（${n}/${here}）` : '不玩了，散场'; $('msg').textContent = G.note || '';
}
const short = s => s.length > 60 ? s.slice(0, 60) + '…' : s;
function drawOver(G) {
  $('ohead').textContent = G.winner ? `${name(G.winner)} 还原了` : '没人还原'; const w = G.stake - 1, paid = G.scored && w > 0;
  $('ores').textContent = !G.scored ? '练手局，不记分。' : '还原不算分，分都在 MVP 里。';
  const x = G.mvp, k = [];
  if (x) { const o = G.log[x.odd]; k.push(...x.keys.map((q, i) => { const d = el('div', 'kmvp'), h = el('p', 'mvpname', q ? name(q.who) : '没人问到'); h.prepend(el('small', '', `关键点 ${i + 1} `)); if (q && paid) h.append(el('small', '', ` +${w}`));
      d.append(h, el('p', '', q ? `${G.log[q.best].kind === 'solve' ? '还原时说：' : ''}「${short(G.log[q.best].q)}」${q.why}` : paid ? '这个点押的 1 分退回。' : '这个点不评。')); return d; }));
    if (o) k.push(el('p', 'odd', `最离谱的一问：${name(o.who)}：${o.q}（不算分）`)); if (paid) k.push(el('p', '', '每个关键点每人押 1 分，归这个点的 MVP。')); }
  else k.push(el('p', 'big', G.rate === 'none' ? '这局不评 MVP' : G.rate === 'fail' ? 'MVP 没评出来' : '裁判在评 MVP…'), el('p', '', G.rate === 'none' ? '在场的人都至少轮到过 2 次才评。押的分全部退回。' : G.rate === 'fail' ? '试了三次都没成，押的分全部退回。' : '遮住名字，每个关键点评三次，取多数，等一小会儿。'));
  $('mvp').replaceChildren(...k); $('truth').textContent = G.truth; $('okeys').replaceChildren(...G.keys.map(t => el('li', '', t)));
  $('osrc').replaceChildren(...G.sources.map(s => { const li = el('li'); if (/^https:\/\//.test(s.url)) { const a = el('a', '', s.title); a.href = s.url; a.target = '_blank'; a.rel = 'noopener'; li.append(a); } else li.textContent = s.title; return li; }));
  $('olog').replaceChildren(...G.log.map(row));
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
  if (B.startAt) $('startmsg').textContent = `${Math.max(0, Math.ceil((B.startAt - now()) / 1000))} 秒后开局${B.practice ? '（练手）' : ''}`; else $('startmsg').textContent = '开一局'; if (B.startAt) $('barmsg').textContent = `${name(B.boss)} 开下一局了，${Math.max(0, Math.ceil((B.startAt - now()) / 1000))} 秒后开始。`;
  $('clock').textContent = live ? `还剩 ${mmss(Math.min(G.len, (G.endAt - t) / 1000))}` : '';
  const my = live && G.cur === me?.id && !G.away[me.id] && !G.poll; document.title = my ? '轮到你了！海龟汤' : '海龟汤';
  if (!live) return; const full = G.mode === 'solve' ? 120 : 60, s = Math.max(0, (G.until - t) / 1000), f = Math.min(1, s / full);
  $('sec').textContent = G.poll ? Math.max(0, Math.ceil((G.poll.until - now()) / 1000)) : Math.ceil(s); $('broth').setAttribute('r', 70 * Math.sqrt(f)); $('broth').setAttribute('fill', s <= 10 ? '#d6293f' : '#e0912f');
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
$('sit').onclick = $('barwatch').onclick = () => press('watch', { on: !mine().watch }); $('boss').onclick = $('gboss').onclick = () => press('boss'); $('unboss').onclick = () => press('boss', { on: false });
$('close').onclick = () => { store.set(DONE, B.G.id); force = ''; draw(); }; $('lastgame').onclick = () => { force = B.G.id; draw(); };
$('whoami').onclick = () => { bye(); me = null; store.set(KEY, null); book = false; draw(); }; $('start').onclick = () => press('start'); $('practice').onclick = () => press('start', { practice: true }); $('wait').onclick = () => press('wait');
$('m-ask').onclick = () => press('mode', { m: 'ask' }); $('m-solve').onclick = () => press('mode', { m: 'solve' });
$('ask').onsubmit = e => { e.preventDefault(); if ($('send').disabled) return; const q = $('q').value.trim(); if (!q) return toast('先写一句。'); press('ask', { q }); };
$('q').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('ask').requestSubmit(); } };
$('hintbtn').onclick = async () => { const n = B.G.hints; if (await ask(`揭开第 ${n + 1} 个提示？大家都会看到，收不回来。`, '揭开', '先不揭')) press('hint', { n }); };
$('pyes').onclick = () => press('poll', { stop: true }); $('pno').onclick = () => press('poll', { stop: false });
for (const x of ['skip', 'again', 'heard', 'enter', 'leave', 'paid']) $(x).onclick = () => press(x);
$('quit').onclick = () => press('quit', { on: !B.G.votes.includes(me.id) });
// 关掉页面就告诉大家不在了
function bye() { if (me && room) fetch(C.board, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', apikey: C.key }, body: JSON.stringify({ p_room: room, p_ver: ver, p_me: me.id, p_bye: true }) }).catch(() => {}); }
addEventListener('pagehide', bye); addEventListener('pageshow', () => { due_ = 0; });
document.addEventListener('visibilitychange', () => { if (!document.hidden) due_ = 0; });
if (!room) $('loadmsg').textContent = '要用完整的房间链接打开，去群里再点一次。';
}
