import { expect, type Page } from '@playwright/test';

type G = { scene: { getScenes(active: boolean): { scene: { key: string }; children: { list: unknown[] } }[] } };

/** Aktive Phaser-Szenen (ohne Hilfsszenen). */
export async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const g = (window as unknown as { __game?: G }).__game;
    return g ? g.scene.getScenes(true).map((s) => s.scene.key) : [];
  });
}

export async function waitForScene(page: Page, key: string): Promise<void> {
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain(key);
}

/** Klickt den sichtbaren Text `label` (Knopf) im Spiel an, wie ein Spieler mit der Maus. */
export async function clickText(page: Page, label: string): Promise<void> {
  const pos = await page.evaluate((label) => {
    type T = { type: string; text?: string; visible: boolean; getBounds(): { centerX: number; centerY: number } };
    const g = (window as unknown as { __game: G & { canvas: HTMLCanvasElement; scale: { width: number; height: number } } }).__game;
    for (const s of g.scene.getScenes(true).reverse()) {
      const walk = (list: unknown[]): T | null => {
        for (const o of list as (T & { list?: unknown[] })[]) {
          if (o.type === 'Text' && o.visible && o.text === label) return o;
          if (o.list) {
            const f = walk(o.list);
            if (f) return f;
          }
        }
        return null;
      };
      const t = walk(s.children.list);
      if (t) {
        const b = t.getBounds();
        const r = g.canvas.getBoundingClientRect();
        return { x: r.left + (b.centerX * r.width) / g.scale.width, y: r.top + (b.centerY * r.height) / g.scale.height };
      }
    }
    return null;
  }, label);
  if (!pos) throw new Error(`Knopf „${label}“ nicht gefunden`);
  await page.mouse.click(pos.x, pos.y);
}

/** Frischer Start ohne Spielstände; sammelt Fehler der Seite. */
export async function freshStart(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e.fresh')) return;
    sessionStorage.setItem('e2e.fresh', '1');
    localStorage.clear();
  });
  await page.goto('/');
  await waitForScene(page, 'Menu');
  return errors;
}
