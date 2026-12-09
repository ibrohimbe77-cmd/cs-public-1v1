/* Мой лоадаут (как в скин ченджере, но только на сайте — в игре ничего не меняется).
   База предметов: ByMykel/CSGO-API (MIT), картинки — со Steam CDN. */
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } } };
  const img = u => /^https:\/\/community\.[a-z.]*steamstatic\.com\/economy\/image\//.test(u || '') ? u : '';
  const ONLY_T = ['Glock-18', 'Tec-9', 'Galil AR', 'AK-47', 'SG 553', 'G3SG1', 'MAC-10', 'Sawed-Off'];
  const ONLY_CT = ['USP-S', 'P2000', 'Five-SeveN', 'FAMAS', 'M4A4', 'M4A1-S', 'AUG', 'SCAR-20', 'MP9', 'MAG-7'];
  const CAT_ORDER = ['Pistols', 'SMGs', 'Rifles', 'Heavy', 'Equipment'];
  const CAT_RU = { Pistols: 'Пистолеты', SMGs: 'ПП', Rifles: 'Винтовки', Heavy: 'Тяжёлое', Equipment: 'Снаряжение' };
  const LVL_C = ['#e8ecef', '#4fd18b', '#4fd18b', '#f5c24b', '#f5c24b', '#f5c24b', '#f5c24b', '#f08a2c', '#f08a2c', '#e5383b'];
  const badge = (l, sz = 64) => { const c = LVL_C[l - 1]; return `<svg width="${sz}" height="${sz}" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2 36 11v18L20 38 4 29V11z" fill="rgba(0,0,0,.45)" stroke="${c}" stroke-width="2.5"/><path d="M20 7 31.5 13.5v13L20 33 8.5 26.5v-13z" fill="${c}" opacity=".16"/>${Array.from({ length: 10 }, (_, i) => `<rect x="${7.5 + i * 2.6}" y="34.6" width="1.9" height="2.6" rx=".6" fill="${i < l ? c : 'rgba(255,255,255,.18)'}"/>`).join('')}<text x="20" y="25" text-anchor="middle" font-family="Russo One,sans-serif" font-size="${l === 10 ? 13 : 15}" fill="${c}">${l}</text></svg>`; };

  let DB = null, side = 'T', slot = null, q = '', shown = 48, kf = '';
  let sel = { T: {}, CT: {}, medal: 0 }; try { sel = Object.assign(sel, JSON.parse(store.get('loSel3') || '{}')) } catch (e) { }
  const save = () => store.set('loSel3', JSON.stringify(sel));
  // Медаль-уровень может выбирать только хозяин сайта (uzz)
  const OWNER = ['p23adrvqsmxez32vn', 'py05gcbzymxez1wvi'].includes(store.get('mm_pid')) || store.get('mm_owner') === '1';
  if (!OWNER && sel.medal) { sel.medal = 0; save(); }

  function weaponsFor(sd) {
    if (!DB) return [];
    return Object.entries(DB.w).filter(([n]) => sd === 'T' ? !ONLY_CT.includes(n) : !ONLY_T.includes(n))
      .sort((a, b) => CAT_ORDER.indexOf(a[1].c) - CAT_ORDER.indexOf(b[1].c) || a[0].localeCompare(b[0]));
  }
  function itemsFor(key) {
    if (!DB) return [];
    if (key === 'knife') return DB.knife; if (key === 'gloves') return DB.gloves;
    if (key === 'agent') return DB.agents[side === 'T' ? 't' : 'ct'];
    return (DB.w[key] || {}).s || [];
  }
  const label = k => ({ knife: 'Нож', gloves: 'Перчатки', agent: 'Агент', medal: 'Медаль' }[k] || k);

  function drawSides() {
    $('#loSides').innerHTML = ['T', 'CT'].map(sd => { const a = sel[sd].agent; return `<button type="button" class="lo-side${sd === side ? ' on' : ''}" data-side="${sd}">
      <b>${sd}</b><span class="lo-ava">${a && img(a.i) ? `<img src="${esc(img(a.i))}" alt="">` : '👤'}</span></button>`; }).join('');
  }
  function slotHtml(key, name, base, round) {
    const s = sel[side][key];
    return `<button type="button" class="ls${round ? ' round' : ''}${slot === key ? ' on' : ''}" data-slot="${esc(key)}" style="--r:${s ? esc(s.r) : 'rgba(255,255,255,.14)'}">
      ${(s && img(s.i)) || img(base) ? `<img src="${esc(img(s ? s.i : base))}" alt="" loading="lazy">` : '<span class="ls-plus">+</span>'}
      <span class="ls-w">${esc(name)}</span>${s ? `<span class="ls-s">${esc(s.n.split(' | ')[1] || s.n.split(' | ')[0])}</span>` : ''}</button>`;
  }
  function drawSlots() {
    const ws = weaponsFor(side); let html = '', cat = '';
    for (const [n, w] of ws) { if (w.c !== cat) { cat = w.c; html += `<h4 class="ls-cat">${esc(CAT_RU[cat] || cat)}</h4>`; } html += slotHtml(n, n, w.b || ((w.s[w.s.length - 1] || {}).i), false); }
    $('#loSlots').innerHTML = DB ? html : '<p class="sub">Загружаю оружие…</p>';
    const m = sel.medal;
    $('#loRound').innerHTML = slotHtml('knife', 'Нож', '', true) + slotHtml('gloves', 'Перчатки', '', true) + slotHtml('agent', 'Агент', '', true) + (!OWNER ? '' :
      `<button type="button" class="ls round${slot === 'medal' ? ' on' : ''}" data-slot="medal" style="--r:${m ? LVL_C[m - 1] : 'rgba(255,255,255,.14)'}">${m ? badge(m, 70) : '<span class="ls-plus">+</span>'}<span class="ls-w">Медаль</span>${m ? `<span class="ls-s">Уровень ${m}</span>` : ''}</button>`);
  }
  function drawPicker() {
    const box = $('#loPicker');
    if (!slot) { box.innerHTML = `<p class="sub">Нажми на любое оружие, нож, перчатки, агента${OWNER ? ' или медаль' : ''} — здесь появятся все варианты.</p>`; return; }
    if (slot === 'medal' && !OWNER) { slot = null; return drawPicker(); }
    if (slot === 'medal') {
      box.innerHTML = `<h3>Медаль — уровень</h3><div class="pk-grid">${Array.from({ length: 10 }, (_, i) => `<button type="button" class="pk${sel.medal === i + 1 ? ' on' : ''}" data-lvl="${i + 1}" style="--r:${LVL_C[i]}">${badge(i + 1, 80)}<span>Уровень ${i + 1}</span></button>`).join('')}</div>`;
      return;
    }
    const all = itemsFor(slot), cur = sel[side][slot] && sel[side][slot].n;
    const typed = slot === 'knife' || slot === 'gloves' || slot === 'agent';
    const typeOf = x => slot === 'agent' ? (x.n.split(' | ')[1] || '') : x.n.split(' | ')[0];
    const types = typed ? [...new Set(all.map(typeOf))].filter(Boolean).sort() : [];
    const list = all.filter(x => (!kf || typeOf(x) === kf) && (!q || x.n.toLowerCase().includes(q)));
    const chips = typed ? `<div class="pk-chips"><button type="button" class="pk-chip${!kf ? ' on' : ''}" data-kf="">Все (${all.length})</button>${types.map(t => `<button type="button" class="pk-chip${kf === t ? ' on' : ''}" data-kf="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : '';
    box.innerHTML = `<div class="pk-head"><h3>${esc(label(slot))} · ${side}</h3><input id="loSearch" type="search" value="${esc(q)}" placeholder="Поиск по названию" aria-label="Поиск"><button type="button" class="btn ghost" data-reset="1">Стандарт</button></div>
      ${chips}<p class="pk-count">Найдено: ${list.length}</p><div class="pk-grid">${list.slice(0, shown).map(x => `<button type="button" class="pk${x.n === cur ? ' on' : ''}" data-i="${all.indexOf(x)}" style="--r:${esc(x.r)}">${img(x.i) ? `<img src="${esc(img(x.i))}" alt="" loading="lazy">` : ''}<span>${esc(x.n.split(' | ')[1] || x.n)}</span>${slot === 'knife' || slot === 'gloves' || slot === 'agent' ? `<small>${esc(x.n.split(' | ')[0])}</small>` : ''}</button>`).join('') || '<p class="sub">Ничего не нашли</p>'}</div>
      ${list.length > shown ? `<div class="row"><button type="button" class="btn ghost" data-more="1">Показать ещё</button><button type="button" class="btn ghost" data-all="1">Показать все (${list.length})</button></div>` : ''}`;
    const inp = $('#loSearch'); if (inp && q) { inp.focus(); inp.setSelectionRange(q.length, q.length); }
  }
  function drawAll() { drawSides(); drawSlots(); drawPicker(); }

  $('#loSides').addEventListener('click', e => { const b = e.target.closest('[data-side]'); if (!b) return; side = b.dataset.side; slot = null; q = ''; drawAll(); });
  $('#loSlots').addEventListener('click', pick); $('#loRound').addEventListener('click', pick);
  function pick(e) { const b = e.target.closest('[data-slot]'); if (!b) return; slot = b.dataset.slot; q = ''; kf = ''; shown = 48; drawAll(); $('#loPicker').scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  $('#loPicker').addEventListener('input', e => { if (e.target.id === 'loSearch') { q = e.target.value.trim().toLowerCase(); shown = 48; drawPicker(); } });
  $('#loPicker').addEventListener('click', e => {
    const lv = e.target.closest('[data-lvl]'); if (lv && OWNER) { sel.medal = +lv.dataset.lvl; save(); drawSlots(); drawPicker(); return; }
    if (e.target.closest('[data-more]')) { shown += 48; drawPicker(); return; }
    if (e.target.closest('[data-all]')) { shown = 99999; drawPicker(); return; }
    const ch = e.target.closest('[data-kf]'); if (ch) { kf = ch.dataset.kf; shown = 48; drawPicker(); return; }
    if (e.target.closest('[data-reset]')) { delete sel[side][slot]; save(); drawAll(); return; }
    const b = e.target.closest('.pk[data-i]'); if (!b) return;
    const x = itemsFor(slot)[+b.dataset.i]; if (!x) return;
    sel[side][slot] = x; save(); drawAll();
  });
  $('#loCopy').addEventListener('click', async e => {
    const lines = ['T', 'CT'].flatMap(sd => Object.entries(sel[sd]).map(([k, v]) => `${sd} · ${label(k)}: ${v.n}`));
    if (OWNER && sel.medal) lines.push('Медаль: уровень ' + sel.medal);
    const text = 'Мой лоадаут на uzz public:\n' + (lines.join('\n') || 'пока стандарт') + '\nhttps://ibrohimbe77-cmd.github.io/cs-public-1v1/';
    try { await navigator.clipboard.writeText(text); e.target.textContent = 'Скопировано ✓'; } catch (er) { e.target.textContent = 'Не получилось'; }
    setTimeout(() => e.target.textContent = 'Скопировать лоадаут', 1500);
  });

  drawAll();
  fetch('skins_all.json?v=1').then(r => r.json()).then(d => { DB = d; drawAll(); }).catch(() => { $('#loSlots').innerHTML = '<p class="sub">Не удалось загрузить скины. Обнови страницу.</p>'; });
})();
