// Wirkung von Bannern, Held und Wetter auf die Trupps (`Modifiers`, jeden Tick neu, weil sich die Trupps bewegen).
import { BANNER_RADIUS, BANNERS, type BannerId, type ConditionId } from '../content/effects';
import { TICK_RATE } from './types';
import { resetModifiers, type Battle, type BattleSquad, type Modifiers } from './simState';

/** Banner der Rache: Mehrschaden in Prozent, nachdem ein Trupp in der Nähe gefallen ist. */
const REVENGE_DAMAGE = 35;

/** Relikte: Dauer des schnellen Anfangs, Beginn der schnellen Angriffe, höchste Zahl zählender Nachbarn im Rudel. */
const OPEN_TICKS = 10 * TICK_RATE;
const LATE_TICK = 20 * TICK_RATE;
const PACK_MAX = 3;

type Effect = (m: Modifiers, squad: BattleSquad) => void;

const isShooter = (squad: BattleSquad) => squad.def.projectile !== 'none';

/** Banner, die eigene Trupps im Umkreis stärken. Ob ein Banner nur für eine Truppart gilt, steht in `BANNERS`. */
const ALLY_BANNERS: Partial<Record<BannerId, Effect>> = {
  wolkenschild: (m) => {
    m.rangedTaken -= 35;
  },
  eiserne_linie: (m) => {
    m.armor += 2;
  },
  pfahlwall: (m) => {
    m.damageVsRiders += 75;
  },
  falkenauge: (m, squad) => {
    if (isShooter(squad)) m.range += 1500;
    m.damage += 10;
  },
  sturmbanner: (m) => {
    m.speed += 20;
    m.meleeDamage += 10;
  },
  blutbanner: (m) => {
    m.damage += 20;
  },
  wetterfahne: (m) => {
    m.ignoresWeather = true;
  },
  kriegstrommel: (m) => {
    m.cooldown -= 20;
  },
  feldscher: (m) => {
    m.heals = true;
  },
  wolfsbanner: (m, squad) => {
    if (squad.def.base !== 'reiter') return;
    m.speed += 25;
    m.damage += 15;
  },
  mauerbanner: (m, squad) => {
    if (squad.def.base !== 'fuss') return;
    m.armor += 3;
    m.speed -= 10;
  },
  // Banner einzelner Trupparten
  bollwerk: (m) => {
    m.armor += 3;
    m.rangedTaken -= 25;
  },
  hackbeil: (m) => {
    m.damage += 30;
    m.speed += 10;
  },
  speerwald: (m) => {
    m.damageVsRiders += 100;
    m.armor += 1;
  },
  langbogen: (m) => {
    m.range += 2000;
    m.damage += 15;
  },
  bolzenbanner: (m) => {
    m.cooldown -= 30;
  },
  jagdbanner: (m) => {
    m.speed += 30;
    m.damage += 20;
  },
  lanzenbanner: (m) => {
    m.damage += 25;
    m.armor += 2;
  },
  steppenbanner: (m) => {
    m.speed += 20;
    m.range += 1500;
  },
  belagerungsbanner: (m) => {
    m.damage += 25;
    m.cooldown -= 20;
  },
};

/** Banner, die feindliche Trupps im Umkreis schwächen. */
const ENEMY_BANNERS: Partial<Record<BannerId, Effect>> = {
  rabenbanner: (m) => {
    m.damage -= 30;
  },
  schreckensbanner: (m) => {
    m.speed -= 30;
    m.cooldown += 15;
  },
  rostbanner: (m) => {
    m.armor -= 2;
  },
  fluchbanner: (m) => {
    m.taken += 20;
  },
};

