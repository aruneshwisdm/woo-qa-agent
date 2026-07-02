import type { Step } from '../core/types.js';

export const WOO_SELECTORS = {
  shop: {
    addToCart: (productName: string) =>
      `button[data-product_name="${productName}"], .add_to_cart_button:has-text("${productName}")`,
    viewCart: '.added_to_cart, a:has-text("View cart")',
    productLink: (name: string) => `a.woocommerce-loop-product__link:has-text("${name}")`,
  },
  cart: {
    proceedToCheckout: '.checkout-button, a:has-text("Proceed to checkout")',
    updateCart: 'button[name="update_cart"]',
    removeItem: '.remove',
    couponField: '#coupon_code',
    applyCoupon: 'button[name="apply_coupon"]',
    cartTotal: '.order-total .amount',
  },
  checkout: {
    firstName: '#billing_first_name',
    lastName: '#billing_last_name',
    address1: '#billing_address_1',
    city: '#billing_city',
    postcode: '#billing_postcode',
    phone: '#billing_phone',
    email: '#billing_email',
    country: '#billing_country',
    state: '#billing_state',
    placeOrder: '#place_order',
    orderReceived: '.woocommerce-order-received, .entry-title:has-text("Order received")',
  },
  blocksCheckout: {
    firstName: '#billing-first_name, #email',
    lastName: '#billing-last_name',
    address1: '#billing-address_1',
    city: '#billing-city',
    postcode: '#billing-postcode',
    phone: '#billing-phone, #phone',
    email: '#email',
    placeOrder: '.wc-block-components-checkout-place-order-button, button:has-text("Place Order")',
  },
  account: {
    loginUsername: '#username',
    loginPassword: '#password',
    loginButton: 'button[name="login"], button:has-text("Log in")',
    registerEmail: '#reg_email',
    registerPassword: '#reg_password',
    registerButton: 'button[name="register"], button:has-text("Register")',
  },
  admin: {
    loginUsername: '#user_login',
    loginPassword: '#user_pass',
    loginButton: '#wp-submit',
    addNewProduct: '.page-title-action:has-text("Add New"), a:has-text("Add New")',
    productTitle: '#title, #post-title-0',
    publishButton: '#publish, .editor-post-publish-button',
    orderStatus: '#order_status',
    updateOrder: 'button.save_order, button:has-text("Update")',
  },
} as const;

const TARGET_SELECTOR_MAP: Record<string, string> = {
  'Add to Cart button': WOO_SELECTORS.shop.addToCart(''),
  'View Cart': WOO_SELECTORS.shop.viewCart,
  'Proceed to Checkout': WOO_SELECTORS.cart.proceedToCheckout,
  'Billing First Name': WOO_SELECTORS.checkout.firstName,
  'Billing Last Name': WOO_SELECTORS.checkout.lastName,
  'Billing Street Address': WOO_SELECTORS.checkout.address1,
  'Billing City': WOO_SELECTORS.checkout.city,
  'Billing Postcode': WOO_SELECTORS.checkout.postcode,
  'Billing Phone': WOO_SELECTORS.checkout.phone,
  'Billing Email': WOO_SELECTORS.checkout.email,
  'Billing Country': WOO_SELECTORS.checkout.country,
  'Billing State': WOO_SELECTORS.checkout.state,
  'Place Order': WOO_SELECTORS.checkout.placeOrder,
  'order confirmation': WOO_SELECTORS.checkout.orderReceived,
};

export function resolveWpSelector(step: Step): string | null {
  for (const [key, selector] of Object.entries(TARGET_SELECTOR_MAP)) {
    if (step.target.toLowerCase().includes(key.toLowerCase())) {
      return selector;
    }
  }
  return null;
}
