/**
 * Fetch Shiprocket Data - Last 30 Days
 * Matches the date range shown in Shiprocket dashboard
 */

require('dotenv').config();
const { ScanCommand } = require('@aws-sdk/lib-dynamodb');
const { dynamoDB } = require('./config/aws.config');
const shiprocketService = require('./services/shiprocket.service');

async function fetchLast30Days() {
  try {
    console.log(`\n🔄 Fetching Shiprocket Data (Last 30 Days)...`);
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

    // Calculate date range (last 30 days - matching Shiprocket dashboard)
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 30);

    const startDateStr = startDate.toISOString().split('T')[0];
    const endDateStr = endDate.toISOString().split('T')[0];

    console.log(`📅 Date range: ${startDateStr} to ${endDateStr}`);
    console.log(`   (Matching Shiprocket dashboard: Last 30 days)\n`);

    // Fetch fresh data from API with more pages
    console.log(`📦 Fetching data from Shiprocket API...`);
    console.log(`   Expected: ~932 total shipments (from your dashboard)\n`);
    
    const result = await shiprocketService.fetchOrdersDirectly(token, {
      startDate: startDateStr,
      endDate: endDateStr,
      maxPages: 50, // Increase to get all 932 shipments
      perPage: 250
    });

    if (!result.success) {
      console.log(`❌ Failed to fetch data: ${result.error}\n`);
      return;
    }

    const shipments = result.shipments || [];
    console.log(`✅ Fetched ${shipments.length} records from API\n`);

    // Analyze data to match dashboard
    console.log(`📊 Data Analysis (Matching Dashboard):\n`);

    const statusCounts = {
      total: shipments.length,
      pickupPending: 0,
      inTransit: 0,
      delivered: 0,
      ndrPending: 0,
      rto: 0
    };

    const deliveredShipments = [];
    let totalShippingCost = 0;
    let shipmentsWithCost = 0;

    shipments.forEach(shipment => {
      const status = (shipment.status || shipment.shipmentStatus || '').toUpperCase();
      const statusCode = shipment.statusCode;

      // Categorize by status (matching Shiprocket dashboard logic)
      if (status.includes('DELIVERED') && !status.includes('RTO')) {
        statusCounts.delivered++;
        deliveredShipments.push(shipment);
        
        const cost = parseFloat(shipment.shippingCharges || shipment.freightCharges || 0);
        if (cost > 0) {
          totalShippingCost += cost;
          shipmentsWithCost++;
        }
      } else if (status.includes('RTO') || status.includes('RETURN')) {
        statusCounts.rto++;
      } else if (status.includes('NDR') || status.includes('UNDELIVERED')) {
        statusCounts.ndrPending++;
      } else if (status.includes('TRANSIT') || status.includes('OUT FOR') || status.includes('PICKED')) {
        statusCounts.inTransit++;
      } else if (status.includes('NEW') || status.includes('PICKUP') || status.includes('READY')) {
        statusCounts.pickupPending++;
      }
    });

    console.log(`📦 Shipment Status Breakdown:`);
    console.log(`   Total Shipments: ${statusCounts.total} (Dashboard: 932)`);
    console.log(`   Pickup Pending: ${statusCounts.pickupPending} (Dashboard: 51)`);
    console.log(`   In-Transit: ${statusCounts.inTransit} (Dashboard: 194)`);
    console.log(`   Delivered: ${statusCounts.delivered} (Dashboard: 167) ✅`);
    console.log(`   NDR Pending: ${statusCounts.ndrPending} (Dashboard: 28)`);
    console.log(`   RTO: ${statusCounts.rto} (Dashboard: 157)\n`);

    if (statusCounts.total < 932) {
      console.log(`⚠️  API returned ${statusCounts.total} shipments, but dashboard shows 932`);
      console.log(`   This might be due to:`);
      console.log(`   1. API pagination limit (need more pages)`);
      console.log(`   2. Different date calculation`);
      console.log(`   3. Dashboard includes all statuses, API might filter some\n`);
    }

    console.log(`🚚 Shipping Cost Analysis:`);
    console.log(`   Delivered shipments: ${deliveredShipments.length}`);
    console.log(`   With shipping cost: ${shipmentsWithCost}`);
    console.log(`   Without shipping cost: ${deliveredShipments.length - shipmentsWithCost}`);
    console.log(`   Total shipping cost: ₹${totalShippingCost.toFixed(2)}`);
    console.log(`   Average per shipment: ₹${shipmentsWithCost > 0 ? (totalShippingCost / shipmentsWithCost).toFixed(2) : '0.00'}\n`);

    if (shipmentsWithCost > 0) {
      console.log(`✅ SHIPPING COSTS ARE AVAILABLE!\n`);
    } else {
      console.log(`❌ NO SHIPPING COSTS FOUND IN DELIVERED SHIPMENTS!\n`);
    }

    // Save to database
    console.log(`💾 Saving to database...`);
    const saveResult = await shiprocketService.saveShiprocketDataToDB(userId, shipments);
    console.log(`✅ Saved ${saveResult.saved} records\n`);

    // Show samples
    if (deliveredShipments.length > 0) {
      console.log(`🔍 Sample Delivered Shipments:\n`);
      deliveredShipments.slice(0, 5).forEach((shipment, index) => {
        const cost = parseFloat(shipment.shippingCharges || shipment.freightCharges || 0);
        console.log(`Sample ${index + 1}:`);
        console.log(`   Order ID: ${shipment.orderId}`);
        console.log(`   Status: ${shipment.status || shipment.shipmentStatus}`);
        console.log(`   Shipping Cost: ₹${cost.toFixed(2)}`);
        console.log(`   Order Date: ${shipment.orderDate}`);
        console.log(`   Source: ${shipment.source}`);
        console.log(``);
      });
    }

    console.log(`========================================`);
    console.log(`✅ Fetch completed!`);
    console.log(`\n📋 Summary:`);
    console.log(`   - Fetched ${shipments.length} shipments from API`);
    console.log(`   - Found ${deliveredShipments.length} delivered shipments`);
    console.log(`   - ${shipmentsWithCost} have shipping costs`);
    console.log(`   - Total shipping: ₹${totalShippingCost.toFixed(2)}`);
    console.log(`\n📋 Next Steps:`);
    console.log(`   1. Clear dashboard cache (Ctrl+Shift+R)`);
    console.log(`   2. Refresh dashboard`);
    console.log(`   3. Set date range to last 30 days`);
    console.log(`   4. Shipping costs should display\n`);

  } catch (error) {
    console.error(`\n❌ Fetch failed:`, error.message);
    console.error(error.stack);
  }
}

// Run the fetch
fetchLast30Days();
