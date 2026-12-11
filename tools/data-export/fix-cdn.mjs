// pathofexile-dat 用「版本號 4. 開頭」判斷是不是 PoE2(選 CDN、選 Data/Balance 路徑),
// 但 PoE2 自 0.5.5.4 起改回報 0.x 版號,整條匯出都被當成 PoE1。
// 改成「開頭是數字且不是 3.(PoE1)就算 PoE2」。上游修好後可刪。
import fs from 'node:fs';

const dist = 'node_modules/pathofexile-dat/dist';
let hits = 0;
for (const f of fs.readdirSync(dist, { recursive: true })) {
  if (!f.endsWith('.js')) continue;
  const p = `${dist}/${f}`;
  const src = fs.readFileSync(p, 'utf8');
  const out = src
    .replace(/([\w.]+)\??\.startsWith\('\/?4\.'\)/g, (_, x) => { hits++; return `/^\\/?(?!3\\.)\\d/.test(${x})`; })
    // CDN 失敗時上游只印「Failed to fetch」,補上 HTTP 狀態碼方便判斷是 404(版本還沒上)還是暫時錯誤
    .replace('console.error(`Failed to fetch ${name} from CDN.`)', () => { hits++; return 'console.error(`Failed to fetch ${name} from CDN (HTTP ${response.status}).`)'; });
  if (out !== src) fs.writeFileSync(p, out);
}
console.log(`fix-cdn: 改了 ${hits} 處(PoE2 版號判斷、CDN 錯誤訊息)`);
