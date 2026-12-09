/* Скин недели: игроки предлагают свои скины и голосуют (Firebase Realtime Database) */
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } } };
  const WEAPONS = ['AK-47', 'M4A4', 'M4A1-S', 'AWP', 'Desert Eagle', 'USP-S', 'Glock-18', 'Нож', 'Перчатки', 'Другое'];
  const COLORS = { 'AK-47': '#e5383b', 'M4A4': '#4d8df0', 'M4A1-S': '#4d8df0', 'AWP': '#4fd18b', 'Desert Eagle': '#f5c24b', 'USP-S': '#9aa3ad', 'Glock-18': '#f08a2c', 'Нож': '#b16cf0', 'Перчатки': '#b16cf0', 'Другое': '#9aa3ad' };
  const weekKey = () => { const d = new Date(); const j = new Date(d.getFullYear(), 0, 1); return d.getFullYear() + '-' + Math.ceil(((d - j) / 864e5 + j.getDay() + 1) / 7); };

  $('#skW').innerHTML = WEAPONS.map(w => `<option>${esc(w)}</option>`).join('');
  const nick = store.get('skNick'); if (nick) $('#skN').value = nick;
  const msg = (t, ok) => { const m = $('#skMsg'); m.textContent = t; m.className = 'msg ' + (ok ? 'ok' : 'err'); m.hidden = !t; };

  if (!window.firebase || !firebase.apps.length) { $('#skList').innerHTML = '<p class="sub">Раздел временно недоступен.</p>'; return; }
  const db = firebase.database();
  const voted = new Set(JSON.parse(store.get('skVoted') || '[]'));

  $('#skForm').addEventListener('submit', async e => {
    e.preventDefault();
    const n = $('#skN').value.trim(), w = $('#skW').value, s = $('#skS').value.trim();
    if (n.length < 2) return msg('Напиши свой ник (от 2 символов)');
    if (s.length < 2) return msg('Напиши название скина, например Neon Rider');
    if (/[<>]/.test(n + s)) return msg('Нельзя использовать символы < и >');
    const vs = window.VIP && VIP.state(), lim = !vs ? 1 : vs.t === 'lite' ? 3 : 1e9;
    const sent = (store.get('skSent') || '').split('|'), cnt = sent[0] === weekKey() ? (+sent[1] || 1) : 0;
    if (cnt >= lim) return msg(lim === 1 ? 'На этой неделе ты уже предложил скин. Приходи на следующей или возьми ⭐ Лайт / 👑 VIP!' : 'Лимит Лайт — 3 скина в неделю. С 👑 VIP — без лимита.');
    const btn = $('#skBtn'); btn.disabled = true;
    try {
      await db.ref('skins').push({ n: n.slice(0, 20), w, s: s.slice(0, 60), v: 0, t: Date.now(), wk: weekKey() });
      store.set('skNick', n); store.set('skSent', weekKey() + '|' + (cnt + 1));
      $('#skS').value = ''; msg('Скин добавлен! Зови друзей голосовать 🔥', true);
    } catch (er) { msg('Не получилось отправить. Попробуй ещё раз.'); }
    finally { btn.disabled = false; }
  });

  function render(list) {
    const wk = weekKey();
    list = list.filter(x => x.wk === wk).sort((a, b) => b.v - a.v || a.t - b.t).slice(0, 30);
    if (!list.length) { $('#skList').innerHTML = '<p class="sub">Пока никто не предложил скин на этой неделе. Будь первым!</p>'; return; }
    const vs = window.VIP && VIP.state(), adm = vs && vs.t === 'admin';
    $('#skList').innerHTML = list.map((x, i) => {
      const c = COLORS[x.w] || '#9aa3ad', me = voted.has(x.id);
      return `<article class="sk${i === 0 ? ' top' : ''}" style="--c:${c}">
        ${i === 0 ? '<span class="tag">🏆 Скин недели</span>' : `<span class="sk-n">#${i + 1}</span>`}
        <span class="sk-w">${esc(x.w)}</span><b class="sk-s">${esc(x.s)}</b><span class="sk-by">от ${esc(x.n)}</span>
        <button type="button" class="sk-vote${me ? ' on' : ''}" data-id="${esc(x.id)}" ${me ? 'disabled' : ''} aria-label="Голосовать за ${esc(x.w)} | ${esc(x.s)}">❤ ${x.v}</button>
        ${adm ? `<button type="button" class="sk-del" data-del="${esc(x.id)}" title="Удалить (админ)">🗑</button>` : ''}
      </article>`;
    }).join('');
  }

  $('#skList').addEventListener('click', async e => {
    const d = e.target.closest('.sk-del');
    if (d) { const vs = window.VIP && VIP.state(); if (vs && vs.t === 'admin') { d.disabled = true; try { await db.ref('skins/' + d.dataset.del).remove(); } catch (er) { d.disabled = false; } } return; }
    const b = e.target.closest('.sk-vote'); if (!b || voted.has(b.dataset.id)) return;
    b.disabled = true; voted.add(b.dataset.id); store.set('skVoted', JSON.stringify([...voted]));
    try { await db.ref('skins/' + b.dataset.id + '/v').transaction(v => (v || 0) + 1); } catch (er) { }
  });

  db.ref('skins').orderByChild('t').limitToLast(300).on('value', s => {
    const list = []; s.forEach(c => { const v = c.val(); if (v && v.s) list.push(Object.assign({ id: c.key }, v)); });
    render(list);
  });
})();
