export const WP_ADMIN_PATH = '/wp-admin';
export const WP_LOGIN_PATH = '/wp-login.php';

export const WOO_PAGES = {
  shop: '/shop',
  cart: '/cart',
  checkout: '/checkout',
  myAccount: '/my-account',
} as const;

export const WOO_ORDER_STATES = [
  'pending',
  'processing',
  'on-hold',
  'completed',
  'cancelled',
  'refunded',
  'failed',
] as const;

export type WooOrderState = (typeof WOO_ORDER_STATES)[number];

export const VALID_ORDER_TRANSITIONS: Record<WooOrderState, WooOrderState[]> = {
  pending: ['processing', 'on-hold', 'completed', 'cancelled', 'failed'],
  processing: ['on-hold', 'completed', 'cancelled', 'refunded'],
  'on-hold': ['processing', 'completed', 'cancelled'],
  completed: ['refunded'],
  cancelled: ['processing'],
  refunded: [],
  failed: ['processing', 'pending'],
};

export const WP_ERROR_SELECTORS = [
  '.woocommerce-error',
  '.woocommerce-message',
  '.woocommerce-info',
  '.notice-error',
  '.notice-warning',
  '.notice-success',
  '.wp-die-message',
  '#error-page',
];
