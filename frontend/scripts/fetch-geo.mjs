// 下载并缓存阿里云 DataV GeoAtlas 行政区划边界数据到 public/geo
//   node scripts/fetch-geo.mjs          # 增量（已存在的区县文件会跳过）
//   node scripts/fetch-geo.mjs --force  # 全部重新下载
// 产物：
//   public/geo/china.json            全国地级市（直辖市/港澳台按整体作为一个单元）
//   public/geo/counties/{adcode}.json 某个地级市（或直辖市）下辖的区县
//   public/geo/index.json            供搜索用的区域索引（市 + 区县）
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, '../public/geo');
const BASE = process.env.GEO_BASE || 'https://geo.datav.aliyun.com/areas_v3/bound';
const FORCE = process.argv.includes('--force');
const CONCURRENCY = 6;
// 这些省级单位整体作为"市级"单元显示，点开后查看其下辖区县
const WHOLE = new Set(['110000', '120000', '310000', '500000', '710000', '810000', '820000']);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exists = (p) => access(p).then(() => true, () => false);

async function getJson(code) {
  const url = BASE + '/' + code + '_full.json';
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(url);
      if (res.status === 404 || res.status === 403) return null;
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) {
      if (i === 3) throw new Error(url + ' 下载失败: ' + e.message);
      await sleep(600 * (i + 1));
    }
  }
}

// 坐标取整并去掉相邻重复点，显著减小体积
function shrinkRing(ring, d) {
  const k = 10 ** d;
  const out = [];
  for (const [x, y] of ring) {
    const p = [Math.round(x * k) / k, Math.round(y * k) / k];
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  if (out.length >= 3) {
    const [a, b] = [out[0], out[out.length - 1]];
    if (a[0] !== b[0] || a[1] !== b[1]) out.push(a);
  }
  return out.length >= 4 ? out : null;
}
function shrinkGeometry(g, d) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const res = [];
  for (const poly of polys) {
    const rings = poly.map((r) => shrinkRing(r, d)).filter(Boolean);
    if (rings.length) res.push(rings);
  }
  return res.length === 1 ? { type: 'Polygon', coordinates: res[0] } : { type: 'MultiPolygon', coordinates: res };
}
const round = (c) => c && [Math.round(c[0] * 1e4) / 1e4, Math.round(c[1] * 1e4) / 1e4];
const isCode = (f) => /^\d{6}$/.test(String(f.properties.adcode)) && f.properties.name;

function unit(f, { level, province, parent, parentName, hasChildren, digits }) {
  const p = f.properties;
  const center = round(p.center || p.centroid);
  return {
    type: 'Feature',
    properties: { adcode: String(p.adcode), name: p.name, level, province, parent, parentName, center, hasChildren },
    geometry: shrinkGeometry(f.geometry, digits),
  };
}

async function pool(tasks, n) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < tasks.length) await tasks[i++](); }));
}

const fc = (features) => ({ type: 'FeatureCollection', features });
const write = (file, data) => writeFile(file, JSON.stringify(data));

await mkdir(path.join(OUT, 'counties'), { recursive: true });
console.log('下载省级列表 ...');
const country = await getJson('100000');
if (!country) throw new Error('无法下载全国数据，请检查网络（可设置 GEO_BASE 指向镜像）');

const units = [];   // 全国视图：地级单元
const index = [];   // 搜索索引
const cityJobs = []; // 需要下载下辖区县的单元

for (const pf of country.features.filter(isCode)) {
  const pcode = String(pf.properties.adcode);
  const pname = pf.properties.name;
  if (WHOLE.has(pcode)) {
    units.push({ f: pf, level: 'city', province: pname, parent: '', parentName: '', whole: true });
    continue;
  }
  const sub = await getJson(pcode);
  if (!sub) {
    units.push({ f: pf, level: 'city', province: pname, parent: '', parentName: '', whole: true });
    continue;
  }
  for (const cf of sub.features.filter(isCode)) {
    const isCounty = cf.properties.level === 'district';
    units.push({ f: cf, level: isCounty ? 'county' : 'city', province: pname, parent: pcode, parentName: pname, whole: false });
  }
}
console.log('地级单元 ' + units.length + ' 个，开始下载下辖区县 ...');

const national = [];
let done = 0;
const tasks = units.map((u) => async () => {
  const code = String(u.f.properties.adcode);
  let hasChildren = false;
  const file = path.join(OUT, 'counties', code + '.json');
  const cached = !FORCE && (await exists(file));
  if (u.level === 'city' || u.whole) {
    if (cached) {
      hasChildren = true;
      const old = JSON.parse(await (await import('node:fs/promises')).readFile(file, 'utf8'));
      for (const f of old.features) index.push({ ...f.properties, hasChildren: false });
    } else {
      const sub = await getJson(code);
      const feats = sub ? sub.features.filter((f) => isCode(f) && f.properties.level === 'district') : [];
      if (feats.length) {
        hasChildren = true;
        const children = feats.map((f) => unit(f, { level: 'county', province: u.province, parent: code, parentName: u.f.properties.name, hasChildren: false, digits: 3 }));
        await write(file, fc(children));
        for (const c of children) index.push(c.properties);
      }
    }
  }
  const nu = unit(u.f, { ...u, parentName: u.parentName, hasChildren, digits: 2 });
  national.push(nu);
  index.push(nu.properties);
  if (++done % 40 === 0) console.log('  ' + done + '/' + units.length);
});
await pool(tasks, CONCURRENCY);

national.sort((a, b) => a.properties.adcode.localeCompare(b.properties.adcode));
index.sort((a, b) => a.adcode.localeCompare(b.adcode));
const dup = new Map();
for (const f of national) dup.set(f.properties.name, (dup.get(f.properties.name) || 0) + 1);
const dups = [...dup].filter(([, n]) => n > 1).map(([k]) => k);
if (dups.length) console.warn('警告：全国视图存在重名区域：' + dups.join('、'));

await write(path.join(OUT, 'china.json'), fc(national));
await write(path.join(OUT, 'index.json'), index.map((p) => ({
  adcode: p.adcode, name: p.name, level: p.level, province: p.province,
  parent: p.parent, parentName: p.parentName, center: p.center, hasChildren: p.hasChildren,
})));
console.log('完成：' + national.length + ' 个地级单元，' + index.filter((i) => i.level === 'county').length + ' 个区县，输出到 ' + OUT);
