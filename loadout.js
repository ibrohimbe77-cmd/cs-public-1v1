/* Мой лоадаут: выбор скинов с картинками, только для показа на сайте (в игре ничего не меняется).
   Список скинов и ссылки на картинки — из открытой базы ByMykel/CSGO-API (MIT), картинки грузятся со Steam CDN. */
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } } };
  const TABS = [['ak', 'AK-47'], ['m4a4', 'M4A4'], ['m4a1', 'M4A1-S'], ['awp', 'AWP'], ['deagle', 'Desert Eagle'], ['usp', 'USP-S'], ['glock', 'Glock-18'], ['knife', 'Нож'], ['gloves', 'Перчатки']];
  const safeImg = u => /^https:\/\/community\.[a-z.]*steamstatic\.com\/economy\/image\//.test(u) ? u : '';
  let DB = null, tab = 'ak', q = '', shown = 60;
  let sel = {}; try { sel = JSON.parse(store.get('loSel2') || '{}') } catch (e) { }

  $('#loTabs').innerHTML = TABS.map(([k, n]) => `<button type="button" role="tab" data-t="${k}">${esc(n)}</button>`).join('');

  function drawPreview() {
    const items = TABS.filter(([k]) => sel[k]);
    $('#loPreview').innerHTML = TABS.map(([k, n]) => {
      const s = sel[k];
      return `<button type="button" class="lp${k === tab ? ' on' : ''}" data-t="${k}" style="--r:${s ? esc(s.r) : 'rgba(255,255,255,.15)'}">
        ${s && safeImg(s.i) ? `<img src="${esc(safeImg(s.i))}" alt="" loading="lazy">` : '<span class="lp-empty">+</span>'}
        <span class="lp-n">${esc(s ? s.n.split(' | ')[1] || s.n : n)}</span><small>${esc(n)}</small></button>`;
    }).join('');
    const nick = store.get('skNick') || 'Игрок';
    const text = 'Мой лоадаут на uzz public:\n' + (items.length ? items.map(([k]) => sel[k].n).join('\n') : 'пока стандарт') + '\nhttps://ibrohimbe77-cmd.github.io/cs-public-1v1/';
    $('#loCopy').onclick = async e => { try { await navigator.clipboard.writeText(text); e.target.textContent = 'Скопировано ✓'; } catch (er) { e.target.textContent = 'Не получилось'; } setTimeout(() => e.target.textContent = 'Скопировать лоадаут', 1500); };
    $('#loTitle').textContent = 'Лоадаут ' + nick;
  }

  function drawGrid() {
    document.querySelectorAll('#loTabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === tab));
    if (!DB) return;
    const all = DB[tab] || [];
    const list = q ? all.filter(x => x.n.toLowerCase().includes(q)) : all;
    const cur = sel[tab] && sel[tab].n;
    $('#loGrid').innerHTML = (list.length ? list.slice(0, shown).map((x, i) => `<button type="button" class="sc${x.n === cur ? ' on' : ''}" data-i="${all.indexOf(x)}" style="--r:${esc(x.r)}">
        ${safeImg(x.i) ? `<img src="${esc(safeImg(x.i))}" alt="${esc(x.n)}" loading="lazy">` : ''}
        <span>${esc(x.n.split(' | ')[1] || x.n)}</span>${tab === 'knife' || tab === 'gloves' ? `<small>${esc(x.n.split(' | ')[0])}</small>` : ''}</button>`).join('')
      : '<p class="sub">Ничего не нашли</p>');
    $('#loMore').hidden = list.length <= shown;
  }

  $('#loTabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; tab = b.dataset.t; shown = 60; drawGrid(); drawPreview(); });
  $('#loPreview').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; tab = b.dataset.t; shown = 60; drawGrid(); drawPreview(); $('#loGrid').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
  $('#loSearch').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); shown = 60; drawGrid(); });
  $('#loMore').addEventListener('click', () => { shown += 60; drawGrid(); });
  $('#loReset').addEventListener('click', () => { delete sel[tab]; store.set('loSel2', JSON.stringify(sel)); drawGrid(); drawPreview(); });
  $('#loGrid').addEventListener('click', e => {
    const b = e.target.closest('.sc'); if (!b || !DB) return;
    const x = DB[tab][+b.dataset.i]; if (!x) return;
    sel[tab] = x; store.set('loSel2', JSON.stringify(sel)); drawGrid(); drawPreview();
  });

  drawPreview(); drawGrid();
  $('#loGrid').innerHTML = '<p class="sub">Загружаю скины…</p>';
  fetch('skins_db.json?v=1').then(r => r.json()).then(d => { DB = d; drawGrid(); }).catch(() => { $('#loGrid').innerHTML = '<p class="sub">Не удалось загрузить скины. Обнови страницу.</p>'; });
})();
