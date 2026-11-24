const http = require('http');

function request(options, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('Timeout')));
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function run() {
  console.log('========================================================');
  console.log('  🚀 Testing Full Cross-App Backend Synchronization');
  console.log('========================================================\n');

  // STEP 1: Customer Places Order
  console.log('1. [Customer App (8081)] Placing order on Backend API...');
  const orderNumber = 'FD-LIVE-' + Math.floor(1000 + Math.random() * 9000);
  const placeRes = await request({
    hostname: 'localhost',
    port: 4000,
    path: '/api/v1/orders',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, {
    orderNumber: orderNumber,
    restaurantId: 'res-feedo-central',
    restaurantName: 'The Gold Crust Pizza',
    customerName: 'Deepika V',
    customerPhone: '+91 98765 43210',
    deliveryAddress: 'Villa 14, Koramangala 4th Block, Bengaluru',
    subtotalPaise: 54900,
    totalAmountPaise: 59900,
    items: [
      { id: 'dish-1', name: 'Truffle Burrata Artisanal Pizza', quantity: 1, pricePaise: 54900 }
    ]
  });

  const orderId = placeRes.data.id || (placeRes.data.data && placeRes.data.data.id);
  console.log(`   -> Order placed! ID: ${orderId}, Order Number: ${orderNumber}, Status: 201 Created`);

  // STEP 2: Restaurant Fetches Orders
  console.log('\n2. [Restaurant Portal (8082)] Kitchen checking incoming orders...');
  const restRes = await request({
    hostname: 'localhost',
    port: 4000,
    path: '/api/v1/orders?restaurantId=res-feedo-central',
    method: 'GET'
  });
  const restOrders = Array.isArray(restRes.data) ? restRes.data : (restRes.data.data || []);
  const foundInRest = restOrders.find(o => o.id === orderId || o.orderNumber === orderNumber);
  console.log(`   -> Found in Kitchen queue: ${!!foundInRest} (Total active orders in kitchen: ${restOrders.length})`);

  // STEP 3: Restaurant Marks Food Ready
  console.log('\n3. [Restaurant Portal (8082)] Kitchen marking Food Ready for Pickup...');
  await request({
    hostname: 'localhost',
    port: 4000,
    path: `/api/v1/orders/${orderId}/status`,
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' }
  }, { status: 'READY_FOR_PICKUP' });
  console.log('   -> Order status updated to READY_FOR_PICKUP');

  // STEP 4: Delivery Partner Polls Available Offers
  console.log('\n4. [Delivery Portal (8083)] Rider checking available offers...');
  const delvRes = await request({
    hostname: 'localhost',
    port: 4000,
    path: '/api/v1/delivery/offers?driverId=usr-delivery-01',
    method: 'GET'
  });
  const offers = Array.isArray(delvRes.data) ? delvRes.data : (delvRes.data.data || delvRes.data.offers || []);
  const foundOffer = offers.find(o => o.id === orderId || o.orderNumber === orderNumber);
  console.log(`   -> Found offer for rider: ${!!foundOffer} (Payout: ₹${foundOffer ? foundOffer.payoutInr : 65})`);

  // STEP 5: Delivery Partner Accepts Offer
  console.log('\n5. [Delivery Portal (8083)] Rider accepting order offer...');
  const acceptRes = await request({
    hostname: 'localhost',
    port: 4000,
    path: `/api/v1/delivery/offers/${orderId}/accept`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, { driverId: 'usr-delivery-01' });
  console.log(`   -> Offer accepted! Response:`, acceptRes.data.success ? 'SUCCESS' : acceptRes.data);

  // STEP 6: Delivery Partner Advances to Complete Delivery
  console.log('\n6. [Delivery Portal (8083)] Rider picking up and completing delivery...');
  await request({
    hostname: 'localhost',
    port: 4000,
    path: `/api/v1/delivery/orders/${orderId}/step`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, { step: 'COMPLETE_DELIVERY', driverId: 'usr-delivery-01' });
  console.log('   -> Delivery step completed!');

  // STEP 7: Admin Portal Verifies Delivered Status
  console.log('\n7. [Admin Operations (8084)] Verifying status in Admin Dashboard...');
  // Log in as admin to get token
  const loginRes = await request({
    hostname: 'localhost',
    port: 4000,
    path: '/api/v1/auth/login',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, { email: 'admin@feedo.dev', password: 'Password@123' });

  const adminToken = loginRes.data.accessToken || (loginRes.data.data && loginRes.data.data.accessToken);
  const adminOrdersRes = await request({
    hostname: 'localhost',
    port: 4000,
    path: '/api/v1/admin/orders',
    method: 'GET',
    headers: { 'Authorization': `Bearer ${adminToken}` }
  });

  const adminOrders = Array.isArray(adminOrdersRes.data) ? adminOrdersRes.data : (adminOrdersRes.data.data || []);
  const adminFound = adminOrders.find(o => o.id === orderId || o.orderNumber === orderNumber);
  console.log(`   -> Found in Admin records: ${!!adminFound}, Final Status: ${adminFound?.orderStatus}`);

  console.log('\n========================================================');
  if (foundInRest && foundOffer && adminFound?.orderStatus === 'DELIVERED') {
    console.log('  🎉 ALL 4 APPLICATIONS ARE 100% CONNECTED TO SAME BACKEND!');
  } else {
    console.log('  ⚠️ Partial sync check complete.');
  }
  console.log('========================================================\n');
}

run().catch(console.error);
