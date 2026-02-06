/**
 * Test Shiprocket Fields
 * 
 * Check what fields are available in Shiprocket data
 * to understand why shipping costs are zero
 */

require('dotenv').config();
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, ScanCommand } = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'ap-south-1'
});

const dynamoDB = DynamoDBDocumentClient.from(client);

async function testShiprocketFields() {
  try {
    console.log('🔍 Testing Shiprocket Data Fields...\n');
    
    const userId = '61d31d1a-a0c1-7076-812f-d55319141da2';
    
    // Fetch Shiprocket shipments
    let allShipments = [];
    let lastEvaluatedKey = null;
    
    do {
      const command = new ScanCommand({
        TableName: process.env.SHIPROCKET_SHIPMENTS_TABLE || 'shiprocket_shipments',
        FilterExpression: 'userId = :userId',
        ExpressionAttributeValues: {
          ':userId': userId
        },
        Limit: 10, // Just get a few samples
        ...(lastEvaluatedKey && { ExclusiveStartKey: lastEvaluatedKey })
      });
      
      const result = await dynamoDB.send(command);
      allShipments = allShipments.concat(result.Items || []);
      lastEvaluatedKey = result.LastEvaluatedKey;
      
      if (allShipments.length >= 10) break;
    } while (lastEvaluatedKey);
    
    console.log(`✅ Found ${allShipments.length} shipment records\n`);
    
    if (allShipments.length === 0) {
      console.log('❌ No Shiprocket shipments found!');
      console.log('   This means Shiprocket is not connected or no data synced\n');
      return;
    }
    
    // Analyze first few shipments
    console.log('📦 SAMPLE SHIPMENT DATA:\n');
    
    allShipments.slice(0, 3).forEach((shipment, index) => {
      console.log(`Shipment ${index + 1}:`);
      console.log(`  Order ID: ${shipment.orderId || shipment.channelOrderId || 'N/A'}`);
      console.log(`  Status: ${shipment.status || shipment.shipmentStatus || 'N/A'}`);
      console.log(`  Status Code: ${shipment.statusCode || 'N/A'}`);
      console.log('');
      
      console.log('  💰 REVENUE FIELDS:');
      console.log(`    total: ${shipment.total || 'missing'}`);
      console.log(`    orderValue: ${shipment.orderValue || 'missing'}`);
      console.log(`    order_value: ${shipment.order_value || 'missing'}`);
      console.log(`    codCharges: ${shipment.codCharges || 'missing'}`);
      console.log(`    cod_charges: ${shipment.cod_charges || 'missing'}`);
      console.log('');
      
      console.log('  🚚 SHIPPING COST FIELDS:');
      console.log(`    totalCharges: ${shipment.totalCharges || 'missing'}`);
      console.log(`    total_charges: ${shipment.total_charges || 'missing'}`);
      console.log(`    shippingCharges: ${shipment.shippingCharges || 'missing'}`);
      console.log(`    shipping_charges: ${shipment.shipping_charges || 'missing'}`);
      console.log(`    freightCharges: ${shipment.freightCharges || 'missing'}`);
      console.log(`    freight_charges: ${shipment.freight_charges || 'missing'}`);
      console.log(`    charges: ${shipment.charges || 'missing'}`);
      console.log('');
      
      console.log('  📋 ALL AVAILABLE FIELDS:');
      const fields = Object.keys(shipment).sort();
      console.log(`    ${fields.join(', ')}`);
      console.log('');
      console.log('='.repeat(80));
      console.log('');
    });
    
    // Check delivered shipments specifically
    const deliveredShipments = allShipments.filter(s => {
      const status = (s.status || s.shipmentStatus || '').toLowerCase();
      const statusCode = s.statusCode;
      return status === 'delivered' || 
             status === 'delivered successfully' ||
             status.includes('delivered') ||
             statusCode === 6 || statusCode === '6' ||
             statusCode === 7 || statusCode === '7' ||
             statusCode === 8 || statusCode === '8';
    });
    
    console.log(`\n📊 DELIVERED SHIPMENTS ANALYSIS:\n`);
    console.log(`Total shipments: ${allShipments.length}`);
    console.log(`Delivered shipments: ${deliveredShipments.length}`);
    
    if (deliveredShipments.length > 0) {
      console.log('\n🔍 Checking shipping costs in delivered shipments:\n');
      
      let hasShippingCost = 0;
      let totalShippingCost = 0;
      
      deliveredShipments.forEach(s => {
        const cost = parseFloat(
          s.totalCharges || 
          s.total_charges || 
          s.shippingCharges || 
          s.shipping_charges || 
          s.freightCharges || 
          s.freight_charges || 
          s.charges || 
          0
        );
        
        if (cost > 0) {
          hasShippingCost++;
          totalShippingCost += cost;
        }
      });
      
      console.log(`Shipments with shipping cost: ${hasShippingCost}/${deliveredShipments.length}`);
      console.log(`Total shipping cost: ₹${totalShippingCost.toFixed(2)}`);
      console.log(`Average per shipment: ₹${deliveredShipments.length > 0 ? (totalShippingCost / deliveredShipments.length).toFixed(2) : 0}`);
      
      if (hasShippingCost === 0) {
        console.log('\n❌ NO SHIPPING COST DATA FOUND!');
        console.log('   Possible reasons:');
        console.log('   1. Shiprocket API doesn\'t return shipping charges');
        console.log('   2. Field names are different');
        console.log('   3. Data needs to be synced from a different endpoint');
        console.log('   4. Shipping costs are in a separate table/field');
      }
    }
    
    console.log('\n✅ Test completed!\n');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
  }
}

testShiprocketFields();
