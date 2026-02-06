/**
 * Re-sync Meta Data for Specific Dates
 * 
 * This script re-fetches Meta data from the API and updates the database
 * Useful when data was synced before the day ended
 */

require('dotenv').config();
const axios = require('axios');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'ap-south-1'
});

const dynamoDB = DynamoDBDocumentClient.from(client);
const FB_API_VERSION = 'v23.0';
const META_CONNECTIONS_TABLE = process.env.META_CONNECTIONS_TABLE || 'meta_connections';
const META_INSIGHTS_TABLE = process.env.META_INSIGHTS_TABLE || 'meta_insights';

async function resyncMetaDates() {
  try {
    console.log('🔄 Re-syncing Meta Data...\n');
    
    // Configuration
    const userId = '61d31d1a-a0c1-7076-812f-d55319141da2';
    const startDate = '2026-01-05';
    const endDate = '2026-02-03';
    
    console.log(`User ID: ${userId}`);
    console.log(`Date Range: ${startDate} to ${endDate}\n`);
    
    // Get Meta connection
    const command = new GetCommand({
      TableName: META_CONNECTIONS_TABLE,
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
    
    let totalUpdated = 0;
    let totalErrors = 0;
    
    for (const account of connection.adAccounts || []) {
      const accountId = account.id || `act_${account.accountId}`;
      const numericAccountId = account.accountId || account.account_id;
      
      console.log(`📊 Processing: ${account.name || numericAccountId}`);
      console.log(`   Account ID: ${accountId}\n`);
      
      try {
        // Fetch all data for date range with pagination
        let allInsights = [];
        let nextUrl = null;
        
        console.log(`   🔍 Fetching data from Meta API...`);
        
        const response = await axios.get(
          `https://graph.facebook.com/${FB_API_VERSION}/${accountId}/insights`,
          {
            params: {
              access_token: connection.accessToken,
              fields: 'date_start,date_stop,spend,impressions,reach,clicks,cpc,cpm,ctr,frequency,actions,action_values',
              time_range: JSON.stringify({ since: startDate, until: endDate }),
              time_increment: 1,
              level: 'account',
              limit: 500
            }
          }
        );
        
        allInsights = response.data.data || [];
        nextUrl = response.data.paging?.next;
        
        // Handle pagination
        while (nextUrl) {
          console.log(`   📄 Fetching next page...`);
          const nextResponse = await axios.get(nextUrl);
          const nextData = nextResponse.data.data || [];
          allInsights = allInsights.concat(nextData);
          nextUrl = nextResponse.data.paging?.next;
        }
        
        console.log(`   ✅ Fetched ${allInsights.length} days of data\n`);
        
        // Update each day's data
        for (const insight of allInsights) {
          const date = insight.date_start;
          
          // Extract actions
          const actions = insight.actions || [];
          const linkClicks = actions.find(a => a.action_type === 'link_click')?.value || '0';
          const purchases = actions.find(a => a.action_type === 'purchase')?.value || '0';
          
          // Extract action values (revenue)
          const actionValues = insight.action_values || [];
          const purchaseValue = actionValues.find(a => a.action_type === 'purchase')?.value || '0';
          
          const item = {
            userId,
            date,
            adAccountId: numericAccountId,
            dateAccount: `${date}#${numericAccountId}`,
            
            // Meta Ad Metrics
            adSpend: parseFloat(insight.spend || 0),
            impressions: parseInt(insight.impressions || 0),
            reach: parseInt(insight.reach || 0),
            linkClicks: parseInt(linkClicks),
            cpc: parseFloat(insight.cpc || 0),
            cpm: parseFloat(insight.cpm || 0),
            ctr: parseFloat(insight.ctr || 0),
            frequency: parseFloat(insight.frequency || 0),
            
            // Conversion Metrics
            metaPurchases: parseInt(purchases),
            metaRevenue: parseFloat(purchaseValue),
            
            // Timestamps
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            
            // Source
            source: 'meta_api_resync'
          };
          
          const putCommand = new PutCommand({
            TableName: META_INSIGHTS_TABLE,
            Item: item
          });
          
          await dynamoDB.send(putCommand);
          
          console.log(`   ✅ Updated ${date}: Spend=₹${item.adSpend.toFixed(2)}, Revenue=₹${item.metaRevenue.toFixed(2)}`);
          totalUpdated++;
        }
        
        console.log(`\n   ✅ Completed ${account.name || numericAccountId}\n`);
        
      } catch (error) {
        console.error(`   ❌ Error processing ${numericAccountId}:`, error.message);
        if (error.response?.data) {
          console.error(`   API Error:`, error.response.data);
        }
        totalErrors++;
      }
      
      console.log('='.repeat(80) + '\n');
    }
    
    console.log('📊 SUMMARY:\n');
    console.log(`   Total records updated: ${totalUpdated}`);
    console.log(`   Total errors: ${totalErrors}`);
    console.log('\n✅ Re-sync completed!\n');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
  }
}

resyncMetaDates();
