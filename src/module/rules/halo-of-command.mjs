/**
 * Halo of Command (Core Rulebook p. 127, pure): skills with the Social or Leadership aptitude reach friendly NPCs within 10 × Fellowship Bonus metres;
 * with the talent within 100 × Fellowship Bonus metres. The system does not check distances for these tests: the value is SHOWN in the Inspire and
 * Terrify dialogs so the table can see who is in reach.
 */
import { hasTalent } from './talent-query.mjs';

export const socialReach = (talents, fellowshipBonus) => (Math.max(0, Number(fellowshipBonus) || 0)) * (hasTalent(talents, 'Halo of Command') ? 100 : 10);
