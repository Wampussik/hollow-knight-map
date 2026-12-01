// build.js — парсит маркеры из test-file.mhtml (блок #forMap), считает точные координаты
// относительно прямоугольника слоя-изображения leaflet и генерирует pins.js.
// Запуск: node build.js            (парсинг + скачивание иконок)
//         node build.js --no-icons (только парсинг)
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'test-file.mhtml');
const OUT = path.join(ROOT, 'pins.js');
const ICON_DIR = path.join(ROOT, 'icons');

// ---------------------------------------------------------------------------
// Повторяющиеся «карточные» категории (Map_Pin_* и *map): key == имя PNG.
const MAP_CATS = {
  Map_Pin_Bench_green:    { label: 'Скамейка',            group: 'Перемещение' },
  Map_Pin_Stag:           { label: 'Станция стога',       group: 'Перемещение' },
  Map_Pin_Tram:           { label: 'Трамвай',             group: 'Перемещение' },
  Map_Pin_Black_Egg:      { label: 'Храм Чёрного Яйца',   group: 'Ключевые точки' },
  Map_Pin_Colosseum:      { label: 'Колизей глупцов',     group: 'Ключевые точки' },
  Map_Pin_Godseeker:      { label: 'Богоискатель',        group: 'Ключевые точки' },
  Map_Pin_Springs:        { label: 'Горячий источник',    group: 'Ключевые точки' },
  Map_Pin_Tree:           { label: 'Шепчущий корень',     group: 'Ключевые точки' },
  Map_Pin_Warriors_Grave: { label: 'Могила воина (сон)',  group: 'Ключевые точки' },
  Map_Pin_Teacher:        { label: 'Мечтатель: Мономон',  group: 'Мечтатели' },
  Map_Pin_Watcher:        { label: 'Мечтатель: Люрьен',   group: 'Мечтатели' },
  Map_Pin_Beast:          { label: 'Мечтатель: Герра',    group: 'Мечтатели' },
  Map_Pin_Sly:            { label: 'Слай',                group: 'Персонажи' },
  Map_Pin_Iselda:         { label: 'Иселда',              group: 'Персонажи' },
  Map_Pin_Jiji:           { label: 'Джиджи',              group: 'Персонажи' },
  Map_Pin_Grubfather:     { label: 'Отец грабов',         group: 'Персонажи' },
  Map_Pin_Salubra:        { label: 'Салубра',             group: 'Персонажи' },
  Map_Pin_Leg_Eater:      { label: 'Ногоед',              group: 'Персонажи' },
  Map_Pin_Hunter:         { label: 'Охотник',             group: 'Персонажи' },
  Map_Pin_Millibelle:     { label: 'Миллибель',           group: 'Персонажи' },
  Map_Pin_Seer:           { label: 'Провидица',           group: 'Персонажи' },
  Map_Pin_Lemm:           { label: 'Лемм (реликвист)',    group: 'Персонажи' },
  Map_Pin_Nailsmith:      { label: 'Кузнец гвоздя',       group: 'Персонажи' },
  Grubmap:        { label: 'Граб',                 group: 'Собираемое' },
  Map_Pin_Cocoon: { label: 'Кокон жизнекрови',     group: 'Собираемое' },
  Maskmap:        { label: 'Осколок маски',        group: 'Собираемое' },
  Vesselmapi:     { label: 'Фрагмент сосуда',      group: 'Собираемое' },
  Oremap:         { label: 'Бледная руда',         group: 'Собираемое' },
  Journalmap:     { label: 'Дневник странника',    group: 'Реликвии' },
  Sealmap:        { label: 'Печать Халлоунеста',   group: 'Реликвии' },
  Idolmap:        { label: 'Идол короля',          group: 'Реликвии' },
  Arcanemap:      { label: 'Тайное яйцо',          group: 'Реликвии' },
  Cormap:         { label: 'Корнифер (картограф)', group: 'Встречи' },
  Mushmap:        { label: 'Господин Гриб',        group: 'Встречи' },
  Travmap:        { label: 'Странник (Квиррел)',   group: 'Встречи' },
  Hornmap:        { label: 'Хорнет',               group: 'Встречи' },
  Zotemap:        { label: 'Зот',                  group: 'Встречи' },
  Clothmap:       { label: 'Клос',                 group: 'Встречи' },
  Tisomap:        { label: 'Тисо',                 group: 'Встречи' },
  Oromap:         { label: 'Мастер гвоздя: Оро',   group: 'Встречи' },
  Matomap:        { label: 'Мастер гвоздя: Мато',  group: 'Встречи' },
  Sheomap:        { label: 'Мастер гвоздя: Шео',   group: 'Встречи' },
};

