import fs from 'node:fs';
import path from 'node:path';
import { generateIconIco, generateIconPng } from './generate-icon';

const root = process.cwd();
const distDir = path.join(root, 'dist');

async function build(): Promise<void> {
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(distDir, 'main'), { recursive: true });
  fs.mkdirSync(path.join(distDir, 'preload'), { recursive: true });
  fs.mkdirSync(path.join(distDir, 'renderer'), { recursive: true });
  fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
  fs.mkdirSync(path.join(distDir, 'wasm'), { recursive: true });

  const iconPngPath = path.join(root, 'assets', 'icon.png');
  const iconIcoPath = path.join(root, 'assets', 'icon.ico');
  if (!fs.existsSync(iconPngPath)) {
    generateIconPng(iconPngPath);
  }
  if (!fs.existsSync(iconIcoPath)) {
    generateIconIco(iconPngPath, iconIcoPath);
  }

  // 1. Build Electron Main Process
  const mainBuild = await Bun.build({
    entrypoints: [path.join(root, 'src', 'main', 'index.ts')],
    outdir: path.join(distDir, 'main'),
    naming: 'index.cjs',
    target: 'node',
    format: 'cjs',
    external: ['electron'],
    sourcemap: 'inline',
  });
  if (!mainBuild.success) {
    console.error('Main build failed:', mainBuild.logs);
    process.exit(1);
  }

  // 2. Build Preload Script (CJS for Electron contextBridge)
  const preloadBuild = await Bun.build({
    entrypoints: [path.join(root, 'src', 'preload', 'index.ts')],
    outdir: path.join(distDir, 'preload'),
    naming: 'index.cjs',
    target: 'node',
    format: 'cjs',
    external: ['electron'],
    sourcemap: 'inline',
  });
  if (!preloadBuild.success) {
    console.error('Preload build failed:', preloadBuild.logs);
    process.exit(1);
  }

  // 3. Build Renderer UI as IIFE
  const rendererBuild = await Bun.build({
    entrypoints: [path.join(root, 'src', 'renderer', 'app', 'main.ts')],
    outdir: path.join(distDir, 'renderer'),
    naming: 'app.js',
    target: 'browser',
    format: 'iife',
  });
  if (!rendererBuild.success) {
    console.error('Renderer build failed:', rendererBuild.logs);
    process.exit(1);
  }

  // 4. Compile Tailwind CSS v4
  const tailwindCli = path.join(
    root,
    'node_modules',
    '@tailwindcss',
    'cli',
    'dist',
    'index.mjs',
  );
  const cssOutPath = path.join(distDir, 'renderer', 'styles.css');
  const twProc = Bun.spawnSync(
    [
      process.execPath,
      tailwindCli,
      '-i',
      path.join(root, 'src', 'renderer', 'styles', 'input.css'),
      '-o',
      cssOutPath,
      '--minify',
    ],
    { cwd: root, stdout: 'inherit', stderr: 'inherit' },
  );
  if (twProc.exitCode !== 0) {
    console.error('Tailwind CSS build failed');
    process.exit(1);
  }

  // 5. Inline compiled Tailwind CSS & JS directly into dist/renderer/index.html
  // Guarantees 100% instant styling & execution in Electron regardless of path spaces.
  const rawHtml = fs.readFileSync(path.join(root, 'src', 'renderer', 'index.html'), 'utf-8');
  const compiledCss = fs.readFileSync(cssOutPath, 'utf-8').replace(/<\/style/gi, '<\\/style');
  const compiledJs = fs
    .readFileSync(path.join(distDir, 'renderer', 'app.js'), 'utf-8')
    .replace(/<\/script/gi, '<\\/script');

  const inlinedHtml = rawHtml
    .replace('<link rel="stylesheet" href="./styles.css" />', () => `<style>\n${compiledCss}\n</style>`)
    .replace('<script src="./app.js"></script>', () => `<script>\n${compiledJs}\n</script>`);

  fs.writeFileSync(path.join(distDir, 'renderer', 'index.html'), inlinedHtml, 'utf-8');

  // 6. Copy static assets & sql.js WASM
  fs.copyFileSync(
    path.join(root, 'assets', 'icon.svg'),
    path.join(distDir, 'assets', 'icon.svg'),
  );
  fs.copyFileSync(iconPngPath, path.join(distDir, 'assets', 'icon.png'));

  const wasmSrc = path.join(root, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
  if (fs.existsSync(wasmSrc)) {
    fs.copyFileSync(wasmSrc, path.join(distDir, 'wasm', 'sql-wasm.wasm'));
  }

  console.log('✓ M.L2TP built successfully (inlined Tailwind CSS + Lucide + Electron)');
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
