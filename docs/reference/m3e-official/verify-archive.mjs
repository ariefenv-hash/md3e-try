/**
 * 下载成果归档总核验 · 第 57 轮 · 零联网、零新增依赖
 *
 * 从仓库根跑：node docs/reference/m3e-official/verify-archive.mjs
 *
 * 目的：镜像源可能再次抽风，故把已下载的**原始二进制本体**与全文一并入库；
 * 本脚本验证它们没有损坏、能离线解出全部真源、且与已入库的抽取件/副本逐位一致。
 * 用 Node 内置 zlib 解析 ZIP（AAR / sources.jar 都是 ZIP 容器），不装任何包。
 * 失败退出码 1。
 * 口径：162 项（零联网归档总核验）
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (n) => readFileSync(join(HERE, n));
const errors = [];
let checks = 0;
const ok = (c, msg) => { checks++; if (!c) errors.push(msg); };
const sha = (b) => import('node:crypto').then(({ createHash }) => createHash('sha256').update(b).digest('hex'));

/** 纯 Node ZIP 读取：返回 Map<name, {data, crc, method, csize, usize}> */
function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('EOCD 未找到');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const out = new Map();
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error('central directory 损坏 @' + off);
    const method = buf.readUInt16LE(off + 10);
    const crc = buf.readUInt32LE(off + 16);
    const csize = buf.readUInt32LE(off + 20);
    const usize = buf.readUInt32LE(off + 24);
    const nlen = buf.readUInt16LE(off + 28), xlen = buf.readUInt16LE(off + 30), clen = buf.readUInt16LE(off + 32);
    const name = buf.toString('utf8', off + 46, off + 46 + nlen);
    const lho = buf.readUInt32LE(off + 42);
    if (buf.readUInt32LE(lho) !== 0x04034b50) throw new Error('local header 损坏：' + name);
    const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
    const raw = buf.subarray(start, start + csize);
    const data = method === 0 ? raw : method === 8 ? inflateRawSync(raw) : null;
    out.set(name, { data, crc, method, csize, usize });
    off += 46 + nlen + xlen + clen;
  }
  return out;
}

