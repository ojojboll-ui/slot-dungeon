// Build-time configuration: version, compliance profiles and defaults.

export const VERSION = '6.0.0';
export const GAME_ID = 'one-armed-hero';
export const DEMO = true;                  // play money only; there is no cashier in this build
export const DEMO_BALANCE = 20000;

// Jurisdiction profiles. The operator picks one; nothing here changes the game's mathematics.
export const PROFILES = {
  INTL: { name: 'International', autoplay: true, turbo: true, bonusBuy: true, gamble: true, minSpinMs: 0,    realityCheckMin: 60 },
  UK:   { name: 'UK (strict)',   autoplay: false, turbo: false, bonusBuy: false, gamble: true, minSpinMs: 2500, realityCheckMin: 60 },
};
export const AUTOPLAY_SPINS = 25;

export const DEFAULT_SETTINGS = { profile: 'INTL', sound: true, music: 0.5, crt: true, gore: true, turbo: false, reducedMotion: false };
