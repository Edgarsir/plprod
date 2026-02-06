/**
 * Refresh Shiprocket Data - Last 60 Days
 * Fetches data for a longer period to include delivered orders
 */

require('dotenv').config();
const { ScanCommand } = require('@aws-sdk/lib-dynamodb');
const { dynamoDB } = require('./config/aws.config');
const shiprocketService = require('./services/shiprocket.service');

async function refreshShiprocket60Days() {
  try {
    console.log(`\n🔄 Refreshing Shiprocket Data (Last 60 Days)...`);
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

    // Calculate date range (last 60 days)
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 60);

    const startDateStr = startDate.toISOString().split('T')[0];
    const endDateStr = endDate.toISOString().split('T')[0];

    console.log(`📅 Date range: ${startDateStr} to ${endDateStr}\n`);

    // Fetch fresh data from API
    console.log(`📦 Fetching data from Shiprocket API...`);
    
    const result = await shiprocketService.fetchOrdersDirectly(token, {
      startDate: startDateStr,
      endDate: endDateStr,
      maxPages: 30, // More pages for 60 days
      perPage: 250
    });

    if (!result.success) {
      console.log(`❌ Failed to fetch data: ${result.error}\n`);
      return;
    }

    const shipments = result.shipments || [];
    console.log(`✅ Fetched ${shipments.length} records from API\n`);

    // Analyze data
    console.log(`📊 Data Analysis:\n`);

    const statusCounts = {};
    const deliveredShipments = [];
    let totalShippingCost = 0;
    let shipmentsWithCost = 0;

    shipments.forEach(shipment => {
      const status = (shipment.status || 'UNKNOWN').toUpperCase();
      statusCounts[status] = (statusCounts[status] || 0) + 1;

      if (status.includes('DELIVERED') && !status.includes('RTO')) {
        deliveredShipments.push(shipment);
        
        const cost = parseFloat(shipment.shippingCharges || shipment.freightCharges || 0);
        if (cost > 0) {
          totalShippingCost += cost;
          shipmentsWithCost++;
        }
      }
    });

    console.log(`Status Distribution:`);
    Object.entries(statusCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .forEach(([status, count]) => {
        console.log(`   ${status}: ${count}`);
      });

    console.log(`\n📦 Delivered Shipments:`);
    console.log(`   Total: ${deliveredShipments.length}`);
    console.log(`   With shipping cost: ${shipmentsWithCost}`);
    console.log(`   Without shipping cost: ${deliveredShipments.length - shipmentsWithCost}`);
    console.log(`   Total shipping cost: ₹${totalShippingCost.toFixed(2)}`);
    console.log(`   Average per shipment: ₹${shipmentsWithCost > 0 ? (totalShippingCost / shipmentsWithCost).toFixed(2) : '0.00'}\n`);

    // Save to database
    console.log(`💾 Saving to database...`);
    const saveResult = await shiprocketService.saveShiprocketDataToDB(userId, shipments);
    console.log(`✅ Saved ${saveResult.saved} records\n`);

    // Show samples
    if (deliveredShipments.length > 0) {
      console.log(`🔍 Sample Delivered Shipments:\n`);
      deliveredShipments.slice(0, 3).forEach((shipment, index) => {
        console.log(`Sample ${index + 1}:`);
        console.log(`   Order ID: ${shipment.orderId}`);
        console.log(`   Status: ${shipment.status}`);
        console.log(`   Shipping Cost: ₹${shipment.shippingCharges || shipment.freightCharges || 0}`);
        console.log(`   Order Date: ${shipment.orderDate}`);
        console.log(``);
      });
    }

    console.log(`========================================`);
    console.log(`✅ Refresh completed!`);
    console.log(`\n📋 Next Steps:`);
    console.log(`   1. Clear browser cache or use Ctrl+Shift+R`);
    console.log(`   2. Refresh dashboard`);
    console.log(`   3. Shipping costs should display correctly\n`);

  } catch (error) {
    console.error(`\n❌ Refresh failed:`, error.message);
    console.error(error.stack);
  }
}

// Run the refresh
refreshShiprocket60Days();
