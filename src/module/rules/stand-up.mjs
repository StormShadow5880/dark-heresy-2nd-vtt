/**
 * Stand Up (pure): getting up from Prone costs a Half Action; with Leap Up it is a Free Action. The entry exists only while the character is Prone.
 */
import { hasTalent } from './talent-query.mjs';

export const standUpCost = (talents) => (hasTalent(talents, 'Leap Up') ? 0 : 1);
export const standUpOffered = ({ prone = false } = {}) => !!prone;
