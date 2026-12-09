/* VIP на сайте: активация кода (коды создаёт uzz в базе vip/<КОД> = {t:'lite'|'vip'|'admin', u: время окончания в мс}) */
(function () {
  const $ = s => document.querySelector(s);
  const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } }, del(k) { try { localStorage.removeItem(k) } catch (e) { } } };
  const NAMES = { lite: '⭐ Лайт', vip: '👑 VIP', admin: '🛡 Админ' };
  function state() { try { const s = JSON.parse(store.get('vipState') || 'null'); if (s && s.u > Date.now()) return s; } catch (e) { } return null; }
  window.VIP = { state, NAMES, badge: () => { const s = state(); return s ? NAMES[s.t] : ''; } };
  const msg = (t, ok) => { const m = $('#vipMsg'); m.textContent = t; m.className = 'msg ' + (ok ? 'ok' : 'err'); m.hidden = !t; };
  function drawStatus() {
    const s = state(), el = $('#vipStatus');
    if (!el) return;
    if (s) { const d = new Date(s.u); el.innerHTML = ''; const b = document.createElement('b'); b.textContent = NAMES[s.t]; el.append('Твой статус: ', b, ` · до ${d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })} ${d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`); }
    else el.textContent = 'Статус: обычный игрок';
  }
  $('#vipForm').addEventListener('submit', async e => {
    e.preventDefault();
    const code = $('#vipCode').value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (code.length < 6) return msg('Введи VIP-код, который прислал uzz');
    if (!window.firebase || !firebase.apps.length) return msg('Сейчас не получилось проверить код. Попробуй позже.');
    $('#vipBtn').disabled = true;
    try {
      const v = (await firebase.database().ref('vip/' + code).get()).val();
      if (!v || !NAMES[v.t]) return msg('Такого кода нет. Проверь, правильно ли вписал.');
      if (!(v.u > Date.now())) return msg('Срок этого кода уже закончился.');
      store.set('vipState', JSON.stringify({ t: v.t, u: v.u, c: code })); drawStatus();
      msg(`Готово! Тебе включён ${NAMES[v.t]} 🎉`, true); $('#vipCode').value = '';
    } catch (er) { msg('Не получилось проверить код. Попробуй ещё раз.'); }
    finally { $('#vipBtn').disabled = false; }
  });
  document.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => {
    const r = document.querySelector(`input[name=kind][value="${b.dataset.buy}"]`); if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
  }));
  drawStatus(); setInterval(drawStatus, 60000);
})();
