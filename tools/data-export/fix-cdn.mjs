// 修補 pathofexile-dat(npm install 後自動跑,上游修好後可刪對應段落):
// 1) 它用「版本號 4. 開頭」判斷是不是 PoE2(選 CDN、選 Data/Balance 路徑),
//    但 PoE2 自 0.5.5.4 起改回報 0.x 版號(1.0 起是 1.x),整條匯出都被當成 PoE1。
//    改成「開頭是數字且不是 3.(PoE1)就算 PoE2」。
// 2) 它從 CDN 抓檔只試一次、沒有逾時,失敗就整支結束且不印原因。
//    2026-12-11 PoE2 1.0.0.1 上線後 patch-poe2.poecdn.com 會間歇回 HTTP 403
//    (同一個檔案隔幾秒再抓就 200,匯出全部表時抓到一百多個檔就會遇到),
//    改成每個檔案最多試 6 次、退避等待,單次 3 分鐘逾時,失敗訊息附上 HTTP 狀態碼。
import fs from 'node:fs';

const dist = 'node_modules/pathofexile-dat/dist';

const RETRY_FETCH = `
async function __cdnFetch(url) {
    const waits = [5, 15, 30, 60, 120];
    for (let i = 0; ; i++) {
        let res, err;
        try { res = await fetch(url, { signal: AbortSignal.timeout(180000) }); } catch (e) { err = e; }
        if (res?.ok || i >= waits.length) {
            if (!res) throw err;
            return res;
        }
        console.warn(\`CDN \${res ? 'HTTP ' + res.status : err?.message} → \${waits[i]} 秒後重試(\${i + 1}/\${waits.length}):\${url}\`);
        await new Promise(r => setTimeout(r, waits[i] * 1000));
    }
}
`;

const patches = [
  // [說明, 搜尋, 取代]
  ['PoE2 版號判斷', /([\w.]+)\??\.startsWith\('\/?4\.'\)/g, (_, x) => `/^\\/?(?!3\\.)\\d/.test(${x})`],
  ['CDN 重試', /const response = await fetch\(/g, () => 'const response = await __cdnFetch('],
  ['CDN 錯誤訊息', /console\.error\(`Failed to fetch \$\{name\} from CDN\.`\)/g,
    () => 'console.error(`Failed to fetch ${name} from CDN (HTTP ${response.status}).`)'],
];

const count = Object.fromEntries(patches.map(([n]) => [n, 0]));
let retryReady = false;
for (const f of fs.readdirSync(dist, { recursive: true })) {
  if (!f.endsWith('.js')) continue;
  const p = `${dist}/${f}`;
  const src = fs.readFileSync(p, 'utf8');
  let out = src;
  for (const [name, re, fn] of patches) out = out.replace(re, (...a) => { count[name]++; return fn(...a); });
  if (out.includes('__cdnFetch(') && !out.includes('async function __cdnFetch')) out += RETRY_FETCH;
  if (out.includes('async function __cdnFetch')) retryReady = true;
  if (out !== src) fs.writeFileSync(p, out);
}
console.log(`fix-cdn: ${Object.entries(count).map(([n, c]) => `${n} ${c} 處`).join('、')}`);
// 上游改寫法時要知道修補沒套上,不然又會默默變回只試一次
if (!retryReady) console.warn('fix-cdn: ⚠ 找不到 CDN fetch,重試沒有套上(上游可能改了寫法)');