// Уникальные предметы (амулеты/способности/заклинания/ключи).
const ITEMS = {
  Soul_Catcher:       { g: 'charm', label: 'Амулет: Ловец душ' },
  Soul_Eater:         { g: 'charm', label: 'Амулет: Пожиратель душ' },
  Dashmaster:         { g: 'charm', label: 'Амулет: Трюкач' },
  Thorns_of_Agony:    { g: 'charm', label: 'Амулет: Колючки страданий' },
  Fury_of_the_Fallen: { g: 'charm', label: 'Амулет: Ярость павшего' },
  Spell_Twister:      { g: 'charm', label: 'Амулет: Искажатель заклинаний' },
  Quick_Slash:        { g: 'charm', label: 'Амулет: Быстрый удар' },
  Mark_of_Pride:      { g: 'charm', label: 'Амулет: Метка гордости' },
  Baldur_Shell:       { g: 'charm', label: 'Амулет: Панцирь бальдра' },
  Flukenest:          { g: 'charm', label: 'Амулет: Тремогнездо' },
  "Defender's_Crest": { g: 'charm', label: 'Амулет: Герб защитника', slug: 'Defenders_Crest' },
  Glowing_Womb:       { g: 'charm', label: 'Амулет: Пылающее чрево' },
  Deep_Focus:         { g: 'charm', label: 'Амулет: Глубокий фокус' },
  Lifeblood_Core:     { g: 'charm', label: 'Амулет: Живительное ядро' },
  "Joni's_Blessing":  { g: 'charm', label: 'Амулет: Благословение Джони', slug: 'Jonis_Blessing' },
  Hiveblood:          { g: 'charm', label: 'Амулет: Кровь Улья' },
  Spore_Shroom:       { g: 'charm', label: 'Амулет: Споровый гриб' },
  Sharp_Shadow:       { g: 'charm', label: 'Амулет: Пронизывающая тень' },
  Shape_of_Unn:       { g: 'charm', label: 'Амулет: Облик Унн' },
  Charm_KingSoul_Left:  { g: 'charm', label: 'Амулет: Душа Короля (левая)', slug: 'Charm_KingSoul_Left' },
  Charm_KingSoul_Right: { g: 'charm', label: 'Амулет: Душа Короля (правая)', slug: 'Charm_KingSoul_Right' },
  Void_Heart:         { g: 'charm', label: 'Амулет: Сердце пустоты' },
  Dreamshield:        { g: 'charm', label: 'Амулет: Щит грёз' },
  Weaversong:         { g: 'charm', label: 'Амулет: Песнь ткача' },
  Mothwing_Cloak:     { g: 'ability', label: 'Способность: Накидка мотылька' },
  Mantis_Claw:        { g: 'ability', label: 'Способность: Клешня богомола' },
  Crystal_Heart:      { g: 'ability', label: 'Способность: Кристальное сердце' },
  Monarch_Wings:      { g: 'ability', label: 'Способность: Монаршие крылья' },
  "Isma's_Tear":      { g: 'ability', label: 'Способность: Слеза Измы', slug: 'Ismas_Tear' },
  Shade_Cloak:        { g: 'ability', label: 'Способность: Теневая накидка' },
  Vengeful_Spirit:    { g: 'spell', label: 'Заклинание: Мстительный дух' },
  Shade_Soul:         { g: 'spell', label: 'Заклинание: Душа тени' },
  Howling_Wraiths:    { g: 'spell', label: 'Заклинание: Вопящие призраки' },
  Abyss_Shriek:       { g: 'spell', label: 'Заклинание: Крик Бездны' },
  Desolate_Dive:      { g: 'spell', label: 'Заклинание: Опустошающее погружение' },
  Descending_Dark:    { g: 'spell', label: 'Заклинание: Нисходящая тьма' },
  Tram_Pass:          { g: 'key', label: 'Пропуск на трамвай' },
  Love_Key:           { g: 'key', label: 'Ключ любви' },
  "Shopkeeper's_Key": { g: 'key', label: 'Ключ лавочника', slug: 'Shopkeepers_Key' },
  Simple_Key:         { g: 'key', label: 'Простой ключ' },
  "Клеймо_Короля":    { g: 'key', label: 'Тавро Короля', slug: 'Kings_Brand' },
};
const ITEM_GROUPS = {
  charm:   { label: 'Амулеты',      group: 'Предметы' },
  ability: { label: 'Способности',  group: 'Предметы' },
  spell:   { label: 'Заклинания',   group: 'Предметы' },
  key:     { label: 'Ключи',        group: 'Предметы' },
};

