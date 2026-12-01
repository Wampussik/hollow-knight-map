// Разовый экстрактор: строит компактный hk-save-db.js из данных
// HK Completion Analyzer (© Michael ReznoR, GPL-3.0). Запуск: node build-savedb.js
'use strict';
const fs = require('fs');

const DB_SRC = 'hollow-knight-completion-check-master/src/js/hk-database.js';
let src = fs.readFileSync(DB_SRC, 'utf8');
// превратить `const HK = {...}; export default HK;` в присваивание глобалу
src = src.replace(/export default HK;?\s*$/, '');
src = src.replace(/const\s+HK\s*=/, 'HK =');   // присвоить внешней переменной, а не блочной const
const HK = (function () { let HK; eval(src); return HK; })();

// [ключ в их БД, наш русский заголовок]
// Только чисто «мировые» разделы (все предметы лежат в sceneData) — которых у нас ещё нет.
// Реликвии/осколки/сосуды/яйца остаются на точных playerData-счётчиках (их sceneData-списки
// покрывают лишь часть — были бы расхождения).
const SECTS = [
  ['grubs', 'Грабы'],
  ['whisperingRoots', 'Шёпот-корни'],
  ['geoChests', 'Гео-сундуки'],
  ['geoRocks', 'Гео-камни'],
  ['secretRooms', 'Секретные комнаты'],
  ['corniferNotes', 'Заметки Корнифера'],
];

const out = {};
for (const [key, title] of SECTS) {
  const s = HK.sections[key];
  if (!s) { console.error('MISS section', key); continue; }
  const kind = key === 'geoRocks' ? 'georock' : 'bool';
  const entries = [];
  for (const ek of Object.keys(s.entries || {})) {
    const e = s.entries[ek];
    if (!e.id || !e.sceneName) continue;
    entries.push({ name: e.name || ek, loc: e.spoiler || '', id: e.id, sceneName: e.sceneName, wiki: e.wiki || '' });
  }
  out[key] = { title, kind, total: s.maxPercent || entries.length, entries };
  console.log(key, 'entries:', entries.length, 'total:', out[key].total);
}

const header = `/* Данные разделов статистики (id / sceneName / локации / вики-ссылки) взяты из проекта
   HK Completion Analyzer © Michael ReznoR, лицензия GPL-3.0
   https://github.com/ReznoRMichael/hollow-knight-completion-check
   Тексты локаций — с использованием HKTranslator (ManicJamie).
   Используются для сопоставления с sceneData сохранения Hollow Knight.
   Сгенерировано build-savedb.js. */\n`;
fs.writeFileSync('hk-save-db.js', header + 'const HK_DB = ' + JSON.stringify(out, null, 1) + ';\n');
console.log('written hk-save-db.js,', Object.keys(out).length, 'sections');
