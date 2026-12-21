// Erfolge: Kennungen und Schwellen. Die Kennung ist zugleich die Kennung im Steamworks-Partnerbereich.
// Namen und Beschreibungen in den Sprachdateien (achievement.<id>.name / .desc), Prüfung in src/core/achievements.ts.
import { z } from 'zod';

const AchievementSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/),
  /** Schwelle für Zähl-Erfolge (Feinde, Schlachten, Welle). */
  n: z.int().positive().optional(),
});
export type AchievementDef = z.infer<typeof AchievementSchema>;

export const ACHIEVEMENTS: AchievementDef[] = z
  .array(AchievementSchema)
  .parse([
    { id: 'erster_sieg' },
    { id: 'feinde_100', n: 100 },
    { id: 'feinde_1000', n: 1000 },
    { id: 'schlachten_50', n: 50 },
    { id: 'ohne_verluste' },
    { id: 'knapp', n: 5 },
    { id: 'unterzahl' },
    { id: 'eine_art', n: 6 },
    { id: 'volles_heer', n: 12 },
    { id: 'elite' },
    { id: 'welle_10', n: 10 },
    { id: 'welle_20', n: 20 },
    { id: 'festung' },
    { id: 'rivale_faellt' },
    { id: 'sieg_knappe' },
    { id: 'sieg_kriegsherr' },
    { id: 'sieg_blutfront' },
  ]);

export const achievementById = (id: string) => ACHIEVEMENTS.find((a) => a.id === id);
