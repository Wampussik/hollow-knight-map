'use strict';
/* Данные приходят из pins.js: MAP, CATEGORIES, PINS.
   PINS: [cat, name, icon, x, y] — где x,y уже в пикселях map.webp. */

const viewport = document.getElementById('viewport');
const world    = document.getElementById('world');
const pinsLayer = document.getElementById('pins');
const legendEl = document.getElementById('legend');
const tooltip  = document.getElementById('tooltip');

// Порядок групп в легенде
const GROUP_ORDER = ['Перемещение','Ключевые точки','Собираемое','Предметы','Реликвии','Встречи','Персонажи','Мечтатели'];

// --- Прогресс (собранное) ---------------------------------------------------
const LS_KEY = 'hk-hallownest-progress-v1';
function loadCollected(){
  try { return new Set(JSON.parse(localStorage.getItem(LS_KEY) || '[]')); }
  catch(e){ return new Set(); }
}
function saveCollected(){
  try { localStorage.setItem(LS_KEY, JSON.stringify([...collected])); } catch(e){}
}
const collected = loadCollected();

// --- Пользовательские метки -------------------------------------------------
const LS_USER_KEY = 'hk-user-pins-v1';
const USER_SYMBOLS = ['★','⚑','❓','❗','●','◆','▲','♥','☠','⚔','✚','✖'];
const USER_COLORS  = ['#e06c6c','#e0a84e','#e8d24e','#7fd07f','#7fb4d6','#b48fd6','#e7ecf5'];
function loadUserPins(){
  try { const a = JSON.parse(localStorage.getItem(LS_USER_KEY) || '[]'); return Array.isArray(a) ? a : []; }
  catch(e){ return []; }
}
function saveUserPins(){
  try { localStorage.setItem(LS_USER_KEY, JSON.stringify(userPins)); } catch(e){}
}
let userPins = loadUserPins();  // [{ id, name, symbol, color, x, y }]
// Инкрементный счётчик id (Date.now/Math.random не используем — нужен детерминизм)
let userSeq = userPins.reduce((m, p)=>{
  const n = parseInt(String(p.id).replace(/^user_/, ''), 10);
  return isFinite(n) && n > m ? n : m;
}, 0);
function nextUserId(){ return 'user_' + (++userSeq); }

// --- Счётчики массовых предметов из сейва (карта vs сейв) --------------------
const LS_SAVE_KEY = 'hk-save-stats-v1';
function loadSaveStats(){ try { return JSON.parse(localStorage.getItem(LS_SAVE_KEY) || 'null'); } catch(e){ return null; } }
function saveSaveStats(){ try { localStorage.setItem(LS_SAVE_KEY, JSON.stringify(saveStats)); } catch(e){} }
let saveStats = loadSaveStats(); // { counts: { catId: N, ... }, completion: number } | null

// Полный playerData последнего импортированного сейва (для блока «Статистика сейва»)
const LS_SAVE_PD = 'hk-save-pd-v1';
function loadSavePd(){ try { return JSON.parse(localStorage.getItem(LS_SAVE_PD) || 'null'); } catch(e){ return null; } }
function saveSavePd(){ try { localStorage.setItem(LS_SAVE_PD, JSON.stringify(savePd)); } catch(e){} }
let savePd = loadSavePd(); // объект playerData | null

// sceneData последнего сейва (обрезанный) — для разделов гео-камней/сундуков/секретов и т.п.
const LS_SAVE_SD = 'hk-save-sd-v1';
function loadSaveSd(){ try { return JSON.parse(localStorage.getItem(LS_SAVE_SD) || 'null'); } catch(e){ return null; } }
function saveSaveSd(){ try { localStorage.setItem(LS_SAVE_SD, JSON.stringify(saveSd)); } catch(e){} }
let saveSd = loadSaveSd(); // { persistentBoolItems, geoRocks } | null

// --- Состояние вида ---------------------------------------------------------
let scale = 1, panX = 0, panY = 0;
let minScale = 0.05, maxScale = 4;
const active = new Set(Object.keys(CATEGORIES)); // включённые (видимые) категории
active.add('user'); // категория пользовательских меток

function applyTransform(){
  world.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
  repositionPins();
}

// Пины живут в отдельном НЕмасштабируемом слое; их экранные позиции считаем вручную.
// Так иконка всегда растрируется в экранном размере и остаётся чёткой на любом зуме.
function repositionPins(){
  for (const p of pinData){
    const sx = panX + p.x * scale;
    const sy = panY + p.y * scale;
    p.el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%)`;
  }
}
function fit(){
  const vw = viewport.clientWidth, vh = viewport.clientHeight;
  const pad = 40;
  const sx = (vw - pad*2) / MAP.w, sy = (vh - pad*2) / MAP.h;
  scale = Math.min(sx, sy);
  minScale = scale * 0.6;
  panX = (vw - MAP.w * scale) / 2;
  panY = (vh - MAP.h * scale) / 2;
  applyTransform();
}
function zoomAt(cx, cy, factor){
  const ns = Math.min(maxScale, Math.max(minScale, scale * factor));
  if (ns === scale) return;
  const wx = (cx - panX) / scale, wy = (cy - panY) / scale;
  scale = ns;
  panX = cx - wx * scale;
  panY = cy - wy * scale;
  applyTransform();
}

// --- Создание пинов ---------------------------------------------------------
const pinData = [];              // { el, id, cat }
const idSeen = {};
function makeId(cat, x, y){
  const base = `${cat}_${x}_${y}`;
  const n = (idSeen[base] = (idSeen[base] || 0) + 1);
  return n > 1 ? `${base}#${n}` : base;
}
function buildPins(){
  const frag = document.createDocumentFragment();
  for (let i = 0; i < PINS.length; i++){
    const [cat, name, icon, x, y] = PINS[i];
    const id = makeId(cat, x, y);
    const el = document.createElement('div');
    el.className = 'pin';
    el.dataset.cat = cat;
    el.dataset.name = name;
    el.dataset.id = id;
    if (collected.has(id)) el.classList.add('done');
    const im = document.createElement('img');
    im.src = icon; im.alt = name; im.loading = 'lazy'; im.draggable = false;
    el.appendChild(im);
    frag.appendChild(el);
    const slug = icon.split('/').pop().replace(/\.png$/i, '');
    pinData.push({ el, id, cat, x, y, slug });
  }
  pinsLayer.appendChild(frag);
}

// --- Пользовательские метки: рендер -----------------------------------------
function createUserPinEl(up){
  const el = document.createElement('div');
  el.className = 'pin user';
  el.dataset.cat = 'user';
  el.dataset.user = '1';
  el.dataset.id = up.id;
  el.dataset.name = up.name;
  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.textContent = up.symbol;
  badge.style.color = up.color;
  el.appendChild(badge);
  pinsLayer.appendChild(el);
  const rec = { el, id: up.id, cat: 'user', x: up.x, y: up.y, user: true, ref: up };
  pinData.push(rec);
  el.classList.toggle('hidden', !active.has('user'));
  return rec;
}
function buildUserPins(){
  for (const up of userPins) createUserPinEl(up);
}
function findPinRec(id){ return pinData.find(p => p.id === id); }

function refreshVisibility(){
  for (const p of pinData){
    p.el.classList.toggle('hidden', !active.has(p.cat));
  }
}