// Замена низкокачественных 32px спрайтов *map на hi-res иконки предметов/персонажей
// с en-вики (slug -> имя файла File:...). Разрешается через MediaWiki API при скачивании.
const ICON_OVERRIDES = {
  Grubmap:    'Grub.png',
  Sealmap:    'Hallownest_Seal.png',
  Journalmap: "Wanderer's_Journal.png",
  Maskmap:    'Mask_Shard.png',
  Vesselmapi: 'Vessel_Fragment.png',
  Oremap:     'Pale_Ore.png',
  Idolmap:    "King's_Idol.png",
  Arcanemap:  'Arcane_Egg.png',
  Cormap:     'Cornifer.png',
  Mushmap:    'Mister_Mushroom.png',
  Hornmap:    'Hornet_Idle.png',
  Zotemap:    'Zote_Idle.png',
  Clothmap:   'Cloth.png',
  Tisomap:    'Tiso.png',
  Oromap:     'Oro.png',
  Matomap:    'Mato.png',
  Sheomap:    'Sheo_Circle.png',
  Travmap:    'Quirrel_Circle-2.png',
};

// ---------------------------------------------------------------------------
// Декодирование quoted-printable в UTF-8
function decodeQP(s){
  s = s.replace(/=\r?\n/g, '');           // мягкие переносы строк
  const bytes = [];
  for (let i = 0; i < s.length; i++){
    if (s[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(s.substr(i + 1, 2))){
      bytes.push(parseInt(s.substr(i + 1, 2), 16)); i += 2;
    } else {
      bytes.push(s.charCodeAt(i) & 0xff);
    }
  }
  return Buffer.from(bytes).toString('utf8');
}

function decodeName(raw){
  let s = raw;
  try { s = decodeURIComponent(raw); } catch (_) {}
  s = s.replace(/^Icon[ _]HK[ _]/i, '');
  return s;
}
function slugify(key, override){
  if (override) return override;
  const s = key.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return s || 'item';
}

// ---------------------------------------------------------------------------
// Выделяем первый блок #forMap (до дублирующего display:none) и декодируем QP
const rawFile = fs.readFileSync(SRC, 'utf8');
const idA = rawFile.indexOf('id=3D"forMap"');
const idB = rawFile.indexOf('id=3D"forMap"', idA + 10);
if (idA < 0) { console.error('Не найден блок #forMap'); process.exit(1); }
const block = decodeQP(rawFile.slice(idA, idB > 0 ? idB : idA + 2000000));

// Прямоугольник слоя-изображения leaflet
const layerRe = /leaflet-image-layer[^>]*?transform:\s*translate3d\(\s*([\-0-9.]+)px,\s*([\-0-9.]+)px[^>]*?width:\s*([0-9.]+)px[^>]*?height:\s*([0-9.]+)px/;
const lm = layerRe.exec(block);
if (!lm) { console.error('Не найден leaflet-image-layer'); process.exit(1); }
const LX = parseFloat(lm[1]), LY = parseFloat(lm[2]), LW = parseFloat(lm[3]), LH = parseFloat(lm[4]);
console.log(`Слой карты: origin=(${LX}, ${LY}) size=${LW}x${LH}`);

// Все маркеры внутри блока
const imgRe = /<img\b[^>]*>/g;
const srcRe = /src="([^"]+)"/i;
const fpRe  = /special:Filepath\/([^"?]+?)\.png/i;
const trRe  = /translate3d\(\s*([\-0-9.]+)px,\s*([\-0-9.]+)px/;

const pins = [];           // { cat, name, icon, fx, fy }
const cats = {};
const iconJobs = new Map();
const unmatched = [];
let m;
while ((m = imgRe.exec(block)) !== null){
  const tag = m[0];
  const sm = srcRe.exec(tag);
  const tm = trRe.exec(tag);
  if (!sm || !tm) continue;
  const fp = fpRe.exec(sm[1]);
  if (!fp) continue;                       // это не маркер карты
  const key = decodeName(fp[1]);
  const mx = parseFloat(tm[1]), my = parseFloat(tm[2]);
  const fx = (mx - LX) / LW, fy = (my - LY) / LH;   // доля внутри картинки [0..1]
  const cleanUrl = sm[1].replace(/\?.*$/, '').replace(/ /g, '%20');

  let catId, name, slug, iconRel;
  if (MAP_CATS[key]){
    catId = key; slug = key; name = MAP_CATS[key].label; iconRel = `icons/${slug}.png`;
    if (!cats[catId]) cats[catId] = { label: name, group: MAP_CATS[key].group, icon: iconRel, count: 0 };
    cats[catId].count++;
    iconJobs.set(slug, cleanUrl);
    pins.push({ cat: catId, name, icon: iconRel, fx, fy });
  } else if (ITEMS[key]){
    const it = ITEMS[key];
    catId = it.g; name = it.label; slug = slugify(key, it.slug); iconRel = `icons/${slug}.png`;
    const grp = ITEM_GROUPS[it.g];
    if (!cats[catId]) cats[catId] = { label: grp.label, group: grp.group, icon: iconRel, count: 0 };
    cats[catId].count++;
    iconJobs.set(slug, cleanUrl);
    pins.push({ cat: catId, name, icon: iconRel, fx, fy });
  } else {
    unmatched.push(key);
  }
}

// Диапазоны долей — проверка, что маркеры внутри картинки
const fxs = pins.map(p => p.fx), fys = pins.map(p => p.fy);
const fr = { minX: Math.min(...fxs), maxX: Math.max(...fxs), minY: Math.min(...fys), maxY: Math.max(...fys) };
console.log(`Всего пинов: ${pins.length}`);
console.log(`Доли: x[${fr.minX.toFixed(3)}..${fr.maxX.toFixed(3)}] y[${fr.minY.toFixed(3)}..${fr.maxY.toFixed(3)}] (норма 0..1)`);
console.log(`Категорий: ${Object.keys(cats).length}, уникальных иконок: ${iconJobs.size}`);
if (unmatched.length) console.log('НЕ РАСПОЗНАНО:', [...new Set(unmatched)]);

// ---------------------------------------------------------------------------
// pins.js: пины хранятся как пиксели map.webp (доля * размер карты)
const MAP = { w: 4200, h: 2800, img: 'map.webp' };
const banner = `// Сгенерировано build.js из test-file.mhtml. Координаты — доли слоя карты leaflet.\n`;
const body =
  banner +
  `const MAP = ${JSON.stringify(MAP)};\n` +
  `const PINS = ${JSON.stringify(pins.map(p => [
      p.cat, p.name, p.icon,
      Math.round(p.fx * MAP.w), Math.round(p.fy * MAP.h)
    ]))};\n` +
  `const CATEGORIES = ${JSON.stringify(cats, null, 1)};\n`;
fs.writeFileSync(OUT, body);
console.log(`Записан ${OUT}.`);

// ---------------------------------------------------------------------------
// Разрешить прямой URL hi-res иконки по имени файла на en-вики (через API)
function resolveFandom(title){
  try {
    const out = execFileSync('curl', [
      '-sS', '-G', 'https://hollowknight.fandom.com/api.php',
      '--data-urlencode', 'action=query', '--data-urlencode', 'format=json',
      '--data-urlencode', 'prop=imageinfo', '--data-urlencode', 'iiprop=url|size',
      '--data-urlencode', 'iiurlwidth=200', '--data-urlencode', 'titles=File:' + title,
      '-A', 'Mozilla/5.0',
    ], { encoding: 'utf8', timeout: 20000 });
    const pages = JSON.parse(out).query.pages;
    const x = Object.values(pages)[0];
    if (!x || x.missing !== undefined || !x.imageinfo) return null;
    return x.imageinfo[0].thumburl || x.imageinfo[0].url;
  } catch (_) { return null; }
}

function curlDownload(url, dest){
  try {
    execFileSync('curl', [
      '-sSL', '--fail',
      '-A', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
      '-e', 'https://hollowknight.fandom.com/',
      '-o', dest, url,
    ], { stdio: ['ignore', 'ignore', 'ignore'], timeout: 20000 });
    return fs.existsSync(dest) && fs.statSync(dest).size > 0;
  } catch (_) { return false; }
}
if (!process.argv.includes('--no-icons')){
  if (!fs.existsSync(ICON_DIR)) fs.mkdirSync(ICON_DIR);
  const jobs = [...iconJobs.entries()];
  console.log(`\nСкачиваю ${jobs.length} иконок в icons/ ...`);
  let ok = 0, fail = [];
  for (const [slug, url0] of jobs){
    const dest = path.join(ICON_DIR, `${slug}.png`);
    let url = url0;
    if (ICON_OVERRIDES[slug]){
      const hi = resolveFandom(ICON_OVERRIDES[slug]);
      if (hi){ url = hi; try { if (fs.existsSync(dest)) fs.unlinkSync(dest); } catch (_) {} } // форсим hi-res
    }
    if (fs.existsSync(dest) && fs.statSync(dest).size > 0) { ok++; continue; }
    if (curlDownload(url, dest)) ok++;
    else { fail.push(slug); try { fs.unlinkSync(dest); } catch (_) {} }
  }
  console.log(`Готово: ${ok}/${jobs.length} иконок.`);
  if (fail.length) console.log('НЕ СКАЧАНЫ:', fail);
}
