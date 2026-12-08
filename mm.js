/* Поиск матча как на FACEIT: очередь 1×1 / 2×2 / 5×5 в Firebase Realtime Database */
(function () {
  const FB_CONFIG = window.FB_CONFIG;
  const SERVER = window.CS_SERVER || null; // {ip:'1.2.3.4:27015', password:'...'}
  const TG_TOKEN = '9060565780:AAG0RrCIYgnyqPT6UIzX4AkSAz4bOGsAqf4', TG_CHAT = '7735769803';
  const MODES = { '1': { need: 2, name: '1×1' }, '2': { need: 4, name: '2×2' }, '5': { need: 10, name: '5×5' } };
  const MAPS = ['aim_map', 'Dust II', 'Mirage', 'awp_lego_2'];
  const STALE = 15 * 60 * 1000;
  const OWNER_CODE = 'AAATS-P8JJ';
  const START_CMD = 'mp_autoteambalance 0; mp_limitteams 0; mp_warmup_end; mp_restartgame 3';
  function hostCmd(map, mode) {
    const id = { 'Dust II': 'de_dust2', 'Mirage': 'de_mirage', 'aim_map': 'aim_map', 'awp_lego_2': 'awp_lego_2' }[map] || 'de_dust2';
    const gm = mode === '5' ? 'game_type 0; game_mode 1' : 'game_type 0; game_mode 2';
    return `sv_lan 0; ${gm}; mp_autoteambalance 0; mp_limitteams 0; mp_warmup_pausetimer 1; map ${id}`;
  }

  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CODE_RE = /^[A-Z0-9]{5}-[A-Z0-9]{4}$/;
  const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } } };

  let pid = store.get('mm_pid');
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); store.set('mm_pid', pid); }

  const ui = {
    mode: () => (document.querySelector('input[name=mmmode]:checked') || {}).value || '1',
    status: $('#mmStatus'), btn: $('#mmBtn'), cancel: $('#mmCancel'), match: $('#mmMatch'), err: $('#mmErr')
  };
  ['mmNick', 'mmCode'].forEach(id => { const v = store.get(id); if (v) $('#' + id).value = v; });
  $('#mmCode').addEventListener('input', e => {
    const i = e.target; if (/[А-Яа-яЁё]/.test(i.value)) return;
    const raw = i.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 9);
    const f = raw.length > 5 ? raw.slice(0, 5) + '-' + raw.slice(5) : raw; if (i.value !== f) i.value = f;
  });
  const showErr = t => { ui.err.textContent = t; ui.err.hidden = !t; };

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
    const nick = $('#mmNick').value.trim(), code = $('#mmCode').value.trim();
    if (!nick || nick.length < 2) return showErr('Напиши ник (от 2 символов)');
    if (/[<>]/.test(nick)) return showErr('В нике нельзя использовать < и >');
    if (/[А-Яа-яЁё]/.test(code)) return showErr('Код дружбы пишется латиницей. Переключи раскладку');
    if (!CODE_RE.test(code)) return showErr('Код дружбы выглядит так: ABCDE-FGHJ');
    store.set('mmNick', nick); store.set('mmCode', code);
    const mode = ui.mode(), need = MODES[mode].need;
    state.mode = mode; state.searching = true; state.t0 = Date.now();
    ui.btn.hidden = true; ui.cancel.hidden = false; ui.match.hidden = true;
    document.querySelectorAll('input[name=mmmode]').forEach(r => r.disabled = true);
    renderSearching(); state.timer = setInterval(renderSearching, 1000);

    const me = { n: nick.slice(0, 20), c: code, t: firebase.database.ServerValue.TIMESTAMP };
    const qRef = db.ref('mm/' + mode + '/q/' + pid);
    qRef.onDisconnect().remove();
    let createdMatch = null;
    try {
      const res = await db.ref('mm/' + mode).transaction(node => {
        node = node || {}; node.q = node.q || {}; node.a = node.a || {}; node.m = node.m || {};
        const now = Date.now();
        for (const k of Object.keys(node.q)) if (now - (node.q[k].t || now) > STALE) delete node.q[k];
        node.q[pid] = { n: me.n, c: me.c, t: now };
        delete node.a[pid];
        const ids = Object.keys(node.q).sort((x, y) => node.q[x].t - node.q[y].t);
        // never put two entries with the same friend code into one match
        const pick = []; const seen = new Set();
        for (const k of ids) { if (seen.has(node.q[k].c)) continue; seen.add(node.q[k].c); pick.push(k); if (pick.length === need) break; }
        createdMatch = null;
        if (pick.length === need) {
          const mid = 'm' + now.toString(36) + Math.random().toString(36).slice(2, 6);
          const sh = pick.slice().sort(() => Math.random() - .5);
          const ui = sh.findIndex(k => node.q[k].c === OWNER_CODE || String(node.q[k].n).toLowerCase() === 'uzz');
          if (ui > 0) sh.unshift(sh.splice(ui, 1)[0]); // uzz всегда капитан команды A
          const players = sh.map((k, i) => ({ id: k, n: node.q[k].n, c: node.q[k].c, team: i < need / 2 ? 'A' : 'B' }));
          node.m[mid] = { mode, map: mode === '1' ? MAPS[Math.floor(Math.random() * 4)] : MAPS[1 + Math.floor(Math.random() * 2)], players, t: now, res: '' };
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
    const capA = m.players.find(p => p.team === 'A');
    const team = t => m.players.filter(p => p.team === t).map(p => `<li${p.id === pid ? ' class="me"' : ''}><span>${esc(p.n)}${p.id === pid ? ' (ты)' : ''}</span><button type="button" class="mm-copy" data-code="${esc(p.c)}" aria-label="Скопировать код ${esc(p.c)}">${esc(p.c)}</button></li>`).join('');
    const res = '';
    ui.match.hidden = false;
    ui.match.innerHTML = `<h3>Матч найден! ${MODES[mode].name} · ${esc(m.map)}</h3>
      ${SERVER ? '' : `<p class="mm-cap">Капитан лобби: <b>${esc(capA.n)}</b>${capA.id === pid ? ' — это ты. Добавь всех по кодам дружбы (Друзья → «Добавить друга»), собери лобби и пригласи игроков.' : '. Он добавит тебя по коду дружбы и пригласит в лобби CS2. Прими заявку в друзья.'}</p>`}
      ${SERVER ? '' : `<div class="mm-connect"><b class="mm-ctitle">КОННЕКТ ${capA.id === pid ? '— ты хост, вставь в консоль CS2 (~)' : '— заходи к ' + esc(capA.n) + ' через Steam'}</b>
        ${capA.id === pid ? `<ol class="mm-steps"><li>Добавь всех игроков в друзья Steam по кодам выше.</li><li>Нажми «Скопировать коннект», в CS2 открой консоль (~), вставь и нажми Enter — запустится карта:</li></ol>
        <code>${esc(hostCmd(m.map, m.mode))}</code><div class="mm-cbtns"><button type="button" class="btn mm-copy" data-code="${esc(hostCmd(m.map, m.mode))}">Скопировать коннект</button></div>
        <ol class="mm-steps" start="3"><li>Когда все зайдут (Steam → Друзья → твой ник → «Присоединиться к игре»), вставь вторую команду, чтобы начать матч:</li></ol>
        <code>${esc(START_CMD)}</code><div class="mm-cbtns"><button type="button" class="btn ghost mm-copy" data-code="${esc(START_CMD)}">Скопировать «Начать матч»</button></div>`
        : `<ol class="mm-steps"><li>Прими заявку в друзья от капитана <b>${esc(capA.n)}</b>.</li><li>Когда он запустит карту: Steam → Друзья → <b>${esc(capA.n)}</b> → «Присоединиться к игре».</li><li>Выбери команду ${myTeam === 'A' ? 'CT' : 'T'} (команда ${myTeam}).</li></ol>`}
        ${/aim_map|awp_lego/.test(m.map) ? '<small>Карта из Мастерской Steam: всем игрокам нужно заранее подписаться на неё в Мастерской CS2.</small>' : ''}
      </div>`}
      <div class="mm-teams"><div><h4>Команда A</h4><ul>${team('A')}</ul></div><div class="mm-vs">VS</div><div><h4>Команда B</h4><ul>${team('B')}</ul></div></div>
      ${SERVER ? `<div class="mm-connect"><b>Сервер матча</b><code>connect ${esc(SERVER.ip)}${SERVER.password ? '; password ' + esc(SERVER.password) : ''}</code><div class="mm-cbtns"><a class="btn" href="steam://connect/${esc(SERVER.ip)}${SERVER.password ? '/' + encodeURIComponent(SERVER.password) : ''}">ПОДКЛЮЧИТЬСЯ</a><button type="button" class="btn ghost mm-copy" data-code="connect ${esc(SERVER.ip)}${SERVER.password ? '; password ' + esc(SERVER.password) : ''}">Скопировать команду</button></div><small>Кнопка запустит CS2 и подключит к серверу. Или вставь команду в консоль (~).</small></div>` : ''}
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
