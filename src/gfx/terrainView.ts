// Zeichnet das Gelände einer Welle: Bodentextur je Zelle und Requisiten, nach y sortiert.
import { MOBILE, MOBILE_PANEL_SCALE } from './mobile';
import Phaser from 'phaser';
import { CELL, GRID } from '../core/types';
import {
  T_BARROW,
  T_CLIFF,
  T_FIRE,
  T_FORD,
  T_FOREST,
  T_HILL,
  T_PALISADE,
  T_PLAIN,
  T_RIVER,
  T_RUINS,
  T_SWAMP,
  T_WAGON,
  type TerrainId,
} from '../core/terrain';
import { ensureRegionProps } from './regionProps';
import { cellCorners, toScreen } from './iso';
import { DEPTH_GROUND } from './field';
import { fpx } from './ui';
import { treeKeys, type GroundStyle } from './groundArt';
import { terrainLines, terrainName } from './campaignText';

const KEY: Record<number, string> = {
  [T_FOREST]: 'ter_forest',
  [T_SWAMP]: 'ter_swamp',
  [T_HILL]: 'ter_hill',
  [T_RUINS]: 'ter_ruins',
  [T_RIVER]: 'ter_river',
  [T_FORD]: 'ter_ford',
  [T_PALISADE]: 'ter_palisade',
};

/** Palisadenstücke der zuletzt gezeichneten Karte (Zelle → Bilder), damit die Schlacht sie zerstören kann. */
export const wallImages = new Map<number, Phaser.GameObjects.Image[]>();

/** Ein Palisadenstück oder Wagen wird zerschlagen: Pfähle weg, Splitter hin. */
export function breakWall(scene: Phaser.Scene, cell: number) {
  const imgs = wallImages.get(cell);
  if (!imgs) return;
  for (const im of imgs) {
    scene.add
      .image(im.x, im.y, 'prop_splinters')
      .setOrigin(0.5, 0.8)
      .setDepth(im.y - 2);
    scene.tweens.add({ targets: im, alpha: 0, y: im.y + 6, duration: 400, onComplete: () => im.destroy() });
  }
  wallImages.delete(cell);
}

function hash(a: number, b: number, c: number): number {
  let h = Math.imul(a * 374761393 + b * 668265263 + c * 2246822519, 1274126177);
  h = (h ^ (h >>> 13)) >>> 0;
  return h;
}

/**
 * Bäume und hohes Schilf werden durchsichtig, solange eine Figur (Bildschlüssel `u_…`) dahinter steht,
 * damit sie eigene und feindliche Trupps nicht verdecken.
 */
function fadeOverUnits(scene: Phaser.Scene, props: Phaser.GameObjects.Image[], full: number) {
  const boxes = props.map((p) => p.getBounds());
  const hit = new Uint8Array(props.length);
  const tick = () => {
    hit.fill(0);
    for (const o of scene.children.list) {
      const u = o as Phaser.GameObjects.Image;
      if (u.type !== 'Image' || !u.visible || !u.texture.key.startsWith('u_')) continue;
      for (let i = 0; i < props.length; i++) {
        const b = boxes[i];
        if (!hit[i] && u.y < props[i].y + 4 && u.x > b.x + 4 && u.x < b.right - 4 && u.y > b.y + 6) hit[i] = 1;
      }
    }
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!p.active) continue;
      const target = hit[i] ? 0.35 : full;
      p.setAlpha(p.alpha + (target - p.alpha) * 0.25);
    }
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick));
}

