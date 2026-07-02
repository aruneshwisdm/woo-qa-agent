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
    firstName: '#billing-first_name',
    lastName: '#billing-last_name',
    address1: '#billing-address_1',
    city: '#billing-city',
    postcode: '#billing-postcode',
    phone: '#billing-phone, #phone',
    email: '#email',
    country: '#billing-country',
    state: '#billing-state',
    placeOrder: '.wc-block-components-checkout-place-order-button, button:has-text("Place Order")',
    orderReceived: '.woocommerce-order-received, h1:has-text("Order received")',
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

function combine(classic: string, block: string): string {
  const parts = new Set([...classic.split(', '), ...block.split(', ')]);
  return [...parts].join(', ');
}

const TARGET_SELECTOR_MAP: Record<string, string> = {
  'Add to Cart button': WOO_SELECTORS.shop.addToCart(''),
  'View Cart': WOO_SELECTORS.shop.viewCart,
  'Proceed to Checkout': WOO_SELECTORS.cart.proceedToCheckout,
  'Billing First Name': combine(WOO_SELECTORS.checkout.firstName, WOO_SELECTORS.blocksCheckout.firstName),
  'Billing Last Name': combine(WOO_SELECTORS.checkout.lastName, WOO_SELECTORS.blocksCheckout.lastName),
  'Billing Street Address': combine(WOO_SELECTORS.checkout.address1, WOO_SELECTORS.blocksCheckout.address1),
  'Billing City': combine(WOO_SELECTORS.checkout.city, WOO_SELECTORS.blocksCheckout.city),
  'Billing Postcode': combine(WOO_SELECTORS.checkout.postcode, WOO_SELECTORS.blocksCheckout.postcode),
  'Billing Phone': combine(WOO_SELECTORS.checkout.phone, WOO_SELECTORS.blocksCheckout.phone),
  'Billing Email': combine(WOO_SELECTORS.checkout.email, WOO_SELECTORS.blocksCheckout.email),
  'Billing Country': combine(WOO_SELECTORS.checkout.country, WOO_SELECTORS.blocksCheckout.country),
  'Billing State': combine(WOO_SELECTORS.checkout.state, WOO_SELECTORS.blocksCheckout.state),
  'Place Order': combine(WOO_SELECTORS.checkout.placeOrder, WOO_SELECTORS.blocksCheckout.placeOrder),
  'order confirmation': combine(WOO_SELECTORS.checkout.orderReceived, WOO_SELECTORS.blocksCheckout.orderReceived),
};

export function resolveWpSelector(step: Step): string | null {
  for (const [key, selector] of Object.entries(TARGET_SELECTOR_MAP)) {
    if (step.target.toLowerCase().includes(key.toLowerCase())) {
      return selector;
    }
  }
  return null;
}
