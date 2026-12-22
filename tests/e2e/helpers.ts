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

/**
 * Wartet `ms` und danach, bis das Spiel noch drei Bilder gezeichnet hat. Statt fester Zeiten benutzen: Rechner ohne
 * Grafikkarte (GitHub) schaffen nur wenige Bilder pro Sekunde, und das Spiel reagiert erst mit dem nächsten Bild.
 */
export async function settle(page: Page, ms: number): Promise<void> {
  await page.waitForTimeout(ms);
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise((next) => requestAnimationFrame(next));
  });
}

/** Bildschirmposition des sichtbaren Textes `label` (mit `row`: der in der Zeile des Textes `row`) oder null. */
export async function findText(page: Page, label: string, row?: string): Promise<{ x: number; y: number } | null> {
  return page.evaluate(
    ([label, row]) => {
      type T = { type: string; text?: string; visible: boolean; getBounds(): { centerX: number; centerY: number } };
      const g = (window as unknown as { __game: G & { canvas: HTMLCanvasElement; scale: { width: number; height: number } } }).__game;
      for (const s of g.scene.getScenes(true).reverse()) {
        const found: T[] = [];
        const walk = (list: unknown[]) => {
          for (const o of list as (T & { list?: unknown[] })[]) {
            if (o.type === 'Text' && o.visible) found.push(o);
            if (o.list) walk(o.list);
          }
        };
        walk(s.children.list);
        const hits = found.filter((o) => o.text === label);
        if (!hits.length) continue;
        let t = hits[0];
        if (row) {
          const r = found.find((o) => o.text === row);
          if (!r) continue;
          const ry = r.getBounds().centerY;
          t = hits.reduce((a, b) => (Math.abs(b.getBounds().centerY - ry) < Math.abs(a.getBounds().centerY - ry) ? b : a));
        }
        const b = t.getBounds();
        const r = g.canvas.getBoundingClientRect();
        return { x: r.left + (b.centerX * r.width) / g.scale.width, y: r.top + (b.centerY * r.height) / g.scale.height };
      }
      return null;
    },
    [label, row ?? ''] as const,
  );
}

/**
 * Klickt den sichtbaren Text `label` (Knopf) im Spiel an, wie ein Spieler mit der Maus. Mit `row` wird unter
 * mehreren gleichen Knöpfen der in der Zeile des Textes `row` gewählt (z. B. „An“ neben „Vollbild“). Wartet, bis der Knopf
 * erscheint, und danach, bis das Spiel reagiert hat.
 */
export async function clickText(page: Page, label: string, row?: string): Promise<void> {
  const name = `Knopf „${label}“${row ? ` in Zeile „${row}“` : ''}`;
  await expect.poll(() => findText(page, label, row), { message: `${name} gefunden` }).not.toBeNull();
  // Neue Knöpfe sind erst anklickbar, nachdem sie einmal gezeichnet wurden.
  await settle(page, 0);
  const pos = (await findText(page, label, row))!;
  await page.mouse.click(pos.x, pos.y);
  await settle(page, 0);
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
