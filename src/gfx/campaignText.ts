// Sichtbare Texte zur Kampagne (Regionen, Orte, Rivale, Ergebnisse) aus den Sprachdateien.
import { BAL, CAMPAIGN_REGIONS, doctrineOf, nodeAt, REGIONS_BY, regionsOf, rivalKnown } from '../core/campaign';
import { waveRegion, type BossRule } from '../core/regions';
import { CAMPAIGN_DISCOUNT_PCT } from '../core/run';
import {
  FIRE_PCT,
  TERRAIN_EFFECTS,
  troopGroups,
  type GroundEffect,
  type TerrainId,
  type TroopGroup,
  type TroopKind,
} from '../core/terrain';
import type { CampaignState, NodeType, RunState } from '../core/run';
import type { Faction } from '../content/ids';
import { t, tList } from '../i18n';
import { bannerName, bannerText, bonusText, condName, doctrineName, doctrineText } from './names';

/** Name der Region der nächsten Welle (Wellen-Modus). */
export const waveRegionName = (run: RunState) => t(`region.${waveRegion(run.seed, run.wave).id}.name`);
export const regionName = (run: RunState, i: number) => t(`region.${regionsOf(run)[i].id}.name`);
/** Name einer Region ohne Spielstand (Endbildschirm); `id` fehlt bei alten Ergebnissen: feste Reihenfolge. */
export const regionNameOf = (f: Faction, i: number, id?: string) => t(`region.${id ?? REGIONS_BY[f][i].id}.name`);
export function regionLand(run: RunState, i: number): string {
  const id = regionsOf(run)[i].id;
  return t(`region.${id}.land`);
}
/** Name der Festung: im letzten Kapitel die Feste des Rivalen, sonst je Region. */
export function bossName(run: RunState, i: number): string {
  return i === CAMPAIGN_REGIONS - 1 ? t('boss.final') : t(`boss.${regionsOf(run)[i].id}`);
}
export const bossRuleText = (r: BossRule) => t(`bossRule.${r}`, { pct: FIRE_PCT });
export const nodeName = (n: NodeType) => t(`node.${n}.name`);
export function nodeDesc(n: NodeType): string {
  return t(`node.${n}.desc`, {
    gold: n === 'schwer' ? BAL.goldHardBanner : n === 'boss' ? BAL.goldBoss : BAL.goldBattle,
    goldNoBanner: BAL.goldHard,
    pct: CAMPAIGN_DISCOUNT_PCT,
  });
}
export const terrainName = (id: number) => t(`terrain.${id}.name`);
export const groupName = (g: TroopGroup) => t(`ground.group.${g}`);
const signedPct = (pct: number) => `${pct < 100 ? '−' : '+'}${Math.abs(pct - 100)}`;
/** Wirkung eines Geländes auf eine Gruppe, z. B. „−50 % Tempo“; leer, wenn es keine gibt. */
export function groundEffectText(id: TerrainId, g: TroopGroup): string {
  const e = TERRAIN_EFFECTS[id]?.[g] ?? {};
  return (Object.keys(e) as (keyof GroundEffect)[]).map((k) => t(`ground.effect.${k}`, { n: signedPct(e[k]!) })).join(t('ground.sep'));
}
const groundLine = (id: TerrainId, g: TroopGroup) => t('ground.line', { name: groupName(g), text: groundEffectText(id, g) });
/** Erklärung einer Geländeart: Wirkungen aus den Regeln (`TERRAIN_EFFECTS`), bei Sperren und Feuer ein fester Text. */
export function terrainLines(id: TerrainId): string[] {
  const effects = TERRAIN_EFFECTS[id];
  if (effects) return (Object.keys(effects) as TroopGroup[]).map((g) => groundLine(id, g));
  return tList(`terrain.${id}.lines`).map((l) => l.replace('{pct}', String(FIRE_PCT)));
}
/** Nur das, was für diesen Trupp gilt, ohne Namen der Kategorie. */
export function terrainLinesFor(id: TerrainId, unit: TroopKind): string[] {
  const effects = TERRAIN_EFFECTS[id];
  if (!effects) return terrainLines(id);
  const lines = troopGroups(unit)
    .filter((g) => effects[g])
    .map((g) => groundEffectText(id, g));
  return lines.length ? lines : [t('ground.none')];
}
export const formationName = (id: string) => t(`formation.${id}.name`);
export const formationText = (id: string) => t(`formation.${id}.text`);

/** Kurzer Titel für die Leiste unten. */
export function campaignShort(run: RunState): string {
  const c = run.campaign!;
  const [stage, node] = c.target ?? [0, 0];
  const k = nodeAt(c, stage, node).t;
  return t(k === 'boss' ? 'node.boss.name' : k === 'schwer' ? 'node.schwer.short' : 'node.schlacht.name');
}

export function battleLabel(run: RunState): string {
  const c = run.campaign;
  if (!c) return `${t('wave.label', { n: run.wave })} · ${waveRegionName(run)}`;
  const [stage, node] = c.target ?? [0, 0];
  const nd = nodeAt(c, stage, node);
  return nd.t === 'boss' ? bossName(run, c.region) : `${nodeName(nd.t)} · ${regionName(run, c.region)}`;
}

/** Bekannte Angaben über den Rivalen als Zeilen; Unbekanntes als „?“. */
export function rivalLines(c: CampaignState): string[] {
  const r = c.rival;
  const k = rivalKnown(c);
  const d = doctrineOf(r);
  const out = [
    t('rival.doctrine', { v: k > 0 ? `${doctrineName(d.id)} (${doctrineText(d.id)})` : '?' }),
    t('rival.weather', { v: k > 1 ? condName(r.weather) : '?' }),
    t('rival.banner', { v: k > 2 ? `${bannerName(r.banner)} (${bannerText(r.banner)})` : '?' }),
  ];
  r.bonuses.forEach((id, i) => out.push(t('rival.bonus', { v: k > 3 + i ? bonusText(id) : '?' })));
  return out;
}
