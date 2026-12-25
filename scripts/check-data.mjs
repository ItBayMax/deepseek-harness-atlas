// 站点数据的三项一致性检查：清单之间不重叠、没有孤儿清单、FILE_MAP 没有悬空或遗漏。
// 每次同步上游后跑一次。解析到 0 条记录按失败处理，避免检查脚本自己读错字段却报通过。
//
// Usage: node scripts/check-data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILE_MAP, MODULES } from './modules-data.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const invDir = path.join(root, '_meta/inventory');
const problems = [];

const names = fs.readdirSync(invDir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const owner = new Map();
let records = 0;
for (const name of names) {
  for (const entry of JSON.parse(fs.readFileSync(path.join(invDir, `${name}.json`), 'utf8'))) {
    if (typeof entry.f !== 'string') { problems.push(`${name}: 有记录缺少路径字段 f`); break; }
    records++;
    if (owner.has(entry.f)) problems.push(`重叠：${entry.f} 同时在 ${owner.get(entry.f)} 和 ${name}`);
    else owner.set(entry.f, name);
  }
}
if (records === 0) problems.push('没有解析到任何清单记录');

const gen = fs.readFileSync(path.join(root, 'scripts/gen-inventory.mjs'), 'utf8');
const configured = new Set([
  ...[...gen.matchAll(/\{ name: '([^']+)'/g)].map((m) => m[1]),
  ...[...gen.matchAll(/^  '(experimental-[^']+)': \[/gm)].map((m) => m[1]),
]);
if (configured.size === 0) problems.push('没有从 gen-inventory.mjs 解析到分组');
for (const name of names) if (!configured.has(name)) problems.push(`孤儿清单：_meta/inventory/${name}.json 没有对应分组`);
for (const name of configured) if (!names.includes(name)) problems.push(`分组 ${name} 没有生成清单`);

const moduleIds = new Set(MODULES.map((m) => m.id));
const mapped = new Set(Object.values(FILE_MAP).flat());
for (const [id, parts] of Object.entries(FILE_MAP)) {
  if (!moduleIds.has(id)) problems.push(`FILE_MAP 的键 ${id} 不是模块`);
  for (const part of parts) if (!names.includes(part)) problems.push(`悬空：FILE_MAP.${id} 指向不存在的清单 ${part}`);
}
for (const name of names) if (!mapped.has(name)) problems.push(`遗漏：清单 ${name} 没有挂到任何模块`);
for (const m of MODULES) {
  for (const dep of m.deps || []) if (!moduleIds.has(dep)) problems.push(`模块 ${m.id} 依赖不存在的模块 ${dep}`);
  if (m.doc && !fs.existsSync(path.join(root, 'public/docs', m.doc))) problems.push(`模块 ${m.id} 的文档不存在：${m.doc}`);
}

if (problems.length > 0) {
  console.error(problems.slice(0, 40).join('\n'));
  console.error(`\n✗ ${problems.length} 个问题`);
  process.exit(1);
}
console.log(`✓ ${names.length} 份清单、${records} 个文件，无重叠、无孤儿、无悬空；${MODULES.length} 个模块的依赖与文档都存在`);
