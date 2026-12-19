{
const SB_URL = 'https://dxelfuecjfquepimhdvd.supabase.co';
const SB_KEY = 'sb_publishable_l1Pd2seSeVGgv4ocwT9agQ_gJeF9X0W';
const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });
const app = document.getElementById('app');
const QUIZ_SEC = 600;
const DEFAULT_QS = ['오늘 가장 기억에 남는 한 가지는?', '그걸 친구에게 설명한다면?', '들으면서 의심스러웠던 부분은?', '내 채널에 바로 적용한다면?', '친구들과 같이 해볼 과제는?', '다음 주까지 내가 할 일은?'];
const VENDOR = '〔업체 설명〕';
const S = { me: null, members: [], weeks: [], quiz: null, timer: null };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const txt = s => esc(s).split(esc(VENDOR)).join('<span class="vendor">업체 설명</span>');
const nameOf = uid => (S.members.find(m => m.user_id === uid) || {}).name || '누군가';
const actors = () => S.members.filter(m => m.role !== 'viewer');
const canAct = () => S.me && S.me.role !== 'viewer';
const isOwner = () => S.me && S.me.role === 'owner';
const latestWeek = () => { const p = S.weeks.filter(w => w.published); return p.length ? p[p.length - 1].week : null; };
const calWeek = () => { const d = new Date(); const s = new Date(2026, 11, 9); return Math.max(0, Math.floor((d - s) / 864e5 / 7)); };
const fmtDate = iso => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const $ = sel => app.querySelector(sel);
const on = (sel, ev, fn) => app.querySelectorAll(sel).forEach(el => el.addEventListener(ev, fn));
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }

function shell(head, body, tab) {
  const tabs = canAct()
    ? [['#/', '이번 주', 'home'], ['#/quiz', '퀴즈', 'quiz'], ['#/tasks', '과제', 'tasks'], ['#/board', '나눔', 'board'], ['#/status', '현황', 'status']]
    : [['#/', '이번 주', 'home'], ['#/weeks', '주차', 'weeks'], ['#/board', '나눔', 'board'], ['#/status', '현황', 'status']];
  app.innerHTML = `<header class="top"><div><p class="brand">한바퀴 클럽${isOwner() ? ' · <a href="#/admin">관리</a>' : ''}</p>${head}</div>
    <div class="row"><span class="tiny">${esc(S.me.name)}${S.me.role === 'viewer' ? ' (조언자)' : ''}</span><button class="btn ghost sm" id="logout">나가기</button></div></header>
    <main class="wrap">${body}</main>
    <nav class="nav">${tabs.map(([h, l, k]) => `<a href="${h}" class="${k}${k === tab ? ' on' : ''}">${l}</a>`).join('')}</nav>`;
  $('#logout').addEventListener('click', async () => { await sb.auth.signOut(); location.hash = ''; boot(); });
}
function fail(e) { console.error(e); app.insertAdjacentHTML('afterbegin', `<p class="pad err">문제가 생겼어요: ${esc(e.message || e)}</p>`); }

// ---------- auth ----------
function loginView(msg) {
  app.innerHTML = `<div class="center"><p class="brand">한바퀴 클럽</p><h1 class="title">배우고, 기억하고,<br>해보고, 나눈다.</h1>
    <p class="muted">초대받은 Gmail로만 들어올 수 있어요.</p>
    <button class="btn" id="g">Google로 계속하기</button>
    ${msg ? `<p class="err">${esc(msg)}</p>` : ''}</div>`;
  $('#g').addEventListener('click', async () => {
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
    if (error) loginView('로그인을 시작하지 못했어요: ' + error.message);
  });
}
function notInvited(email) {
  app.innerHTML = `<div class="center"><p class="brand">한바퀴 클럽</p><h1 class="title">초대받지 않은 계정이에요</h1>
    <p class="muted">${esc(email)} 계정은 명단에 없어요. 초대받은 Gmail로 다시 들어와 주세요.</p>
    <button class="btn ghost" id="o">다른 계정으로</button></div>`;
  $('#o').addEventListener('click', async () => { await sb.auth.signOut(); boot(); });
}
async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return loginView();
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);
  try {
    const rows = await q(sb.rpc('claim_member'));
    if (!rows || !rows.length) return notInvited(session.user.email);
    S.me = { name: rows[0].name, role: rows[0].role, uid: session.user.id };
    S.members = await q(sb.from('members').select('name,role,user_id'));
    S.weeks = await q(sb.from('weeks').select('week,title,published').order('week'));
    route();
  } catch (e) { loginView('불러오기에 실패했어요: ' + e.message); }
}
window.addEventListener('hashchange', () => S.me && route());

