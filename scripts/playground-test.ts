import { chromium, type Page, type Frame } from 'playwright';

const BLUEPRINT = {
  landingPage: '/wp-admin/',
  plugins: ['woocommerce'],
  login: true,
  steps: [
    {
      step: 'runPHP',
      code: `<?php
        require '/wordpress/wp-load.php';
        WC_Install::install();
        update_option('woocommerce_calc_taxes', 'no');
        update_option('woocommerce_enable_guest_checkout', 'yes');
        update_option('woocommerce_currency', 'USD');
        update_option('woocommerce_default_country', 'US:NY');

        // Create Shop/Cart/Checkout pages if missing
        $pages = ['shop' => '[products]', 'cart' => '[woocommerce_cart]', 'checkout' => '[woocommerce_checkout]'];
        foreach ($pages as $slug => $content) {
          if (!get_page_by_path($slug)) {
            $id = wp_insert_post(['post_title' => ucfirst($slug), 'post_name' => $slug, 'post_content' => $content, 'post_status' => 'publish', 'post_type' => 'page']);
            update_option('woocommerce_' . $slug . '_page_id', $id);
          }
        }

        // Create test product
        $product = new WC_Product_Simple();
        $product->set_name('Test Simple Product');
        $product->set_regular_price('19.99');
        $product->set_status('publish');
        $product->set_manage_stock(true);
        $product->set_stock_quantity(100);
        $product->save();

        // Enable Cash on Delivery
        update_option('woocommerce_cod_settings', ['enabled' => 'yes', 'title' => 'Cash on delivery']);

        echo 'Setup complete. Product ID: ' . $product->get_id();
      ?>`,
    },
  ],
};

async function getPlaygroundFrame(page: Page): Promise<Frame> {
  // Wait for the playground iframe to appear
  await page.waitForSelector('iframe', { timeout: 120000 });
  const iframeEl = await page.$('iframe');
  if (!iframeEl) throw new Error('No iframe found');
  const frame = await iframeEl.contentFrame();
  if (!frame) throw new Error('Could not get content frame');
  return frame;
}

async function waitForWPReady(frame: Frame): Promise<void> {
  // Wait until WordPress admin or a page has loaded
  await frame.waitForLoadState('domcontentloaded');
  // Try to detect WP admin dashboard or any WP page
  try {
    await frame.waitForSelector('#wpadminbar, #wpbody, .woocommerce, body', {
      timeout: 60000,
    });
  } catch {
    console.log('  Warning: Could not detect WP admin bar, continuing anyway...');
  }
}

async function runTest() {
  console.log('\n🚀 WordPress Playground + WooCommerce QA Test\n');
  console.log('─'.repeat(50));

  const browser = await chromium.launch({
    headless: false,
    args: ['--no-sandbox'],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
  });

  const page = await context.newPage();

  // Build Playground URL with blueprint
  const blueprintParam = encodeURIComponent(JSON.stringify(BLUEPRINT));
  const playgroundUrl = `https://playground.wordpress.net/#${JSON.stringify(BLUEPRINT)}`;

  console.log('Step 1: Opening WordPress Playground with WooCommerce...');
  await page.goto(playgroundUrl, { timeout: 120000, waitUntil: 'domcontentloaded' });

  console.log('Step 2: Waiting for Playground to boot...');
  const frame = await getPlaygroundFrame(page);
  await waitForWPReady(frame);
  console.log('  ✓ WordPress is ready');

  // Navigate to shop page
  console.log('\nStep 3: Navigating to /shop...');
  await frame.goto(frame.url().replace(/\/[^/]*$/, '') + '/?page_id=2');
  await frame.waitForLoadState('domcontentloaded');

  // Try navigating to /shop
  const currentUrl = frame.url();
  const baseUrl = new URL(currentUrl).origin;
  await frame.goto(`${baseUrl}/shop/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await frame.waitForTimeout(2000);

  // Check if product is visible
  const productVisible = await frame.locator('text=Test Simple Product').isVisible().catch(() => false);
  console.log(`  Product visible: ${productVisible ? '✓' : '✗'}`);

  if (productVisible) {
    // Test Add to Cart
    console.log('\nStep 4: Adding product to cart...');
    try {
      await frame.locator('.add_to_cart_button, button:has-text("Add to cart")').first().click({ timeout: 10000 });
      await frame.waitForTimeout(3000);
      console.log('  ✓ Add to Cart clicked');

      // Navigate to cart
      console.log('\nStep 5: Navigating to cart...');
      await frame.goto(`${baseUrl}/cart/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await frame.waitForTimeout(2000);

      const cartHasProduct = await frame.locator('text=Test Simple Product').isVisible().catch(() => false);
      console.log(`  Cart has product: ${cartHasProduct ? '✓' : '✗'}`);

      if (cartHasProduct) {
        // Proceed to checkout
        console.log('\nStep 6: Proceeding to checkout...');
        await frame.locator('.checkout-button, a:has-text("Proceed to checkout")').first().click({ timeout: 10000 });
        await frame.waitForLoadState('domcontentloaded');
        await frame.waitForTimeout(3000);

        // Fill checkout form
        console.log('\nStep 7: Filling checkout form...');
        const fields = [
          { selector: '#billing_first_name', value: 'Test' },
          { selector: '#billing_last_name', value: 'Customer' },
          { selector: '#billing_address_1', value: '123 Test Street' },
          { selector: '#billing_city', value: 'Test City' },
          { selector: '#billing_postcode', value: '10001' },
          { selector: '#billing_phone', value: '5551234567' },
          { selector: '#billing_email', value: 'test@example.com' },
        ];

        for (const field of fields) {
          try {
            await frame.locator(field.selector).fill(field.value, { timeout: 5000 });
            console.log(`  ✓ Filled ${field.selector}`);
          } catch {
            console.log(`  ✗ Could not fill ${field.selector}`);
          }
        }

        // Select country
        try {
          await frame.locator('#billing_country').selectOption('US', { timeout: 5000 });
          console.log('  ✓ Selected country');
        } catch {
          console.log('  ✗ Could not select country');
        }

        // Select state
        try {
          await frame.locator('#billing_state').selectOption('NY', { timeout: 5000 });
          console.log('  ✓ Selected state');
        } catch {
          console.log('  ✗ Could not select state');
        }

        // Take screenshot before placing order
        await page.screenshot({ path: 'screenshots/playground-checkout.png' });
        console.log('  📸 Screenshot saved: screenshots/playground-checkout.png');

        // Place order
        console.log('\nStep 8: Placing order...');
        try {
          await frame.locator('#place_order').click({ timeout: 30000 });
          await frame.waitForTimeout(5000);

          const orderReceived = await frame.locator('text=Order received').isVisible().catch(() => false);
          const orderThankYou = await frame.locator('text=Thank you').isVisible().catch(() => false);
          console.log(`  Order received: ${orderReceived || orderThankYou ? '✓' : '✗'}`);

          await page.screenshot({ path: 'screenshots/playground-order-received.png' });
          console.log('  📸 Screenshot saved: screenshots/playground-order-received.png');
        } catch (e) {
          console.log(`  ✗ Place order failed: ${e instanceof Error ? e.message : e}`);
        }
      }
    } catch (e) {
      console.log(`  ✗ Error: ${e instanceof Error ? e.message : e}`);
    }
  }

  console.log('\n' + '─'.repeat(50));
  console.log('Test complete. Browser will close in 5 seconds...');
  await page.waitForTimeout(5000);
  await browser.close();
}

runTest().catch((e) => {
  console.error('Fatal error:', e);
  process.exit(1);
});