// Отметить/снять «собрано»
function toggleCollected(id){
  const p = pinData.find(p => p.id === id);
  if (!p) return;
  if (collected.has(id)){ collected.delete(id); p.el.classList.remove('done'); }
  else { collected.add(id); p.el.classList.add('done'); }
  saveCollected();
  updateProgress();
}

// --- Прогресс: подсчёт и отрисовка -----------------------------------------
const rowRefs = {}; // cat -> { cnt, bar, row }
function updateProgress(){
  const doneByCat = {}; let total = 0, done = 0;
  for (const p of pinData){
    if (p.user) continue; // свои метки не влияют на прогресс
    total++;
    doneByCat[p.cat] = doneByCat[p.cat] || { d:0, t:0 };
    doneByCat[p.cat].t++;
    if (collected.has(p.id)){ done++; doneByCat[p.cat].d++; }
  }
  // общий бар
  const pct = total ? Math.round(done / total * 100) : 0;
  document.getElementById('progText').textContent = `${done} / ${total}`;
  document.getElementById('progPct').textContent = pct + '%';
  document.getElementById('progFill').style.width = pct + '%';
  // по категориям
  for (const cat of Object.keys(rowRefs)){
    const s = doneByCat[cat] || { d:0, t:0 };
    const r = rowRefs[cat];
    r.cnt.textContent = `${s.d}/${s.t}`;
    const cpct = s.t ? (s.d / s.t * 100) : 0;
    r.bar.style.width = cpct + '%';
    r.row.classList.toggle('complete', s.t > 0 && s.d === s.t);
    // Бейдж «сейв: N» для массовых категорий
    if (r.save){
      const sv = (saveStats && saveStats.counts) ? saveStats.counts[cat] : undefined;
      if (sv == null){
        r.save.hidden = true;
      } else {
        r.save.hidden = false;
        r.save.textContent = 'сейв: ' + sv;
        r.save.classList.toggle('mismatch', sv !== s.d); // расхождение с отметками карты
      }
    }
  }
}

// --- Легенда ----------------------------------------------------------------
function buildLegend(){
  const byGroup = {};
  for (const [id, c] of Object.entries(CATEGORIES)){
    (byGroup[c.group] = byGroup[c.group] || []).push([id, c]);
  }
  const groups = Object.keys(byGroup).sort((a,b)=>{
    const ia = GROUP_ORDER.indexOf(a), ib = GROUP_ORDER.indexOf(b);
    return (ia<0?99:ia) - (ib<0?99:ib);
  });
  for (const g of groups){
    const wrap = document.createElement('div'); wrap.className = 'grp';
    const t = document.createElement('div'); t.className = 'grp-title'; t.textContent = g;
    wrap.appendChild(t);
    byGroup[g].sort((a,b)=> b[1].count - a[1].count);
    for (const [id, c] of byGroup[g]){
      const row = document.createElement('div');
      row.className = 'cat on';
      row.dataset.cat = id;
      row.innerHTML =
        `<span class="box" title="Показать/скрыть на карте"></span>` +
        `<img src="${c.icon}" alt="">` +
        `<span class="name">${c.label}</span>` +
        `<span class="cnt">0/${c.count}</span>` +
        `<span class="savecnt" hidden></span>` +
        `<span class="catbar"><i></i></span>`;
      // клик по чекбоксу/иконке/названию — переключить видимость
      row.addEventListener('click', ()=> toggleCat(id, row));
      wrap.appendChild(row);
      rowRefs[id] = { row, cnt: row.querySelector('.cnt'), bar: row.querySelector('.catbar > i'), save: row.querySelector('.savecnt') };
    }
    legendEl.appendChild(wrap);
  }
  buildUserLegend();
}

// Отдельный блок легенды для пользовательских меток (счётчик динамический)
let userCntEl = null, userRow = null;
function buildUserLegend(){
  const wrap = document.createElement('div'); wrap.className = 'grp';
  const t = document.createElement('div'); t.className = 'grp-title'; t.textContent = 'Мои метки';
  wrap.appendChild(t);
  const row = document.createElement('div');
  row.className = 'cat on';
  row.dataset.cat = 'user';
  row.innerHTML =
    `<span class="box" title="Показать/скрыть на карте"></span>` +
    `<span style="width:22px;flex:0 0 22px;text-align:center;font-size:16px">📌</span>` +
    `<span class="name">Мои метки</span>` +
    `<span class="cnt">0</span>`;
  row.addEventListener('click', ()=> toggleCat('user', row));
  wrap.appendChild(row);
  legendEl.appendChild(wrap);
  userCntEl = row.querySelector('.cnt');
  userRow = row;
  refreshUserCount();
}
function refreshUserCount(){
  if (userCntEl) userCntEl.textContent = String(userPins.length);
}

function toggleCat(id, row){
  if (active.has(id)){ active.delete(id); row.classList.remove('on'); row.classList.add('off'); }
  else { active.add(id); row.classList.add('on'); row.classList.remove('off'); }
  refreshVisibility();
}
function setAll(on){
  const rows = Object.keys(rowRefs).map(id => [id, rowRefs[id].row]);
  if (userRow) rows.push(['user', userRow]);
  for (const [id, row] of rows){
    if (on){ active.add(id); row.classList.add('on'); row.classList.remove('off'); }
    else { active.delete(id); row.classList.remove('on'); row.classList.add('off'); }
  }
  refreshVisibility();
}

// --- Пан / зум / клик по пину ----------------------------------------------
let dragging = false, moved = false, lastX = 0, lastY = 0, pointerId = null, downPin = null;
let addMode = false;         // режим «Добавить метку»
let draggingUserPin = null;  // rec перетаскиваемой пользовательской метки

// Экран → мир (пиксели map.webp)
function screenToWorld(clientX, clientY){
  const rect = viewport.getBoundingClientRect();
  return { x: (clientX - rect.left - panX) / scale, y: (clientY - rect.top - panY) / scale };
}

