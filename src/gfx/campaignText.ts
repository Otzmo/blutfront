// Sichtbare Texte zur Kampagne (Regionen, Orte, Rivale, Ergebnisse) aus den Sprachdateien.
import { BAL, doctrineOf, nodeAt, REGIONS_BY, regionsOf, rivalKnown, type BossRule } from '../core/campaign';
import { CAMPAIGN_DISCOUNT_PCT } from '../core/run';
import type { CampaignState, NodeType, RunState } from '../core/run';
import type { Faction } from '../content/ids';
import type { Wave } from '../core/waves';
import { t, tList } from '../i18n';
import { bannerName, bannerText, bonusText, condName, doctrineName, doctrineText } from './names';

export const regionName = (run: RunState, i: number) => regionNameOf(run.faction, i);
export const regionNameOf = (f: Faction, i: number) => t(`region.${REGIONS_BY[f][i].id}.name`);
export function regionLand(run: RunState, i: number): string {
  const id = regionsOf(run)[i].id;
  const orkKey = `region.${id}.landOrks`;
  return run.faction === 'orks' && id !== 'schwarzmoor' ? t(orkKey) : t(`region.${id}.land`);
}
export const bossName = (f: Faction, i: number) => tList(`boss.${f}`)[i] ?? '';
export const bossRuleText = (r: BossRule) => t(`bossRule.${r}`);
export const nodeName = (n: NodeType) => t(`node.${n}.name`);
export function nodeDesc(n: NodeType): string {
  return t(`node.${n}.desc`, {
    gold: n === 'schwer' ? BAL.goldHardBanner : n === 'boss' ? BAL.goldBoss : BAL.goldBattle,
    goldNoBanner: BAL.goldHard,
    pct: CAMPAIGN_DISCOUNT_PCT,
  });
}
export const terrainName = (id: number) => t(`terrain.${id}.name`);
export const terrainLines = (id: number) => tList(`terrain.${id}.lines`);
export const formationName = (id: string) => t(`formation.${id}.name`);
export const formationText = (id: string) => t(`formation.${id}.text`);

/** Name eines Gegnerheers: Wellen-Art mit Veteranen-Zuschlag bzw. der Rivale in seiner Festung. */
export function waveName(w: Wave): string {
  if (w.leaderName) return w.leaderName;
  const base = t(`waveKind.${w.kind}`);
  return w.vet > 0 ? t('wave.veterans', { name: base, pct: w.vet }) : base;
}

/** Kurzer Titel für die Leiste unten. */
export function campaignShort(run: RunState): string {
  const c = run.campaign!;
  const [stage, node] = c.target ?? [0, 0];
  const k = nodeAt(c, stage, node).t;
  return t(k === 'boss' ? 'node.boss.name' : k === 'schwer' ? 'node.schwer.short' : 'node.schlacht.name');
}

export function battleLabel(run: RunState): string {
  const c = run.campaign;
  if (!c) return t('wave.label', { n: run.wave });
  const [stage, node] = c.target ?? [0, 0];
  const nd = nodeAt(c, stage, node);
  return nd.t === 'boss' ? bossName(run.faction, c.region) : `${nodeName(nd.t)} · ${regionName(run, c.region)}`;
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
