/* Private room transport and browser-only preferences. No network call for
   ordinary solo play unless this browser has opted into activity sharing. */
(() => {
const $ = id => document.getElementById(id);
const base = 'https://driving-range-requests.cinemarked.chatgpt.site/';
const sharingKey = 'lojko-sharing-v1', roomsKey = 'lojko-rooms-v1';
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const normalize = s => s.toUpperCase().replace(/[-–\s]/g, '');
const valid = code => /^[A-HJ-NP-Z2-9]{10}$/.test(code);
const pretty = code => code.slice(0, 5) + '-' + code.slice(5);
const generate = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => alphabet[b % 32]).join('');
function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}
async function send(path, data) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const r = await fetch(base + path, {
      method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: controller.signal
    });
    if (r.status === 204) return null;
    const result = await r.json().catch(() => null);
    if (!r.ok || !result) {
      const error = Error(result?.error || 'Couldn’t reach the game. Try again.');
      error.status = r.status;
      throw error;
    }
    return result;
  } finally { clearTimeout(timeout); }
}
const sharing = () => read(sharingKey, null);
let activityQueue = Promise.resolve(), lastError = false;
function report(action, course) {
  const opt = sharing();
  if (!opt || opt.stopped) return;
  activityQueue = activityQueue.then(async () => {
    const current = sharing();
    if (!current || current.stopped || opt.token !== current.token) return;
    try {
      await send('activity', { token: opt.token, nickname: opt.nickname, action, course });
      lastError = false;
    } catch { lastError = true; }
  });
  return activityQueue;
}
function activityPanel(open, esc) {
  const pref = sharing(), enabled = pref && !pref.stopped;
  open(`<h2>Activity sharing</h2>
    <div class="netPanel">
      <p>Optional on this browser. The game owner and their assistant can see your nickname, your latest game open and your last 12 course starts or returns, with times. This includes anyone using this browser.</p>
      <p>Only the owner can look up these records. You can play online with sharing off. Turning it off stops reports and requests deletion.</p>
      ${enabled ? `<p class="netNotice">Sharing as <b>${esc(pref.nickname)}</b></p>` :
        pref ? '' : '<label>Nickname for this browser<input id="shareName" maxlength="24" placeholder="Choose a nickname" autocomplete="off"></label>'}
      <p id="shareNote" role="status">${pref?.stopped ? 'Sharing is off. Connect to finish deleting your record.' : enabled && lastError ? 'The last update didn’t reach the game service.' : ''}</p>
    </div>
    <footer><button class="go" id="shareToggle">${enabled ? 'Turn off and delete' : pref ? 'Retry deletion' : 'Turn on sharing'}</button>
    <button data-act="close">Done</button></footer>`);
  const toggle = $('shareToggle'), note = $('shareNote');
  toggle.onclick = async () => {
    if (pref) {
      if (!write(sharingKey, { stopped: true, token: pref.token })) {
        if (!write(sharingKey, null)) { note.textContent = 'Couldn’t change browser storage. Clear site data to stop sharing.'; return; }
      }
      note.textContent = 'Sharing is off. Deleting your record…';
      toggle.disabled = true;
      await activityQueue;
      try {
        await send('activity', { action: 'stop', token: pref.token });
        if (sharing()?.token === pref.token) write(sharingKey, null);
        if (toggle.isConnected) { toggle.hidden = true; note.textContent = 'Sharing is off. Your record was deleted.'; }
      } catch {
        if (toggle.isConnected) activityPanel(open, esc);
      }
    } else {
      const nickname = $('shareName').value.trim();
      if (!nickname || /[<>]/.test(nickname)) { note.textContent = 'Enter a short nickname without angle brackets.'; return; }
      if (!write(sharingKey, { nickname, token: crypto.randomUUID() })) { note.textContent = 'Enable browser storage to share.'; return; }
      toggle.disabled = true;
      note.textContent = 'Turning on sharing…';
      await report('open');
      if (toggle.isConnected) activityPanel(open, esc);
    }
  };
}
function tickets() {
  const list = read(roomsKey, []);
  return Array.isArray(list) ? list.filter(t => t && valid(t.code) && t.until > Date.now()) : [];
}
function remember(ticket, forget = false) {
  const others = tickets().filter(t => t.code !== ticket.code);
  ticket.until = Date.now() + 86400000;
  return write(roomsKey, forget ? others : [ticket, ...others].slice(0, 8));
}

