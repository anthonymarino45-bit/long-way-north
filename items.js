// Everything that can be carried or worn after the end of the world: wasteland gear, food, water, vehicle parts.
import { WASTE_GEAR } from './lib/skills/wasteland-gear.js';
import { LIFE_ITEMS } from './lib/skills/life.js'; // already holds all food, water and vehicle parts

export const ITEMS = {
  ...WASTE_GEAR,
  ...LIFE_ITEMS,
};

export const RECIPES = [
  { makes: 'bandage', needs: { cloth: 2 } },
];