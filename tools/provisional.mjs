/**
 * provisional.mjs — 暫譯層:官方繁中還沒有的句子/名稱先用 tools/provisional-zh.json 補上,
 * 官方一出就自動以官方為準。
 *
 *   node tools/provisional.mjs strip   每日流程開頭:把 dict.json 裡「值等於暫譯」的 names/descriptions 拿掉。
 *                                      (build-names 是「既有值優先」,不先拿掉的話官方譯名永遠蓋不過暫譯)
 *   node tools/provisional.mjs fill    所有字典重建完之後:只在官方資料沒有同一個英文時才補暫譯,
 *                                      並列出「已有官方譯文、可以從 provisional-zh.json 刪掉」的條目。
 *
 * 詞綴模板(stat-templates.json)每天由 build-stats 從 .csd 整份重建,不需要 strip。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DICT = join(root, 'data', 'dict.json');
const STATS = join(root, 'data', 'stat-templates.json');
const prov = JSON.parse(readFileSync(join(root, 'tools', 'provisional-zh.json'), 'utf8'));

const mode = process.argv[2];
if (mode !== 'strip' && mode !== 'fill') {
  console.error('用法:node tools/provisional.mjs strip|fill');
  process.exit(1);
}

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const writeJson = (p, o, pretty) => writeFileSync(p, pretty ? JSON.stringify(o, null, 2) : JSON.stringify(o), 'utf8');
const sortObj = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));

// 與 build-stats.mjs / translator.js 相同的分桶規則
const NUM = '[+-]?\\d+(?:[.,]\\d+)*';
const bucketize = (en) => en.replace(/\{\d+\}/g, '{}').replace(new RegExp(NUM, 'g'), '{}');

const dict = readJson(DICT);
const SECTIONS = ['names', 'descriptions'];

if (mode === 'strip') {
  let n = 0;
  for (const sec of SECTIONS) {
    const map = dict[sec] || {};
    for (const [en, zh] of Object.entries(prov[sec] || {})) {
      if (map[en] === zh) { delete map[en]; n++; }
    }
  }
  writeJson(DICT, dict, true);
  console.log(`暫譯 strip:從 dict.json 拿掉 ${n} 筆暫譯(讓官方譯名優先)`);
  process.exit(0);
}

// ---- fill ----
const superseded = [];
const counts = {};
for (const sec of SECTIONS) {
  const map = (dict[sec] ||= {});
  let n = 0;
  for (const [en, zh] of Object.entries(prov[sec] || {})) {
    if (en in map) { if (map[en] !== zh) superseded.push(`${sec}: ${en} → 官方「${map[en]}」`); continue; }
    map[en] = zh; n++;
  }
  dict[sec] = sortObj(map);
  counts[sec] = n;
}
writeJson(DICT, dict, true);

const st = readJson(STATS);
let ns = 0;
for (const { en, zh } of prov.stats || []) {
  const key = bucketize(en);
  const arr = (st.templates[key] ||= []);
  const hit = arr.find((c) => c.en === en);
  if (hit) { if (hit.zh !== zh) superseded.push(`stats: ${en} → 官方「${hit.zh}」`); continue; }
  arr.push({ en, zh });
  ns++;
}
st.count = (st.count || 0) + ns;
writeJson(STATS, st, false);
counts.stats = ns;

console.log(`暫譯 fill:補上 names ${counts.names}、descriptions ${counts.descriptions}、詞綴模板 ${counts.stats}`);
if (superseded.length) {
  console.log(`已有官方譯文、可從 tools/provisional-zh.json 刪掉的暫譯 ${superseded.length} 筆:`);
  for (const s of superseded) console.log('  ' + s);
}