function create({ open, close, esc, courseKit, roster, home, save, start, receive, canPoll, status, exit }) {
  let current, timer, page = 0;
  const title = () => {
    const list = tickets();
    $('onlineHint').textContent = list.length ? 'Resume or join a round' : 'Host or join a round';
  };
  const stop = () => { clearTimeout(timer); current = null; page++; title(); };
  function schedule(s, delay = 2200) {
    if (s !== current || s.view?.game.phase === 'finished') return;
    clearTimeout(timer);
    timer = setTimeout(() => sync(s), delay);
  }
  function state(s, msg) {
    if (s.live) status(msg);
    else if ($('netNote')) $('netNote').textContent = msg;
  }
  function accept(s, view) {
    if (s !== current) return;
    const changed = !s.view || s.view.revision !== view.revision;
    s.view = view;
    if (!changed) return;
    const { game } = view;
    // A shot may have been saved before the browser closed without receiving
    // its reply. Only resend it if the server is still on that exact turn.
    if (s.ticket.pending && s.ticket.pending.revision !== view.revision) delete s.ticket.pending;
    s.ticket.label = courseName(game.id) + ' · ' + game.count + ' holes';
    s.ticket.finished = game.phase === 'finished';
    remember(s.ticket);
    if (game.phase === 'lobby') lobby(s);
    else if (!s.live) {
      s.live = true;
      start(view, roster.find(s.ticket.player) || home(), !!s.ticket.pending);
    } else receive(view);
  }
  function ended(s, message, remove) {
    if (remove) remember(s.ticket, true);
    stop();
    if (s.live) exit(message);
    else open(`<h2>Play online</h2><p>${esc(message)}</p><footer><button data-open="online" class="go">Online menu</button><button data-act="close">Back</button></footer>`);
  }
  async function sync(s, action = 'poll') {
    if (s !== current || s.busy) return;
    const pending = s.ticket.pending;
    if (action === 'shot' && !pending) action = 'poll';
    if (action === 'poll' && pending) action = 'shot';
    if (action === 'poll' && (document.hidden || (s.live && !canPoll()))) return schedule(s);
    s.busy = true;
    const revision = s.view?.revision;
    try {
      const view = await send('rooms', { action, code: s.ticket.code, token: s.ticket.token, revision, ...(action === 'shot' ? pending : {}) });
      if (s !== current) return;
      s.failures = 0;
      if (action === 'close' || action === 'leave') return ended(s, action === 'close' ? 'You closed the room.' : 'You left the room.', true);
      if (action === 'shot') {
        delete s.ticket.pending;
        remember(s.ticket);
      }
      state(s, '');
      if (view) accept(s, view);
    } catch (error) {
      if (s !== current) return;
      if (error.status === 404) return ended(s, error.message, true);
      if (error.status === 400 && action === 'shot') {
        delete s.ticket.pending;
        remember(s.ticket);
        return ended(s, error.message, false);
      }
      s.failures++;
      state(s, error.status && error.status < 500 ? error.message :
        action === 'shot' ? 'Saving your shot · Reconnecting…' : 'Reconnecting…');
    } finally {
      s.busy = false;
      if (s === current) {
        const again = s.again;
        s.again = null;
        if (again) sync(s, again);
        else schedule(s, s.ticket.pending && !s.failures ? 0 : Math.min(10000, 2000 * (1 + s.failures)));
      }
    }
  }
  function request(s, action) {
    if (s.busy) s.again = action;
    else sync(s, action);
  }
  function submit(shot) {
    const s = current;
    if (!s) return;
    s.ticket.pending = { revision: s.view.revision, ...shot };
    remember(s.ticket);
    state(s, 'Saving shot…');
    request(s, 'shot');
  }
  function courseName(id) {
    const c = Course.list.find(c => c.id === id);
    return c?.short || c?.name || id;
  }
  function roundLength(id, count) {
    const twice = count === 18 && Course.list.find(c => c.id === id)?.holes.length === 9;
    return twice ? '18 holes · twice around' : count + ' holes';
  }
  function closeRoom() {
    if (!current || current.view.seat !== 0) return;
    if (confirm('Close this room for every player? The round can’t be resumed.')) request(current, 'close');
  }
  function lobby(s) {
    const { game, seat } = s.view, code = s.ticket.code, host = seat === 0;
    open(`<h2>Online clubhouse</h2><div class="netPanel">
      <p class="netCourse"><b>${esc(courseName(game.id))}</b> · ${roundLength(game.id, game.count)} · ${esc(game.tee)} tees</p>
      <div class="netInvite"><small>ROOM CODE</small><strong id="roomCode">${pretty(code)}</strong>
        <button id="copyRoom">Copy invite link</button></div>
      <p>Share this code or link privately before teeing off. Once the round starts, only this group can play.</p>
      <ol id="roomPlayers">${game.players.map((p,i) => `<li>${esc(p.name)} ${i === seat ? '<b>You</b>' : ''}${i === 0 ? '<small>Host</small>' : ''}</li>`).join('')}</ol>
      <p role="status" id="netNote"></p>
      <p>${host ? game.players.length === 1 ? 'Waiting for another golfer…' : 'Ready when everyone is here.' : 'Waiting for the host to start…'}</p></div>
      <footer>${host ? `<button class="go" id="onlineStart" ${game.players.length < 2 ? 'disabled' : ''}>Start round</button>` : ''}
      <button id="leaveRoom">${host ? 'Close room' : 'Leave room'}</button><button id="pauseRoom">Main menu</button></footer>`, true);
    $('copyRoom').onclick = async e => {
      const button = e.currentTarget;
      try {
        await navigator.clipboard.writeText(location.origin + location.pathname + '#join=' + code);
        button.textContent = 'Link copied';
      } catch { button.textContent = 'Share the code above'; }
    };
    if (host) $('onlineStart').onclick = () => request(s, 'start');
    $('leaveRoom').onclick = host ? closeRoom : () => request(s, 'leave');
    $('pauseRoom').onclick = () => { stop(); close(); };
  }
  async function online(invite = '') {
    const here = ++page;
    open('<h2>Play online</h2><p>Loading courses…</p><footer><button data-act="close">Back</button></footer>');
    try { await courseKit(); }
    catch {
      if (here === page && $('panel').open) open('<h2>Play online</h2><p>Connect to load the course list.</p><footer><button data-act="close">Back</button></footer>');
      return;
    }
    if (here !== page || !$('panel').open || $('title').hidden) return;
    const courses = [...Course.list].sort((a,b) => courseName(a.id).localeCompare(courseName(b.id), 'en', { numeric:true }));
    const opts = (items, label, selected, key = x => x) => items.map(item =>
      `<option value="${esc(key(item))}" ${key(item) === selected ? 'selected' : ''}>${esc(label(item))}</option>`).join('');
    const saved = tickets();
    open(`<h2>Play online</h2><div class="netPanel">
      ${saved.map((t,i) => `<button class="netResume" data-resume-room="${i}">${t.finished ? 'Final scores' : 'Resume'} · ${esc(t.label)} <small>${pretty(t.code)}</small></button>`).join('')}
      <p>2–4 golfers on separate devices. Take turns after every shot and watch each other play.</p>
      <div class="netPair">
        <label>My golfer<select id="netPlayer">${opts(roster.list,p=>p.name,home().name,p=>p.name)}</select></label>
        <label>Display name<input autocomplete="off" id="netName" maxlength="24" value="${esc(home().name.slice(0,24))}"></label>
      </div>
      <div class="netTabs"><button id="netHost">Host a round</button><button id="netJoin">Join a round</button></div>
      <div id="netConfig">
        <label>Course<select id="netCourse">${opts(courses,c=>courseName(c.id),save.course,c=>c.id)}</select></label>
        <div class="netPair"><label>Tees<select id="netTee"></select></label>
          <label>Round length<select id="netHoles"><option value="18">18 holes</option><option value="9">9 holes</option></select></label></div>
        <small id="netLaps" hidden>Twice around the nine with new pin positions on holes 10–18.</small>
        <small>Summer afternoon · Sunny · Light wind</small>
      </div>
      <label id="netEntry">Room code<input id="netCode" autocomplete="off" spellcheck="false" maxlength="18" placeholder="Enter the host’s code" value="${esc(invite)}"></label>
      <p class="netPrivacy">The game service saves your display name, golfer type, shots and scores for the group. Rooms expire after 24 hours of inactivity. Rejoin on this browser.</p>
      <p role="status" id="netNote"></p></div>
      <footer><button class="go" id="netGo"></button><button data-act="close">Back</button></footer>`);
    let joining;
    const course = $('netCourse'), tee = $('netTee'), holes = $('netHoles'), go = $('netGo'), note = $('netNote');
    function updateLength() {
      go.textContent = joining ? 'Join room' : `Create ${holes.value}-hole room`;
      $('netLaps').hidden = +holes.value !== 18 || courses.find(c => c.id === course.value).holes.length !== 9;
    }
    function tab(join) {
      joining = join;
      $('netHost').setAttribute('aria-pressed', !join);
      $('netJoin').setAttribute('aria-pressed', join);
      $('netConfig').hidden = join;
      $('netEntry').hidden = !join;
      updateLength();
      note.textContent = '';
    }
    $('netHost').onclick = () => tab(false);
    $('netJoin').onclick = () => { tab(true); $('netCode').focus(); };
    tab(!!invite);
    holes.onchange = updateLength;
    $('netPlayer').onchange = e => { $('netName').value = e.target.value.slice(0,24); };
    course.onchange = () => {
      const c = courses.find(c => c.id === course.value);
      tee.innerHTML = opts(c.tees,t=>t.name,save.tees[c.id] || 'white',t=>t.key);
      updateLength();
    };
    course.onchange();
    let busy = false, retry;
    async function connect(existing) {
      if (busy) return;
      const player = roster.find($('netPlayer').value), name = $('netName').value.trim();
      const code = existing?.code || (joining ? normalize($('netCode').value) : retry?.code || generate());
      if (!valid(code)) { note.textContent = 'Enter the 10 characters from the host’s room code.'; return; }
      const savedTicket = existing || saved.find(t => t.code === code);
      if (!savedTicket && (!name || /[<>]/.test(name))) { note.textContent = 'Enter a short display name without angle brackets.'; return; }
      const ticket = savedTicket || { code, token: retry?.code === code ? retry.token : crypto.randomUUID(), player: player.name };
      const action = savedTicket ? 'poll' : joining ? 'join' : 'create';
      const preset = player === roster.matt ? 'matt' : player.preset || 'guest';
      const data = { action, code, token: ticket.token, name, preset };
      if (action === 'create') Object.assign(data, { id:course.value, tee:tee.value, count:+holes.value });
      if (!write(roomsKey, tickets())) { note.textContent = 'Enable browser storage to keep your place in a room.'; return; }
      Sound.start();
      busy = go.disabled = true;
      note.textContent = 'Connecting…';
      try {
        const view = await send('rooms', data);
        const layout = Course.list.find(c => c.id === view.game.id);
        if (!layout || Course.forTee(layout, view.game.tee, view.game.count).holes.length !== view.game.count)
          throw Error('Update the game to load this course.');
        ticket.label = courseName(view.game.id) + ' · ' + view.game.count + ' holes';
        remember(ticket);
        if (here !== page || !go.isConnected || !$('panel').open) return title();
        const s = current = { ticket, failures:0 };
        accept(s, view);
        schedule(s, ticket.pending ? 0 : 1400);
      } catch (error) {
        if (!error.status || error.status >= 500) retry = ticket;
        else retry = null;
        if (savedTicket && error.status === 404) {
          remember(ticket, true);
          document.querySelectorAll('[data-resume-room]').forEach(b => { if (saved[+b.dataset.resumeRoom] === ticket) b.remove(); });
          title();
        }
        note.textContent = error.status ? error.message : 'Connection failed. Check your internet and try again.';
      } finally { busy = go.disabled = false; }
    }
    go.onclick = () => connect();
    $('netCode').onkeydown = e => { if (e.key === 'Enter') connect(); };
    document.querySelectorAll('[data-resume-room]').forEach(b => b.onclick = () => connect(saved[+b.dataset.resumeRoom]));
  }

  function invite() {
    if ($('title').hidden || current) return;
    const hash = location.hash;
    const code = normalize(hash.slice(6));
    if (hash !== '#activity' && !(hash.startsWith('#join=') && valid(code))) return;
    history.replaceState(null, '', location.pathname + location.search);
    if (hash === '#activity') activityPanel(open, esc);
    else online(code);
  }
  function init() {
    title();
    report('open');
    invite();
    window.addEventListener('hashchange', invite);
    document.addEventListener('visibilitychange', () => { if (current && !document.hidden) schedule(current, 50); });
    window.addEventListener('online', () => { if (current) schedule(current, 50); });
  }
  return { online, stop, init, submit, closeRoom, code: () => pretty(current.ticket.code),
    activity: () => activityPanel(open, esc), sharing: () => !!sharing()?.nickname, course: id => report('course', id) };
}

// Downsample the actual ball path instead of simulating an opponent's shot twice.
function replayFrames(frames) {
  const path = [], stride = Math.max(1, Math.ceil((frames.length - 1) / 140));
  function add({t, p}) {
    const ms = Math.max((path.at(-1)?.[0] ?? -1) + 1, Math.round(t * 1000));
    const mm = x => Math.round(x * 1000) / 1000;
    path.push([ms, mm(p.x), mm(p.y), mm(p.z)]);
  }
  for (let i = 0; i + 1 < frames.length; i += stride) add(frames[i]);
  add(frames.at(-1));
  if (path.length < 2) add(frames.at(-1));
  return path;
}
window.GolfOnline = { create, replayFrames };
})();
