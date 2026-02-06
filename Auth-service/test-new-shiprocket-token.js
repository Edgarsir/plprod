/**
 * Test New Shiprocket Token
 * Verifies that the newly connected token can fetch shipping costs
 */

require('dotenv').config();
const { QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { dynamoDB } = require('./config/aws.config');
const axios = require('axios');

const SHIPROCKET_API_BASE = 'https://apiv2.shiprocket.in/v1/external';

async function testNewShiprocketToken() {
  try {
    console.log(`\n🔍 Testing New Shiprocket Token...`);
    console.log(`========================================\n`);

    // Get the most recent Shiprocket connection
    const { ScanCommand } = require('@aws-sdk/lib-dynamodb');
    const command = new ScanCommand({
      TableName: 'shipping_connections',
      FilterExpression: 'platform = :platform',
      ExpressionAttributeValues: {
        ':platform': 'Shiprocket'
      },
      Limit: 10
    });

    const result = await dynamoDB.send(command);
    
    // Sort by updatedAt to get most recent
    if (result.Items && result.Items.length > 0) {
      result.Items.sort((a, b) => {
        const dateA = new Date(a.updatedAt || a.connectedAt || 0);
        const dateB = new Date(b.updatedAt || b.connectedAt || 0);
        return dateB - dateA; // Most recent first
      });
    }
    
    if (!result.Items || result.Items.length === 0) {
      console.log(`❌ No Shiprocket connection found`);
      console.log(`   Please connect Shiprocket in Settings first\n`);
      return;
    }

    const connection = result.Items[0];
    console.log(`✅ Found Shiprocket connection:`);
    console.log(`   User ID: ${connection.userId}`);
    console.log(`   Connected: ${connection.connectedAt}`);
    console.log(`   Updated: ${connection.updatedAt}`);
    console.log(`   Expires: ${connection.expiresAt}`);
    console.log(`   Has Email: ${connection.email ? '✅' : '❌'}`);
    console.log(`   Has Password: ${connection.password ? '✅' : '❌'}`);
    console.log(`   Has Token: ${connection.token ? '✅' : '❌'}\n`);

    if (!connection.token) {
      console.log(`❌ No token found in connection\n`);
      return;
    }

    // Test 1: Fetch recent shipments
    console.log(`📦 Test 1: Fetching recent shipments from API...`);
    try {
      const shipmentsResponse = await axios.get(`${SHIPROCKET_API_BASE}/shipments`, {
        headers: {
          'Authorization': `Bearer ${connection.token}`,
          'Content-Type': 'application/json'
        },
        params: {
          per_page: 5
        }
      });

      const shipments = shipmentsResponse.data.data || [];
      console.log(`✅ API call successful!`);
      console.log(`   Found ${shipments.length} shipments\n`);

      if (shipments.length > 0) {
        const sample = shipments[0];
        console.log(`🔍 Sample Shipment Data:`);
        console.log(`   Shipment ID: ${sample.id}`);
        console.log(`   Order ID: ${sample.order_id}`);
        console.log(`   Status: ${sample.status}`);
        console.log(`   AWB: ${sample.awb}`);
        console.log(`\n   💰 Charges Object:`, JSON.stringify(sample.charges, null, 2));
        
        if (sample.charges) {
          console.log(`\n   🚚 Shipping Costs:`);
          console.log(`      freight_charges: ₹${sample.charges.freight_charges || 0}`);
          console.log(`      cod_charges: ₹${sample.charges.cod_charges || 0}`);
          console.log(`      applied_weight_amount: ₹${sample.charges.applied_weight_amount || 0}`);
          
          if (sample.charges.freight_charges > 0) {
            console.log(`\n   ✅ SHIPPING COSTS ARE AVAILABLE!`);
          } else {
            console.log(`\n   ⚠️  Shipping costs are zero - might be pending calculation`);
          }
        } else {
          console.log(`\n   ❌ No charges object found`);
        }
      }
    } catch (apiError) {
      console.log(`❌ API call failed:`, apiError.message);
      if (apiError.response) {
        console.log(`   Status: ${apiError.response.status}`);
        console.log(`   Data:`, apiError.response.data);
      }
      return;
    }

    // Test 2: Fetch recent orders
    console.log(`\n📦 Test 2: Fetching recent orders from API...`);
    try {
      const ordersResponse = await axios.get(`${SHIPROCKET_API_BASE}/orders`, {
        headers: {
          'Authorization': `Bearer ${connection.token}`,
          'Content-Type': 'application/json'
        },
        params: {
          per_page: 5
        }
      });

      const orders = ordersResponse.data.data || [];
      console.log(`✅ API call successful!`);
      console.log(`   Found ${orders.length} orders\n`);

      if (orders.length > 0) {
        const sample = orders[0];
        console.log(`🔍 Sample Order Data:`);
        console.log(`   Order ID: ${sample.id}`);
        console.log(`   Channel Order ID: ${sample.channel_order_id}`);
        console.log(`   Status: ${sample.status}`);
        console.log(`   Total: ₹${sample.total}`);
        console.log(`   Payment Method: ${sample.payment_method}`);
        console.log(`   Shipments: ${sample.shipments?.length || 0}`);
        
        if (sample.shipments && sample.shipments.length > 0) {
          const shipment = sample.shipments[0];
          console.log(`\n   📦 First Shipment:`);
          console.log(`      Shipment ID: ${shipment.id}`);
          console.log(`      AWB: ${shipment.awb}`);
          console.log(`      Courier: ${shipment.courier}`);
        }
      }
    } catch (apiError) {
      console.log(`❌ API call failed:`, apiError.message);
      if (apiError.response) {
        console.log(`   Status: ${apiError.response.status}`);
        console.log(`   Data:`, apiError.response.data);
      }
    }

    // Test 3: Check token expiry
    console.log(`\n⏰ Test 3: Token Expiry Check...`);
    const expiresAt = new Date(connection.expiresAt);
    const now = new Date();
    const daysUntilExpiry = Math.ceil((expiresAt - now) / (1000 * 60 * 60 * 24));
    
    console.log(`   Expires: ${expiresAt.toISOString()}`);
    console.log(`   Days until expiry: ${daysUntilExpiry}`);
    
    if (daysUntilExpiry < 1) {
      console.log(`   ⚠️  Token expired or expiring soon - auto-refresh will trigger`);
    } else if (daysUntilExpiry < 2) {
      console.log(`   ⚠️  Token expiring within 24 hours - auto-refresh will trigger soon`);
    } else {
      console.log(`   ✅ Token is valid for ${daysUntilExpiry} more days`);
    }

    // Test 4: Check auto-refresh capability
    console.log(`\n🔄 Test 4: Auto-Refresh Capability...`);
    if (connection.email && connection.password) {
      console.log(`   ✅ Email stored: ${connection.email}`);
      console.log(`   ✅ Password stored: ***`);
      console.log(`   ✅ Auto-refresh is ENABLED`);
      console.log(`   📅 Next auto-refresh: ~${daysUntilExpiry - 1} days from now`);
    } else {
      console.log(`   ❌ Email or password not stored`);
      console.log(`   ❌ Auto-refresh is DISABLED`);
      console.log(`   ⚠️  You'll need to manually reconnect in ${daysUntilExpiry} days`);
    }

    console.log(`\n========================================`);
    console.log(`✅ Test completed!\n`);

  } catch (error) {
    console.error(`\n❌ Test failed:`, error.message);
    console.error(error.stack);
  }
}

// Run the test
testNewShiprocketToken();
