/**
 * Fetch Complete Shiprocket Data
 * Gets BOTH revenue (from Orders API) AND shipping costs (from Shipments API)
 * Then merges them properly
 */

require('dotenv').config();
const { ScanCommand, DeleteCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');
const { dynamoDB } = require('./config/aws.config');
const axios = require('axios');

const SHIPROCKET_API_BASE = 'https://apiv2.shiprocket.in/v1/external';
const SHIPMENTS_TABLE = process.env.SHIPROCKET_SHIPMENTS_TABLE || 'shiprocket_shipments';

async function fetchCompleteShiprocketData() {
  try {
    console.log(`\n🔄 Fetching Complete Shiprocket Data (Revenue + Shipping Costs)`);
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

    console.log(`✅ User ID: ${userId}\n`);

    // Step 1: Fetch Orders (has revenue data)
    console.log(`📦 Step 1: Fetching Orders from API (revenue data)...\n`);

    let allOrders = [];
    let currentPage = 1;
    const maxPages = 5;
    const perPage = 250;

    while (currentPage <= maxPages) {
      console.log(`   📄 Fetching orders page ${currentPage}/${maxPages}...`);

      try {
        const response = await axios.get(`${SHIPROCKET_API_BASE}/orders`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          params: {
            per_page: perPage,
            page: currentPage
          }
        });

        const orders = response.data.data || [];
        console.log(`      Found ${orders.length} orders`);

        if (orders.length === 0) break;

        allOrders = allOrders.concat(orders);

        if (orders.length < perPage) {
          console.log(`      Last page reached\n`);
          break;
        }

        currentPage++;
        await new Promise(resolve => setTimeout(resolve, 500));

      } catch (error) {
        console.log(`      ❌ Error: ${error.message}`);
        break;
      }
    }

    console.log(`✅ Fetched ${allOrders.length} orders\n`);

    // Step 2: Fetch Shipments (has shipping cost data)
    console.log(`🚚 Step 2: Fetching Shipments from API (shipping costs)...\n`);

    let allShipments = [];
    currentPage = 1;

    while (currentPage <= maxPages) {
      console.log(`   📄 Fetching shipments page ${currentPage}/${maxPages}...`);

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

        if (shipments.length === 0) break;

        allShipments = allShipments.concat(shipments);

        if (shipments.length < perPage) {
          console.log(`      Last page reached\n`);
          break;
        }

        currentPage++;
        await new Promise(resolve => setTimeout(resolve, 500));

      } catch (error) {
        console.log(`      ❌ Error: ${error.message}`);
        break;
      }
    }

    console.log(`✅ Fetched ${allShipments.length} shipments\n`);

    // Step 3: Merge orders and shipments
    console.log(`🔗 Step 3: Merging orders and shipments...\n`);

    // Create shipment lookup map
    const shipmentsMap = new Map();
    allShipments.forEach(shipment => {
      if (shipment.id) {
        shipmentsMap.set(shipment.id.toString(), shipment);
      }
    });

    // Merge data
    const mergedData = [];
    let deliveredCount = 0;
    let withRevenueCount = 0;
    let withShippingCount = 0;
    let totalRevenue = 0;
    let totalShipping = 0;

    allOrders.forEach(order => {
      const shipments = order.shipments || [];
      
      if (shipments.length === 0) {
        // Order without shipment
        shipments.push({ id: null });
      }

      shipments.forEach(orderShipment => {
        const shipmentId = orderShipment.id?.toString();
        const shipmentData = shipmentId ? shipmentsMap.get(shipmentId) : null;

        const status = (order.status || '').toUpperCase();
        const charges = shipmentData?.charges || {};
        
        // Extract data
        const revenue = parseFloat(order.total || 0);
        const shippingCost = parseFloat(charges.freight_charges || 0);
        
        // Parse date
        let parsedDate = null;
        const dateStr = order.channel_created_at || order.created_at;
        if (dateStr) {
          try {
            if (dateStr.includes(',')) {
              const datePart = dateStr.split(',')[0].trim();
              parsedDate = new Date(datePart + ' UTC').toISOString().split('T')[0];
            } else {
              parsedDate = new Date(dateStr).toISOString().split('T')[0];
            }
          } catch (e) {
            // Ignore
          }
        }

        // Track delivered
        if (status.includes('DELIVERED') && !status.includes('RTO')) {
          deliveredCount++;
          if (revenue > 0) {
            withRevenueCount++;
            totalRevenue += revenue;
          }
          if (shippingCost > 0) {
            withShippingCount++;
            totalShipping += shippingCost;
          }
        }

        mergedData.push({
          userId: userId,
          shipmentId: shipmentId || `order-${order.id}`,
          orderId: order.channel_order_id?.toString() || order.id?.toString(),
          
          // Status
          status: order.status || 'UNKNOWN',
          statusCode: order.status_code || null,
          shipmentStatus: shipmentData?.status || null,
          
          // Revenue (from Orders API)
          total: revenue,
          orderValue: revenue,
          totalAmount: revenue,
          
          // Shipping costs (from Shipments API)
          shippingCharges: shippingCost,
          freightCharges: shippingCost,
          totalCharges: shippingCost,
          codCharges: parseFloat(charges.cod_charges || 0),
          appliedWeightAmount: parseFloat(charges.applied_weight_amount || 0),
          
          // Customer info
          customerName: order.customer_name || null,
          customerEmail: order.customer_email || null,
          customerPhone: order.customer_phone || null,
          
          // Payment
          paymentMethod: order.payment_method || null,
          
          // Dates
          orderDate: dateStr || null,
          parsedOrderDate: parsedDate,
          createdAt: order.created_at || null,
          updatedAt: new Date().toISOString(),
          
          // Metadata
          awbCode: orderShipment.awb || shipmentData?.awb || null,
          courierName: orderShipment.courier || shipmentData?.courier_name || null,
          
          // Sync info
          syncedAt: new Date().toISOString(),
          source: 'merged_orders_shipments'
        });
      });
    });

    console.log(`✅ Merged ${mergedData.length} records\n`);
    console.log(`📊 Analysis:`);
    console.log(`   Delivered orders: ${deliveredCount}`);
    console.log(`   With revenue: ${withRevenueCount}`);
    console.log(`   With shipping costs: ${withShippingCount}`);
    console.log(`   Total revenue: ₹${totalRevenue.toFixed(2)}`);
    console.log(`   Total shipping: ₹${totalShipping.toFixed(2)}\n`);

    // Step 4: Clear old data and save new
    console.log(`💾 Step 4: Saving to database...\n`);

    // Clear old data
    let oldRecords = [];
    let lastEvaluatedKey = null;

    do {
      const scanCommand = new ScanCommand({
        TableName: SHIPMENTS_TABLE,
        FilterExpression: 'userId = :userId',
        ExpressionAttributeValues: {
          ':userId': userId
        },
        ...(lastEvaluatedKey && { ExclusiveStartKey: lastEvaluatedKey })
      });

      const scanResult = await dynamoDB.send(scanCommand);
      oldRecords = oldRecords.concat(scanResult.Items || []);
      lastEvaluatedKey = scanResult.LastEvaluatedKey;
    } while (lastEvaluatedKey);

    console.log(`   Deleting ${oldRecords.length} old records...`);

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
      } catch (error) {
        // Ignore
      }
    }

    // Save new data
    let savedCount = 0;
    for (const item of mergedData) {
      try {
        const putCommand = new PutCommand({
          TableName: SHIPMENTS_TABLE,
          Item: item
        });

        await dynamoDB.send(putCommand);
        savedCount++;

        if (savedCount % 50 === 0) {
          console.log(`   Saved ${savedCount}/${mergedData.length}...`);
        }

      } catch (error) {
        console.warn(`   ⚠️  Failed to save: ${error.message}`);
      }
    }

    console.log(`\n✅ Saved ${savedCount} records to database\n`);

    // Step 5: Summary
    console.log(`========================================`);
    console.log(`📊 FINAL SUMMARY\n`);
    console.log(`Total records: ${mergedData.length}`);
    console.log(`Saved to database: ${savedCount}`);
    console.log(`\nDelivered Orders: ${deliveredCount}`);
    console.log(`├─ With revenue: ${withRevenueCount}`);
    console.log(`├─ With shipping costs: ${withShippingCount}`);
    console.log(`├─ Total revenue: ₹${totalRevenue.toFixed(2)}`);
    console.log(`└─ Total shipping: ₹${totalShipping.toFixed(2)}`);

    if (withRevenueCount > 0 && withShippingCount > 0) {
      console.log(`\n✅ SUCCESS! Database now has BOTH revenue AND shipping costs!`);
    } else if (withRevenueCount > 0) {
      console.log(`\n⚠️  Has revenue but missing shipping costs`);
    } else if (withShippingCount > 0) {
      console.log(`\n⚠️  Has shipping costs but missing revenue`);
    } else {
      console.log(`\n❌ Missing both revenue and shipping costs`);
    }

    console.log(`\n📋 Next Steps:`);
    console.log(`   1. Restart backend to clear cache`);
    console.log(`   2. Refresh dashboard`);
    console.log(`   3. Both revenue and shipping costs should display\n`);

    console.log(`========================================\n`);

  } catch (error) {
    console.error(`\n❌ Error:`, error.message);
    console.error(error.stack);
  }
}

// Run the fetch
fetchCompleteShiprocketData();
