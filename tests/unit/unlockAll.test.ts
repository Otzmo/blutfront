import { describe, expect, it } from 'vitest';
import { unlockedBanners, unlockedBonuses } from '../../src/core/campaign';
import { emptyProfile, memoryProfileStore, saveProfile, useProfileStore } from '../../src/core/profile';
import { unlockedRelics } from '../../src/core/relics';
import { unlockedSpecs } from '../../src/core/specs';
import { UNLOCK_ALL } from '../../src/core/unlockAll';

describe('Testversion mit allen Freischaltungen', () => {
  it('ist außerhalb des Artefakts aus: neues Profil hat nur das Freie', () => {
    useProfileStore(memoryProfileStore());
    saveProfile(emptyProfile());
    expect(UNLOCK_ALL).toBe(false);
    expect(unlockedBanners('menschen')).toEqual([]);
    expect(unlockedSpecs('menschen')).toEqual([]);
    expect(unlockedBonuses('menschen')).toHaveLength(3);
    expect(unlockedRelics('menschen')).toHaveLength(3);
  });
});
