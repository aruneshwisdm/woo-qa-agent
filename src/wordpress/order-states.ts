import { VALID_ORDER_TRANSITIONS, type WooOrderState } from './domain.js';

export function isValidTransition(from: WooOrderState, to: WooOrderState): boolean {
  return VALID_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function getAvailableTransitions(state: WooOrderState): WooOrderState[] {
  return VALID_ORDER_TRANSITIONS[state] ?? [];
}
