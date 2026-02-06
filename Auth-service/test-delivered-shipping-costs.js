/**
 * Test Delivered Shipments for Shipping Costs
 * Checks if delivered orders have shipping cost data
 */

require('dotenv').config();
const { ScanCommand } = require('@aws-sdk/lib-dynamodb');
const { dynamoDB } = require('./config/aws.config');
const axios = require('axios');

const SHIPROCKET_API_BASE = 'https://apiv2.shiprocket.in/v1/external';

async function testDeliveredShippingCosts() {
  try {
    console.log(`\n🔍 Testing Delivered Shipments for Shipping Costs...`);
    console.log(`========================================\n`);

    // Get Shiprocket connection
    const connCommand = new ScanCommand({
      TableName: 'shipping_connections',
      FilterExpression: 'platform = :platform',
      ExpressionAttributeValues: {
        ':platform': 'Shiprocket'
      },
      Limit: 1
    });

    const connResult = await dynamoDB.send(connCommand);
    
    if (!connResult.Items || connResult.Items.length === 0) {
      console.log(`❌ No Shiprocket connection found\n`);
      return;
    }

    const connection = connResult.Items[0];
    const token = connection.token;

    console.log(`✅ Using Shiprocket token for user: ${connection.userId}\n`);

    // Fetch shipments with DELIVERED status
    console.log(`📦 Fetching DELIVERED shipments from API...`);
    
    try {
      const response = await axios.get(`${SHIPROCKET_API_BASE}/shipments`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        params: {
          per_page: 50,
          status: 'DELIVERED' // Try to filter by status
        }
      });

      const allShipments = response.data.data || [];
      console.log(`✅ Fetched ${allShipments.length} shipments from API\n`);

      // Filter for delivered shipments
      const deliveredShipments = allShipments.filter(s => {
        const status = (s.status || '').toUpperCase();
        return status.includes('DELIVERED') && !status.includes('RTO');
      });

      console.log(`📊 Analysis:`);
      console.log(`   Total shipments: ${allShipments.length}`);
      console.log(`   Delivered shipments: ${deliveredShipments.length}\n`);

      if (deliveredShipments.length === 0) {
        console.log(`⚠️  No delivered shipments found in recent data`);
        console.log(`   Trying to fetch more pages...\n`);

        // Try fetching more pages
        for (let page = 2; page <= 5; page++) {
          const pageResponse = await axios.get(`${SHIPROCKET_API_BASE}/shipments`, {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            params: {
              per_page: 50,
              page: page
            }
          });

          const pageShipments = pageResponse.data.data || [];
          const pageDelivered = pageShipments.filter(s => {
            const status = (s.status || '').toUpperCase();
            return status.includes('DELIVERED') && !status.includes('RTO');
          });

          console.log(`   Page ${page}: ${pageShipments.length} shipments, ${pageDelivered.length} delivered`);

          deliveredShipments.push(...pageDelivered);

          if (pageDelivered.length > 0) break;
          if (pageShipments.length < 50) break; // Last page
        }

        console.log(`\n   Total delivered found: ${deliveredShipments.length}\n`);
      }

      if (deliveredShipments.length === 0) {
        console.log(`❌ No delivered shipments found in API data`);
        console.log(`   This might mean:`);
        console.log(`   1. No orders have been delivered yet`);
        console.log(`   2. Delivered orders are older than API pagination limit`);
        console.log(`   3. Need to use date range filters\n`);
        return;
      }

      // Analyze shipping costs in delivered shipments
      console.log(`🚚 Shipping Cost Analysis:\n`);

      let shipmentsWithCost = 0;
      let totalShippingCost = 0;
      const samples = [];

      deliveredShipments.forEach((shipment, index) => {
        const charges = shipment.charges || {};
        const freightCharges = parseFloat(charges.freight_charges) || 0;
        const codCharges = parseFloat(charges.cod_charges) || 0;
        const appliedWeight = parseFloat(charges.applied_weight_amount) || 0;

        const totalCost = freightCharges || appliedWeight || 0;

        if (totalCost > 0) {
          shipmentsWithCost++;
          totalShippingCost += totalCost;
        }

        // Collect first 3 samples
        if (index < 3) {
          samples.push({
            orderId: shipment.order_id,
            shipmentId: shipment.id,
            status: shipment.status,
            awb: shipment.awb,
            charges: charges,
            freightCharges: freightCharges,
            codCharges: codCharges,
            appliedWeight: appliedWeight,
            totalCost: totalCost
          });
        }
      });

      console.log(`📊 Results:`);
      console.log(`   Total delivered: ${deliveredShipments.length}`);
      console.log(`   With shipping cost: ${shipmentsWithCost}`);
      console.log(`   Without shipping cost: ${deliveredShipments.length - shipmentsWithCost}`);
      console.log(`   Total shipping cost: ₹${totalShippingCost.toFixed(2)}`);
      console.log(`   Average per shipment: ₹${shipmentsWithCost > 0 ? (totalShippingCost / shipmentsWithCost).toFixed(2) : '0.00'}\n`);

      if (shipmentsWithCost > 0) {
        console.log(`✅ SHIPPING COSTS ARE AVAILABLE!\n`);
      } else {
        console.log(`❌ NO SHIPPING COSTS FOUND!\n`);
      }

      // Show samples
      console.log(`🔍 Sample Delivered Shipments:\n`);
      samples.forEach((sample, index) => {
        console.log(`Sample ${index + 1}:`);
        console.log(`   Order ID: ${sample.orderId}`);
        console.log(`   Shipment ID: ${sample.shipmentId}`);
        console.log(`   Status: ${sample.status}`);
        console.log(`   AWB: ${sample.awb || 'N/A'}`);
        console.log(`   Charges:`, JSON.stringify(sample.charges, null, 2));
        console.log(`   Freight: ₹${sample.freightCharges}`);
        console.log(`   COD: ₹${sample.codCharges}`);
        console.log(`   Applied Weight: ₹${sample.appliedWeight}`);
        console.log(`   Total Cost: ₹${sample.totalCost}`);
        console.log(``);
      });

      // Recommendation
      console.log(`========================================`);
      if (shipmentsWithCost > 0) {
        console.log(`✅ Recommendation: Clear cache and refresh dashboard`);
        console.log(`   The API has shipping cost data available.`);
        console.log(`   Dashboard should show correct shipping costs after refresh.\n`);
      } else {
        console.log(`⚠️  Recommendation: Check Shiprocket dashboard`);
        console.log(`   1. Log into app.shiprocket.in`);
        console.log(`   2. Check if delivered orders show shipping charges`);
        console.log(`   3. If charges are shown, contact Shiprocket support about API`);
        console.log(`   4. If charges are not shown, they may not be calculated yet\n`);
      }

    } catch (apiError) {
      console.log(`❌ API call failed:`, apiError.message);
      if (apiError.response) {
        console.log(`   Status: ${apiError.response.status}`);
        console.log(`   Data:`, apiError.response.data);
      }
    }

  } catch (error) {
    console.error(`\n❌ Test failed:`, error.message);
    console.error(error.stack);
  }
}

// Run the test
testDeliveredShippingCosts();
