import Phaser from 'phaser';
import { createTextures } from '../gfx/textures';
import { createBattleFxTextures } from '../gfx/battleFx';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    createTextures(this);
    createBattleFxTextures(this);
    this.scene.start('Menu');
  }
}