viewport.addEventListener('pointerdown', e=>{
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  e.preventDefault(); // не даём браузеру начать нативный drag картинки/выделение
  dragging = true; moved = false; lastX = e.clientX; lastY = e.clientY; pointerId = e.pointerId;
  downPin = e.target.closest('.pin');
  // Пользовательскую метку тащим саму, а не панорамируем карту
  draggingUserPin = (downPin && downPin.dataset.user) ? findPinRec(downPin.dataset.id) : null;
  viewport.setPointerCapture(pointerId);
  viewport.classList.add('grabbing');
});
// Полностью отключаем нативное перетаскивание (ghost-image) внутри карты
viewport.addEventListener('dragstart', e=> e.preventDefault());
viewport.addEventListener('pointermove', e=>{
  if (!dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
  if (draggingUserPin){
    const w = screenToWorld(e.clientX, e.clientY);
    draggingUserPin.x = w.x; draggingUserPin.y = w.y;
    repositionPins();
  } else {
    panX += dx; panY += dy;
    applyTransform();
  }
  lastX = e.clientX; lastY = e.clientY;
});
function endDrag(e){
  if (!dragging) return;
  dragging = false;
  viewport.classList.remove('grabbing');
  const wasDrag = draggingUserPin; draggingUserPin = null;
  if (wasDrag){
    if (moved){ // сохранить новую позицию метки
      wasDrag.ref.x = wasDrag.x; wasDrag.ref.y = wasDrag.y; saveUserPins();
    } else { // клик без движения — редактировать
      openUserPinForm(wasDrag.ref);
    }
    downPin = null; return;
  }
  if (!moved && downPin && downPin.classList.contains('pin')){
    // Клик без перетаскивания по обычному пину — отметить собранным
    toggleCollected(downPin.dataset.id);
    if (tooltip.classList.contains('show')) refreshTooltip(downPin);
  } else if (!moved && !downPin && addMode){
    // Клик по пустой карте в режиме добавления — новая метка
    const w = screenToWorld(e.clientX, e.clientY);
    openUserPinForm(null, w.x, w.y);
  }
  downPin = null;
}
viewport.addEventListener('pointerup', endDrag);
viewport.addEventListener('pointercancel', endDrag);

viewport.addEventListener('wheel', e=>{
  e.preventDefault();
  const rect = viewport.getBoundingClientRect();
  const factor = e.deltaY < 0 ? 1.16 : 1/1.16;
  zoomAt(e.clientX - rect.left, e.clientY - rect.top, factor);
}, { passive:false });

viewport.addEventListener('dblclick', e=>{
  if (e.target.closest('.pin')) return; // по пину не зумим
  const rect = viewport.getBoundingClientRect();
  zoomAt(e.clientX - rect.left, e.clientY - rect.top, 1.6);
});

// --- Подсказки при наведении -----------------------------------------------
function refreshTooltip(pin){
  if (pin.dataset.user){
    tooltip.innerHTML = pin.dataset.name +
      `<span class="tip-state">клик — изменить · тащить — переместить</span>`;
    return;
  }
  const done = pin.classList.contains('done');
  tooltip.innerHTML = pin.dataset.name +
    `<span class="tip-state">${done ? '✓ собрано' : 'клик — отметить'}</span>`;
}
pinsLayer.addEventListener('pointerover', e=>{
  const pin = e.target.closest('.pin');
  if (!pin) return;
  refreshTooltip(pin);
  tooltip.classList.add('show');
});
pinsLayer.addEventListener('pointermove', e=>{
  if (!tooltip.classList.contains('show')) return;
  tooltip.style.left = e.clientX + 'px';
  tooltip.style.top  = e.clientY + 'px';
});
pinsLayer.addEventListener('pointerout', e=>{
  if (e.target.closest('.pin')) tooltip.classList.remove('show');
});

// --- Форма пользовательской метки ------------------------------------------
const userModal = document.getElementById('userModal');
const umName   = document.getElementById('umName');
const umSymsEl = document.getElementById('umSyms');
const umColorsEl = document.getElementById('umColors');
const umTitle  = document.getElementById('umTitle');
const umDelete = document.getElementById('umDelete');
let umCtx = null;            // { editing (ref|null), x, y }
let umSymbol = USER_SYMBOLS[0], umColor = USER_COLORS[0];

// Разовое построение выбора символов и цветов
for (const s of USER_SYMBOLS){
  const b = document.createElement('div');
  b.className = 'um-sym'; b.textContent = s; b.dataset.sym = s;
  b.addEventListener('click', ()=> selectSym(s));
  umSymsEl.appendChild(b);
}
for (const c of USER_COLORS){
  const b = document.createElement('div');
  b.className = 'um-color'; b.style.background = c; b.dataset.color = c;
  b.addEventListener('click', ()=> selectColor(c));
  umColorsEl.appendChild(b);
}
function selectSym(s){
  umSymbol = s;
  for (const el of umSymsEl.children) el.classList.toggle('selected', el.dataset.sym === s);
}
function selectColor(c){
  umColor = c;
  for (const el of umColorsEl.children) el.classList.toggle('selected', el.dataset.color === c);
}

function openUserPinForm(editing, x, y){
  umCtx = { editing: editing || null, x, y };
  if (editing){
    umTitle.textContent = 'Метка';
    umName.value = editing.name;
    selectSym(USER_SYMBOLS.includes(editing.symbol) ? editing.symbol : USER_SYMBOLS[0]);
    selectColor(USER_COLORS.includes(editing.color) ? editing.color : USER_COLORS[0]);
    umDelete.style.display = '';
  } else {
    umTitle.textContent = 'Новая метка';
    umName.value = '';
    selectSym(USER_SYMBOLS[0]);
    selectColor(USER_COLORS[0]);
    umDelete.style.display = 'none';
  }
  userModal.classList.add('show');
  setTimeout(()=> umName.focus(), 0);
}
function closeUserPinForm(){
  userModal.classList.remove('show');
  umCtx = null;
}
function saveUserPinForm(){
  if (!umCtx) return;
  const name = umName.value.trim() || 'Метка';
  if (umCtx.editing){
    const up = umCtx.editing;
    up.name = name; up.symbol = umSymbol; up.color = umColor;
    const rec = findPinRec(up.id);
    if (rec){
      rec.el.dataset.name = name;
      const badge = rec.el.querySelector('.badge');
      badge.textContent = umSymbol; badge.style.color = umColor;
    }
  } else {
    const up = { id: nextUserId(), name, symbol: umSymbol, color: umColor, x: umCtx.x, y: umCtx.y };
    userPins.push(up);
    createUserPinEl(up);
    repositionPins();
    setAddMode(false);
  }
  saveUserPins();
  refreshUserCount();
  closeUserPinForm();
}
function deleteUserPin(){
  if (!umCtx || !umCtx.editing) return;
  if (!confirm('Удалить эту метку?')) return;
  const up = umCtx.editing;
  const i = pinData.findIndex(p => p.id === up.id);
  if (i >= 0){ pinData[i].el.remove(); pinData.splice(i, 1); }
  userPins = userPins.filter(p => p.id !== up.id);
  saveUserPins();
  refreshUserCount();
  closeUserPinForm();
}
document.getElementById('umSave').addEventListener('click', saveUserPinForm);
document.getElementById('umCancel').addEventListener('click', closeUserPinForm);
umDelete.addEventListener('click', deleteUserPin);
umName.addEventListener('keydown', e=>{
  if (e.key === 'Enter'){ e.preventDefault(); saveUserPinForm(); }
});
userModal.addEventListener('keydown', e=>{
  if (e.key === 'Escape'){ e.preventDefault(); closeUserPinForm(); }
});
userModal.addEventListener('pointerdown', e=>{
  if (e.target === userModal) closeUserPinForm(); // клик по затемнению
});

// Режим добавления метки
const btnAddPin = document.getElementById('addPin');
function setAddMode(on){
  addMode = on;
  document.body.classList.toggle('adding', on);
  btnAddPin.classList.toggle('active', on);
}
btnAddPin.addEventListener('click', ()=> setAddMode(!addMode));

// --- Кнопки -----------------------------------------------------------------
function centerZoom(factor){ zoomAt(viewport.clientWidth/2, viewport.clientHeight/2, factor); }
document.getElementById('zin').addEventListener('click', ()=>centerZoom(1.3));
document.getElementById('zout').addEventListener('click', ()=>centerZoom(1/1.3));
document.getElementById('zreset').addEventListener('click', fit);
document.getElementById('showAll').addEventListener('click', ()=>setAll(true));
document.getElementById('hideAll').addEventListener('click', ()=>setAll(false));
document.getElementById('toggleSide').addEventListener('click', ()=>{
  document.getElementById('sidebar').classList.toggle('collapsed');
});

// Скрыть собранное
const btnHideDone = document.getElementById('hideDone');
btnHideDone.addEventListener('click', ()=>{
  document.body.classList.toggle('hide-done');
  btnHideDone.classList.toggle('active', document.body.classList.contains('hide-done'));
  btnHideDone.textContent = document.body.classList.contains('hide-done') ? 'Показать собранное' : 'Скрыть собранное';
});

// Сброс прогресса
document.getElementById('resetProg').addEventListener('click', ()=>{
  if (!collected.size){ return; }
  if (!confirm('Сбросить весь прогресс? Отметки о собранном будут удалены.')) return;
  collected.clear(); saveCollected();
  for (const p of pinData) p.el.classList.remove('done');
  updateProgress();
});

// Экспорт прогресса в файл
document.getElementById('exportProg').addEventListener('click', ()=>{
  const data = JSON.stringify({ app:'hollownest-map', v:1, collected:[...collected], userPins });
  const blob = new Blob([data], { type:'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'hollownest-progress.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=> URL.revokeObjectURL(a.href), 2000);
});

// Импорт прогресса из файла
const fileInput = document.getElementById('importFile');
document.getElementById('importProg').addEventListener('click', ()=> fileInput.click());
fileInput.addEventListener('change', ()=>{
  const f = fileInput.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = ()=>{
    try {
      const obj = JSON.parse(rd.result);
      const list = Array.isArray(obj) ? obj : (obj.collected || []);
      collected.clear();
      for (const id of list) collected.add(id);
      saveCollected();
      for (const p of pinData) p.el.classList.toggle('done', collected.has(p.id));
      updateProgress();
      // Пользовательские метки (если есть в файле) — заменяем целиком
      let umCount = 0;
      if (!Array.isArray(obj) && Array.isArray(obj.userPins)){
        for (let i = pinData.length - 1; i >= 0; i--){
          if (pinData[i].user){ pinData[i].el.remove(); pinData.splice(i, 1); }
        }
        userPins = obj.userPins;
        userSeq = userPins.reduce((m, p)=>{
          const n = parseInt(String(p.id).replace(/^user_/, ''), 10);
          return isFinite(n) && n > m ? n : m;
        }, 0);
        buildUserPins();
        repositionPins();
        saveUserPins();
        refreshUserCount();
        umCount = userPins.length;
      }
      alert(`Импортировано отметок: ${collected.size}` + (umCount ? `, меток: ${umCount}` : ''));
    } catch(e){ alert('Не удалось прочитать файл прогресса.'); }
    fileInput.value = '';
  };
  rd.readAsText(f);
});

// --- Импорт прогресса из сейва Hollow Knight -------------------------------
// Номера амулетов в сейве (gotCharm_N) по slug иконки
const CHARM_NO = {
  Soul_Catcher:20, Soul_Eater:21, Dashmaster:31, Thorns_of_Agony:12, Fury_of_the_Fallen:6,
  Spell_Twister:33, Quick_Slash:32, Mark_of_Pride:13, Baldur_Shell:5, Flukenest:11,
  Defenders_Crest:10, Glowing_Womb:22, Deep_Focus:34, Lifeblood_Core:9, Jonis_Blessing:27,
  Hiveblood:29, Spore_Shroom:17, Sharp_Shadow:16, Shape_of_Unn:28, Dreamshield:38, Weaversong:39,
};
const ABILITY_FLAG = {
  Mothwing_Cloak:'hasDash', Mantis_Claw:'hasWalljump', Crystal_Heart:'hasSuperDash',
  Monarch_Wings:'hasDoubleJump', Ismas_Tear:'hasAcidArmour', Shade_Cloak:'hasShadowDash',
};

// Суммарные счётчики массовых предметов из сейва по категориям карты.
// Каждая функция берёт playerData (pd) и возвращает число собранного в игре.
const SAVE_CAT_COUNT = {
  Grubmap:    pd => pd.grubsCollected || 0,                                            // грабы
  Journalmap: pd => (pd.trinket1||0) + (pd.soldTrinket1||0),                           // дневники странника
  Sealmap:    pd => (pd.trinket2||0) + (pd.soldTrinket2||0),                           // печати Халлоунеста
  Idolmap:    pd => (pd.trinket3||0) + (pd.soldTrinket3||0),                           // идолы короля
  Arcanemap:  pd => (pd.trinket4||0) + (pd.soldTrinket4||0),                           // тайные яйца
  Maskmap:    pd => Math.max(0,(pd.maxHealthBase||5)-5)*4 + (pd.heartPieces||0),       // осколки масок
  Vesselmapi: pd => Math.floor((pd.MPReserveMax||0)/33)*3 + (pd.vesselFragments||0),   // фрагменты сосудов
  Oremap:     pd => (pd.ore||0) + [0,0,1,3,6][pd.nailSmithUpgrades||0],                // бледная руда (в наличии + потрачено на гвоздь)
};

// --- Полный разбор сейва (блок «Статистика сейва») --------------------------
// Хелперы: b() — булево поле; anyB() — первое существующее из списка имён (схема
// сейва между версиями/сборками расходится); n() — числовое поле.
function computeSaveReport(pd, sd){
  const has = k => pd[k] !== undefined;
  const b = k => !!pd[k];
  // первое ОПРЕДЕЛЁННОЕ поле из списка; вернёт {ok, known}
  const anyB = (...keys) => {
    for (const k of keys) if (has(k)) return { ok: !!pd[k], known: true };
    return { ok: false, known: false };
  };
  const n = (k, d=0) => (typeof pd[k] === 'number' ? pd[k] : d);
  const item = (name, res, wiki) => ({ name, ok: !!(res && res.ok), known: !res || res.known !== false, wiki });
  const grp = (label, items, wiki) => {
    const known = items.filter(i => i.known !== false);
    return { label, items, done: known.filter(i => i.ok).length, total: known.length, wiki };
  };
  // строка-счётчик без раскрывашки (нет поимённых данных)
  const row = (label, done, total, known, wiki) => ({ label, done, total, items: null, known, wiki });

  // Ресурсы/статус
  const masks = n('maxHealthBase', 5);
  const vessels = Math.floor(n('MPReserveMax') / 33);
  const status = {
    completion: n('completionPercentage'),
    playTime: n('playTime'),
    version: pd.version || '—',
    geo: n('geo'),
    masks, vessels,
    notches: n('charmSlots'), notchesFilled: n('charmSlotsFilled'),
    nailDamage: n('nailDamage'),
    essence: n('dreamOrbs'),
  };

  const groups = [];

  // Амулеты (40) — поимённый список с галочками и вики-ссылками
  const CHARM_NAMES = [
    ['Загребущий рой','Gathering_Swarm'],['Капризный компас','Wayward_Compass'],['Песнь гусеничек','Grubsong'],
    ['Крепкий панцирь','Stalwart_Shell'],['Панцирь бальдра','Baldur_Shell'],['Ярость павшего','Fury_of_the_Fallen'],
    ['Быстрый фокус','Quick_Focus'],['Живительное сердце','Lifeblood_Heart'],['Живительное ядро','Lifeblood_Core'],
    ['Герб защитника',"Defender's_Crest"],['Тремогнездо','Flukenest'],['Колючки страданий','Thorns_of_Agony'],
    ['Метка гордости','Mark_of_Pride'],['Непоколебимое тело','Steady_Body'],['Тяжёлый выпад','Heavy_Blow'],
    ['Пронизывающая тень','Sharp_Shadow'],['Споровый гриб','Spore_Shroom'],['Длинный гвоздь','Longnail'],
    ['Шаманский камень','Shaman_Stone'],['Ловец душ','Soul_Catcher'],['Пожиратель душ','Soul_Eater'],
    ['Пылающее чрево','Glowing_Womb'],['Хрупкое сердце','Fragile_Heart'],['Хрупкая жадность','Fragile_Greed'],
    ['Хрупкая сила','Fragile_Strength'],['Ореол мастера гвоздя',"Nailmaster's_Glory"],['Благословение Джони',"Joni's_Blessing"],
    ['Облик Унн','Shape_of_Unn'],['Кровь Улья','Hiveblood'],['Повелитель грёз','Dream_Wielder'],
    ['Трюкач','Dashmaster'],['Быстрый удар','Quick_Slash'],['Искажатель заклинаний','Spell_Twister'],
    ['Глубокий фокус','Deep_Focus'],['Элегия куколки',"Grubberfly's_Elegy"],['Душа Короля','Kingsoul'],
    ['Ловкач','Sprintmaster'],['Щит грёз','Dreamshield'],['Песнь ткача','Weaversong'],['Мрачное дитя','Grimmchild'],
  ];
  const charmItems = CHARM_NAMES.map(([ru, wiki], idx) => {
    const k = 'gotCharm_' + (idx + 1);
    return item(ru, { ok: b(k), known: has(k) }, wiki);
  });
  groups.push(grp('Амулеты', charmItems, 'Category:Charms'));

  // Способности (6) + Тавро Короля
  groups.push(grp('Способности', [
    item('Накидка мотылька', anyB('hasDash'), 'Mothwing_Cloak'),
    item('Клешня богомола', anyB('hasWalljump'), 'Mantis_Claw'),
    item('Кристальное сердце', anyB('hasSuperDash'), 'Crystal_Heart'),
    item('Монаршие крылья', anyB('hasDoubleJump'), 'Monarch_Wings'),
    item('Слеза Измы', anyB('hasAcidArmour'), "Isma's_Tear"),
    item('Теневая накидка', anyB('hasShadowDash'), 'Shade_Cloak'),
    item('Тавро Короля', anyB('hasKingsBrand'), "King's_Brand"),
  ]));

  // Заклинания (6 уровней)
  const spellLvl = (base, lvl) => ({ ok: n(base) >= lvl, known: has(base) });
  groups.push(grp('Заклинания', [
    item('Мстительный дух', spellLvl('fireballLevel', 1), 'Vengeful_Spirit'),
    item('Душа тени', spellLvl('fireballLevel', 2), 'Shade_Soul'),
    item('Опустошающее погружение', spellLvl('quakeLevel', 1), 'Desolate_Dive'),
    item('Нисходящая тьма', spellLvl('quakeLevel', 2), 'Descending_Dark'),
    item('Вопящие призраки', spellLvl('screamLevel', 1), 'Howling_Wraiths'),
    item('Крик Бездны', spellLvl('screamLevel', 2), 'Abyss_Shriek'),
  ]));

  // Нейл-арты (3)
  groups.push(grp('Нейл-арты', [
    item('Великий удар', anyB('hasUpwardSlash', 'hasGreatSlash'), 'Great_Slash'),
    item('Удар рывком', anyB('hasDashSlash'), 'Dash_Slash'),
    item('Вихревой удар', anyB('hasCyclone'), 'Cyclone_Slash'),
  ]));

  // Апгрейды гвоздя (0..4) — поимённо
  const nu = n('nailSmithUpgrades'); const nuKnown = has('nailSmithUpgrades');
  groups.push(grp('Апгрейды гвоздя', [
    item('Заточенный гвоздь', { ok: nu >= 1, known: nuKnown }, 'Nail#Nail_Upgrades'),
    item('Направленный гвоздь', { ok: nu >= 2, known: nuKnown }, 'Nail#Nail_Upgrades'),
    item('Свёрнутый гвоздь', { ok: nu >= 3, known: nuKnown }, 'Nail#Nail_Upgrades'),
    item('Чистый гвоздь', { ok: nu >= 4, known: nuKnown }, 'Nail#Nail_Upgrades'),
  ], 'Nail'));

  // Сон-гвоздь и эссенция (3 вехи)
  groups.push(grp('Сон-гвоздь', [
    item('Сон-гвоздь получен', anyB('hasDreamNail'), 'Dream_Nail'),
    item('Пробуждённый сон-гвоздь', anyB('dreamNailUpgraded'), 'Dream_Nail#Awoken_Dream_Nail'),
    item('Врата грёз', anyB('hasDreamGate'), 'Dreamgate'),
  ]));

  // Осколки масок / фрагменты сосудов — только суммарно (в сейве нет данных по каждому)
  const shards = Math.max(0, masks - 5) * 4 + n('heartPieces');
  const vfrag  = vessels * 3 + n('vesselFragments');
  groups.push(row('Осколки масок (всего)', shards, 64, has('maxHealthBase'), 'Mask_Shard'));
  groups.push(row('Фрагменты сосудов (всего)', vfrag, 27, has('MPReserveMax'), 'Vessel_Fragment'));

  // Мечтатели (3)
  groups.push(grp('Мечтатели', [
    item('Люрьен', anyB('lurienDefeated', 'maskBrokenLurien'), 'Lurien'),
    item('Мономон', anyB('monomonDefeated', 'maskBrokenMonomon'), 'Monomon'),
    item('Герра', anyB('hegemolDefeated', 'maskBrokenHegemol'), 'Herrah'),
  ]));

  // Воины снов (7)
  groups.push(grp('Воины снов', [
    item('Горб', anyB('killedGhostAladar', 'killedGhostGorb', 'gorbDefeated'), 'Gorb'),
    item('Ксеро', anyB('killedGhostXero', 'xeroDefeated'), 'Xero'),
    item('Марму', anyB('killedGhostMarmu', 'marmuDefeated'), 'Marmu'),
    item('Старейшина Ху', anyB('killedGhostHu', 'elderHuDefeated'), 'Elder_Hu'),
    item('Галиен', anyB('killedGhostGalien', 'galienDefeated'), 'Galien'),
    item('Безглазый', anyB('killedGhostNoEyes', 'noEyesDefeated'), 'No_Eyes'),
    item('Маркот', anyB('killedGhostMarkoth', 'markothDefeated'), 'Markoth'),
  ]));

  // Колизей (3)
  groups.push(grp('Колизей глупцов', [
    item('Испытание воина', anyB('colosseumBronzeCompleted'), 'Trial_of_the_Warrior'),
    item('Испытание завоевателя', anyB('colosseumSilverCompleted'), 'Trial_of_the_Conqueror'),
    item('Испытание глупца', anyB('colosseumGoldCompleted'), 'Trial_of_the_Fool'),
  ], 'Colosseum_of_Fools'));

  // Боссы, дающие % завершения (~14)
  groups.push(grp('Боссы (дают %)', [
    item('Мать Груз', anyB('killedBigFly', 'killedGruzMother'), 'Gruz_Mother'),
    item('Ложный рыцарь', anyB('killedFalseKnight', 'falseKnightDefeated'), 'False_Knight'),
    item('Хорнет (защитница)', anyB('hornet1Defeated', 'killedHornet1'), 'Hornet_Protector'),
    item('Хорнет (страж)', anyB('hornetOutskirtsDefeated', 'killedHornet2'), 'Hornet_Sentinel'),
    item('Гнетущий молек', anyB('killedMawlek', 'killedMawlekBoss'), 'Brooding_Mawlek'),
    item('Защитник навоза', anyB('killedDungDefender'), 'Dung_Defender'),
    item('Мастер душ', anyB('killedMageLord', 'mageLordDefeated'), 'Soul_Master'),
    item('Богомолы-владыки', anyB('defeatedMantisLords', 'killedMantisLord'), 'Mantis_Lords'),
    item('Носк', anyB('killedMimicSpider', 'killedNosk'), 'Nosk'),
    item('Сломленный сосуд', anyB('killedInfectedKnight'), 'Broken_Vessel'),
    item('Коллекционер', anyB('collectorDefeated', 'killedJarCollector'), 'Collector'),
    item('Уумуу', anyB('killedMegaJellyfish', 'megaJellyfishDefeated'), 'Uumuu'),
    item('Стражи-наблюдатели', anyB('killedBlackKnight', 'killedWatcherKnight'), 'Watcher_Knight'),
    item('Лорд-предатель', anyB('killedTraitorLord'), 'Traitor_Lord'),
  ]));

  // Контент-паки
  groups.push(grp('Контент-паки (боссы)', [
    item('Гримм', anyB('killedGrimm'), 'Grimm'),
    item('Король кошмаров', anyB('killedNightmareGrimm'), 'Nightmare_King_Grimm'),
    item('Рыцарь улья', anyB('killedHiveKnight'), 'Hive_Knight'),
    item('Чистый сосуд', anyB('killedHollowKnightPrime', 'killedHollowKnight'), 'Pure_Vessel'),
  ]));

  // Godhome — пантеоны P1..P5. Состояние лежит во вложенном объекте
  // bossDoorStateTierN = {completed, allBindings, boundNail, boundShell, boundCharms, boundSoul, noHits}
  const PANTHEON_WIKI = ['Pantheon_of_the_Master','Pantheon_of_the_Artist','Pantheon_of_the_Sage','Pantheon_of_the_Knight','Pantheon_of_Hallownest'];
  const pantheon = (i) => {
    const st = pd['bossDoorStateTier' + i];
    const wiki = PANTHEON_WIKI[i - 1];
    if (!st || typeof st !== 'object'){
      // структура не найдена — целиком «н/д»
      return grp('Пантеон P' + i, [ item('Пройден', { ok:false, known:false }) ], wiki);
    }
    return grp('Пантеон P' + i, [
      { name: 'Пройден', ok: !!st.completed, known: st.completed !== undefined, wiki },
      { name: 'Все биндинги', ok: !!st.allBindings, known: st.allBindings !== undefined },
      { name: 'Без урона', ok: !!st.noHits, known: st.noHits !== undefined },
    ], wiki);
  };
  for (let i = 1; i <= 5; i++) groups.push(pantheon(i));

  // Коллекционное (тоталы; грабы — в отдельной именованной секции ниже)
  const collectibles = [
    { label: 'Дневники странника', done: n('trinket1') + n('soldTrinket1'), total: 14, known: has('trinket1'), wiki: "Wanderer's_Journal" },
    { label: 'Печати Халлоунеста', done: n('trinket2') + n('soldTrinket2'), total: 17, known: has('trinket2'), wiki: 'Hallownest_Seal' },
    { label: 'Идолы короля', done: n('trinket3') + n('soldTrinket3'), total: 8, known: has('trinket3'), wiki: "King's_Idol" },
    { label: 'Тайные яйца', done: n('trinket4') + n('soldTrinket4'), total: 4, known: has('trinket4'), wiki: 'Arcane_Egg' },
    { label: 'Прогнившие яйца', done: n('rancidEggs'), total: 21, known: has('rancidEggs'), wiki: 'Rancid_Egg' },
    { label: 'Бледная руда (в наличии)', done: n('ore'), total: 6, known: has('ore'), wiki: 'Pale_Ore' },
    { label: 'Простые ключи (в наличии)', done: n('simpleKeys', n('simpleKeyCount')), total: 4, known: has('simpleKeys') || has('simpleKeyCount'), wiki: 'Simple_Key' },
  ];

  // --- Разделы из playerData (наш код) ---
  // Журнал охотника (сводка)
  if (has('journalEntriesTotal') || has('journalEntriesCompleted')){
    groups.push(row('Журнал охотника', n('journalEntriesCompleted'), n('journalEntriesTotal', 164), true, "Hunter's_Journal"));
  }
  // Станции стога
  if (has('stationsOpened')) groups.push(row('Станции стога', n('stationsOpened'), 11, true, 'Stag_Station'));
  // Карты областей (13)
  const MAPS = [
    ['Перекрёстки','mapCrossroads'],['Гринпат','mapGreenpath'],['Грибные пустоши','mapFungalWastes'],
    ['Утёсы','mapCliffs'],['Город Слёз','mapCity'],['Пик Кристаллов','mapMines'],
    ['Королевские водостоки','mapWaterways'],['Погосты','mapRestingGrounds'],['Древний бассейн','mapAbyss'],
    ['Край королевства','mapDeepnest'],['Каньон Туманов','mapFogCanyon'],['Сады королевы','mapRoyalGardens'],
    ['Дирттмут','mapDirtmouth'],
  ];
  if (MAPS.some(([,k]) => has(k))){
    groups.push(grp('Карты областей', MAPS.map(([ru,k]) => item(ru, { ok: b(k), known: has(k) })), 'Map_and_Quill'));
  }
  // Пазы амулетов
  if (has('charmSlots')) groups.push(row('Пазы амулетов', n('charmSlots'), 11, true, 'Category:Charms#Notches'));
  // Зал Богов (по объектам statueState*): Attuned/Ascended/Radiant
  const statueKeys = Object.keys(pd).filter(k => /^statueState/.test(k) && pd[k] && typeof pd[k] === 'object');
  if (statueKeys.length){
    let t1 = 0, t2 = 0, t3 = 0;
    for (const k of statueKeys){ const s = pd[k]; if (s.completedTier1) t1++; if (s.completedTier2) t2++; if (s.completedTier3) t3++; }
    const N = statueKeys.length;
    groups.push(row('Зал Богов: Attuned', t1, N, true, 'Hall_of_Gods'));
    groups.push(row('Зал Богов: Ascended', t2, N, true, 'Hall_of_Gods'));
    groups.push(row('Зал Богов: Radiant', t3, N, true, 'Hall_of_Gods'));
  }

  // --- Разделы из sceneData (данные HK_DB) ---
  if (sd && typeof HK_DB !== 'undefined'){
    const boolItems = sd.persistentBoolItems || [];
    const geoRocks = sd.geoRocks || [];
    for (const key of Object.keys(HK_DB)){
      const sec = HK_DB[key];
      const items = sec.entries.map(e => {
        const ok = sec.kind === 'georock'
          ? geoRockDone(e.id, e.sceneName, geoRocks)
          : isActivated(e.id, e.sceneName, boolItems);
        return { name: e.name, ok, known: true, wiki: e.wiki || undefined, loc: e.loc || '' };
      });
      groups.push({ label: sec.title, done: items.filter(i => i.ok).length, total: items.length, items });
    }
  }

  return { status, groups, collectibles };
}

// Собран ли предмет: есть запись id+sceneName с activated===true в persistentBoolItems
function isActivated(id, scene, worldItems){
  for (let i = 0; i < worldItems.length; i++){
    const w = worldItems[i];
    if (w.id === id && w.sceneName === scene && w.activated === true) return true;
  }
  return false;
}
// Гео-камень разбит: hitsLeft===0 у записи id+sceneName (нет записи = сцена не посещалась = не разбит)
function geoRockDone(id, scene, geoRocks){
  for (let i = 0; i < geoRocks.length; i++){
    const g = geoRocks[i];
    if (g.id === id && g.sceneName === scene) return g.hitsLeft === 0;
  }
  return false;
}

// Отрисовать блок «Статистика сейва» в сайдбаре
const statsBodyEl = document.getElementById('statsBody');
const openStatsBtn = document.getElementById('openStats');
function fmtTime(sec){
  sec = Math.floor(sec || 0);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return `${h} ч ${String(m).padStart(2,'0')} мин ${String(s).padStart(2,'0')} сек`;
}
function renderSaveReport(rep){
  if (!statsBodyEl) return;
  const st = rep.status;
  let html = '';
  const clampPct = Math.max(0, Math.min(100, st.completion));
  html += `<div class="ss-hero">` +
      `<div class="ss-pct"><b>${st.completion}</b><span class="ss-pct-sym">%</span></div>` +
      `<div class="ss-hero-side">` +
        `<div class="ss-hero-label">Завершение</div>` +
        `<div class="ss-hero-bar"><i style="width:${clampPct}%"></i></div>` +
      `</div>` +
    `</div>`;
  const tile = (label, val, wide) =>
    `<div class="ss-tile${wide?' ss-tile-wide':''}"><b>${val}</b><span>${label}</span></div>`;
  html += `<div class="ss-tiles">` +
      tile('Время в игре', fmtTime(st.playTime), true) +
      tile('Гео', st.geo) +
      tile('Эссенция', st.essence) +
      tile('Пазы', `${st.notchesFilled}/${st.notches}`) +
      tile('Маски', st.masks) +
      tile('Сосуды', st.vessels) +
      tile('Версия', st.version) +
    `</div>`;

  // Ссылка на вики fandom (или просто текст, если страницы нет)
  const WIKI = 'https://hollowknight.fandom.com/wiki/';
  const link = (text, wiki) => wiki
    ? `<a class="wiki" href="${WIKI}${encodeURI(wiki)}" target="_blank" rel="noopener">${text}</a>`
    : text;

  // Дробь + прогресс-бар (общие для карточек и раскрывашек)
  const meta = (done, total, known) => {
    const na = known === false || total === 0;
    const complete = !na && done >= total;
    const pct = na ? 0 : Math.max(0, Math.min(100, Math.round(done / total * 100)));
    const frac = na
      ? `<span class="ss-cnt na">н/д</span>`
      : `<span class="ss-cnt"><b>${done}</b>/${total}</span>`;
    const bar = na ? '' : `<span class="ss-bar"><i style="width:${pct}%"></i></span>`;
    return { complete, frac, bar };
  };
  // Компактный счётчик без поимённого списка
  const chip = (label, done, total, known, wiki) => {
    const m = meta(done, total, known);
    return `<div class="ss-chip${m.complete?' ss-complete':''}">` +
      `<span class="ss-lbl">${link(label, wiki)}</span>${m.frac}${m.bar}</div>`;
  };
  // Раскрывающаяся секция с поимённым списком
  const details = (label, done, total, items, known, wiki) => {
    const m = meta(done, total, known);
    const inner = `<div class="ss-items">` + items.map(it =>
      `<div class="ss-item ${it.ok?'ok':''}"><span class="mk">${it.ok?'✓':'·'}</span>` +
      `<span>${link(it.name, it.wiki)}</span>` +
      `${it.loc?`<span class="ss-loc">${it.loc}</span>`:''}` +
      `${it.known===false?'<span class="na">н/д</span>':''}</div>`
    ).join('') + `</div>`;
    return `<details class="ss-sec${m.complete?' ss-complete':''}"><summary>` +
      `<span class="ss-lbl">${label}</span>${m.frac}${m.bar}</summary>${inner}</details>`;
  };

  // Разделяем: раскрывающиеся списки — отдельно, простые счётчики — отдельно
  const lists = [], counters = [];
  for (const g of rep.groups) (g.items && g.items.length ? lists : counters).push(g);
  // Коллекционное — один общий раскрывающийся список (каждая строка со своей вики-ссылкой)
  const collItems = rep.collectibles.map(c => ({
    name: `${c.label} — ${c.known===false?'н/д':c.done+'/'+c.total}`,
    ok: c.known !== false && c.done >= c.total, known: c.known, wiki: c.wiki,
  }));
  const collDone = rep.collectibles.filter(c => c.known !== false && c.done >= c.total).length;
  const collTot  = rep.collectibles.filter(c => c.known !== false).length;
  lists.push({ label: 'Коллекционное', done: collDone, total: collTot, items: collItems, known: true });

  if (counters.length){
    html += `<div class="ss-title">Сводка</div><div class="ss-chips">` +
      counters.map(g => chip(g.label, g.done, g.total, g.known, g.wiki)).join('') + `</div>`;
  }
  if (lists.length){
    html += `<div class="ss-title">Категории</div><div class="ss-cols">` +
      lists.map(g => details(g.label, g.done, g.total, g.items, g.known, g.wiki)).join('') + `</div>`;
  }

  statsBodyEl.innerHTML = html;
  if (openStatsBtn) openStatsBtn.disabled = false;
}

// Определить по сейву, собран ли пин. Возвращает true/false, либо null (не определяется).
function resolveFromSave(pin, pd){
  const c = pin.cat, s = pin.slug;
  if (c === 'charm'){
    if (s === 'Charm_KingSoul_Left')  return (pd.royalCharmState || 0) >= 1;
    if (s === 'Charm_KingSoul_Right') return (pd.royalCharmState || 0) >= 2;
    if (s === 'Void_Heart')           return (pd.royalCharmState || 0) >= 4 || !!pd.gotShadeCharm;
    const n = CHARM_NO[s]; return n ? !!pd['gotCharm_' + n] : null;
  }
  if (c === 'ability'){ const f = ABILITY_FLAG[s]; return f ? !!pd[f] : null; }
  if (c === 'spell'){
    if (s === 'Vengeful_Spirit') return (pd.fireballLevel || 0) >= 1;
    if (s === 'Shade_Soul')      return (pd.fireballLevel || 0) >= 2;
    if (s === 'Desolate_Dive')   return (pd.quakeLevel   || 0) >= 1;
    if (s === 'Descending_Dark') return (pd.quakeLevel   || 0) >= 2;
    if (s === 'Howling_Wraiths') return (pd.screamLevel  || 0) >= 1;
    if (s === 'Abyss_Shriek')    return (pd.screamLevel  || 0) >= 2;
    return null;
  }
  if (c === 'key'){
    if (s === 'Tram_Pass')       return !!pd.hasTramPass;
    if (s === 'Love_Key')        return !!pd.hasLoveKey;
    if (s === 'Shopkeepers_Key') return !!pd.hasSlykey;
    if (s === 'Kings_Brand')     return !!pd.hasKingsBrand;
    return null; // Простой ключ — неоднозначно (несколько мест), оставляем вручную
  }
  if (c === 'Map_Pin_Watcher') return !!pd.lurienDefeated;   // Люрьен
  if (c === 'Map_Pin_Teacher') return !!pd.monomonDefeated;  // Мономон
  if (c === 'Map_Pin_Beast')   return !!pd.hegemolDefeated;  // Герра
  return null;
}

function applySave(pd){
  let matched = 0, changed = 0;
  for (const p of pinData){
    const r = resolveFromSave(p, pd);
    if (r === null) continue;
    matched++;
    const has = collected.has(p.id);
    if (r && !has){ collected.add(p.id); p.el.classList.add('done'); changed++; }
    else if (!r && has){ collected.delete(p.id); p.el.classList.remove('done'); changed++; }
  }
  saveCollected();
  updateProgress();
  return { matched, changed };
}

const saveInput = document.getElementById('saveFile');
document.getElementById('importSave').addEventListener('click', ()=> saveInput.click());
saveInput.addEventListener('change', ()=>{
  const f = saveInput.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = ()=>{
    try {
      const data = decodeHKSave(new Uint8Array(rd.result));
      const pd = data.playerData || data;
      const { matched, changed } = applySave(pd);
      // Суммарные счётчики массовых предметов из сейва → показываем в легенде
      const counts = {};
      for (const cat of Object.keys(SAVE_CAT_COUNT)) counts[cat] = SAVE_CAT_COUNT[cat](pd) || 0;
      saveStats = { counts, completion: pd.completionPercentage };
      saveSaveStats();
      updateProgress(); // перерисует бейджи «сейв: N»
      // Полный разбор сейва → модалка «Статистика сейва»
      savePd = pd; saveSavePd();
      const scd = data.sceneData || {};
      saveSd = { persistentBoolItems: scd.persistentBoolItems || [], geoRocks: scd.geoRocks || [] };
      saveSaveSd();
      renderSaveReport(computeSaveReport(pd, saveSd));
      statsModal.classList.add('show'); // автооткрытие после импорта
      alert(`Сейв прочитан (завершение ${pd.completionPercentage}%).\n` +
            `Отмечено уникальных предметов: ${matched}, изменено: ${changed}.\n` +
            `Всего собрано: ${collected.size} / ${PINS.length}.\n\n` +
            `Массовые предметы (грабы, реликвии, осколки масок и т.п.) в сейве не привязаны ` +
            `к конкретным точкам карты — их отмечайте вручную. Рядом со счётчиком в легенде ` +
            `теперь показано число из сейва («сейв: N»); янтарным подсвечено расхождение с картой.`);
    } catch(e){
      alert('Не удалось прочитать сейв. Убедитесь, что выбран файл userN.dat из папки\n' +
            '%USERPROFILE%\\AppData\\LocalLow\\Team Cherry\\Hollow Knight');
    }
    saveInput.value = '';
  };
  rd.readAsArrayBuffer(f);
});

// --- Модалка «сырые поля сейва» --------------------------------------------
const dumpModal = document.getElementById('dumpModal');
const dumpFilter = document.getElementById('dumpFilter');
const saveDumpEl = document.getElementById('saveDump');
function renderDump(){
  if (!savePd){ saveDumpEl.textContent = 'Сейв ещё не импортирован.'; return; }
  const q = (dumpFilter.value || '').trim().toLowerCase();
  const keys = Object.keys(savePd).sort();
  const lines = [];
  for (const k of keys){
    if (q && !k.toLowerCase().includes(q)) continue;
    const v = savePd[k];
    // вложенные объекты (напр. bossDoorStateTierN) показываем компактным JSON
    lines.push(k + ' = ' + JSON.stringify(v));
  }
  saveDumpEl.textContent = lines.length ? lines.join('\n') : 'Ничего не найдено по фильтру.';
}
const dumpBtn = document.getElementById('dumpSave');
if (dumpBtn) dumpBtn.addEventListener('click', ()=>{ renderDump(); dumpModal.classList.add('show'); });
document.getElementById('dumpClose').addEventListener('click', ()=> dumpModal.classList.remove('show'));
dumpFilter.addEventListener('input', renderDump);
dumpModal.addEventListener('pointerdown', e=>{ if (e.target === dumpModal) dumpModal.classList.remove('show'); });
dumpModal.addEventListener('keydown', e=>{ if (e.key === 'Escape') dumpModal.classList.remove('show'); });

// --- Модалка «Статистика сейва» --------------------------------------------
const statsModal = document.getElementById('statsModal');
if (openStatsBtn) openStatsBtn.addEventListener('click', ()=>{ if (!openStatsBtn.disabled) statsModal.classList.add('show'); });
document.getElementById('statsClose').addEventListener('click', ()=> statsModal.classList.remove('show'));
statsModal.addEventListener('pointerdown', e=>{ if (e.target === statsModal) statsModal.classList.remove('show'); });
statsModal.addEventListener('keydown', e=>{ if (e.key === 'Escape') statsModal.classList.remove('show'); });

// --- Модалка справки «Как пользоваться» ------------------------------------
const helpModal = document.getElementById('helpModal');
document.getElementById('helpBtn').addEventListener('click', ()=> helpModal.classList.add('show'));
document.getElementById('helpClose').addEventListener('click', ()=> helpModal.classList.remove('show'));
helpModal.addEventListener('pointerdown', e=>{ if (e.target === helpModal) helpModal.classList.remove('show'); });

// Глобально: Esc закрывает открытую модалку статистики/дампа/справки
// (модалка метки закрывается своим обработчиком через closeUserPinForm)
document.addEventListener('keydown', e=>{
  if (e.key !== 'Escape') return;
  for (const m of [helpModal, statsModal, dumpModal]){
    if (m && m.classList.contains('show')) m.classList.remove('show');
  }
});

// --- Навигация по хешу #x,y,scale ------------------------------------------
function centerOn(cx, cy, sc){
  scale = sc;
  panX = viewport.clientWidth/2 - cx * scale;
  panY = viewport.clientHeight/2 - cy * scale;
  applyTransform();
}
function applyHash(){
  const h = location.hash.replace('#','');
  if (!h) { fit(); return; }
  const [cx, cy, sc] = h.split(',').map(Number);
  if (isFinite(cx) && isFinite(cy) && isFinite(sc)) centerOn(cx, cy, sc);
  else fit();
}

setTimeout(()=>{ const el=document.getElementById('hint'); if(el) el.style.opacity='0'; }, 7000);

// --- Инициализация ----------------------------------------------------------
buildPins();
buildUserPins();
buildLegend();
refreshVisibility();
updateProgress();
// Восстановить статистику сейва, если сейв уже импортировался ранее (без автооткрытия)
if (savePd){
  renderSaveReport(computeSaveReport(savePd, saveSd)); // включит кнопку «📊 Статистика сейва»
}
requestAnimationFrame(applyHash);