/** Gelände auf das Feld setzen. Mit `style` ist der Boden bereits gemalt (groundArt): dann nur noch Requisiten. */
export function drawTerrain(
  scene: Phaser.Scene,
  terrain: TerrainId[] | undefined,
  ground?: Phaser.GameObjects.RenderTexture,
  style?: GroundStyle,
) {
  const painted = style !== undefined;
  const trees = treeKeys(style ?? 3);
  const objs: Phaser.GameObjects.GameObject[] = [];
  const talls: Phaser.GameObjects.Image[] = [];
  wallImages.clear();
  if (!terrain) return objs;
  ensureRegionProps(scene);
  const rt =
    ground ??
    scene.add
      .renderTexture(0, 0, scene.scale.width, scene.scale.height)
      .setOrigin(0)
      .setDepth(DEPTH_GROUND + 0.5);
  if (!ground) objs.push(rt);
  for (let cy = 0; cy < GRID; cy++) {
    for (let cx = 0; cx < GRID; cx++) {
      const t = terrain[cy * GRID + cx];
      if (t === T_PLAIN) continue;
      const top = toScreen(cx * CELL, (cy + 1) * CELL); // linke obere Ecke der Zelle
      const v = hash(cx, cy, 1) % 2;
      if (!painted) rt.draw(`${KEY[t]}${v}`, top.x, top.y);
      // Requisiten
      if (t === T_PALISADE) {
        const list: Phaser.GameObjects.Image[] = [];
        for (let i = 0; i < 3; i++) {
          const p = toScreen(cx * CELL + 0.35 + i * 0.65, cy * CELL + 1);
          const img = scene.add
            .image(p.x, p.y, 'prop_stake')
            .setOrigin(0.5, 0.9)
            .setDepth(p.y - 1);
          objs.push(img);
          list.push(img);
        }
        wallImages.set(cy * GRID + cx, list);
        continue;
      }
      if (t === T_WAGON) {
        // ein Wagen je Feld, quer zur Front
        const p = toScreen(cx * CELL + 1, cy * CELL + 1);
        const img = scene.add
          .image(p.x, p.y, 'prop_wagon')
          .setOrigin(0.5, 0.88)
          .setDepth(p.y - 1)
          .setFlipX(hash(cx, cy, 5) % 2 === 1);
        objs.push(img);
        wallImages.set(cy * GRID + cx, [img]);
        continue;
      }
      if (t === T_CLIFF) {
        for (let i = 0; i < 3; i++) {
          const h = hash(cx, cy, 20 + i);
          const p = toScreen(cx * CELL + 0.25 + i * 0.7 + ((h % 20) - 10) / 100, cy * CELL + 0.4 + ((h >>> 7) % 120) / 100);
          const key = `prop_crag${style === 4 ? '_snow' : ''}${h % 2}`;
          objs.push(
            scene.add
              .image(p.x, p.y, key)
              .setOrigin(0.5, 0.92)
              .setDepth(p.y - 1),
          );
        }
        continue;
      }
      if (t === T_BARROW) {
        const p = toScreen(cx * CELL + 1, cy * CELL + 1);
        objs.push(
          scene.add
            .image(p.x + ((hash(cx, cy, 7) % 9) - 4), p.y, 'prop_menhir')
            .setOrigin(0.5, 0.9)
            .setDepth(p.y - 1),
        );
        continue;
      }
      if (t === T_FIRE) {
        const p = toScreen(cx * CELL + 1, cy * CELL + 1);
        objs.push(
          scene.add
            .image(p.x, p.y + 4, 'prop_charlog')
            .setDepth(p.y - 2)
            .setFlipX(hash(cx, cy, 9) % 2 === 1),
        );
        // Flammen und Rauch über dem brennenden Feld
        objs.push(
          scene.add
            .particles(p.x, p.y, 'fire', {
              x: { min: -16, max: 16 },
              y: { min: -6, max: 6 },
              lifespan: { min: 350, max: 750 },
              speedY: { min: -55, max: -25 },
              speedX: { min: -6, max: 6 },
              scale: { start: 0.7, end: 0 },
              frequency: 55,
              blendMode: 'ADD',
            })
            .setDepth(p.y),
          scene.add
            .particles(p.x, p.y - 10, 'smoke', {
              lifespan: { min: 3000, max: 5000 },
              speedY: { min: -26, max: -12 },
              speedX: { min: 4, max: 14 },
              scale: { start: 0.5, end: 2.4 },
              alpha: { start: 0.4, end: 0 },
              frequency: 420,
              tint: 0x1a1214,
            })
            .setDepth(p.y + 1),
        );
        continue;
      }
      const n =
        t === T_FOREST ? 3 : t === T_SWAMP ? (painted ? 2 : 3) : t === T_RUINS ? 2 : t === T_HILL ? (hash(cx, cy, 3) % 3 === 0 ? 1 : 0) : 0;
      for (let i = 0; i < n; i++) {
        const h = hash(cx, cy, 10 + i);
        const wx = cx * CELL + 0.3 + (h % 140) / 100;
        const wy = cy * CELL + 0.3 + ((h >>> 9) % 140) / 100;
        const p = toScreen(wx, wy);
        let key = '';
        let alpha = 1;
        let ground2 = false;
        switch (t) {
          case T_FOREST:
            key = i < 2 ? (painted ? trees[h % trees.length] : `prop_tree${h % 3}`) : painted ? 'bush0' : 'prop_stump';
            break;
          case T_SWAMP:
            key = painted ? (i === 0 ? 'prop_reeds' : trees[h % 2 ? 0 : 2]) : i === 0 ? 'prop_bog' : 'prop_reeds';
            ground2 = !painted && i === 0;
            break;
          case T_RUINS:
            key = i === 0 ? (h % 2 ? 'prop_wall' : 'prop_pillar') : 'prop_rubble';
            break;
          case T_HILL:
            key = 'prop_boulder';
            alpha = 0.9;
            break;
        }
        if (!key) continue;
        if (ground2) {
          rt.draw(key, p.x - scene.textures.getFrame(key).width / 2, p.y - scene.textures.getFrame(key).height / 2);
        } else {
          const tall = (t === T_FOREST && i < 2) || (painted && t === T_SWAMP && i === 1);
          if (tall) alpha = 0.88;
          const img = scene.add
            .image(p.x, p.y, key)
            .setOrigin(0.5, 0.92)
            .setDepth(p.y - 1)
            .setAlpha(alpha);
          if (tall) {
            img.setScale(painted ? 0.72 : 0.75);
            talls.push(img);
          }
          objs.push(img);
        }
      }
    }
  }
  // Hügel als Erhebung über den ganzen Block
  let x0 = GRID;
  let y0 = GRID;
  let x1 = -1;
  let y1 = -1;
  for (let cy = 0; cy < GRID; cy++)
    for (let cx = 0; cx < GRID; cx++) {
      if (terrain[cy * GRID + cx] !== T_HILL) continue;
      x0 = Math.min(x0, cx);
      y0 = Math.min(y0, cy);
      x1 = Math.max(x1, cx);
      y1 = Math.max(y1, cy);
    }
  if (talls.length) fadeOverUnits(scene, talls, 0.88);
  if (x1 >= 0 && !painted) {
    const c = toScreen(((x0 + x1 + 1) * CELL) / 2, ((y0 + y1 + 1) * CELL) / 2);
    const k = Math.max(x1 - x0 + 1, y1 - y0 + 1) / 3;
    const f = scene.textures.getFrame('hill_mound');
    rt.draw('hill_mound', c.x - (f.width / 2) * k, c.y - (f.height / 2 + 6) * k, 1);
  }
  return objs;
}

