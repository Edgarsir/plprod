/**
 * Clear Shiprocket Cache
 * Forces dashboard to fetch fresh data from API
 */

require('dotenv').config();
const { ScanCommand, DeleteCommand } = require('@aws-sdk/lib-dynamodb');
const { dynamoDB } = require('./config/aws.config');

const SHIPMENTS_TABLE = process.env.SHIPROCKET_SHIPMENTS_TABLE || 'shiprocket_shipments';

async function clearShiprocketCache() {
  try {
    console.log(`\n🗑️  Clearing Shiprocket Cache...`);
    console.log(`========================================\n`);

    // Get all users' Shiprocket data
    let allRecords = [];
    let lastEvaluatedKey = null;

    do {
      const scanCommand = new ScanCommand({
        TableName: SHIPMENTS_TABLE,
        ...(lastEvaluatedKey && { ExclusiveStartKey: lastEvaluatedKey })
      });

      const scanResult = await dynamoDB.send(scanCommand);
      allRecords = allRecords.concat(scanResult.Items || []);
      lastEvaluatedKey = scanResult.LastEvaluatedKey;
    } while (lastEvaluatedKey);

    console.log(`Found ${allRecords.length} cached records\n`);

    if (allRecords.length === 0) {
      console.log(`✅ Cache is already empty\n`);
      return;
    }

    console.log(`Deleting records...`);
    let deletedCount = 0;

    for (const record of allRecords) {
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

        if (deletedCount % 50 === 0) {
          console.log(`   Deleted ${deletedCount}/${allRecords.length}...`);
        }
      } catch (error) {
        console.warn(`   ⚠️  Failed to delete record: ${error.message}`);
      }
    }

    console.log(`\n✅ Deleted ${deletedCount} records`);
    console.log(`\n📋 Next Steps:`);
    console.log(`   1. Refresh your dashboard`);
    console.log(`   2. System will fetch fresh data from Shiprocket API`);
    console.log(`   3. Data will include revenue, shipping costs, and RTO info\n`);

    console.log(`========================================\n`);

  } catch (error) {
    console.error(`\n❌ Error:`, error.message);
    console.error(error.stack);
  }
}

// Run the clear
clearShiprocketCache();
