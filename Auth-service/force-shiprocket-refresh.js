/**
 * Force Shiprocket Data Refresh
 * Clears old data and fetches fresh data from API
 */

require('dotenv').config();
const { ScanCommand, DeleteCommand } = require('@aws-sdk/lib-dynamodb');
const { dynamoDB } = require('./config/aws.config');
const shiprocketService = require('./services/shiprocket.service');

const SHIPMENTS_TABLE = process.env.SHIPROCKET_SHIPMENTS_TABLE || 'shiprocket_shipments';

async function forceShiprocketRefresh() {
  try {
    console.log(`\n🔄 Force Shiprocket Data Refresh...`);
    console.log(`========================================\n`);

    // Step 1: Get Shiprocket connection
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

    // Step 2: Delete old cached data
    console.log(`🗑️  Deleting old cached data...`);
    
    const scanCommand = new ScanCommand({
      TableName: SHIPMENTS_TABLE,
      FilterExpression: 'userId = :userId',
      ExpressionAttributeValues: {
        ':userId': userId
      }
    });

    const scanResult = await dynamoDB.send(scanCommand);
    const oldRecords = scanResult.Items || [];

    console.log(`   Found ${oldRecords.length} old records to delete`);

    let deletedCount = 0;
    for (const record of oldRecords) {
      try {
        const deleteCommand = new DeleteCommand({
          TableName: SHIPMENTS_TABLE,
          Key: {
            userId: record.userId,
            shipmentId: record.shipmentId
          }
        });
        await dynamoDB.send(deleteCommand);
        deletedCount++;
      } catch (error) {
        console.warn(`   ⚠️  Failed to delete record ${record.shipmentId}`);
      }
    }

    console.log(`   ✅ Deleted ${deletedCount} old records\n`);

    // Step 3: Fetch fresh data from API
    console.log(`📦 Fetching fresh data from Shiprocket API...`);
    
    // Calculate date range (last 30 days)
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 30);

    const startDateStr = startDate.toISOString().split('T')[0];
    const endDateStr = endDate.toISOString().split('T')[0];

    console.log(`   Date range: ${startDateStr} to ${endDateStr}`);

    const result = await shiprocketService.fetchOrdersDirectly(token, {
      startDate: startDateStr,
      endDate: endDateStr,
      maxPages: 20,
      perPage: 250
    });

    if (!result.success) {
      console.log(`❌ Failed to fetch data: ${result.error}\n`);
      return;
    }

    const shipments = result.shipments || [];
    console.log(`   ✅ Fetched ${shipments.length} records from API\n`);

    // Step 4: Save fresh data to database
    console.log(`💾 Saving fresh data to database...`);
    
    const saveResult = await shiprocketService.saveShiprocketDataToDB(userId, shipments);
    
    console.log(`   ✅ Saved ${saveResult.saved} records\n`);

    // Step 5: Analyze shipping costs
    console.log(`📊 Analyzing shipping costs...`);
    
    const deliveredShipments = shipments.filter(s => {
      const status = (s.status || '').toUpperCase();
      return status.includes('DELIVERED') && !status.includes('RTO');
    });

    let totalShippingCost = 0;
    let shipmentsWithCost = 0;

    deliveredShipments.forEach(shipment => {
      const cost = parseFloat(shipment.shippingCharges || shipment.freightCharges || 0);
      if (cost > 0) {
        totalShippingCost += cost;
        shipmentsWithCost++;
      }
    });

    console.log(`   Total shipments: ${shipments.length}`);
    console.log(`   Delivered: ${deliveredShipments.length}`);
    console.log(`   With shipping cost: ${shipmentsWithCost}`);
    console.log(`   Total shipping cost: ₹${totalShippingCost.toFixed(2)}`);
    console.log(`   Average per shipment: ₹${shipmentsWithCost > 0 ? (totalShippingCost / shipmentsWithCost).toFixed(2) : '0.00'}\n`);

    console.log(`========================================`);
    console.log(`✅ Refresh completed successfully!`);
    console.log(`\n📋 Next Steps:`);
    console.log(`   1. Refresh your dashboard`);
    console.log(`   2. Shipping costs should now display correctly`);
    console.log(`   3. Net profit calculations will be accurate\n`);

  } catch (error) {
    console.error(`\n❌ Refresh failed:`, error.message);
    console.error(error.stack);
  }
}

// Run the refresh
forceShiprocketRefresh();