const WEATHER: Record<ConditionId, Effect> = {
  regen: (m) => {
    m.rangedDamage -= 25;
  },
  nebel: (m, squad) => {
    if (isShooter(squad)) m.maxRange = 4000;
  },
  nacht: (m, squad) => {
    if (isShooter(squad)) m.range -= 2000;
  },
  glutsommer: (m, squad) => {
    if (squad.def.base === 'fuss') m.speed -= squad.heavyArmor ? 25 : 15;
  },
  frost: (m, squad) => {
    if (squad.def.base !== 'fuss') return;
    m.speed -= 15;
    m.damage -= 10;
  },
  schlamm: (m, squad) => {
    if (squad.def.base !== 'reiter') return;
    m.speed -= 30;
    m.noCharge = true;
  },
  glatteis: (m, squad) => {
    const { base } = squad.def;
    if (base === 'reiter' || base === 'geraet') m.noCharge = true;
    if (base === 'reiter') m.meleeDamage -= 15;
  },
  // Sand in den Augen: Schützen treffen schlechter und sehen nicht so weit.
  staubsturm: (m, squad) => {
    if (!isShooter(squad)) return;
    m.rangedDamage -= 15;
    m.range -= 1000;
  },
};

/** Liegen die Mitten zweier Trupps höchstens einen Banner-Umkreis auseinander? */
function isNear(a: BattleSquad, b: BattleSquad): boolean {
  const dx = a.centerX - b.centerX;
  const dy = a.centerY - b.centerY;
  return dx * dx + dy * dy <= BANNER_RADIUS * BANNER_RADIUS;
}

function applyBanner(battle: Battle, carrier: BattleSquad, banner: BannerId): void {
  const onlyFor = BANNERS[banner]?.arch;
  for (const squad of battle.squads) {
    if (!squad.present || !isNear(squad, carrier)) continue;
    if (squad.side !== carrier.side) ENEMY_BANNERS[banner]?.(squad.modifiers, squad);
    else if (!onlyFor || onlyFor === squad.archetype) ALLY_BANNERS[banner]?.(squad.modifiers, squad);
  }
}

/** Fähigkeiten durch Relikte, die von Zeit, Verlusten oder Nachbarn abhängen. */
function applyPerks(battle: Battle, squad: BattleSquad): void {
  const { perks: p, modifiers: m } = squad;
  if (p.openSpeed && battle.tick <= OPEN_TICKS) m.speed += p.openSpeed;
  if (p.openArrow && battle.tick <= OPEN_TICKS) m.rangedTaken -= p.openArrow;
  if (p.lateHaste && battle.tick >= LATE_TICK) m.cooldown -= p.lateHaste;
  if (p.lastStand && squad.present * 2 <= squad.stats.size) m.armor += p.lastStand;
  if (p.pack) {
    let near = 0;
    for (const other of battle.squads) if (other !== squad && other.present && other.side === squad.side && isNear(other, squad)) near++;
    m.damage += p.pack * Math.min(PACK_MAX, near);
  }
}

export function updateModifiers(battle: Battle): void {
  const { squads, condition } = battle;
  for (const squad of squads) resetModifiers(squad.modifiers, squad.avenging ? REVENGE_DAMAGE : 0);
  for (const squad of squads) {
    if (!squad.present) continue;
    if (squad.auraDamage > 0 || squad.auraArmor > 0) {
      for (const other of squads) {
        if (!other.present || other.side !== squad.side || !isNear(other, squad)) continue;
        other.modifiers.damage += squad.auraDamage;
        other.modifiers.armor += squad.auraArmor;
      }
    }
    squad.modifiers.rangedTaken -= squad.arrowPct;
    applyPerks(battle, squad);
    if (squad.banner) applyBanner(battle, squad, squad.banner);
  }
  if (!condition) return;
  for (const squad of squads) if (squad.present && !squad.modifiers.ignoresWeather) WEATHER[condition](squad.modifiers, squad);
}

/** Banner der Rache: Fällt ein Trupp im Umkreis, kämpfen die übrigen im Umkreis stärker. */
export function triggerRevenge(battle: Battle, fallen: BattleSquad): void {
  for (const carrier of battle.squads) {
    if (carrier.banner !== 'rache' || carrier === fallen || carrier.side !== fallen.side) continue;
    if (carrier.remaining <= 0 || !isNear(fallen, carrier)) continue;
    for (const squad of battle.squads) if (squad.side === carrier.side && squad.present && isNear(squad, carrier)) squad.avenging = true;
  }
}