function route() {
  clearInterval(S.timer);
  const h = location.hash.replace(/^#/, '') || '/';
  const m = h.match(/^\/week\/(\d+)$/);
  const r = m ? viewWeek(+m[1]) : h === '/quiz' ? viewQuiz() : h === '/tasks' ? viewTasks() : h === '/board' ? viewBoard()
    : h === '/status' ? viewStatus() : h === '/weeks' ? viewWeeks() : h === '/admin' ? viewAdmin() : viewHome();
  Promise.resolve(r).catch(fail);
}

// ---------- home ----------
async function viewHome() {
  const W = latestWeek();
  if (W === null) { shell('<h1 class="title">이번 주</h1>', `<div class="sec"><p class="muted">아직 공개된 주차 글이 없어요.</p></div>`, 'home'); return; }
  const [week, acts, logs, parts, posts, last] = await Promise.all([
    q(sb.from('weeks').select('*').eq('week', W).single()),
    q(sb.from('actions').select('*').eq('week', W).eq('status', 'published').order('position')),
    q(sb.from('action_logs').select('*')),
    q(sb.from('participation').select('*').eq('week', W)),
    q(sb.from('posts').select('*').is('parent_id', null).order('created_at', { ascending: false }).limit(3)),
    canAct() ? q(sb.from('quiz_attempts').select('score,total,finished_at').eq('user_id', S.me.uid).not('finished_at', 'is', null).order('finished_at', { ascending: false }).limit(1)) : []
  ]);
  const actIds = acts.map(a => a.id);
  const myPart = parts.find(p => p.user_id === S.me.uid);
  const joined = !myPart || myPart.status === 'join';
  const head = `<h1 class="title">${esc(week.title || '이번 주')}</h1>`;
  const numHead = `<div class="row" style="justify-content:space-between;align-items:flex-end"><span class="num">${W}<small>주차</small></span></div>`;
  let body = numHead;
  if (canAct()) body += `<div class="sec"><p class="muted">이번 주 나는</p>
    <div class="seg"><button id="pj" class="${joined ? 'on' : ''}">참여할게요</button><button id="pr" class="${joined ? '' : 'on'}">이번 주 쉬어요</button></div>
    <p class="tiny">${joined ? '참여 중이에요.' : '쉬는 주예요. 이번 주엔 아무것도 재촉하지 않아요. 언제든 다시 참여할 수 있어요.'}</p></div>`;
  if (canAct()) body += `<div class="sec"><div class="quizcard"><span><b>퀴즈 15문제 · 10분</b><br><span class="tiny">배운 걸 기억하는지 확인. 과제와 별개예요${last.length ? ` · 지난번 ${last[0].score}/${last[0].total}` : ''}</span></span><a class="btn blue" href="#/quiz">시작</a></div></div>`;
  if (week.core3) body += `<div class="sec"><div class="dark"><p class="lbl">핵심 3줄</p><p class="body">${txt(week.core3)}</p></div><a href="#/week/${W}" class="muted">주차 글 전체 보기 →</a></div>`;
  body += `<div class="sec"><h2><span style="color:var(--red)">이번 주 과제</span><small>직접 해보기</small></h2>${acts.length ? acts.map(a => {
    const mine = logs.find(l => l.action_id === a.id && l.user_id === S.me.uid);
    return `<div class="task"><span style="font-weight:800">${mine && mine.done ? '✓ ' : ''}${txt(a.body)}</span>${mine && mine.plan_when && !mine.done ? `<span class="tiny" style="color:var(--red);font-weight:800">언제: ${esc(mine.plan_when)}</span>` : ''}</div>`;
  }).join('') + (canAct() ? `<a class="btn red sm" href="#/tasks" style="align-self:flex-start">과제 기록하러 가기</a>` : '') : '<p class="muted">이번 주 과제가 아직 없어요.</p>'}</div>`;
  body += `<div class="sec"><h2>함께하는 사람들 <small>이번 주</small></h2><div class="cards3">${actors().map(m => {
    const p = parts.find(x => x.user_id === m.user_id); const rest = p && p.status === 'rest';
    const done = logs.filter(l => l.user_id === m.user_id && l.done && actIds.includes(l.action_id)).length;
    return `<div class="pcard${rest ? ' rest' : ''}"><b>${esc(m.name)}</b>${!m.user_id ? '아직 안 들어옴' : rest ? '쉬는 주' : `과제 ${done}/${acts.length}`}</div>`;
  }).join('')}</div></div>`;
  body += `<div class="sec"><h2>새 나눔 <small><a href="#/board">전체</a></small></h2>${posts.length ? posts.map(p => `<div class="post"><span class="meta">${esc(nameOf(p.user_id))}${p.week !== null ? ` · ${p.week}주차` : ''}</span><span class="body">${txt(p.body)}</span></div>`).join('') : '<p class="muted">아직 나눔이 없어요.</p>'}</div>`;
  body += `<div class="sec"><a href="#/weeks" class="muted">지난 주차 모아보기 →</a></div>`;
  shell(head, body, 'home');
  const setPart = async st => { await q(sb.from('participation').upsert({ week: W, user_id: S.me.uid, status: st, updated_at: new Date().toISOString() })); viewHome().catch(fail); };
  if (canAct()) { $('#pj').addEventListener('click', () => setPart('join')); $('#pr').addEventListener('click', () => setPart('rest')); }
}

// ---------- weeks ----------
async function viewWeeks() {
  const ws = S.weeks.filter(w => w.published).slice().reverse();
  shell('<h1 class="title">주차 모아보기</h1>', `<div class="sec weeklist">${ws.map(w => `<a href="#/week/${w.week}"><span class="n">${w.week}</span><span><b>${esc(w.title || '')}</b></span></a>`).join('') || '<p class="muted">아직 없어요.</p>'}</div>`, 'weeks');
}
async function viewWeek(n) {
  const [w, acts, posts] = await Promise.all([
    q(sb.from('weeks').select('*').eq('week', n).maybeSingle()),
    q(sb.from('actions').select('*').eq('week', n).eq('status', 'published').order('position')),
    q(sb.from('posts').select('*').eq('week', n).order('created_at'))
  ]);
  if (!w) { shell('<h1 class="title">없는 주차예요</h1>', '', ''); return; }
  const qa = (w.interview || []).filter(x => x.a && x.a.trim());
  let body = `<div class="row" style="margin-top:16px"><span class="num">${n}</span><span class="muted">${w.published ? '' : '(비공개 초안)'}</span></div>`;
  if (w.core3) body += `<div class="sec"><div class="dark"><p class="lbl">핵심 3줄</p><p class="body">${txt(w.core3)}</p></div></div>`;
  if (qa.length) body += `<div class="sec"><h2>인터뷰</h2>${qa.map((x, i) => `<div class="qa"><p class="q"><span>Q${i + 1}</span>${esc(x.q)}</p><p class="body">${txt(x.a)}</p></div>`).join('')}</div>`;
  if (w.thoughts) body += `<div class="sec"><h2>내 생각</h2><p class="body">${txt(w.thoughts)}</p></div>`;
  if (acts.length) body += `<div class="sec"><h2><span style="color:var(--red)">과제</span><small>직접 해보기</small></h2>${acts.map(a => `<div class="task">${txt(a.body)}</div>`).join('')}</div>`;
  body += `<div class="sec"><h2>나눔</h2>${thread(posts)}${composer(true)}</div>`;
  shell(`<h1 class="title">${esc(w.title || n + '주차')}</h1>`, body, 'weeks');
  bindThread(n, () => viewWeek(n));
}

// ---------- posts ----------
function thread(posts) {
  const roots = posts.filter(p => !p.parent_id);
  if (!roots.length) return '<p class="muted">아직 글이 없어요.</p>';
  return roots.map(p => `<div class="post"><span class="meta">${esc(nameOf(p.user_id))} <span class="tiny">${fmtDate(p.created_at)}</span></span><span class="body">${txt(p.body)}</span>
    ${posts.filter(r => r.parent_id === p.id).map(r => `<div class="reply"><span class="meta">${esc(nameOf(r.user_id))} <span class="tiny">${fmtDate(r.created_at)}</span></span><div class="body">${txt(r.body)}</div>${delBtn(r)}</div>`).join('')}
    <div class="row"><button class="btn ghost sm rbtn" data-id="${p.id}">답글</button>${delBtn(p)}</div>
    <div class="rbox" data-for="${p.id}" hidden><textarea id="r-${p.id}" placeholder="답글을 남겨 주세요"></textarea><button class="btn sm rsend" data-id="${p.id}">답글 달기</button></div></div>`).join('');
}
const delBtn = p => (p.user_id === S.me.uid || isOwner()) ? `<button class="btn ghost sm del" data-id="${p.id}">지우기</button>` : '';
const composer = () => canAct() ? `<div class="box"><textarea id="newpost" placeholder="생각, 해본 결과, 질문을 남겨 주세요"></textarea><button class="btn" id="send">올리기</button></div>` : '<p class="tiny">조언자는 답글을 달 수 있어요.</p>';
function bindThread(week, reload) {
  on('.rbtn', 'click', e => { const b = app.querySelector(`.rbox[data-for="${e.target.dataset.id}"]`); b.hidden = !b.hidden; });
  on('.rsend', 'click', async e => {
    const id = e.target.dataset.id; const body = $(`#r-${id}`).value.trim(); if (!body) return;
    e.target.disabled = true;
    try { await q(sb.from('posts').insert({ user_id: S.me.uid, week, parent_id: id, body })); reload(); } catch (x) { fail(x); }
  });
  on('.del', 'click', async e => {
    if (e.target.dataset.armed !== '1') { e.target.dataset.armed = '1'; e.target.textContent = '한 번 더 누르면 지워져요'; return; }
    try { await q(sb.from('posts').delete().eq('id', e.target.dataset.id)); reload(); } catch (x) { fail(x); }
  });
  const s = $('#send');
  if (s) s.addEventListener('click', async () => {
    const body = $('#newpost').value.trim(); if (!body) return; s.disabled = true;
    try { await q(sb.from('posts').insert({ user_id: S.me.uid, week, body })); reload(); } catch (x) { fail(x); }
  });
}
async function viewBoard() {
  const posts = await q(sb.from('posts').select('*').is('week', null).order('created_at', { ascending: false }));
  shell('<h1 class="title">나눔 게시판</h1>', `<div class="sec"><p class="muted">주차와 상관없는 이야기. 내 영상 올렸어요, 이런 도구 써봤어요, 질문 모두 좋아요. 주차별 나눔은 각 주차 글 아래에 있어요.</p>${composer()}</div><div class="sec">${thread(posts)}</div>`, 'board');
  bindThread(null, viewBoard);
}

// ---------- tasks ----------
async function viewTasks() {
  const W = latestWeek();
  if (W === null) { shell('<h1 class="title">과제</h1>', '<p class="pad muted">아직 과제가 없어요.</p>', 'tasks'); return; }
  const [acts, logs] = await Promise.all([
    q(sb.from('actions').select('*').eq('week', W).eq('status', 'published').order('position')),
    q(sb.from('action_logs').select('*'))
  ]);
  let body = `<div class="sec"><p class="muted">과제는 직접 해보기예요. 퀴즈와 별개로, 해보고 체크하면 돼요. 언제 할지 미리 정해 두면 실제로 하게 될 확률이 높아져요.</p></div>`;
  body += acts.map(a => {
    const mine = logs.find(l => l.action_id === a.id && l.user_id === S.me.uid) || {};
    const others = logs.filter(l => l.action_id === a.id && l.user_id !== S.me.uid && l.done);
    return `<div class="sec task" data-id="${a.id}"><h2 style="font-size:17px">${txt(a.body)}</h2>
      <label class="f">언제·어디서 할까요?<input class="pw" value="${esc(mine.plan_when || '')}" placeholder="예: 토요일 아침, 거실에서"></label>
      <label class="chk"><input type="checkbox" class="dn" ${mine.done ? 'checked' : ''}> 해봤어요</label>
      <label class="f">해보니 어땠나요? (한 줄)<input class="nt" value="${esc(mine.note || '')}"></label>
      <div class="row"><button class="btn sm sv">저장</button><span class="tiny st"></span></div>
      ${others.length ? `<div class="who">${others.map(o => `<div>✓ ${esc(nameOf(o.user_id))}${o.note ? `: ${esc(o.note)}` : ''}</div>`).join('')}</div>` : ''}</div>`;
  }).join('') || '<p class="pad muted">이번 주 과제가 아직 없어요.</p>';
  shell(`<h1 class="title">${W}주차 과제</h1>`, body, 'tasks');
  on('.sv', 'click', async e => {
    const box = e.target.closest('.task'); const st = box.querySelector('.st');
    try {
      await q(sb.from('action_logs').upsert({ action_id: box.dataset.id, user_id: S.me.uid, plan_when: box.querySelector('.pw').value, done: box.querySelector('.dn').checked, note: box.querySelector('.nt').value, updated_at: new Date().toISOString() }));
      st.textContent = '저장했어요'; st.className = 'tiny ok st';
    } catch (x) { st.textContent = '저장 실패: ' + x.message; st.className = 'tiny err st'; }
  });
}

// ---------- quiz ----------
async function viewQuiz() {
  if (!canAct()) { location.hash = '#/'; return; }
  if (S.quiz && !S.quiz.done) return renderQuestion();
  const hist = await q(sb.from('quiz_attempts').select('score,total,finished_at').eq('user_id', S.me.uid).not('finished_at', 'is', null).order('finished_at', { ascending: false }).limit(5));
  const head = '<h1 class="title">퀴즈</h1>';
  shell(head, `<div class="sec"><div class="qhead"><p class="lbl">배운 걸 기억하는지 확인 · 과제와 별개</p><p style="font-size:22px;font-weight:900">최대 15문제 · 제한시간 10분</p></div>
    <p class="muted">이번 주 새 문제와, 예전에 틀렸거나 복습할 때가 된 문제가 섞여 나와요. 시간이 끝나면 푼 데까지 채점돼요.</p>
    <button class="btn blue" id="go">퀴즈 시작</button></div>
    ${hist.length ? `<div class="sec"><h2>최근 점수</h2>${hist.slice().reverse().map(h => `<div class="bar"><span style="width:84px">${fmtDate(h.finished_at)}</span><div class="t"><div style="width:${Math.round(h.score / h.total * 100)}%"></div></div><b>${h.score}/${h.total}</b></div>`).join('')}</div>` : ''}`, 'quiz');
  $('#go').addEventListener('click', async e => {
    e.target.disabled = true;
    try {
      const r = await q(sb.rpc('start_quiz', { p_week: latestWeek() }));
      if (!r.attempt_id) { e.target.insertAdjacentHTML('afterend', '<p class="muted">아직 공개된 문제가 없어요.</p>'); return; }
      S.quiz = { id: r.attempt_id, qs: r.questions, i: 0, ans: {}, end: Date.now() + (r.time_limit_sec || QUIZ_SEC) * 1000, done: false };
      renderQuestion();
    } catch (x) { fail(x); }
  });
}
function renderQuestion() {
  const Q = S.quiz, it = Q.qs[Q.i];
  const left = () => Math.max(0, Math.round((Q.end - Date.now()) / 1000));
  const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  shell('<h1 class="title">퀴즈</h1>', `<div class="sec"><div class="qhead"><p class="lbl">기억 확인 · 과제와 별개</p><div class="row" style="justify-content:space-between"><b>${Q.i + 1} / ${Q.qs.length}</b><b id="clock" style="font-size:26px">${mmss(left())}</b></div></div>
    <div class="qbar"><div style="width:${Math.round((Q.i + 1) / Q.qs.length * 100)}%"></div></div>
    <p class="tiny" style="color:var(--blue);font-weight:800">${it.kind === 'review' ? '복습 문제 · ' : ''}${it.week}주차</p>
    <h2 style="font-size:20px;line-height:1.45">${esc(it.question)}</h2>
    ${it.choices.map((c, k) => `<button class="choice${Q.ans[it.id] === k ? ' on' : ''}" data-k="${k}">${k + 1}. ${esc(c)}</button>`).join('')}
    <div class="row" style="margin-top:8px">${Q.i > 0 ? '<button class="btn ghost" id="prev">이전</button>' : ''}${Q.i < Q.qs.length - 1 ? '<button class="btn" id="next" style="flex:1">다음 문제</button>' : '<button class="btn blue" id="fin" style="flex:1">제출하고 결과 보기</button>'}</div></div>`, 'quiz');
  on('.choice', 'click', e => { Q.ans[it.id] = +e.currentTarget.dataset.k; renderQuestion(); });
  if ($('#prev')) $('#prev').addEventListener('click', () => { Q.i--; renderQuestion(); });
  if ($('#next')) $('#next').addEventListener('click', () => { Q.i++; renderQuestion(); });
  if ($('#fin')) $('#fin').addEventListener('click', submitQuiz);
  clearInterval(S.timer);
  S.timer = setInterval(() => { const s = left(); const c = $('#clock'); if (c) c.textContent = mmss(s); if (s <= 0) { clearInterval(S.timer); submitQuiz(); } }, 1000);
}
async function submitQuiz() {
  clearInterval(S.timer);
  const Q = S.quiz; if (!Q || Q.done) return; Q.done = true;
  try {
    const r = await q(sb.rpc('submit_quiz', { p_attempt: Q.id, p_answers: Q.ans }));
    const wrong = (r.items || []).filter(x => !x.correct);
    const sec = r.seconds || 0;
    shell('<h1 class="title">퀴즈 결과</h1>', `<div class="sec"><div class="qhead"><p class="lbl">퀴즈 결과 · 과제 완료와는 별개예요</p><p><span class="num">${r.score}</span> <b style="font-size:20px">/ ${r.total} 맞음</b></p><p class="tiny" style="color:#e6ecf7">걸린 시간 ${Math.floor(sec / 60)}분 ${sec % 60}초</p></div></div>
      <div class="sec"><h2>틀린 문제 ${wrong.length}개</h2>${wrong.map(x => `<div class="qa"><p class="q">${esc(x.question)}</p><p>내 답: ${x.chosen === null || x.chosen === undefined ? '(안 풂)' : esc(x.choices[x.chosen])} · <b style="color:var(--blue)">정답</b> ${esc(x.choices[x.answer_idx])}</p>${x.explanation ? `<p class="why">${esc(x.explanation)}</p>` : ''}</div>`).join('') || '<p class="ok">모두 맞았어요!</p>'}
      ${wrong.length ? '<p class="tiny">틀린 문제는 다음 퀴즈에 다시 나와요.</p>' : ''}</div>
      <div class="sec"><button class="btn" id="again">다시 풀기</button><a class="btn red" href="#/tasks">이번 주 과제 하러 가기</a></div>`, 'quiz');
    $('#again').addEventListener('click', () => { S.quiz = null; viewQuiz().catch(fail); });
  } catch (x) { fail(x); }
}

// ---------- status ----------
async function viewStatus() {
  const ws = S.weeks.filter(w => w.published).map(w => w.week);
  const [acts, logs, parts] = await Promise.all([q(sb.from('actions').select('id,week').eq('status', 'published')), q(sb.from('action_logs').select('*').eq('done', true)), q(sb.from('participation').select('*'))]);
  const rows = actors().map(m => {
    let streak = 0;
    const cells = ws.map(w => {
      const p = parts.find(x => x.week === w && x.user_id === m.user_id);
      if (p && p.status === 'rest') return '<td class="rest">쉼</td>';
      const ids = acts.filter(a => a.week === w).map(a => a.id);
      const d = logs.filter(l => l.user_id === m.user_id && ids.includes(l.action_id)).length;
      return `<td>${ids.length ? `${d}/${ids.length}` : '-'}</td>`;
    });
    for (let i = ws.length - 1; i >= 0; i--) {
      const ids = acts.filter(a => a.week === ws[i]).map(a => a.id);
      const rest = parts.find(x => x.week === ws[i] && x.user_id === m.user_id && x.status === 'rest');
      if (rest) continue;
      if (logs.some(l => l.user_id === m.user_id && ids.includes(l.action_id))) streak++; else break;
    }
    return `<tr><td><b>${esc(m.name)}</b></td>${cells.join('')}<td><b>${streak}주</b></td></tr>`;
  });
  shell('<h1 class="title">실천 현황</h1>', `<div class="sec"><p class="muted">주차별로 해본 과제 수예요. 쉬는 주는 회색으로 보이고 연속 기록을 끊지 않아요.</p>
    <div class="tbl"><table><thead><tr><th>이름</th>${ws.map(w => `<th>${w}주</th>`).join('')}<th>연속</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></div>`, 'status');
}

// ---------- admin ----------
async function viewAdmin() {
  if (!isOwner()) { location.hash = '#/'; return; }
  const [notes, dq, da, allW] = await Promise.all([
    q(sb.from('daily_notes').select('*').order('created_at', { ascending: false }).limit(5)),
    q(sb.from('quiz_questions').select('*').eq('status', 'draft').order('created_at')),
    q(sb.from('actions').select('*').eq('status', 'draft').order('created_at')),
    q(sb.from('weeks').select('week,title,published').order('week'))
  ]);
  const cw = calWeek();
  let body = `<div class="sec"><h2>오늘 강의 메모 <small>매일 밤 11시에 Claude가 퀴즈·과제 초안을 만들어요</small></h2>
    <div class="box"><label class="f">몇 주차 내용인가요?<input id="nw" type="number" min="0" max="60" value="${cw}"></label>
    <label class="f">들은 내용을 내 말로 (캡처·받아쓰기 원문은 올리지 않기)<textarea id="nb" style="min-height:160px"></textarea></label>
    <div class="row"><button class="btn ghost sm vend" data-t="nb">업체 설명 표시 넣기</button><button class="btn" id="ns">메모 저장</button><span class="tiny" id="nst"></span></div></div>
    ${notes.map(n => `<p class="tiny">${n.note_date} · ${n.week}주차 · ${n.processed ? '초안 만듦' : '오늘 밤 처리 예정'} · ${esc(n.body.slice(0, 40))}…</p>`).join('')}</div>`;
  body += `<div class="sec"><h2>퀴즈 초안 ${dq.length}개 <small>확인 후 공개해야 친구들에게 보여요</small></h2>${dq.map(x => `<div class="box draft" data-id="${x.id}">
    <label class="f">${x.week}주차 문제<textarea class="qq" style="min-height:60px">${esc(x.question)}</textarea></label>
    ${x.choices.map((c, k) => `<label class="f">보기 ${k + 1}<input class="qc" value="${esc(c)}"></label>`).join('')}
    <label class="f">정답<select class="qa">${x.choices.map((c, k) => `<option value="${k}" ${k === x.answer_idx ? 'selected' : ''}>보기 ${k + 1}</option>`).join('')}</select></label>
    <label class="f">해설<input class="qe" value="${esc(x.explanation)}"></label>
    <div class="row"><button class="btn blue sm qpub">고쳐서 공개</button><button class="btn ghost sm qdel">삭제</button></div></div>`).join('') || '<p class="muted">확인할 퀴즈 초안이 없어요.</p>'}</div>`;
  body += `<div class="sec"><h2>과제 초안 ${da.length}개</h2>${da.map(x => `<div class="box draft" data-id="${x.id}"><label class="f">${x.week}주차 과제<input class="ab" value="${esc(x.body)}"></label>
    <div class="row"><button class="btn red sm apub">고쳐서 공개</button><button class="btn ghost sm adel">삭제</button></div></div>`).join('') || '<p class="muted">확인할 과제 초안이 없어요.</p>'}
    <div class="box"><label class="f">과제 직접 추가 (주차, 내용)<input id="aw" type="number" min="0" max="60" value="${cw}"></label><input id="ab" placeholder="예: 내 채널 영상 제목 5개 써보기"><button class="btn red sm" id="aadd">추가하고 공개</button></div></div>`;
  body += `<div class="sec"><h2>주차 글 쓰기 <small>인터뷰에 답하면 글이 돼요</small></h2>
    <div class="box"><label class="f">주차<select id="ew">${Array.from({ length: 40 }, (_, i) => `<option value="${i}" ${i === cw ? 'selected' : ''}>${i}주차${allW.find(w => w.week === i) ? (allW.find(w => w.week === i).published ? ' (공개)' : ' (초안)') : ''}</option>`).join('')}</select></label>
    <div id="editor"></div></div></div>`;
  body += `<div class="sec"><h2>함께하는 사람</h2>${S.members.map(m => `<p>${esc(m.name)} · ${m.role === 'owner' ? '관리자' : m.role === 'member' ? '참여자' : '조언자(읽기+댓글)'} · ${m.user_id ? '들어온 적 있음' : '아직 안 들어옴'}</p>`).join('')}<p class="tiny">사람 추가·변경은 Claude에게 이메일과 역할을 알려 주세요.</p></div>`;
  shell('<h1 class="title">관리</h1>', body, '');
  bindVendor();
  $('#ns').addEventListener('click', async () => {
    const b = $('#nb').value.trim(); if (!b) return;
    try { await q(sb.from('daily_notes').insert({ week: +$('#nw').value, body: b })); viewAdmin().catch(fail); } catch (x) { $('#nst').textContent = x.message; }
  });
  on('.qpub', 'click', async e => {
    const box = e.target.closest('.box');
    const choices = [...box.querySelectorAll('.qc')].map(i => i.value);
    try { await q(sb.from('quiz_questions').update({ question: box.querySelector('.qq').value, choices, answer_idx: +box.querySelector('.qa').value, explanation: box.querySelector('.qe').value, status: 'published' }).eq('id', box.dataset.id)); box.remove(); } catch (x) { fail(x); }
  });
  on('.qdel', 'click', async e => { const box = e.target.closest('.box'); try { await q(sb.from('quiz_questions').delete().eq('id', box.dataset.id)); box.remove(); } catch (x) { fail(x); } });
  on('.apub', 'click', async e => { const box = e.target.closest('.box'); try { await q(sb.from('actions').update({ body: box.querySelector('.ab').value, status: 'published' }).eq('id', box.dataset.id)); box.remove(); } catch (x) { fail(x); } });
  on('.adel', 'click', async e => { const box = e.target.closest('.box'); try { await q(sb.from('actions').delete().eq('id', box.dataset.id)); box.remove(); } catch (x) { fail(x); } });
  $('#aadd').addEventListener('click', async () => {
    const b = $('#ab').value.trim(); if (!b) return;
    try { await q(sb.from('actions').insert({ week: +$('#aw').value, body: b, status: 'published', position: 99 })); viewAdmin().catch(fail); } catch (x) { fail(x); }
  });
  const loadEditor = async () => {
    const n = +$('#ew').value;
    const w = await q(sb.from('weeks').select('*').eq('week', n).maybeSingle()) || { week: n, title: '', core3: '', interview: [], thoughts: '', published: false };
    const iv = DEFAULT_QS.map(qq => ({ q: qq, a: '' }));
    (w.interview || []).forEach(x => { const f = iv.find(y => y.q === x.q); if (f) f.a = x.a; else iv.push({ q: x.q, a: x.a || '' }); });
    $('#editor').innerHTML = `<label class="f">제목<input id="et" value="${esc(w.title)}"></label>
      <label class="f">핵심 3줄<textarea id="ec">${esc(w.core3)}</textarea></label>
      ${iv.map((x, i) => `<label class="f">Q${i + 1}. ${esc(x.q)}<textarea class="ei" id="ei${i}" data-q="${esc(x.q)}">${esc(x.a)}</textarea></label>`).join('')}
      <label class="f">내 생각<textarea id="eth">${esc(w.thoughts)}</textarea></label>
      <label class="chk"><input type="checkbox" id="ep" ${w.published ? 'checked' : ''}> 친구들에게 공개</label>
      <div class="row"><button class="btn ghost sm vend" data-t="focus">업체 설명 표시 넣기</button><button class="btn" id="es">저장</button><span class="tiny" id="est"></span></div>`;
    bindVendor();
    $('#es').addEventListener('click', async () => {
      const interview = [...app.querySelectorAll('.ei')].map(t => ({ q: t.dataset.q, a: t.value }));
      try {
        await q(sb.from('weeks').upsert({ week: n, title: $('#et').value, core3: $('#ec').value, interview, thoughts: $('#eth').value, published: $('#ep').checked, updated_at: new Date().toISOString() }));
        S.weeks = await q(sb.from('weeks').select('week,title,published').order('week'));
        $('#est').textContent = '저장했어요'; $('#est').className = 'tiny ok';
      } catch (x) { $('#est').textContent = '저장 실패: ' + x.message; $('#est').className = 'tiny err'; }
    });
  };
  $('#ew').addEventListener('change', () => loadEditor().catch(fail));
  loadEditor().catch(fail);
}
let lastField = null;
document.addEventListener('focusin', e => { if (e.target.matches('textarea,input:not([type=checkbox]):not([type=number])')) lastField = e.target; });
function bindVendor() {
  on('.vend', 'mousedown', e => e.preventDefault());
  on('.vend', 'click', e => {
    const t = e.target.dataset.t === 'focus' ? lastField : document.getElementById(e.target.dataset.t);
    if (!t) return;
    const p = t.selectionStart ?? t.value.length;
    t.value = t.value.slice(0, p) + VENDOR + ' ' + t.value.slice(p); t.focus();
  });
}

sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') S.me = null; });
boot();
}
