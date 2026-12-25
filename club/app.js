{
const SB_URL = 'https://dxelfuecjfquepimhdvd.supabase.co';
const SB_KEY = 'sb_publishable_l1Pd2seSeVGgv4ocwT9agQ_gJeF9X0W';
const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });
const app = document.getElementById('app');
const QUIZ_SEC = 600;
const LAST_WEEK = 40; // PT 전체 주차
const DEFAULT_QS = ['오늘 가장 기억에 남는 한 가지는?', '그걸 친구에게 설명한다면?', '들으면서 의심스러웠던 부분은?', '내 채널에 바로 적용한다면?', '친구들과 같이 해볼 과제는?', '다음 주까지 내가 할 일은?'];
const VENDOR = '〔업체 설명〕';
const S = { me: null, members: [], weeks: [], quiz: null, timer: null };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const txt = s => esc(s).split(esc(VENDOR)).join('<span class="vendor">업체 설명</span>');
const nameOf = uid => (S.members.find(m => m.user_id === uid) || {}).name || '누군가';
const actors = () => S.members.filter(m => m.role !== 'viewer');
const canAct = () => S.me && S.me.role !== 'viewer';
const isOwner = () => S.me && S.me.role === 'owner';
// 관리자는 글이 없는 주차도 1~40주차 모두 열어 메모할 수 있음. 다른 사람에게는 공개된 주차만
const openWeeks = () => [...new Set([...S.weeks.filter(w => w.published || isOwner()).map(w => w.week), ...(isOwner() ? Array.from({ length: LAST_WEEK }, (_, i) => i + 1) : [])])].sort((a, b) => a - b);
const latestWeek = () => { const p = S.weeks.filter(w => w.published); return p.length ? p[p.length - 1].week : null; };
const calWeek = () => { const d = new Date(); const s = new Date(2026, 11, 9); return Math.max(0, Math.floor((d - s) / 864e5 / 7)); };
const fmtDate = iso => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const $ = sel => app.querySelector(sel);
const on = (sel, ev, fn) => app.querySelectorAll(sel).forEach(el => el.addEventListener(ev, fn));
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }

const weekStart = n => new Date(2026, 11, 9 + 7 * n);
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const IC = {
  home: '<path d="M4 10.5 12 4l8 6.5V20H4z"/>',
  quiz: '<circle cx="12" cy="12" r="8"/><path d="M9.5 9.5a2.5 2.5 0 0 1 4.8.9c0 1.6-2.3 2.2-2.3 3.4"/>',
  tasks: '<rect x="4" y="4" width="16" height="16" rx="5"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  board: '<path d="M5 5h14v10H10l-5 4z"/>',
  status: '<path d="M6 19V11M12 19V5M18 19v-5"/>',
  weeks: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  admin: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  pen: '<path d="M5 19h14M7 15l8.5-8.5 2 2L9 17H7z"/>',
  clock: '<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="8"/>',
  doc: '<path d="M7 4h7l4 4v12H7z"/><path d="M14 4v4h4"/>',
  play: '<circle cx="12" cy="12" r="8"/><path d="m10.5 9 4.5 3-4.5 3z"/>'
};
const svg = k => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || ''}</svg>`;
const CHEV = '<svg class="chev" width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m1.5 1.5 5 5.5-5 5.5"/></svg>';
function ring(size, sw, frac, kind, text, label) {
  const c = size / 2, r = c - sw / 2 - 1, len = 2 * Math.PI * r, d = Math.max(0, Math.min(1, frac || 0)) * len;
  return `<span class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)}"><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke-width="${sw}" style="stroke:var(--${kind}-track)"/>${d > 0 ? `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${d.toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 ${c} ${c})" style="stroke:var(--${kind})"/>` : ''}</svg><span>${text}</span></span>`;
}
function shell(head, body, tab) {
  const tabs = isOwner()
    ? [['#/', '이번 주', 'home'], ['#/quiz', '퀴즈', 'quiz'], ['#/tasks', '과제', 'tasks'], ['#/board', '나눔', 'board'], ['#/admin', '관리', 'admin']]
    : canAct()
      ? [['#/', '이번 주', 'home'], ['#/quiz', '퀴즈', 'quiz'], ['#/tasks', '과제', 'tasks'], ['#/board', '나눔', 'board'], ['#/status', '현황', 'status']]
      : [['#/', '이번 주', 'home'], ['#/weeks', '주차', 'weeks'], ['#/board', '나눔', 'board'], ['#/status', '현황', 'status']];
  const roleName = { owner: '관리자', member: '참여자', viewer: '조언자' }[S.me.role] || '';
  document.body.classList.toggle('owner', isOwner());
  app.innerHTML = `<header class="top"><div class="brandrow"><p class="brand">한바퀴 클럽${S.me.realRole === 'owner' ? `<span class="seg mini vsw" role="group" aria-label="화면 바꿔 보기"><button data-v="owner" aria-pressed="${isOwner()}" class="${isOwner() ? 'on' : ''}">관리자</button><button data-v="member" aria-pressed="${!isOwner()}" class="${isOwner() ? '' : 'on'}">참여자</button></span>` : S.me.role !== 'member' ? `<span class="badge ${S.me.role}">${roleName}</span>` : ''}</p>
    <details class="me"><summary class="avatar" aria-label="내 계정 ${esc(S.me.name)}">${esc(String(S.me.name).slice(0, 2))}</summary><div class="menu"><p class="tiny">${esc(S.me.name)} · ${roleName}</p>${isOwner() ? '<a class="btn ghost sm" href="#/status">실천 현황</a>' : ''}<button class="btn ghost sm" id="logout">나가기</button></div></details></div>${head}</header>
    <main class="wrap">${body}</main>
    <nav class="nav" aria-label="메뉴">${tabs.map(([h, l, k]) => `<a href="${h}" class="${k}${k === tab ? ' on' : ''}"${k === tab ? ' aria-current="page"' : ''}>${svg(k)}${l}</a>`).join('')}</nav>`;
  on('.wksel', 'change', e => { location.hash = e.target.dataset.base + e.target.value; });
  on('.vsw button', 'click', e => {
    const v = e.currentTarget.dataset.v; if (v === S.me.role) return;
    S.me.role = v; sessionStorage.setItem('club-view', v);
    if (v === 'member' && location.hash.startsWith('#/admin')) location.hash = '#/'; else route();
  });
  $('#logout').addEventListener('click', async () => { await sb.auth.signOut(); location.hash = ''; boot(); });
}
// 추천 영상: weeks.recs = [{ url, title, len, why }] — 유튜브 https 링크만, 썸네일 카드로 보여 줌
const ytId = u => (/^https:\/\/(?:www\.youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(u || '') || [])[1];
function recList(recs) {
  const ok = (Array.isArray(recs) ? recs : []).filter(r => r && ytId(r.url));
  if (!ok.length) return '';
  return `<div class="sec"><h2>추천 영상 <small>주언규PD 유튜브</small></h2><div class="vids">${ok.map(r => `<a class="vid" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer"><span class="thumb">${svg('play')}<img src="https://i.ytimg.com/vi/${ytId(r.url)}/hqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer">${r.len ? `<span class="len">${esc(r.len)}</span>` : ''}</span><span class="tx"><b>${esc(r.title)}</b><span>${esc(r.why)}</span></span></a>`).join('')}</div></div>`;
}
// 과제 종류: actions.kind = official(공식 과제) | promise(운영자가 스스로 약속한 과제, 다른 사람 진행 수에는 안 들어감)
const isPromise = a => a.kind === 'promise';
const actsOf = (acts, m) => m && m.role === 'owner' ? acts : acts.filter(a => !isPromise(a));
const ownerName = () => (S.members.find(m => m.role === 'owner') || {}).name || '운영자';
const TASK_KINDS = () => [['official', '공식 과제', '수업에서 받은 과제'], ['promise', isOwner() ? '내가 약속한 과제' : `${ownerName()}의 약속`, isOwner() ? '스스로 정한 것' : '함께 응원해 주세요']];
const taskGroups = (acts, card, note) => TASK_KINDS().map(([k, name, sub]) => {
  const g = acts.filter(a => isPromise(a) === (k === 'promise'));
  return g.length ? `<div class="sec"><h2><span class="t-task">${esc(name)}</span><small>${note ? note(k, g) : esc(sub)}</small></h2>${g.map(card).join('')}</div>` : '';
}).join('');
// 주차 제목: 누르면 주차 목록(기본 선택창), 양옆 화살표로 앞뒤 주차. base = '#/week/' 또는 '#/tasks/'
function weekNav(n, base, suffix = '') {
  const all = base === '#/week/' && isOwner();
  const ws = all ? openWeeks() : S.weeks.filter(w => w.published || w.week === n).map(w => w.week), i = ws.indexOf(n);
  const label = w => { const t = (S.weeks.find(x => x.week === w) || {}).title; return `${w}주차${t ? ` · ${esc(t)}` : ''}`; };
  const arrow = (w, label, d) => w === undefined ? `<span class="wkbtn off" aria-hidden="true">${d}</span>` : `<a class="wkbtn" href="${base}${w}" aria-label="${label} ${w}주차로">${d}</a>`;
  const ch = d => `<svg width="10" height="16" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  return `<div class="wk">${arrow(ws[i - 1], '이전', ch('m6.5 1.5-5 5.5 5 5.5'))}<span class="wkt"><h1 class="title${suffix ? '' : ' xl'}">${n}주차${suffix}</h1><svg class="wkd" width="14" height="8" viewBox="0 0 14 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m1.5 1.5 5.5 5 5.5-5"/></svg><select class="wksel" data-base="${base}" aria-label="주차 고르기">${ws.slice().reverse().map(w => `<option value="${w}"${w === n ? ' selected' : ''}>${label(w)}</option>`).join('')}</select></span>${arrow(ws[i + 1], '다음', ch('m1.5 1.5 5 5.5-5 5.5'))}</div>`;
}
function fail(e) { console.error(e); app.insertAdjacentHTML('afterbegin', `<p class="pad err">문제가 생겼어요: ${esc(e.message || e)}</p>`); }

// ---------- auth ----------
function loginView(msg) {
  app.innerHTML = `<div class="center"><p class="brand">한바퀴 클럽</p><h1 class="title">배우고, 기억하고,<br>해보고, 나눈다.</h1>
    <div class="glass"><p class="muted">초대받은 Gmail로만 들어올 수 있어요.</p>
    <button class="btn blue" id="g">Google로 계속하기</button>
    ${msg ? `<p class="err">${esc(msg)}</p>` : ''}</div></div>`;
  $('#g').addEventListener('click', async () => {
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
    if (error) loginView('로그인을 시작하지 못했어요: ' + error.message);
  });
}
function notInvited(email) {
  app.innerHTML = `<div class="center"><p class="brand">한바퀴 클럽</p><h1 class="title">초대받지 않은 계정이에요</h1>
    <div class="glass"><p class="muted">${esc(email)} 계정은 명단에 없어요. 초대받은 Gmail로 다시 들어와 주세요.</p>
    <button class="btn ghost" id="o">다른 계정으로</button></div></div>`;
  $('#o').addEventListener('click', async () => { await sb.auth.signOut(); boot(); });
}
async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return loginView();
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);
  try {
    const rows = await q(sb.rpc('claim_member'));
    if (!rows || !rows.length) return notInvited(session.user.email);
    // 관리자는 참여자 화면으로 바꿔 볼 수 있음 (화면만 바뀌고 권한은 그대로)
    const real = rows[0].role;
    S.me = { name: rows[0].name, role: real === 'owner' && sessionStorage.getItem('club-view') === 'member' ? 'member' : real, realRole: real, uid: session.user.id };
    S.members = await q(sb.from('members').select('name,role,user_id'));
    S.weeks = await q(sb.from('weeks').select('week,title,published').order('week'));
    route();
  } catch (e) { loginView('불러오기에 실패했어요: ' + e.message); }
}
window.addEventListener('hashchange', () => S.me && route());

function route() {
  clearInterval(S.timer);
  const h = location.hash.replace(/^#/, '') || '/';
  const t = h.match(/^\/tasks\/(\d+)$/);
  const m = h.match(/^\/week\/(\d+)$/);
  const r = m ? viewWeek(+m[1]) : t ? viewTasks(+t[1]) : h === '/quiz' ? viewQuiz() : h === '/tasks' ? viewTasks() : h === '/board' ? viewBoard()
    : h === '/status' ? viewStatus() : h === '/weeks' ? viewWeeks() : h === '/admin' ? viewAdmin() : viewHome();
  Promise.resolve(r).catch(fail);
}

// ---------- home ----------
async function viewHome() {
  const W = latestWeek();
  const cw = calWeek();
  if (W === null) { shell(`<h1 class="title xl">이번 주</h1>`, `<div class="box"><p class="muted">아직 공개된 주차 글이 없어요.</p></div>${isOwner() ? `<a class="memo-btn" href="#/admin"><span class="ic i-memo">${svg('pen')}</span><span class="tx"><b>주차 글 쓰러 가기</b><span class="s">관리에서 인터뷰에 답하면 글이 돼요</span></span></a>` : ''}`, 'home'); return; }
  const ws = weekStart(cw);
  const [week, acts, logs, parts, posts, last, myPosts, notes, dq, da, cwWeek] = await Promise.all([
    q(sb.from('weeks').select('*').eq('week', W).single()),
    q(sb.from('actions').select('*').eq('week', W).eq('status', 'published').order('position')),
    q(sb.from('action_logs').select('*')),
    q(sb.from('participation').select('*').eq('week', W)),
    q(sb.from('posts').select('*').is('parent_id', null).order('created_at', { ascending: false }).limit(3)),
    canAct() ? q(sb.from('quiz_attempts').select('score,total,finished_at').eq('user_id', S.me.uid).not('finished_at', 'is', null).order('finished_at', { ascending: false }).limit(1)) : [],
    canAct() ? q(sb.from('posts').select('id').eq('user_id', S.me.uid).gte('created_at', ws.toISOString())) : [],
    isOwner() ? q(sb.from('daily_notes').select('note_date').gte('note_date', ymd(ws))) : [],
    isOwner() ? q(sb.from('quiz_questions').select('id').eq('status', 'draft')) : [],
    isOwner() ? q(sb.from('actions').select('id').eq('status', 'draft')) : [],
    isOwner() ? q(sb.from('weeks').select('interview,published').eq('week', cw).maybeSingle()) : null
  ]);
  const myPart = parts.find(p => p.user_id === S.me.uid);
  const joined = !myPart || myPart.status === 'join';
  const myLog = a => logs.find(l => l.action_id === a.id && l.user_id === S.me.uid);
  const myActs = actsOf(acts, S.me);
  const done = myActs.filter(a => (myLog(a) || {}).done).length;
  const L = last && last[0];
  const seg = cls => `<div class="seg${cls}" role="group" aria-label="이번 주 참여"><button id="pj" class="${joined ? 'on' : ''}">${cls ? '참여' : '참여할게요'}</button><button id="pr" class="${joined ? '' : 'on'}">${cls ? '쉬어요' : '이번 주 쉬어요'}</button></div>`;
  const head = `<div class="headrow"><div>${weekNav(W, '#/week/')}<p class="sub">${esc(week.title || '')}</p></div>${isOwner() ? seg(' mini') : ''}</div>`;
  const row = (href, ic, cls, title, sub) => `<a href="${href}"><span class="ic i-${cls}">${svg(ic)}</span><span class="tx"><b>${title}</b><span>${sub}</span></span>${CHEV}</a>`;
  const qG = { frac: L ? L.score / L.total : 0, text: L ? `${L.score}/${L.total}` : '–' };
  const tG = { frac: myActs.length ? done / myActs.length : 0, text: `${done}/${myActs.length}` };
  const sG = { frac: Math.min(myPosts.length / 3, 1), text: String(myPosts.length) };
  let body = '';
  if (isOwner()) {
    const days = new Set(notes.map(n => n.note_date)).size;
    const iv = (cwWeek && cwWeek.interview) || [];
    const answered = iv.filter(x => x.a && x.a.trim()).length;
    const tile = (href, kind, g, name, sub) => `<a class="tile" href="${href}">${ring(60, 8, g.frac, kind, g.text, `${name} ${g.text}`)}<span class="tx"><b class="c-${kind}">${name}</b><span>${sub}</span></span></a>`;
    if (!joined) body += `<p class="tiny">이번 주는 쉬는 중으로 표시돼 있어요.</p>`;
    body += `<div class="tiles">${tile('#/admin', 'memo', { frac: days / 5, text: `${days}/5` }, '강의 요약', '이번 주 메모 올린 날')}${tile('#/quiz', 'quiz', qG, '퀴즈', '지난번 맞힌 문제')}${tile('#/tasks', 'task', tG, '과제', '이번 주 해본 과제')}${tile('#/board', 'share', sG, '나눔', '이번 주 쓴 글')}</div>`;
    body += `<a class="memo-btn" href="#/weeks"><span class="ic i-memo">${svg('pen')}</span><span class="tx"><b>강의 메모 쓰기</b><span class="s">1~${LAST_WEEK}주차 중 골라서 바로 적어요</span></span></a>`;
    body += `<nav class="list" aria-label="관리할 일">${row('#/admin', 'clock', 'draft', `확인할 초안 ${dq.length + da.length}개`, `퀴즈 ${dq.length} · 과제 ${da.length} · 공개 전`)}${row('#/admin', 'doc', 'gray', `${cw}주차 글 쓰기`, `인터뷰 ${answered}/${Math.max(DEFAULT_QS.length, iv.length)} 답함${cwWeek && cwWeek.published ? ' · 공개됨' : ''}`)}${row('#/status', 'status', 'gray', '실천 현황', '주차별로 해본 과제 수')}</nav>`;
  } else if (canAct()) {
    body += `${seg('')}<p class="tiny">${joined ? '참여 중이에요.' : '쉬는 주예요. 이번 주엔 아무것도 재촉하지 않아요. 언제든 다시 참여할 수 있어요.'}</p>`;
    if (joined) {
      const gauge = (href, kind, g, name) => `<a class="gauge c-${kind}" href="${href}">${ring(84, 10, g.frac, kind, g.text, `${name} ${g.text}`)}${name}</a>`;
      body += `<div class="gauges">${gauge('#/quiz', 'quiz', qG, '퀴즈')}${gauge('#/tasks', 'task', tG, '과제')}${gauge('#/board', 'share', sG, '나눔')}</div>`;
      const next = myActs.find(a => !(myLog(a) || {}).done);
      const nl = next && myLog(next);
      body += `<nav class="list" aria-label="이번 주 할 일">${row('#/quiz', 'quiz', 'quiz', '퀴즈 15문제 풀기', `10분 · 기억 확인, 과제와 별개${L ? ` · 지난번 ${L.score}/${L.total}` : ''}`)}${next ? row('#/tasks', 'tasks', 'task', txt(next.body), nl && nl.plan_when ? `언제: ${esc(nl.plan_when)}` : '이번 주 과제 · 직접 해보기') : row('#/tasks', 'tasks', 'task', myActs.length ? '이번 주 과제 다 했어요' : '이번 주 과제가 아직 없어요', myActs.length ? `${done}/${myActs.length} 해봤어요` : '올라오면 여기 보여요')}${row('#/board', 'board', 'share', '나눔에 한 줄 남기기', '생각 · 해본 결과 · 질문')}</nav>`;
    }
  }
  if (week.core3) body += `<div class="sec"><div class="dark"><p class="lbl">핵심 3줄</p><p class="body">${txt(week.core3)}</p></div><a href="#/week/${W}" class="muted">주차 글 전체 보기 →</a></div>`;
  body += recList(week.recs);
  if (!canAct()) body += `${taskGroups(acts, a => `<div class="task"><span class="headline">${txt(a.body)}</span></div>`) || '<div class="sec"><p class="muted">이번 주 과제가 아직 없어요.</p></div>'}`;
  body += `<div class="sec"><h2>함께하는 사람들 <small>이번 주</small></h2><div class="cards3">${actors().map(m => {
    const p = parts.find(x => x.user_id === m.user_id); const rest = p && p.status === 'rest';
    const ids = actsOf(acts, m).map(a => a.id);
    const d = logs.filter(l => l.user_id === m.user_id && l.done && ids.includes(l.action_id)).length;
    return `<div class="pcard${rest ? ' rest' : ''}"><b>${esc(m.name)}</b>${!m.user_id ? '아직 안 들어옴' : rest ? '쉬는 주' : `과제 ${d}/${ids.length}`}</div>`;
  }).join('')}</div></div>`;
  body += `<div class="sec"><h2>새 나눔 <small><a href="#/board">전체</a></small></h2>${posts.length ? posts.map(p => `<div class="post"><span class="meta">${esc(nameOf(p.user_id))}${p.week !== null ? ` · ${p.week}주차` : ''}</span><span class="body">${txt(p.body)}</span></div>`).join('') : '<p class="muted">아직 나눔이 없어요.</p>'}</div>`;
  body += `<a href="#/weeks" class="muted">지난 주차 모아보기 →</a>`;
  shell(head, body, 'home');
  const setPart = async st => { await q(sb.from('participation').upsert({ week: W, user_id: S.me.uid, status: st, updated_at: new Date().toISOString() })); viewHome().catch(fail); };
  if (canAct()) { $('#pj').addEventListener('click', () => setPart('join')); $('#pr').addEventListener('click', () => setPart('rest')); }
}

// ---------- weeks ----------
async function viewWeeks() {
  if (isOwner()) {
    const notes = await q(sb.from('daily_notes').select('week'));
    const sub = n => { const w = S.weeks.find(x => x.week === n), c = notes.filter(x => x.week === n).length; return [w && w.published ? '공개됨' : '', c ? `메모 ${c}개` : ''].filter(Boolean).join(' · ') || '메모 쓰기'; };
    shell('<h1 class="title">주차별 강의 메모</h1><p class="sub">듣는 강의의 주차를 눌러 적어요. 메모는 나만 봐요.</p>', `<div class="sec weeklist">${openWeeks().map(n => `<a href="#/week/${n}"><span class="n">${n}</span><span><b>${esc((S.weeks.find(x => x.week === n) || {}).title || `${n}주차`)}</b><br><span class="tiny">${sub(n)}</span></span></a>`).join('')}</div>`, 'admin');
    return;
  }
  const ws = S.weeks.filter(w => w.published).slice().reverse();
  shell('<h1 class="title">주차 모아보기</h1>', `<div class="sec weeklist">${ws.map(w => `<a href="#/week/${w.week}"><span class="n">${w.week}</span><span><b>${esc(w.title || '')}</b></span></a>`).join('') || '<p class="muted">아직 없어요.</p>'}</div>`, 'weeks');
}
async function viewWeek(n) {
  const [row, acts, posts, notes] = await Promise.all([
    q(sb.from('weeks').select('*').eq('week', n).maybeSingle()),
    q(sb.from('actions').select('*').eq('week', n).eq('status', 'published').order('position')),
    q(sb.from('posts').select('*').eq('week', n).order('created_at')),
    isOwner() ? q(sb.from('daily_notes').select('*').eq('week', n).order('created_at')) : []
  ]);
  const w = row || (isOwner() && openWeeks().includes(n) ? { week: n, title: '', published: false } : null);
  if (!w || (!w.published && !isOwner())) { shell('<h1 class="title">없는 주차예요</h1>', '', ''); return; }
  const qa = (w.interview || []).filter(x => x.a && x.a.trim());
  // 요약이 있으면 핵심 3줄은 숨김(같은 내용이 겹치지 않게). 핵심 3줄은 첫 화면에서만 보임
  let body = '';
  const memo = isOwner() ? memoBox(n, notes) : '';
  if (!w.published) body += memo;
  if (w.summary) body += `<div class="sec"><h2>강의 요약</h2><div class="box"><p class="body">${txt(w.summary)}</p></div></div>`;
  else if (w.core3) body += `<div class="sec"><div class="dark"><p class="lbl">핵심 3줄</p><p class="body">${txt(w.core3)}</p></div></div>`;
  body += recList(w.recs);
  if (qa.length) body += `<div class="sec"><h2>인터뷰</h2>${qa.map((x, i) => `<div class="qa"><p class="q"><span>Q${i + 1}</span>${esc(x.q)}</p><p class="body">${txt(x.a)}</p></div>`).join('')}</div>`;
  body += taskGroups(acts, a => `<div class="task">${txt(a.body)}</div>`);
  if (w.thoughts) body += `<div class="sec"><h2>${isOwner() ? '내 생각' : `${esc(ownerName())}의 생각`}</h2><p class="body">${txt(w.thoughts)}</p></div>`;
  if (w.published) body += memo;
  if (w.published || posts.length) body += `<div class="sec"><h2>나눔</h2>${thread(posts)}${composer(true)}</div>`;
  shell(`${weekNav(n, '#/week/')}<p class="sub">${[esc(w.title || ''), w.published ? '' : '아직 나만 보여요'].filter(Boolean).join(' · ')}</p>`, body, isOwner() ? 'admin' : 'weeks');
  if (w.published || posts.length) bindThread(n, () => viewWeek(n));
  if (isOwner()) bindMemo(n);
}
// 주차별 강의 메모(관리자만). 저장 전 글은 이 기기에 남겨 두어 화면을 옮기거나 새로고침해도 지워지지 않음
const memoKey = n => `club-memo-${n}`;
function memoBox(n, notes) {
  return `<div class="sec"><h2>강의 메모 <small>나만 봐요</small></h2>
    ${notes.map(x => `<div class="post"><span class="meta">${fmtDate(x.created_at)} <span class="tiny">${x.processed ? '초안 만듦' : '밤 11시에 초안으로'}</span></span><span class="body">${txt(x.body)}</span></div>`).join('')}
    <div class="box"><textarea id="mb" class="tall" aria-label="${n}주차 강의 메모" placeholder="들은 내용을 내 말로 적어 주세요">${esc(localStorage.getItem(memoKey(n)) || '')}</textarea>
    <div class="row"><button class="btn ghost sm vend" data-t="mb">업체 설명 표시 넣기</button><button class="btn purple" id="ms">메모 저장</button><span class="tiny" id="mst" role="status"></span></div></div></div>`;
}
function bindMemo(n) {
  bindVendor();
  const box = $('#mb'), btn = $('#ms'), st = $('#mst');
  const keep = () => localStorage.setItem(memoKey(n), box.value);
  box.addEventListener('input', keep);
  on('.vend', 'click', keep);
  btn.addEventListener('click', async () => {
    const b = box.value.trim(); if (!b) return;
    btn.disabled = true;
    try {
      // 주차 줄이 없으면 비공개로 먼저 만듦(이미 있으면 그대로 둠)
      if (!S.weeks.some(w => w.week === n)) {
        await q(sb.from('weeks').upsert({ week: n, title: '', published: false }, { onConflict: 'week', ignoreDuplicates: true }));
        S.weeks = await q(sb.from('weeks').select('week,title,published').order('week'));
      }
      await q(sb.from('daily_notes').insert({ week: n, body: b }));
      localStorage.removeItem(memoKey(n));
      await viewWeek(n);
      const done = $('#mst'); if (done) { done.textContent = '저장했어요'; done.className = 'tiny ok'; }
    } catch (x) { btn.disabled = false; st.textContent = '저장 실패: ' + x.message; st.className = 'tiny err'; }
  });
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
const composer = () => canAct() ? `<div class="box"><textarea id="newpost" placeholder="생각, 해본 결과, 질문을 남겨 주세요"></textarea><button class="btn green" id="send">올리기</button></div>` : '<p class="tiny">조언자는 답글을 달 수 있어요.</p>';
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
async function viewTasks(n) {
  const last = latestWeek();
  // 새 주차에 아직 과제가 없으면, 과제가 있는 가장 최근 주차를 보여 줌
  const withActs = last === null ? [] : await q(sb.from('actions').select('week').eq('status', 'published').lte('week', last).order('week', { ascending: false }).limit(1));
  const W = S.weeks.some(w => w.published && w.week === n) ? n : withActs.length ? withActs[0].week : last;
  if (W === null) { shell('<h1 class="title">과제</h1>', '<p class="pad muted">아직 과제가 없어요.</p>', 'tasks'); return; }
  const [allActs, logs] = await Promise.all([
    q(sb.from('actions').select('*').eq('status', 'published').order('position')),
    q(sb.from('action_logs').select('*'))
  ]);
  const acts = allActs.filter(a => a.week === W);
  const mineOf = a => logs.find(l => l.action_id === a.id && l.user_id === S.me.uid) || {};
  const card = a => {
    const mine = mineOf(a), edit = !isPromise(a) || isOwner();
    const others = logs.filter(l => l.action_id === a.id && l.user_id !== S.me.uid && l.done);
    const who = others.length ? `<div class="who">${others.map(o => `<div>✓ ${esc(nameOf(o.user_id))}${o.note ? `: ${esc(o.note)}` : ''}</div>`).join('')}</div>` : '';
    if (!edit) return `<div class="task"><span class="headline">${txt(a.body)}</span>${who}</div>`;
    return `<div class="task tcard${mine.done ? ' is-done' : ''}" data-id="${a.id}" data-kind="${esc(a.kind)}">
      <div class="trow"><span class="headline">${txt(a.body)}</span><button class="donebtn" aria-pressed="${!!mine.done}">${mine.done ? '✓ 완료' : '완료하기'}</button></div>
      <span class="tiny st" role="status"></span>
      <details class="tnote"><summary>${mine.plan_when || mine.note ? `메모: ${esc([mine.plan_when, mine.note].filter(Boolean).join(' · '))}` : '메모 남기기'}</summary>
        <label class="f">언제·어디서 할까요?<input class="pw" value="${esc(mine.plan_when || '')}" placeholder="예: 토요일 아침, 거실에서"></label>
        <label class="f">해보니 어땠나요? (한 줄)<input class="nt" value="${esc(mine.note || '')}"></label>
        <div class="row"><button class="btn ghost sm sv">메모 저장</button>${isOwner() ? `<button class="btn ghost sm mv">${isPromise(a) ? '공식 과제로 옮기기' : '내 약속으로 옮기기'}</button>` : ''}</div></details>${who}</div>`;
  };
  const cnt = (k, g) => k === 'promise' && !isOwner() ? '함께 응원해 주세요' : `<span class="cnt" data-kind="${k}">${g.filter(a => mineOf(a).done).length}/${g.length} 완료</span>`;
  const body = `<div class="sec"><p class="muted">해본 과제는 ‘완료하기’를 누르면 바로 저장돼요. 다시 누르면 취소돼요.</p></div>`
    + (taskGroups(acts, card, cnt) || '<p class="pad muted">이 주차에는 아직 과제가 없어요.</p>') + '<div class="sec" id="hist"></div>';
  shell(weekNav(W, '#/tasks/', ' 과제'), body, 'tasks');
  // 완료 기록: 모든 주차에서 내가 완료한 과제, 최근 것부터
  const drawHist = () => {
    const h = actsOf(allActs, S.me).map(a => ({ a, l: mineOf(a) })).filter(x => x.l.done).sort((x, y) => String(y.l.done_at || '').localeCompare(String(x.l.done_at || '')));
    $('#hist').innerHTML = `<h2>완료 기록 <small>모두 ${h.length}개</small></h2>${h.length ? `<div class="box hist">${h.map(({ a, l }) => `<div class="hrow"><span class="hd">${l.done_at ? fmtDate(l.done_at).split(' ')[0] : '–'}</span><span class="tx"><b>${txt(a.body)}</b><span>${a.week}주차 · ${isPromise(a) ? '내 약속' : '공식 과제'}${l.note ? ` · ${esc(l.note)}` : ''}</span></span></div>`).join('')}</div>` : '<p class="muted">과제를 완료하면 날짜와 함께 여기에 쌓여요.</p>'}`;
  };
  drawHist();
  const save = (id, row) => q(sb.from('action_logs').upsert({ action_id: id, user_id: S.me.uid, ...row, updated_at: new Date().toISOString() })).then(() => {
    const l = logs.find(x => x.action_id === id && x.user_id === S.me.uid);
    if (l) Object.assign(l, row); else logs.push({ action_id: id, user_id: S.me.uid, ...row });
    drawHist();
  });
  const say = (box, t, cls) => { const st = box.querySelector('.st'); st.textContent = t; st.className = `tiny ${cls} st`; };
  on('.donebtn', 'click', async e => {
    const b = e.currentTarget, box = b.closest('.tcard'), done = b.getAttribute('aria-pressed') !== 'true';
    b.disabled = true;
    try {
      await save(box.dataset.id, { done, done_at: done ? new Date().toISOString() : null });
      b.setAttribute('aria-pressed', done); b.textContent = done ? '✓ 완료' : '완료하기'; box.classList.toggle('is-done', done); say(box, '', '');
      const all = [...app.querySelectorAll(`.tcard[data-kind="${box.dataset.kind}"]`)];
      $(`.cnt[data-kind="${box.dataset.kind}"]`).textContent = `${all.filter(x => x.classList.contains('is-done')).length}/${all.length} 완료`;
    } catch (x) { say(box, '저장 실패: ' + x.message, 'err'); }
    b.disabled = false;
  });
  on('.sv', 'click', async e => {
    const box = e.target.closest('.tcard');
    try { await save(box.dataset.id, { plan_when: box.querySelector('.pw').value, note: box.querySelector('.nt').value }); say(box, '메모를 저장했어요', 'ok'); } catch (x) { say(box, '저장 실패: ' + x.message, 'err'); }
  });
  on('.mv', 'click', async e => {
    const box = e.target.closest('.tcard');
    try { await q(sb.from('actions').update({ kind: box.dataset.kind === 'promise' ? 'official' : 'promise' }).eq('id', box.dataset.id)); viewTasks(W).catch(fail); } catch (x) { say(box, '옮기기 실패: ' + x.message, 'err'); }
  });
}

async function viewQuiz() {
  if (!canAct()) { location.hash = '#/'; return; }
  if (S.quiz && !S.quiz.done) return renderQuestion();
  const hist = await q(sb.from('quiz_attempts').select('score,total,finished_at').eq('user_id', S.me.uid).not('finished_at', 'is', null).order('finished_at', { ascending: false }).limit(5));
  const head = '<h1 class="title">퀴즈</h1>';
  shell(head, `<div class="sec"><div class="qhead"><p class="lbl">배운 걸 기억하는지 확인 · 과제와 별개</p><p class="h-title">최대 15문제 · 제한시간 10분</p></div>
    <p class="muted">이번 주 새 문제와, 예전에 틀렸거나 복습할 때가 된 문제가 섞여 나와요. 시간이 끝나면 푼 데까지 채점돼요.</p>
    <button class="btn blue" id="go">퀴즈 시작</button></div>
    ${hist.length ? `<div class="sec"><h2>최근 점수</h2>${hist.slice().reverse().map(h => `<div class="bar"><span class="bar-date">${fmtDate(h.finished_at)}</span><div class="t"><div style="width:${Math.round(h.score / h.total * 100)}%"></div></div><b>${h.score}/${h.total}</b></div>`).join('')}</div>` : ''}`, 'quiz');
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
  shell('<h1 class="title">퀴즈</h1>', `<div class="sec"><div class="qhead"><p class="lbl">기억 확인 · 과제와 별개</p><div class="row between"><b class="h-title">${Q.i + 1} / ${Q.qs.length}</b><b id="clock" class="clock">${mmss(left())}</b></div></div>
    <div class="qbar"><div style="width:${Math.round((Q.i + 1) / Q.qs.length * 100)}%"></div></div>
    <p class="tiny t-quiz">${it.kind === 'review' ? '복습 문제 · ' : ''}${it.week}주차</p>
    <h2 class="q-title">${esc(it.question)}</h2>
    ${it.choices.map((c, k) => `<button class="choice${Q.ans[it.id] === k ? ' on' : ''}" data-k="${k}">${k + 1}. ${esc(c)}</button>`).join('')}
    <div class="row mt">${Q.i > 0 ? '<button class="btn ghost" id="prev">이전</button>' : ''}${Q.i < Q.qs.length - 1 ? '<button class="btn blue grow" id="next">다음 문제</button>' : '<button class="btn blue grow" id="fin">제출하고 결과 보기</button>'}</div></div>`, 'quiz');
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
    shell('<h1 class="title">퀴즈 결과</h1>', `<div class="sec"><div class="qhead"><p class="lbl">퀴즈 결과 · 과제 완료와는 별개예요</p><p class="num t-quiz">${r.score}<small>/ ${r.total} 맞음</small></p><p class="tiny">걸린 시간 ${Math.floor(sec / 60)}분 ${sec % 60}초</p></div></div>
      <div class="sec"><h2>틀린 문제 ${wrong.length}개</h2>${wrong.map(x => `<div class="qa"><p class="q">${esc(x.question)}</p><p>내 답: ${x.chosen === null || x.chosen === undefined ? '(안 풂)' : esc(x.choices[x.chosen])} · <b class="t-quiz">정답</b> ${esc(x.choices[x.answer_idx])}</p>${x.explanation ? `<p class="why">${esc(x.explanation)}</p>` : ''}</div>`).join('') || '<p class="ok">모두 맞았어요!</p>'}
      ${wrong.length ? '<p class="tiny">틀린 문제는 다음 퀴즈에 다시 나와요.</p>' : ''}</div>
      <div class="sec"><button class="btn" id="again">다시 풀기</button><a class="btn red" href="#/tasks">이번 주 과제 하러 가기</a></div>`, 'quiz');
    $('#again').addEventListener('click', () => { S.quiz = null; viewQuiz().catch(fail); });
  } catch (x) { fail(x); }
}

// ---------- status ----------
async function viewStatus() {
  const ws = S.weeks.filter(w => w.published).map(w => w.week);
  const [acts, logs, parts] = await Promise.all([q(sb.from('actions').select('id,week,kind').eq('status', 'published')), q(sb.from('action_logs').select('*').eq('done', true)), q(sb.from('participation').select('*'))]);
  const rows = actors().map(m => {
    let streak = 0;
    const cells = ws.map(w => {
      const p = parts.find(x => x.week === w && x.user_id === m.user_id);
      if (p && p.status === 'rest') return '<td class="rest">쉼</td>';
      const ids = actsOf(acts, m).filter(a => a.week === w).map(a => a.id);
      const d = logs.filter(l => l.user_id === m.user_id && ids.includes(l.action_id)).length;
      return `<td>${ids.length ? `${d}/${ids.length}` : '-'}</td>`;
    });
    for (let i = ws.length - 1; i >= 0; i--) {
      const ids = actsOf(acts, m).filter(a => a.week === ws[i]).map(a => a.id);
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
    <label class="f">들은 내용을 내 말로 (캡처·받아쓰기 원문은 올리지 않기)<textarea id="nb" class="tall"></textarea></label>
    <div class="row"><button class="btn ghost sm vend" data-t="nb">업체 설명 표시 넣기</button><button class="btn purple" id="ns">메모 저장</button><span class="tiny" id="nst"></span></div></div>
    ${notes.map(n => `<p class="tiny">${n.note_date} · ${n.week}주차 · ${n.processed ? '초안 만듦' : '오늘 밤 처리 예정'} · ${esc(n.body.slice(0, 40))}…</p>`).join('')}</div>`;
  body += `<div class="sec"><h2>퀴즈 초안 ${dq.length}개 <small>확인 후 공개해야 친구들에게 보여요</small></h2>${dq.map(x => `<div class="box draft" data-id="${x.id}">
    <label class="f">${x.week}주차 문제<textarea class="qq short">${esc(x.question)}</textarea></label>
    ${x.choices.map((c, k) => `<label class="f">보기 ${k + 1}<input class="qc" value="${esc(c)}"></label>`).join('')}
    <label class="f">정답<select class="qa">${x.choices.map((c, k) => `<option value="${k}" ${k === x.answer_idx ? 'selected' : ''}>보기 ${k + 1}</option>`).join('')}</select></label>
    <label class="f">해설<input class="qe" value="${esc(x.explanation)}"></label>
    <div class="row"><button class="btn blue sm qpub">고쳐서 공개</button><button class="btn ghost sm qdel">삭제</button></div></div>`).join('') || '<p class="muted">확인할 퀴즈 초안이 없어요.</p>'}</div>`;
  body += `<div class="sec"><h2>과제 초안 ${da.length}개</h2>${da.map(x => `<div class="box draft" data-id="${x.id}"><label class="f">${x.week}주차 과제<input class="ab" value="${esc(x.body)}"></label><label class="f">종류<select class="ak"><option value="official">공식 과제</option><option value="promise">내가 약속한 과제</option></select></label>
    <div class="row"><button class="btn red sm apub">고쳐서 공개</button><button class="btn ghost sm adel">삭제</button></div></div>`).join('') || '<p class="muted">확인할 과제 초안이 없어요.</p>'}
    <div class="box"><label class="f">과제 직접 추가 (주차, 내용)<input id="aw" type="number" min="0" max="60" value="${cw}"></label><label class="f">종류<select id="ak"><option value="official">공식 과제</option><option value="promise">내가 약속한 과제</option></select></label><input id="ab" placeholder="예: 내 채널 영상 제목 5개 써보기"><button class="btn red sm" id="aadd">추가하고 공개</button></div></div>`;
  body += `<div class="sec"><h2>주차 글 쓰기 <small>인터뷰에 답하면 글이 돼요</small></h2>
    <div class="box"><label class="f">주차<select id="ew">${Array.from({ length: LAST_WEEK + 1 }, (_, i) => `<option value="${i}" ${i === cw ? 'selected' : ''}>${i}주차${allW.find(w => w.week === i) ? (allW.find(w => w.week === i).published ? ' (공개)' : ' (초안)') : ''}</option>`).join('')}</select></label>
    <div id="editor"></div></div></div>`;
  body += `<div class="sec"><h2>함께하는 사람</h2>${S.members.map(m => `<p>${esc(m.name)} · ${m.role === 'owner' ? '관리자' : m.role === 'member' ? '참여자' : '조언자(읽기+댓글)'} · ${m.user_id ? '들어온 적 있음' : '아직 안 들어옴'}</p>`).join('')}<p class="tiny">사람 추가·변경은 Claude에게 이메일과 역할을 알려 주세요.</p></div>`;
  shell('<h1 class="title">관리</h1>', body, 'admin');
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
  on('.apub', 'click', async e => { const box = e.target.closest('.box'); try { await q(sb.from('actions').update({ body: box.querySelector('.ab').value, kind: box.querySelector('.ak').value, status: 'published' }).eq('id', box.dataset.id)); box.remove(); } catch (x) { fail(x); } });
  on('.adel', 'click', async e => { const box = e.target.closest('.box'); try { await q(sb.from('actions').delete().eq('id', box.dataset.id)); box.remove(); } catch (x) { fail(x); } });
  $('#aadd').addEventListener('click', async () => {
    const b = $('#ab').value.trim(); if (!b) return;
    try { await q(sb.from('actions').insert({ week: +$('#aw').value, body: b, kind: $('#ak').value, status: 'published', position: 99 })); viewAdmin().catch(fail); } catch (x) { fail(x); }
  });
  const loadEditor = async () => {
    const n = +$('#ew').value;
    const w = await q(sb.from('weeks').select('*').eq('week', n).maybeSingle()) || { week: n, title: '', core3: '', summary: '', interview: [], thoughts: '', published: false };
    const iv = DEFAULT_QS.map(qq => ({ q: qq, a: '' }));
    (w.interview || []).forEach(x => { const f = iv.find(y => y.q === x.q); if (f) f.a = x.a; else iv.push({ q: x.q, a: x.a || '' }); });
    $('#editor').innerHTML = `<label class="f">제목<input id="et" value="${esc(w.title)}"></label>
      <label class="f">핵심 3줄<textarea id="ec">${esc(w.core3)}</textarea></label>
      <label class="f">강의 요약<textarea id="esum">${esc(w.summary)}</textarea></label>
      ${iv.map((x, i) => `<label class="f">Q${i + 1}. ${esc(x.q)}<textarea class="ei" id="ei${i}" data-q="${esc(x.q)}">${esc(x.a)}</textarea></label>`).join('')}
      <label class="f">내 생각<textarea id="eth">${esc(w.thoughts)}</textarea></label>
      <label class="chk"><input type="checkbox" id="ep" ${w.published ? 'checked' : ''}> 친구들에게 공개</label>
      <div class="row"><button class="btn ghost sm vend" data-t="focus">업체 설명 표시 넣기</button><button class="btn" id="es">저장</button><span class="tiny" id="est"></span></div>`;
    bindVendor();
    $('#es').addEventListener('click', async () => {
      const interview = [...app.querySelectorAll('.ei')].map(t => ({ q: t.dataset.q, a: t.value }));
      try {
        await q(sb.from('weeks').upsert({ week: n, title: $('#et').value, core3: $('#ec').value, summary: $('#esum').value, interview, thoughts: $('#eth').value, published: $('#ep').checked, updated_at: new Date().toISOString() }));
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
