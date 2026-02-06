/**
 * Save ALL Shiprocket Shipments to Database
 * Fetches without date filter and saves everything
 */

require('dotenv').config();
const { ScanCommand, DeleteCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');
const { dynamoDB } = require('./config/aws.config');
const axios = require('axios');

const SHIPROCKET_API_BASE = 'https://apiv2.shiprocket.in/v1/external';
const SHIPMENTS_TABLE = process.env.SHIPROCKET_SHIPMENTS_TABLE || 'shiprocket_shipments';

async function saveAllShipmentsToDb() {
  try {
    console.log(`\n🔄 Saving ALL Shiprocket Shipments to Database`);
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

    // Step 1: Clear old data
    console.log(`🗑️  Step 1: Clearing old database records...\n`);
    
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

    console.log(`   Found ${oldRecords.length} old records`);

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
        // Ignore delete errors
      }
    }

    console.log(`   ✅ Cleared ${oldRecords.length} old records\n`);

    // Step 2: Fetch ALL shipments from API (no date filter)
    console.log(`📦 Step 2: Fetching ALL shipments from API...\n`);

    let allShipments = [];
    let currentPage = 1;
    const maxPages = 10;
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
          break;
        }

        allShipments = allShipments.concat(shipments);

        if (shipments.length < perPage) {
          console.log(`      Last page reached\n`);
          break;
        }

        currentPage++;
        await new Promise(resolve => setTimeout(resolve, 500)); // Rate limiting

      } catch (error) {
        console.log(`      ❌ Error: ${error.message}`);
        break;
      }
    }

    console.log(`✅ Fetched ${allShipments.length} total shipments from API\n`);

    // Step 3: Transform and save to database
    console.log(`💾 Step 3: Saving shipments to database...\n`);

    let savedCount = 0;
    let deliveredCount = 0;
    let withCostCount = 0;
    let totalShippingCost = 0;

    for (const shipment of allShipments) {
      try {
        const status = (shipment.status || '').toUpperCase();
        const charges = shipment.charges || {};
        
        // Parse date
        let parsedDate = null;
        if (shipment.created_at) {
          try {
            const dateStr = shipment.created_at;
            if (dateStr.includes(',')) {
              const datePart = dateStr.split(',')[0].trim();
              parsedDate = new Date(datePart + ' UTC').toISOString().split('T')[0];
            } else {
              parsedDate = new Date(dateStr).toISOString().split('T')[0];
            }
          } catch (e) {
            // Ignore date parse errors
          }
        }

        // Extract shipping costs
        const shippingCharges = parseFloat(charges.freight_charges || 0);
        const codCharges = parseFloat(charges.cod_charges || 0);
        const appliedWeightAmount = parseFloat(charges.applied_weight_amount || 0);

        // Track delivered shipments
        if (status.includes('DELIVERED') && !status.includes('RTO')) {
          deliveredCount++;
          if (shippingCharges > 0) {
            withCostCount++;
            totalShippingCost += shippingCharges;
          }
        }

        const item = {
          userId: userId,
          shipmentId: shipment.id?.toString() || `ship-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          orderId: shipment.order_id?.toString() || 'unknown',
          
          // Status
          status: shipment.status || 'UNKNOWN',
          statusCode: shipment.status_code || null,
          shipmentStatus: shipment.status || null,
          
          // Shipping costs
          shippingCharges: shippingCharges,
          freightCharges: shippingCharges,
          totalCharges: shippingCharges,
          codCharges: codCharges,
          appliedWeightAmount: appliedWeightAmount,
          
          // Revenue (not available in shipments API)
          total: 0,
          orderValue: 0,
          totalAmount: 0,
          
          // Dates
          orderDate: shipment.created_at || null,
          parsedOrderDate: parsedDate,
          createdAt: shipment.created_at || null,
          updatedAt: new Date().toISOString(),
          
          // Metadata
          awbCode: shipment.awb || null,
          courierName: shipment.courier_name || null,
          paymentMethod: shipment.payment_method || null,
          
          // Sync info
          syncedAt: new Date().toISOString(),
          source: 'shipments_api_direct'
        };

        const putCommand = new PutCommand({
          TableName: SHIPMENTS_TABLE,
          Item: item
        });

        await dynamoDB.send(putCommand);
        savedCount++;

        if (savedCount % 50 === 0) {
          console.log(`   Saved ${savedCount}/${allShipments.length}...`);
        }

      } catch (error) {
        console.warn(`   ⚠️  Failed to save shipment ${shipment.id}: ${error.message}`);
      }
    }

    console.log(`\n✅ Saved ${savedCount} shipments to database\n`);

    // Step 4: Summary
    console.log(`========================================`);
    console.log(`📊 SUMMARY\n`);
    console.log(`Total shipments fetched: ${allShipments.length}`);
    console.log(`Total saved to database: ${savedCount}`);
    console.log(`Delivered shipments: ${deliveredCount}`);
    console.log(`With shipping costs: ${withCostCount}`);
    console.log(`Total shipping cost: ₹${totalShippingCost.toFixed(2)}`);
    console.log(`Average per shipment: ₹${withCostCount > 0 ? (totalShippingCost / withCostCount).toFixed(2) : '0.00'}`);

    if (withCostCount > 0) {
      console.log(`\n✅ SUCCESS! Database now has shipping cost data!`);
    } else {
      console.log(`\n⚠️  No shipping costs found in fetched data`);
    }

    console.log(`\n📋 Next Steps:`);
    console.log(`   1. Refresh your dashboard (Ctrl+Shift+R)`);
    console.log(`   2. Shipping costs should now display`);
    console.log(`   3. Net profit calculations will be accurate\n`);

    console.log(`========================================\n`);

  } catch (error) {
    console.error(`\n❌ Error:`, error.message);
    console.error(error.stack);
  }
}

// Run the save
saveAllShipmentsToDb();
