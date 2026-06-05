import { readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const rootDir = resolve(process.cwd());
const clientsDir = resolve(rootDir, 'Client JSONs');
const manifestPath = resolve(clientsDir, 'client-manifest.json');

async function main() {
  const entries = await readdir(clientsDir, { withFileTypes: true });

  const files = entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.json'))
    .map((entry) => entry.name)
    .filter((name) => name.toLowerCase() !== 'client-manifest.json')
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

  const manifest = {
    generatedAt: new Date().toISOString(),
    fileCount: files.length,
    files,
  };

  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${manifestPath} with ${files.length} file(s).`);
}

main().catch((err) => {
  console.error('Failed to build client manifest:', err);
  process.exitCode = 1;
});
