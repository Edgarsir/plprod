/**
 * Test Meta Raw Data
 * 
 * Fetch raw data from Meta API to see exact values
 */

require('dotenv').config();
const axios = require('axios');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand } = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'ap-south-1'
});

const dynamoDB = DynamoDBDocumentClient.from(client);
const FB_API_VERSION = 'v23.0';

async function testMetaRawData() {
  try {
    console.log('🔍 Testing Meta API Raw Data...\n');
    
    // Get Meta connection
    const userId = '61d31d1a-a0c1-7076-812f-d55319141da2';
    
    const command = new GetCommand({
      TableName: process.env.META_CONNECTIONS_TABLE || 'meta_connections',
      Key: { userId }
    });
    
    const result = await dynamoDB.send(command);
    const connection = result.Item;
    
    if (!connection) {
      console.log('❌ No Meta connection found');
      return;
    }
    
    console.log(`✅ Found Meta connection`);
    console.log(`   Ad Accounts: ${connection.adAccounts?.length || 0}\n`);
    
    // Test for Jan 6, 2026
    const testDate = '2026-01-06';
    
    for (const account of connection.adAccounts || []) {
      const accountId = account.id || `act_${account.accountId}`;
      const numericAccountId = account.accountId || account.account_id;
      
      console.log(`📊 Fetching data for: ${account.name || numericAccountId}`);
      console.log(`   Account ID: ${accountId}`);
      console.log(`   Date: ${testDate}\n`);
      
      try {
        const response = await axios.get(
          `https://graph.facebook.com/${FB_API_VERSION}/${accountId}/insights`,
          {
            params: {
              access_token: connection.accessToken,
              fields: 'date_start,date_stop,spend,impressions,reach,clicks,cpc,cpm,ctr,frequency,actions,action_values,account_currency',
              time_range: JSON.stringify({ since: testDate, until: testDate }),
              level: 'account'
            }
          }
        );
        
        const data = response.data.data || [];
        
        if (data.length === 0) {
          console.log('   ⚠️  No data for this date\n');
          continue;
        }
        
        const insight = data[0];
        
        console.log('📋 RAW META API RESPONSE:');
        console.log(JSON.stringify(insight, null, 2));
        console.log('');
        
        console.log('💰 SPEND ANALYSIS:');
        console.log(`   Raw spend value: "${insight.spend}"`);
        console.log(`   Type: ${typeof insight.spend}`);
        console.log(`   parseFloat result: ${parseFloat(insight.spend || 0)}`);
        console.log(`   Account currency: ${insight.account_currency || 'Not provided'}`);
        console.log('');
        
        // Extract actions
        const actions = insight.actions || [];
        const purchases = actions.find(a => a.action_type === 'purchase');
        
        console.log('🛒 PURCHASE DATA:');
        if (purchases) {
          console.log(`   Purchases: ${purchases.value}`);
        } else {
          console.log('   No purchase actions found');
        }
        
        // Extract action values
        const actionValues = insight.action_values || [];
        const purchaseValue = actionValues.find(a => a.action_type === 'purchase');
        
        console.log('💵 REVENUE DATA:');
        if (purchaseValue) {
          console.log(`   Raw value: "${purchaseValue.value}"`);
          console.log(`   Type: ${typeof purchaseValue.value}`);
          console.log(`   parseFloat result: ${parseFloat(purchaseValue.value || 0)}`);
        } else {
          console.log('   No purchase value found');
        }
        console.log('');
        
        // Compare with database
        console.log('🗄️  CHECKING DATABASE:');
        const { ScanCommand } = require('@aws-sdk/lib-dynamodb');
        const dbCommand = new ScanCommand({
          TableName: process.env.META_INSIGHTS_TABLE || 'meta_insights',
          FilterExpression: 'userId = :userId AND #date = :date AND adAccountId = :accountId',
          ExpressionAttributeValues: {
            ':userId': userId,
            ':date': testDate,
            ':accountId': numericAccountId
          },
          ExpressionAttributeNames: {
            '#date': 'date'
          }
        });
        
        const dbResult = await dynamoDB.send(dbCommand);
        const dbRecord = dbResult.Items?.[0];
        
        if (dbRecord) {
          console.log(`   Database adSpend: ${dbRecord.adSpend}`);
          console.log(`   Database metaRevenue: ${dbRecord.metaRevenue}`);
          console.log('');
          
          console.log('🔍 COMPARISON:');
          console.log(`   API Spend: ${parseFloat(insight.spend || 0)}`);
          console.log(`   DB Spend:  ${dbRecord.adSpend}`);
          console.log(`   Difference: ${Math.abs(parseFloat(insight.spend || 0) - dbRecord.adSpend).toFixed(2)}`);
          console.log('');
          
          if (purchaseValue) {
            console.log(`   API Revenue: ${parseFloat(purchaseValue.value || 0)}`);
            console.log(`   DB Revenue:  ${dbRecord.metaRevenue}`);
            console.log(`   Difference: ${Math.abs(parseFloat(purchaseValue.value || 0) - dbRecord.metaRevenue).toFixed(2)}`);
          }
        } else {
          console.log('   ❌ No database record found for this date');
        }
        
      } catch (error) {
        console.error(`   ❌ Error:`, error.message);
        if (error.response?.data) {
          console.error(`   API Error:`, error.response.data);
        }
      }
      
      console.log('\n' + '='.repeat(80) + '\n');
    }
    
    console.log('✅ Test completed!\n');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
  }
}

testMetaRawData();
