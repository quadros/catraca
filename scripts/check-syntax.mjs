// Gate de sintaxe: `node --check` em todo .js/.mjs de src/, test/ e scripts/.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(m?js)$/.test(name)) files.push(p);
  }
};
['src', 'test', 'scripts'].forEach((d) => { try { walk(d); } catch { /* pasta ausente */ } });
for (const f of files) execFileSync(process.execPath, ['--check', f], { stdio: 'inherit' });
console.log(`[check] sintaxe ok em ${files.length} arquivos`);
