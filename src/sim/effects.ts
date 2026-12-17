// Bedingungen (Wetter, Tageszeit, Boden) und Banner der Kampagne. Gilt für Simulation und Oberfläche.

export type ConditionId = 'regen' | 'nebel' | 'nacht' | 'glutsommer' | 'frost' | 'schlamm' | 'glatteis';

export interface ConditionDef {
  id: ConditionId;
  name: string;
  icon: string;
  text: string;
}

export const CONDITIONS: Record<ConditionId, ConditionDef> = {
  regen: { id: 'regen', name: 'Regen', icon: '☂', text: 'Nasse Sehnen: Fernkampf −25 % Schaden.' },
  nebel: { id: 'nebel', name: 'Nebel', icon: '≋', text: 'Schützen sehen nur 4 Felder weit.' },
  nacht: { id: 'nacht', name: 'Nacht', icon: '☾', text: 'Schützen −2 Felder Reichweite. Hinterhalt +25 % Schaden.' },
  glutsommer: { id: 'glutsommer', name: 'Glutsommer', icon: '☀', text: 'Fußtruppen −15 % Tempo, in schwerer Rüstung −25 %.' },
  frost: { id: 'frost', name: 'Frost', icon: '❄', text: 'Fußtruppen −15 % Tempo und −10 % Schaden.' },
  schlamm: { id: 'schlamm', name: 'Schlamm', icon: '≈', text: 'Reiter −30 % Tempo, kein Ansturm.' },
  glatteis: { id: 'glatteis', name: 'Glatteis', icon: '✱', text: 'Reiter ohne Ansturm, Lanze und Säbel −15 % Schaden.' },
};
export const CONDITION_IDS = Object.keys(CONDITIONS) as ConditionId[];

export type BannerId =
  | 'wolkenschild' | 'eiserne_linie' | 'pfahlwall' | 'falkenauge' | 'sturmbanner' | 'blutbanner' | 'rabenbanner'
  | 'wetterfahne' | 'kriegstrommel' | 'schreckensbanner' | 'ahnenbanner' | 'ansturmstandarte' | 'rache' | 'feldscher';

export interface BannerDef {
  id: BannerId;
  name: string;
  text: string;
  /** Ruhm zum Freischalten. */
  fame: number;
  /** Farbe des Tuchs. */
  color: number;
}

export const BANNERS: Record<BannerId, BannerDef> = {
  eiserne_linie: { id: 'eiserne_linie', name: 'Eiserne Linie', text: 'Eigene Trupps im Umkreis +1 Rüstung.', fame: 8, color: 0x8a96a6 },
  blutbanner: { id: 'blutbanner', name: 'Blutbanner', text: 'Eigene Trupps im Umkreis +10 % Schaden.', fame: 8, color: 0xa02020 },
  sturmbanner: { id: 'sturmbanner', name: 'Sturmbanner', text: 'Eigene Trupps im Umkreis +15 % Tempo.', fame: 8, color: 0x3a7ab8 },
  wolkenschild: { id: 'wolkenschild', name: 'Wolkenschild', text: 'Eigene Trupps im Umkreis −20 % Fernkampfschaden.', fame: 8, color: 0xc8d0dc },
  pfahlwall: { id: 'pfahlwall', name: 'Pfahlwall', text: 'Eigene Trupps im Umkreis +25 % Schaden gegen Reiter.', fame: 12, color: 0x7a5a30 },
  falkenauge: { id: 'falkenauge', name: 'Falkenauge', text: 'Eigene Schützen im Umkreis +1 Feld Reichweite.', fame: 12, color: 0xc8a040 },
  rabenbanner: { id: 'rabenbanner', name: 'Rabenbanner', text: 'Feinde im Umkreis −10 % Schaden.', fame: 12, color: 0x202028 },
  wetterfahne: { id: 'wetterfahne', name: 'Wetterfahne', text: 'Bedingungen wirken nicht auf eigene Trupps im Umkreis.', fame: 12, color: 0x60a0a0 },
  kriegstrommel: { id: 'kriegstrommel', name: 'Kriegstrommel', text: 'Eigene Trupps im Umkreis greifen 10 % schneller an.', fame: 12, color: 0xb06030 },
  schreckensbanner: { id: 'schreckensbanner', name: 'Schreckensbanner', text: 'Feinde im Umkreis −10 % Tempo.', fame: 12, color: 0x502060 },
  ahnenbanner: { id: 'ahnenbanner', name: 'Ahnenbanner', text: 'Eigene Trupps im Umkreis kämpfen wie ein Rang höher (+10 % Schaden, −10 % Schaden erlitten); Elite +15 % Schaden.', fame: 12, color: 0xe0c060 },
  ansturmstandarte: { id: 'ansturmstandarte', name: 'Ansturmstandarte', text: 'Eigene Trupps im Umkreis +25 % Ansturmschaden.', fame: 12, color: 0xd08020 },
  rache: { id: 'rache', name: 'Banner der Rache', text: 'Fällt ein eigener Trupp im Umkreis, kämpfen alle im Umkreis +15 % stärker.', fame: 12, color: 0x601010 },
  feldscher: { id: 'feldscher', name: 'Feldscherbanner', text: 'Eigene Trupps im Umkreis heilen langsam (1,5 % Leben je Sekunde).', fame: 12, color: 0xe8e8e0 },
};
export const BANNER_IDS = Object.keys(BANNERS) as BannerId[];
/** Umkreis eines Banners in Milli-Feldern (2 Felder, gemessen von Truppmitte zu Truppmitte, plus etwas Spiel). */
export const BANNER_RADIUS = 2500;
