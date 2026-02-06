/**
 * Fetch ALL Shiprocket Shipments
 * No date filter - get everything, then filter locally
 */

require('dotenv').config();
const { ScanCommand } = require('@aws-sdk/lib-dynamodb');
const { dynamoDB } = require('./config/aws.config');
const axios = require('axios');

const SHIPROCKET_API_BASE = 'https://apiv2.shiprocket.in/v1/external';

async function fetchAllShipments() {
  try {
    console.log(`\n🔄 Fetching ALL Shiprocket Shipments...`);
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
    const userId = connection.userId;
    const token = connection.token;

    console.log(`✅ Found connection for user: ${userId}\n`);
    console.log(`📦 Fetching shipments from API (NO date filter)...`);
    console.log(`   Target: ~932 shipments (from your dashboard)\n`);

    let allShipments = [];
    let currentPage = 1;
    const maxPages = 10; // Fetch up to 10 pages (2500 shipments)
    const perPage = 250;

    while (currentPage <= maxPages) {
      console.log(`   📄 Fetching page ${currentPage}/${maxPages}...`);

      try {
        const response = await axios.get(`${SHIPROCKET_API_BASE}/shipments`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          params: {
            per_page: perPage,
            page: currentPage
          }
        });

        const shipments = response.data.data || [];
        console.log(`      Found ${shipments.length} shipments`);

        if (shipments.length === 0) {
          console.log(`      No more shipments, stopping\n`);
          break;
        }

        allShipments = allShipments.concat(shipments);

        if (shipments.length < perPage) {
          console.log(`      Last page reached\n`);
          break;
        }

        currentPage++;

        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 500));

      } catch (error) {
        console.log(`      ❌ Error on page ${currentPage}:`, error.message);
        break;
      }
    }

    console.log(`✅ Fetched ${allShipments.length} total shipments\n`);

    // Analyze data
    console.log(`📊 Analyzing shipments...\n`);

    const statusCounts = {};
    const deliveredShipments = [];
    let totalShippingCost = 0;
    let shipmentsWithCost = 0;

    allShipments.forEach(shipment => {
      const status = (shipment.status || '').toUpperCase();
      statusCounts[status] = (statusCounts[status] || 0) + 1;

      if (status.includes('DELIVERED') && !status.includes('RTO')) {
        deliveredShipments.push(shipment);
        
        const charges = shipment.charges || {};
        const cost = parseFloat(charges.freight_charges || 0);
        
        if (cost > 0) {
          totalShippingCost += cost;
          shipmentsWithCost++;
        }
      }
    });

    console.log(`📦 Status Distribution (Top 15):`);
    Object.entries(statusCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .forEach(([status, count]) => {
        console.log(`   ${status}: ${count}`);
      });

    console.log(`\n🚚 Delivered Shipments Analysis:`);
    console.log(`   Total shipments: ${allShipments.length}`);
    console.log(`   Delivered: ${deliveredShipments.length}`);
    console.log(`   With shipping cost: ${shipmentsWithCost}`);
    console.log(`   Without shipping cost: ${deliveredShipments.length - shipmentsWithCost}`);
    console.log(`   Total shipping cost: ₹${totalShippingCost.toFixed(2)}`);
    console.log(`   Average per shipment: ₹${shipmentsWithCost > 0 ? (totalShippingCost / shipmentsWithCost).toFixed(2) : '0.00'}\n`);

    if (shipmentsWithCost > 0) {
      console.log(`✅ SHIPPING COSTS FOUND!\n`);
      
      // Show samples
      console.log(`🔍 Sample Delivered Shipments with Costs:\n`);
      deliveredShipments
        .filter(s => parseFloat((s.charges || {}).freight_charges || 0) > 0)
        .slice(0, 5)
        .forEach((shipment, index) => {
          const charges = shipment.charges || {};
          console.log(`Sample ${index + 1}:`);
          console.log(`   Order ID: ${shipment.order_id}`);
          console.log(`   Shipment ID: ${shipment.id}`);
          console.log(`   Status: ${shipment.status}`);
          console.log(`   Freight Charges: ₹${charges.freight_charges || 0}`);
          console.log(`   COD Charges: ₹${charges.cod_charges || 0}`);
          console.log(`   Created: ${shipment.created_at}`);
          console.log(``);
        });
    } else {
      console.log(`❌ NO SHIPPING COSTS FOUND!\n`);
    }

    console.log(`========================================`);
    console.log(`✅ Analysis completed!\n`);

    console.log(`📋 Summary:`);
    console.log(`   - API returned: ${allShipments.length} shipments`);
    console.log(`   - Dashboard shows: 932 shipments`);
    console.log(`   - Delivered found: ${deliveredShipments.length}`);
    console.log(`   - Dashboard delivered: 167`);
    console.log(`   - With shipping costs: ${shipmentsWithCost}\n`);

    if (allShipments.length < 932) {
      console.log(`⚠️  API returned fewer shipments than dashboard`);
      console.log(`   Possible reasons:`);
      console.log(`   1. API pagination limit`);
      console.log(`   2. Dashboard counts differently`);
      console.log(`   3. Need to fetch more pages\n`);
    }

  } catch (error) {
    console.error(`\n❌ Fetch failed:`, error.message);
    console.error(error.stack);
  }
}

// Run the fetch
fetchAllShipments();
