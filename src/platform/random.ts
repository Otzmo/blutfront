// Startwert für neue Läufe. Der einzige Zufall außerhalb des seedbaren Generators im Core.
export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
