import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const require = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url);
const { webkit } = require('playwright');
const [query = '', url = 'http://localhost:4010/'] = process.argv.slice(2);
const footprint = (pid) => {
  const match = execSync(`footprint -p ${pid} 2>/dev/null | head -2`).toString().match(/Footprint: ([\d.]+) (KB|MB|GB)/);
  return match ? Math.round(Number(match[1]) * { KB: 1 / 1024, MB: 1, GB: 1024 }[match[2]]) : 0;
};
const gpuMB = () =>
  execSync('ps -axo pid=,command=')
    .toString()
    .split('\n')
    .filter((line) => line.includes('ms-playwright/webkit') && line.includes('com.apple.WebKit.GPU'))
    .reduce((sum, line) => sum + footprint(line.trim().split(/\s+/)[0]), 0);
const browser = await webkit.launch({ headless: false });
const page = await browser.newPage({ viewport: { width: 1080, height: 810 }, deviceScaleFactor: 2 });
await page.goto(`${url}?${query}`);
const report = async (label) => console.log(query || 'plain', label, JSON.stringify({ ...(await page.evaluate(() => window.stats)), gpuMB: gpuMB() }));
const n = Number(new URLSearchParams(query).get('n') || 20);
const interval = Number(new URLSearchParams(query).get('interval') || 2000);
for (let t = 0; t < n * interval + 2000; t += 10000) {
  await page.waitForTimeout(10000);
  await report(`${(t + 10000) / 1000}s`);
}
await page.evaluate(() => {
  const churn = setInterval(() => {
    for (let i = 0; i < 40; i++) new Float64Array(250000);
  }, 100);
  setTimeout(() => clearInterval(churn), 20000);
});
await page.waitForTimeout(30000);
await report('idle30s');
await browser.close();
