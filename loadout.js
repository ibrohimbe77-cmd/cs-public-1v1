/* Мой лоадаут: выбор скинов только для показа на сайте (в игре ничего не меняется) */
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } } };
  const W = [
    ['AK-47', '#e5383b', ['Redline', 'Vulcan', 'Neon Rider', 'Fire Serpent', 'Asiimov', 'Bloodsport', 'Fuel Injector', 'Case Hardened', 'Slate', 'Ice Coaled']],
    ['M4A4', '#4d8df0', ['Howl', 'Asiimov', 'Neo-Noir', 'Desolate Space', 'The Emperor', 'Buzz Kill', 'Temukau', 'In Living Color']],
    ['M4A1-S', '#4d8df0', ['Printstream', 'Hyper Beast', 'Golden Coil', 'Mecha Industries', 'Player Two', 'Decimator', 'Hot Rod']],
    ['AWP', '#4fd18b', ['Dragon Lore', 'Asiimov', 'Hyper Beast', 'Lightning Strike', 'Neo-Noir', 'Wildfire', 'Containment Breach', 'Chromatic Aberration']],
    ['Desert Eagle', '#f5c24b', ['Blaze', 'Printstream', 'Code Red', 'Kumicho Dragon', 'Ocean Drive', 'Mecha Industries']],
    ['USP-S', '#9aa3ad', ['Kill Confirmed', 'Neo-Noir', 'Printstream', 'Orion', 'The Traitor', 'Cortex']],
    ['Glock-18', '#f08a2c', ['Fade', 'Water Elemental', 'Neo-Noir', 'Vogue', 'Gamma Doppler', 'Bullet Queen']],
    ['Нож', '#b16cf0', ['Karambit | Fade', 'Butterfly | Doppler', 'M9 Bayonet | Lore', 'Talon | Marble Fade', 'Skeleton | Crimson Web', 'Bayonet | Tiger Tooth']],
    ['Перчатки', '#b16cf0', ['Sport | Pandora’s Box', 'Driver | King Snake', 'Specialist | Crimson Kimono', 'Moto | Spearmint', 'Hand Wraps | Cobalt Skulls']]
  ];
  let sel = {}; try { sel = JSON.parse(store.get('loSel') || '{}') } catch (e) { }
  $('#loGrid').innerHTML = W.map(([w, c, list], i) => `<div class="lo" style="--c:${c}"><span class="lo-w">${esc(w)}</span><b class="lo-s" id="loS${i}"></b>
    <select data-w="${esc(w)}" data-i="${i}" aria-label="Скин для ${esc(w)}"><option value="">— стандарт —</option>${list.map(s => `<option>${esc(s)}</option>`).join('')}</select></div>`).join('');
  document.querySelectorAll('#loGrid select').forEach(sl => { sl.value = sel[sl.dataset.w] || ''; });
  function draw() {
    W.forEach(([w], i) => { $('#loS' + i).textContent = sel[w] || 'Стандарт'; });
    const items = W.filter(([w]) => sel[w]);
    const nick = store.get('skNick') || 'Игрок';
    const text = `Мой лоадаут на uzz public:\n` + (items.length ? items.map(([w]) => `${w} | ${sel[w]}`).join('\n') : 'пока стандарт') + `\nhttps://ibrohimbe77-cmd.github.io/cs-public-1v1/`;
    $('#loCard').innerHTML = `<h3>Лоадаут ${esc(nick)}</h3>${items.length ? `<ul>${items.map(([w]) => `<li>${esc(w)} | <b>${esc(sel[w])}</b></li>`).join('')}</ul>` : '<p class="sub">Выбери скины выше — здесь появится твой лоадаут.</p>'}
      <div class="row" style="margin-top:0"><button type="button" class="btn" id="loCopy">Скопировать лоадаут</button>${items.length ? '<button type="button" class="btn ghost" id="loSkin">Отправить скин на «Скин недели»</button>' : ''}</div>`;
    $('#loCopy').onclick = async e => { try { await navigator.clipboard.writeText(text); e.target.textContent = 'Скопировано ✓'; } catch (er) { e.target.textContent = 'Не получилось скопировать'; } setTimeout(() => e.target.textContent = 'Скопировать лоадаут', 1500); };
    const sk = $('#loSkin');
    if (sk) sk.onclick = () => { const [w] = items[0]; const wsel = $('#skW'); if (wsel) { const opt = [...wsel.options].find(o => o.value === w) ? w : 'Другое'; wsel.value = opt; } const s = $('#skS'); if (s) s.value = (items[0][0] === 'Нож' || items[0][0] === 'Перчатки') ? sel[w] : sel[w]; location.hash = 'skins'; };
  }
  $('#loGrid').addEventListener('change', e => { const sl = e.target.closest('select'); if (!sl) return; if (sl.value) sel[sl.dataset.w] = sl.value; else delete sel[sl.dataset.w]; store.set('loSel', JSON.stringify(sel)); draw(); });
  draw();
})();
