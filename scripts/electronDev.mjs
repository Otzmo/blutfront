// `npm run electron:dev`: startet den Vite-Server und die Desktop-App, die ihn lädt (Änderungen sofort sichtbar).
// Zusatzargumente gehen an Electron, z. B. `npm run electron:dev -- --no-sandbox` in Linux-Containern als root.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const server = await createServer({ server: { port: 5174, strictPort: false } });
await server.listen();
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error('Vite-Server hat keine Adresse');
const electron = createRequire(import.meta.url)('electron');
const app = spawn(electron, ['.', ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, BLUTFRONT_DEV_URL: url } });
app.on('exit', (code) => {
  server.close().then(
    () => process.exit(code ?? 0),
    (e) => {
      console.error('Vite-Server nicht beendet', e);
      process.exit(1);
    },
  );
});
