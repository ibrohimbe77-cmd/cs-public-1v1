/* Поиск матча как на FACEIT: очередь 1×1 / 2×2 / 5×5 в Firebase Realtime Database */
(function () {
  const FB_CONFIG = window.FB_CONFIG;
  const SERVER0 = window.CS_SERVER || null; // {ip:'1.2.3.4:27015', password:'...'}
  const TG_TOKEN = '9060565780:AAG0RrCIYgnyqPT6UIzX4AkSAz4bOGsAqf4', TG_CHAT = '7735769803';
  const MODES = { '1': { need: 2, name: '1×1' }, '2': { need: 4, name: '2×2' }, '5': { need: 10, name: '5×5' } };
  const MAPS = ['aim_map', 'Dust II', 'Mirage', 'awp_lego_2', 'Inferno', 'Nuke', 'Ancient', 'Anubis', 'Train', 'Overpass', 'Vertigo'];
  const TEAM_MAPS = ['Dust II', 'Mirage', 'Inferno', 'Nuke', 'Ancient', 'Anubis', 'Train', 'Overpass', 'Vertigo'];
  const STALE = 15 * 60 * 1000;
  const OWNER_CODE = 'AAATS-P8JJ';
  const OWNER_PIDS = ['p23adrvqsmxez32vn', 'py05gcbzymxez1wvi'];
  const START_CMD = 'mp_autoteambalance 0; mp_limitteams 0; mp_warmup_end; mp_restartgame 3';
  function hostCmd(map, mode) {
    const id = { 'Dust II': 'de_dust2', 'Mirage': 'de_mirage', 'aim_map': 'aim_map', 'awp_lego_2': 'awp_lego_2', 'Inferno': 'de_inferno', 'Nuke': 'de_nuke', 'Ancient': 'de_ancient', 'Anubis': 'de_anubis', 'Train': 'de_train', 'Overpass': 'de_overpass', 'Vertigo': 'de_vertigo' }[map] || 'de_dust2';
    const gm = mode === '5' ? 'game_type 0; game_mode 1' : 'game_type 0; game_mode 2';
    return `sv_lan 0; ${gm}; mp_autoteambalance 0; mp_limitteams 0; mp_warmup_pausetimer 1; map ${id}`;
  }

  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CODE_RE = /^[A-Z0-9]{5}-[A-Z0-9]{4}$/;
  const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } } };

  let pid = store.get('mm_pid');
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); store.set('mm_pid', pid); }

  if (location.hash === '#uzz-host') store.set('mm_owner', '1');
  const isOwner = () => OWNER_PIDS.includes(pid) || store.get('mm_owner') === '1';
  // сервер стоит на компьютере uzz: ему подключаться локально
  const SERVER = SERVER0 && isOwner() ? Object.assign({}, SERVER0, { ip: '127.0.0.1:' + (SERVER0.ip.split(':')[1] || '27015') }) : SERVER0;
  let anon = store.get('mm_anon'); if (!anon) { anon = 'Игрок ' + (1000 + Math.floor(Math.random() * 9000)); store.set('mm_anon', anon); }
  const ui = {
    mode: () => (document.querySelector('input[name=mmmode]:checked') || {}).value || '1',
    status: $('#mmStatus'), btn: $('#mmBtn'), cancel: $('#mmCancel'), match: $('#mmMatch'), err: $('#mmErr')
  };
  const showErr = t => { ui.err.textContent = t; ui.err.hidden = !t; };

  // Матч против ботов: сразу на сервер uzz public, без очереди и без ELO
  const botsBtn = $('#mmBots');
  if (botsBtn) {
    if (!SERVER) botsBtn.hidden = true;
    botsBtn.addEventListener('click', () => {
      if (!SERVER) return;
      const cmd = 'connect ' + SERVER.ip + (SERVER.password ? '; password ' + SERVER.password : '');
      ui.match.hidden = false;
      ui.match.innerHTML = `<h3>Матч против ботов · Dust II</h3>
        <div class="mm-connect"><b>Сервер uzz public</b><code>${esc(cmd)}</code>
        <div class="mm-cbtns"><a class="btn" href="steam://connect/${esc(SERVER.ip)}${SERVER.password ? '/' + encodeURIComponent(SERVER.password) : ''}">ПОДКЛЮЧИТЬСЯ</a>
        <button type="button" class="btn ghost mm-copy" data-code="${esc(cmd)}">Скопировать команду</button></div>
        <small>Боты занимают свободные места и уходят, когда заходят живые игроки. Рейтинг ELO за игру с ботами не меняется.</small></div>
        <button type="button" class="btn ghost" id="mmBotsClose">Закрыть</button>`;
      ui.match.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    ui.match.addEventListener('click', async e => {
      if (e.target.id === 'mmBotsClose') { ui.match.hidden = true; ui.match.innerHTML = ''; return; }
      const c = e.target.closest('.mm-copy');
      if (c && !window.firebase) { try { await navigator.clipboard.writeText(c.dataset.code); c.textContent = 'Скопировано ✓'; } catch (er) { } }
    });
  }

  if (!FB_CONFIG || !window.firebase) { ui.status.textContent = 'Поиск матча временно недоступен.'; ui.btn.disabled = true; return; }
  firebase.initializeApp(FB_CONFIG);
  const db = firebase.database();
  window.mmdb = db;

  // live queue counters
  const counters = {};
  Object.keys(MODES).forEach(m => db.ref('mm/' + m + '/q').on('value', s => {
    const now = Date.now(); let n = 0; s.forEach(c => { if (now - (c.val().t || 0) < STALE) n++; });
    counters[m] = n; const el = document.querySelector(`[data-mmcount="${m}"]`); if (el) el.textContent = n ? `в поиске: ${n}` : 'пусто';
    if (state.mode === m && state.searching) renderSearching();
  }));

  const state = { searching: false, mode: null, t0: 0, timer: null, assignRef: null, matchId: null };

  function renderSearching() {
    const sec = Math.floor((Date.now() - state.t0) / 1000);
    const mm = String(Math.floor(sec / 60)).padStart(2, '0'), ss = String(sec % 60).padStart(2, '0');
    const need = MODES[state.mode].need, n = Math.min(counters[state.mode] || 1, need);
    ui.status.innerHTML = `<span class="mm-spin"></span> Ищем матч ${MODES[state.mode].name}… <b>${mm}:${ss}</b><br><small>Игроков в поиске: ${n} из ${need}. Можно свернуть страницу, но не закрывай её.</small>`;
  }

  async function join() {
    showErr('');
    const vs = window.VIP && VIP.state(), pr = !vs ? 0 : vs.t === 'lite' ? 1 : 2;
    const nick = isOwner() ? 'uzz' : (vs ? VIP.NAMES[vs.t].split(' ')[0] + ' ' : '') + anon, code = isOwner() ? OWNER_CODE : '';
    const mode = ui.mode(), need = MODES[mode].need;
    state.mode = mode; state.searching = true; state.t0 = Date.now();
    ui.btn.hidden = true; ui.cancel.hidden = false; ui.match.hidden = true;
    document.querySelectorAll('input[name=mmmode]').forEach(r => r.disabled = true);
    renderSearching(); state.timer = setInterval(renderSearching, 1000);

    const me = { n: nick.slice(0, 20), c: code, p: pr, t: firebase.database.ServerValue.TIMESTAMP };
    const qRef = db.ref('mm/' + mode + '/q/' + pid);
    qRef.onDisconnect().remove();
    let createdMatch = null;
    try {
      const res = await db.ref('mm/' + mode).transaction(node => {
        node = node || {}; node.q = node.q || {}; node.a = node.a || {}; node.m = node.m || {};
        const now = Date.now();
        for (const k of Object.keys(node.q)) if (now - (node.q[k].t || now) > STALE) delete node.q[k];
        node.q[pid] = { n: me.n, c: me.c, t: now, p: me.p || 0 };
        delete node.a[pid];
        const ids = Object.keys(node.q).sort((x, y) => (node.q[y].p || 0) - (node.q[x].p || 0) || node.q[x].t - node.q[y].t);
        // never put two entries with the same friend code into one match
        const pick = []; const seen = new Set();
        for (const k of ids) { const key = node.q[k].c || k; if (seen.has(key)) continue; seen.add(key); pick.push(k); if (pick.length === need) break; }
        createdMatch = null;
        if (pick.length === need) {
          const mid = 'm' + now.toString(36) + Math.random().toString(36).slice(2, 6);
          const sh = pick.slice().sort(() => Math.random() - .5);
          const ui = sh.findIndex(k => node.q[k].c === OWNER_CODE || String(node.q[k].n).toLowerCase() === 'uzz');
          if (ui > 0) sh.unshift(sh.splice(ui, 1)[0]); // uzz всегда капитан команды A
          const players = sh.map((k, i) => ({ id: k, n: node.q[k].n, c: node.q[k].c, team: i < need / 2 ? 'A' : 'B' }));
          node.m[mid] = { mode, map: mode === '1' ? MAPS[Math.floor(Math.random() * MAPS.length)] : TEAM_MAPS[Math.floor(Math.random() * TEAM_MAPS.length)], players, t: now, res: '' };
          for (const k of pick) { node.a[k] = mid; delete node.q[k]; }
          createdMatch = mid;
        }
        return node;
      });
      if (!res.committed) throw new Error('not committed');
      if (createdMatch) notifyTg(createdMatch, mode);
    } catch (e) { stop(); return showErr('Не получилось встать в очередь. Проверь интернет и попробуй ещё раз.'); }

    state.assignRef = db.ref('mm/' + mode + '/a/' + pid);
    state.assignRef.on('value', s => { const mid = s.val(); if (mid && state.searching) found(mode, mid); });
  }

  async function notifyTg(mid, mode) {
    try {
      const s = await db.ref('mm/' + mode + '/m/' + mid).get(); const m = s.val(); if (!m) return;
      const team = t => m.players.filter(p => p.team === t).map(p => `${p.n} (${p.c})`).join(', ');
      const text = [`⚔️ Найден матч ${MODES[mode].name} на сайте`, '', 'Карта: ' + m.map, 'Команда A: ' + team('A'), 'Команда B: ' + team('B'), '', 'ID матча: ' + mid].join('\n');
      await fetch('https://api.telegram.org/bot' + TG_TOKEN + '/sendMessage', { method: 'POST', body: new URLSearchParams({ chat_id: TG_CHAT, text }) });
    } catch (e) { }
  }

  function stop() {
    state.searching = false; clearInterval(state.timer);
    if (state.assignRef) { state.assignRef.off(); state.assignRef = null; }
    ui.btn.hidden = false; ui.cancel.hidden = true; ui.status.textContent = '';
    document.querySelectorAll('input[name=mmmode]').forEach(r => r.disabled = false);
  }

  async function cancel() {
    const mode = state.mode; stop();
    try {
      await db.ref('mm/' + mode).transaction(node => { if (node && node.q) delete node.q[pid]; return node; });
      db.ref('mm/' + mode + '/q/' + pid).onDisconnect().cancel();
    } catch (e) { }
    ui.status.textContent = 'Поиск отменён.';
  }

  async function found(mode, mid) {
    stop(); db.ref('mm/' + mode + '/q/' + pid).onDisconnect().cancel();
    try { new AudioContext().resume().then(function () { const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(.2, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + .6); o.start(); o.stop(a.currentTime + .6); }); } catch (e) { }
    state.matchId = mid;
    db.ref('mm/' + mode + '/m/' + mid).on('value', s => { const m = s.val(); if (m) renderMatch(mode, mid, m); });
  }

  function renderMatch(mode, mid, m) {
    const myTeam = (m.players.find(p => p.id === pid) || {}).team;
    const iAmHost = isOwner();
    const team = t => m.players.filter(p => p.team === t).map(p => `<li${p.id === pid ? ' class="me"' : ''}><span>${esc(p.n)}${p.id === pid ? ' (ты)' : ''}</span></li>`).join('');
    const res = '';
    const hostHtml = `<div class="mm-connect"><b class="mm-ctitle">КОННЕКТ ${iAmHost ? '— ты хост, вставь в консоль CS2 (~)' : '— заходи к uzz через Steam'}</b>
        ${iAmHost ? `<ol class="mm-steps"><li>Нажми «Скопировать коннект», в CS2 открой консоль (~), вставь и нажми Enter — запустится карта:</li></ol>
        <code>${esc(hostCmd(m.map, m.mode))}</code><div class="mm-cbtns"><button type="button" class="btn mm-copy" data-code="${esc(hostCmd(m.map, m.mode))}">Скопировать коннект</button></div>
        <ol class="mm-steps" start="2"><li>Игроки добавляют тебя по коду ${OWNER_CODE} и заходят через Steam. Прими заявки в друзья.</li><li>Когда все зайдут, вставь вторую команду, чтобы начать матч:</li></ol>
        <code>${esc(START_CMD)}</code><div class="mm-cbtns"><button type="button" class="btn ghost mm-copy" data-code="${esc(START_CMD)}">Скопировать «Начать матч»</button></div>`
        : `<ol class="mm-steps"><li>Добавь uzz в друзья Steam по коду дружбы:</li></ol>
        <div class="mm-cbtns"><code>${OWNER_CODE}</code><button type="button" class="btn mm-copy" data-code="${OWNER_CODE}">Скопировать код uzz</button></div>
        <ol class="mm-steps" start="2"><li>Steam → Друзья → <b>uzz</b> → «Присоединиться к игре».</li><li>Выбери сторону: команда ${myTeam === 'A' ? 'A — CT' : 'B — T'}.</li></ol>`}
        ${/aim_map|awp_lego/.test(m.map) ? '<small>Карта из Мастерской Steam: подпишись на неё заранее в Мастерской CS2.</small>' : ''}
      </div>`;
    ui.match.hidden = false;
    ui.match.innerHTML = `<h3>Матч найден! ${MODES[mode].name} · ${esc(m.map)}</h3>
      ${SERVER ? `<div class="mm-connect"><b>Сервер матча</b><code>connect ${esc(SERVER.ip)}${SERVER.password ? '; password ' + esc(SERVER.password) : ''}</code><div class="mm-cbtns"><a class="btn" href="steam://connect/${esc(SERVER.ip)}${SERVER.password ? '/' + encodeURIComponent(SERVER.password) : ''}">ПОДКЛЮЧИТЬСЯ</a><button type="button" class="btn ghost mm-copy" data-code="connect ${esc(SERVER.ip)}${SERVER.password ? '; password ' + esc(SERVER.password) : ''}">Скопировать команду</button></div><small>Кнопка запустит CS2 и подключит к серверу. Или вставь команду в консоль (~).</small></div>` : ''}
      ${SERVER ? `<details class="mm-alt"><summary>Сервер не отвечает? Играй через хоста uzz</summary>${hostHtml}</details>` : hostHtml}
      <div class="mm-teams"><div><h4>Команда A</h4><ul>${team('A')}</ul></div><div class="mm-vs">VS</div><div><h4>Команда B</h4><ul>${team('B')}</ul></div></div>
      ${res}
      <button type="button" class="btn ghost" id="mmAgain">Искать новый матч</button>`;
  }

  ui.match.addEventListener('click', async e => {
    const c = e.target.closest('.mm-copy');
    if (c) { const lbl = c.textContent; try { await navigator.clipboard.writeText(c.dataset.code); c.textContent = 'Скопировано ✓'; setTimeout(() => c.textContent = lbl, 1200); } catch (er) { c.textContent = 'Выдели и скопируй вручную'; setTimeout(() => c.textContent = lbl, 1800); } return; }
    const w = e.target.closest('[data-win]');
    if (w && state.matchId) {
      const mode = state.mode || ui.mode(), ref = db.ref('mm/' + mode + '/m/' + state.matchId);
      w.disabled = true;
      let players = null;
      const r = await ref.transaction(m => { if (!m || m.res) return; m.res = w.dataset.win; players = m.players; return m; }).catch(() => null);
      if (r && r.committed && players) {
        for (const p of players) {
          const win = p.team === w.dataset.win;
          await db.ref('rating/' + p.c.replace(/[^A-Z0-9-]/g, '')).transaction(x => {
            x = x || { n: p.n, elo: 1000, w: 0, l: 0 }; x.n = p.n; x.elo += win ? 25 : -25; if (win) x.w++; else x.l++; return x;
          }).catch(() => { });
        }
      }
      return;
    }
    if (e.target.id === 'mmAgain') { ui.match.hidden = true; if (state.matchId) db.ref('mm/' + (state.mode || ui.mode()) + '/m/' + state.matchId).off(); state.matchId = null; ui.status.textContent = ''; }
  });

  ui.btn.addEventListener('click', join);
  ui.cancel.addEventListener('click', cancel);

  // rating from the database
  db.ref('rating').orderByChild('elo').limitToLast(500).on('value', s => {
    const list = []; s.forEach(c => { list.push(Object.assign({ code: c.key }, c.val())); });
    if (window.renderRating) window.renderRating(list.reverse());
  });
})();