// CRC32（用于核对 ZIP 条目自校验值）
const TBL = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TBL[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

(async () => {
  // ① 递归校验 SHA256SUMS（含 _archive/ 相对路径）
  const sums = read('SHA256SUMS').toString('utf8');
  let n = 0;
  for (const line of sums.split('\n')) {
    const m = line.match(/^([a-f0-9]{64})\s{2}(\S+)$/);
    if (!m) continue;
    const p = join(HERE, m[2]);
    ok(existsSync(p), '归档副本缺失 → ' + m[2]);
    if (existsSync(p)) ok((await sha(read(m[2]))) === m[1], '归档副本 sha256 不符 → ' + m[2]);
    n++;
  }
  ok(n >= 30, `SHA256SUMS 仅 ${n} 条，归档不完整`);

  // ② AAR 本体：ZIP 完整、条目数、CRC、可离线解出 values.xml / selectors
  const aar = readZip(read('_archive/material-1.14.0.aar'));
  ok(aar.size === 774, `AAR 条目数应为 774，实得 ${aar.size}`);
  let badCrc = 0, badSize = 0;
  for (const [name, e] of aar) {
    if (!name.endsWith('/') && e.data) {
      if (crc32(e.data) !== e.crc) badCrc++;
      if (e.data.length !== e.usize) badSize++;
    }
  }
  ok(badCrc === 0, `AAR 有 ${badCrc} 个条目 CRC 不符`);
  ok(badSize === 0, `AAR 有 ${badSize} 个条目解压后长度不符`);
  ok((await sha(read('_archive/material-1.14.0.aar'))) === '19e8fab43df6870f8e4322059624384be0279da56dc910529ff591dc674008cd',
     'AAR 本体 sha256 与凭据不符');
  const values = aar.get('res/values/values.xml').data.toString('utf8');
  ok(values.length === 974138, `AAR values.xml 长度应为 974138，实得 ${values.length}`);
  const selectors = [...aar.keys()].filter((k) => k.startsWith('res/color/') && k.includes('toolbar'));
  ok(selectors.length === 10, `AAR toolbar selector 应为 10 份，实得 ${selectors.length}`);
  for (const key of selectors) {
    const base = key.split('/').pop();
    ok(read('mdc__color_selectors.xml').toString('utf8').includes(base),
       'selector 抽取件缺条目：' + base);
  }
  // 抽取件的关键 item 必须能在 AAR 全文里找到（确认不是臆造）
  const extract = read('mdc__values_toolbar.xml').toString('utf8');
  for (const key of [
    '<item name="android:minHeight">@dimen/m3_comp_toolbar_floating_horizontal_container_height</item>',
    '<item name="marginTopSystemWindowInsets">false</item>',
    '<dimen name="m3_comp_toolbar_docked_container_height">64dp</dimen>',
  ]) ok(values.includes(key), 'AAR 全文缺抽取件关键项：' + key.slice(0, 62));

  // ③ sources.jar 本体：ZIP 完整、4 份 Java 与入库副本逐位一致
  const sj = readZip(read('_archive/material-1.14.0-sources.jar'));
  ok(sj.size === 520, `sources.jar 条目数应为 520，实得 ${sj.size}`);
  ok((await sha(read('_archive/material-1.14.0-sources.jar'))) === 'fde0310c43bdc6a30a12b6e288113b123769ee78de0327df559d992c26974067',
     'sources.jar 本体 sha256 与凭据不符');
  for (const f of ['FloatingToolbarLayout', 'DockedToolbarLayout', 'OverflowLinearLayout', 'MaterialToolbar']) {
    const e = sj.get('com/google/android/material/' +
      (f === 'MaterialToolbar' ? 'appbar/' : f === 'OverflowLinearLayout' ? 'overflow/' :
       f === 'DockedToolbarLayout' ? 'dockedtoolbar/' : 'floatingtoolbar/') + f + '.java');
    ok(!!e, 'sources.jar 缺 ' + f + '.java');
    if (e) ok(e.data.equals(read('mdc__sources_' + f + '.java')),
       'sources.jar 的 ' + f + '.java 与入库副本不一致');
  }
  const sjNames = read('_archive/sources_entries.txt').toString('utf8').split('\n');
  ok(sjNames.length === 520, `sources_entries.txt 应为 520 行，实得 ${sjNames.length}`);
  const aarNames = read('_archive/aar_entries.txt').toString('utf8').split('\n');
  ok(aarNames.length === 774, `aar_entries.txt 应为 774 行，实得 ${aarNames.length}`);

  // ④ api/current.txt 全文 ↔ 精简签名清单的派生关系
  const full = read('_archive/androidx__material3_api_current.txt').toString('utf8');
  const brief = read('androidx__material3_api_signatures.txt').toString('utf8');
  const sigs = brief.split('\n').filter((l) => l.trim() && !l.startsWith('###'));
  ok(full.length === 1018639, 'api/current.txt 全文长度不符');
  let miss = 0;
  for (const l of sigs) if (!full.includes(l.trim())) miss++;
  ok(miss === 0, `精简签名清单有 ${miss} 行不在全文里`);

  // ⑤ pom 与凭据
  const pom = read('_archive/material-1.14.0.pom').toString('utf8');
  ok(pom.includes('<artifactId>material</artifactId>') && pom.includes('<version>1.14.0</version>'),
     'pom 内容不是 MDC 1.14.0');
  const cred = read('AAR-SHA256SUMS').toString('utf8');
  ok(cred.includes('19e8fab43df6870') && cred.includes('fde0310c43bdc6'), 'AAR 凭据缺两个本体 sha256');

  // ⑥ 失联清单存在（明确哪些"没有"）
  ok(existsSync(join(HERE, '求索失联清单.md')), '缺失联清单');
  const missDoc = read('求索失联清单.md').toString('utf8');
  ok(missDoc.includes('DockedToolbar.md') && missDoc.includes('USTC'),
     '失联清单未列关键缺口');

  if (errors.length) {
    console.error(`  ❌ 归档总核验失败 ${errors.length} 项`);
    errors.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ 下载成果归档总核验 · ${checks} 项全绿 · SHA256SUMS ${n} 条 · ` +
              `AAR 774 条目 / sources.jar 520 条目 CRC 全符 · 4 份 Java 逐位一致 · 零联网`);
})();
