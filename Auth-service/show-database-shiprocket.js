/**
 * Show Shiprocket Database Contents
 * Displays what's currently stored in the database
 */

require('dotenv').config();
const { ScanCommand } = require('@aws-sdk/lib-dynamodb');
const { dynamoDB } = require('./config/aws.config');

const SHIPMENTS_TABLE = process.env.SHIPROCKET_SHIPMENTS_TABLE || 'shiprocket_shipments';

async function showDatabaseShiprocket() {
  try {
    console.log(`\n📊 Shiprocket Database Contents`);
    console.log(`========================================\n`);

    // Get Shiprocket connection to find userId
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

    const userId = connResult.Items[0].userId;
    console.log(`✅ User ID: ${userId}\n`);

    // Fetch all shipments from database
    console.log(`📦 Fetching shipments from database...\n`);

    let allShipments = [];
    let lastEvaluatedKey = null;

    do {
      const command = new ScanCommand({
        TableName: SHIPMENTS_TABLE,
        FilterExpression: 'userId = :userId',
        ExpressionAttributeValues: {
          ':userId': userId
        },
        ...(lastEvaluatedKey && { ExclusiveStartKey: lastEvaluatedKey })
      });

      const result = await dynamoDB.send(command);
      allShipments = allShipments.concat(result.Items || []);
      lastEvaluatedKey = result.LastEvaluatedKey;

      console.log(`   Fetched ${result.Items?.length || 0} records...`);
    } while (lastEvaluatedKey);

    console.log(`\n✅ Total records in database: ${allShipments.length}\n`);

    if (allShipments.length === 0) {
      console.log(`❌ No shipments found in database!`);
      console.log(`   Database is empty.\n`);
      return;
    }

    // Analyze the data
    console.log(`📊 DATABASE ANALYSIS\n`);
    console.log(`========================================\n`);

    // 1. Status breakdown
    const statusCounts = {};
    const deliveredShipments = [];
    const shipmentsWithCost = [];
    let totalShippingCost = 0;
    let totalRevenue = 0;

    allShipments.forEach(shipment => {
      const status = (shipment.status || shipment.shipmentStatus || 'UNKNOWN').toUpperCase();
      statusCounts[status] = (statusCounts[status] || 0) + 1;

      // Check if delivered
      if (status.includes('DELIVERED') && !status.includes('RTO')) {
        deliveredShipments.push(shipment);

        // Check shipping cost
        const cost = parseFloat(
          shipment.shippingCharges || 
          shipment.freightCharges || 
          shipment.totalCharges || 
          0
        );

        if (cost > 0) {
          shipmentsWithCost.push(shipment);
          totalShippingCost += cost;
        }

        // Check revenue
        const revenue = parseFloat(
          shipment.total || 
          shipment.orderValue || 
          shipment.totalAmount || 
          0
        );
        totalRevenue += revenue;
      }
    });

    console.log(`1️⃣ STATUS BREAKDOWN:\n`);
    Object.entries(statusCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .forEach(([status, count]) => {
        const percentage = ((count / allShipments.length) * 100).toFixed(1);
        console.log(`   ${status}: ${count} (${percentage}%)`);
      });

    console.log(`\n2️⃣ DELIVERED SHIPMENTS:\n`);
    console.log(`   Total delivered: ${deliveredShipments.length}`);
    console.log(`   With shipping cost: ${shipmentsWithCost.length}`);
    console.log(`   Without shipping cost: ${deliveredShipments.length - shipmentsWithCost.length}`);
    console.log(`   Total shipping cost: ₹${totalShippingCost.toFixed(2)}`);
    console.log(`   Average per shipment: ₹${shipmentsWithCost.length > 0 ? (totalShippingCost / shipmentsWithCost.length).toFixed(2) : '0.00'}`);
    console.log(`   Total revenue: ₹${totalRevenue.toFixed(2)}`);

    console.log(`\n3️⃣ DATE RANGE:\n`);
    const dates = allShipments
      .map(s => s.parsedOrderDate || s.orderDate)
      .filter(d => d)
      .sort();
    
    if (dates.length > 0) {
      console.log(`   Oldest order: ${dates[0]}`);
      console.log(`   Newest order: ${dates[dates.length - 1]}`);
    } else {
      console.log(`   No date information available`);
    }

    console.log(`\n4️⃣ DATA SOURCES:\n`);
    const sources = {};
    allShipments.forEach(s => {
      const source = s.source || 'unknown';
      sources[source] = (sources[source] || 0) + 1;
    });
    Object.entries(sources).forEach(([source, count]) => {
      console.log(`   ${source}: ${count}`);
    });

    console.log(`\n5️⃣ SYNC INFORMATION:\n`);
    const syncDates = allShipments
      .map(s => s.syncedAt)
      .filter(d => d)
      .sort();
    
    if (syncDates.length > 0) {
      console.log(`   First sync: ${syncDates[0]}`);
      console.log(`   Last sync: ${syncDates[syncDates.length - 1]}`);
    }

    // Show samples
    console.log(`\n========================================`);
    console.log(`📋 SAMPLE RECORDS\n`);

    if (shipmentsWithCost.length > 0) {
      console.log(`✅ DELIVERED WITH SHIPPING COSTS (First 5):\n`);
      shipmentsWithCost.slice(0, 5).forEach((shipment, index) => {
        const cost = parseFloat(
          shipment.shippingCharges || 
          shipment.freightCharges || 
          shipment.totalCharges || 
          0
        );
        const revenue = parseFloat(
          shipment.total || 
          shipment.orderValue || 
          shipment.totalAmount || 
          0
        );

        console.log(`${index + 1}. Order ID: ${shipment.orderId}`);
        console.log(`   Status: ${shipment.status || shipment.shipmentStatus}`);
        console.log(`   Revenue: ₹${revenue.toFixed(2)}`);
        console.log(`   Shipping Cost: ₹${cost.toFixed(2)}`);
        console.log(`   Order Date: ${shipment.parsedOrderDate || shipment.orderDate}`);
        console.log(`   Synced: ${shipment.syncedAt}`);
        console.log(`   Source: ${shipment.source}`);
        console.log(``);
      });
    }

    if (deliveredShipments.length > shipmentsWithCost.length) {
      console.log(`⚠️  DELIVERED WITHOUT SHIPPING COSTS (First 3):\n`);
      deliveredShipments
        .filter(s => {
          const cost = parseFloat(
            s.shippingCharges || 
            s.freightCharges || 
            s.totalCharges || 
            0
          );
          return cost === 0;
        })
        .slice(0, 3)
        .forEach((shipment, index) => {
          const revenue = parseFloat(
            shipment.total || 
            shipment.orderValue || 
            shipment.totalAmount || 
            0
          );

          console.log(`${index + 1}. Order ID: ${shipment.orderId}`);
          console.log(`   Status: ${shipment.status || shipment.shipmentStatus}`);
          console.log(`   Revenue: ₹${revenue.toFixed(2)}`);
          console.log(`   Shipping Cost: ₹0.00 ❌`);
          console.log(`   Order Date: ${shipment.parsedOrderDate || shipment.orderDate}`);
          console.log(`   Source: ${shipment.source}`);
          console.log(``);
        });
    }

    // Summary
    console.log(`========================================`);
    console.log(`📊 SUMMARY\n`);
    console.log(`Total Records: ${allShipments.length}`);
    console.log(`Delivered: ${deliveredShipments.length}`);
    console.log(`With Shipping Costs: ${shipmentsWithCost.length}`);
    console.log(`Total Shipping: ₹${totalShippingCost.toFixed(2)}`);
    console.log(`Total Revenue: ₹${totalRevenue.toFixed(2)}`);
    
    if (shipmentsWithCost.length > 0) {
      console.log(`\n✅ Database has shipping cost data!`);
      console.log(`   Average: ₹${(totalShippingCost / shipmentsWithCost.length).toFixed(2)} per shipment`);
    } else {
      console.log(`\n❌ No shipping cost data in database!`);
    }

    console.log(`\n========================================\n`);

  } catch (error) {
    console.error(`\n❌ Error:`, error.message);
    console.error(error.stack);
  }
}

// Run the analysis
showDatabaseShiprocket();