/** Hält eine kleine Infotafel für eine Geländezelle bereit. */
/** `onlySpecial`: Ebene ohne Besonderheiten zeigt nichts (Schlacht). */
export function terrainInfo(scene: Phaser.Scene, terrain: TerrainId[] | undefined, depth: number, onlySpecial = false) {
  const g = scene.add.graphics().setDepth(depth);
  const box = scene.add
    .container(0, 0)
    .setDepth(depth + 1)
    .setVisible(false);
  const bg = scene.add.graphics();
  const title = scene.add.text(10, 8, '', { fontFamily: 'Cinzel, serif', fontSize: `${fpx(15)}px`, color: '#e8d6a8', fontStyle: 'bold' });
  const body = scene.add.text(10, 30, '', {
    fontFamily: '"EB Garamond", serif',
    fontSize: `${fpx(14)}px`,
    color: '#cfc2a8',
    lineSpacing: 2,
  });
  box.add([bg, title, body]);
  return {
    outline: g,
    show(cx: number, cy: number, px: number, py: number) {
      const t = terrain ? terrain[cy * GRID + cx] : T_PLAIN;
      if (onlySpecial && t === T_PLAIN) {
        box.setVisible(false);
        g.clear();
        return;
      }
      title.setText(terrainName(t));
      body.setText(terrainLines(t).join('\n'));
      const w = Math.max(title.width, body.width) + 20;
      const h = 38 + body.height;
      bg.clear();
      bg.fillStyle(0x0d0a0a, 0.94).fillRoundedRect(0, 0, w, h, 6);
      bg.lineStyle(1, 0x8a6a3a, 0.9).strokeRoundedRect(0, 0, w, h, 6);
      const k = MOBILE ? MOBILE_PANEL_SCALE : 1;
      box.setScale(k);
      const x = Math.min(scene.scale.width - w * k - 8, Math.max(8, px + 14));
      const y = Math.min(scene.scale.height - h * k - 8, Math.max(8, py - h * k - 10));
      box.setPosition(x, y).setVisible(true);
      g.clear();
      g.lineStyle(2, 0xe0c27a, 0.9);
      g.strokePoints(cellCorners(cx, cy), true);
    },
    hide() {
      box.setVisible(false);
      g.clear();
    },
  };
}
