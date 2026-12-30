/**
 * Tainted Psyker (Enemies Within p. 58, pure): on a Focus Power test the psyker may gain Corruption points up to his Psy Rating. For every point:
 * +10 on the test, and +5 on the roll on the Psychic Phenomena table. The Corruption is booked after the roll (combat/taint.mjs).
 */
import { hasTalent } from './talent-query.mjs';

export const TEST_BONUS = 10;
export const PHENOMENA_STEP = 5;

export const taintedOffered = ({ talents = [] } = {}) => hasTalent(talents, 'Tainted Psyker');

/** The points that count: whole, not below 0, not above the Psy Rating, and 0 without the talent */
export const taintedPoints = ({ talents = [], points = 0, psyRating = 0 } = {}) => (taintedOffered({ talents }) ? Math.min(Math.max(0, Math.trunc(Number(points)) || 0), Math.max(0, Math.trunc(Number(psyRating)) || 0)) : 0);

export const taintedBonus = (points) => TEST_BONUS * (Number(points) || 0);
export const taintedPhenomena = (points) => PHENOMENA_STEP * (Number(points) || 0);
