import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const sourceDir = path.join(repoRoot, 'plugin', 'antigravity-pet');
const targetDir = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'antigravity-pet');

if (!fs.existsSync(sourceDir)) {
  console.error(`Не найден исходный каталог плагина: ${sourceDir}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(targetDir), { recursive: true });
fs.cpSync(sourceDir, targetDir, { recursive: true, force: true });

console.log(`Плагин antigravity-pet успешно установлен в:\n${targetDir}`);
