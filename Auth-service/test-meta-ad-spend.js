4/**
 * Test Meta Ad Spend Data
 * 
 * This script checks what Meta ad spend data we have in the database
 * and helps identify any discrepancies with Meta Ads Manager
 */

require('dotenv').config();
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, ScanCommand } = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'ap-south-1'
});

const dynamoDB = DynamoDBDocumentClient.from(client);

async function testMetaAdSpend() {
  try {
    console.log('🔍 Fetching Meta Insights from Database...\n');
    
    // Replace with your actual userId
    const userId = '61d31d1a-a0c1-7076-812f-d55319141da2';
    const startDate = '2026-01-05';
    const endDate = '2026-02-03';
    
    console.log(`User ID: ${userId}`);
    console.log(`Date Range: ${startDate} to ${endDate}\n`);
    
    // Fetch all Meta insights for the user
    let allInsights = [];
    let lastEvaluatedKey = null;
    
    do {
      const command = new ScanCommand({
        TableName: process.env.META_INSIGHTS_TABLE || 'meta_insights',
        FilterExpression: 'userId = :userId AND #date BETWEEN :startDate AND :endDate',
        ExpressionAttributeValues: {
          ':userId': userId,
          ':startDate': startDate,
          ':endDate': endDate
        },
        ExpressionAttributeNames: {
          '#date': 'date'
        },
        ...(lastEvaluatedKey && { ExclusiveStartKey: lastEvaluatedKey })
      });
      
      const result = await dynamoDB.send(command);
      allInsights = allInsights.concat(result.Items || []);
      lastEvaluatedKey = result.LastEvaluatedKey;
    } while (lastEvaluatedKey);
    
    console.log(`✅ Found ${allInsights.length} Meta insight records\n`);
    
    if (allInsights.length === 0) {
      console.log('❌ No Meta insights found for this date range!');
      console.log('   This could mean:');
      console.log('   1. Meta sync hasn\'t run yet');
      console.log('   2. No ad spend during this period');
      console.log('   3. Meta connection is not set up\n');
      return;
    }
    
    // Group by ad account
    const byAccount = {};
    allInsights.forEach(insight => {
      const accountId = insight.adAccountId || 'unknown';
      if (!byAccount[accountId]) {
        byAccount[accountId] = [];
      }
      byAccount[accountId].push(insight);
    });
    
    console.log('📊 BREAKDOWN BY AD ACCOUNT:\n');
    
    Object.keys(byAccount).forEach(accountId => {
      const insights = byAccount[accountId];
      const totalSpend = insights.reduce((sum, i) => sum + (i.adSpend || 0), 0);
      const totalRevenue = insights.reduce((sum, i) => sum + (i.metaRevenue || 0), 0);
      const roas = totalSpend > 0 && totalRevenue > 0 ? totalRevenue / totalSpend : 0;
      
      console.log(`Account: ${accountId}`);
      console.log(`  Days: ${insights.length}`);
      console.log(`  Total Spend: ₹${totalSpend.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);
      console.log(`  Total Revenue: ₹${totalRevenue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);
      console.log(`  ROAS: ${roas.toFixed(2)}`);
      console.log('');
    });
    
    // Sort by date
    const sorted = allInsights.sort((a, b) => a.date.localeCompare(b.date));
    
    console.log('📅 DAILY BREAKDOWN:\n');
    console.log('Date       | Account ID      | Spend      | Revenue    | ROAS');
    console.log('-----------|-----------------|------------|------------|------');
    
    sorted.forEach(insight => {
      const spend = insight.adSpend || 0;
      const revenue = insight.metaRevenue || 0;
      const roas = spend > 0 && revenue > 0 ? (revenue / spend).toFixed(2) : '0.00';
      
      console.log(
        `${insight.date} | ${(insight.adAccountId || 'unknown').padEnd(15)} | ` +
        `₹${spend.toFixed(2).padStart(9)} | ` +
        `₹${revenue.toFixed(2).padStart(9)} | ` +
        `${roas.padStart(5)}`
      );
    });
    
    // Calculate totals
    const totalSpend = allInsights.reduce((sum, i) => sum + (i.adSpend || 0), 0);
    const totalRevenue = allInsights.reduce((sum, i) => sum + (i.metaRevenue || 0), 0);
    const totalROAS = totalSpend > 0 && totalRevenue > 0 ? totalRevenue / totalSpend : 0;
    
    console.log('-----------|-----------------|------------|------------|------');
    console.log(
      `TOTAL      | All Accounts    | ` +
      `₹${totalSpend.toFixed(2).padStart(9)} | ` +
      `₹${totalRevenue.toFixed(2).padStart(9)} | ` +
      `${totalROAS.toFixed(2).padStart(5)}`
    );
    
    console.log('\n📊 SUMMARY:\n');
    console.log(`Total Ad Spend: ₹${totalSpend.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);
    console.log(`Total Meta Revenue: ₹${totalRevenue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);
    console.log(`Overall ROAS: ${totalROAS.toFixed(2)}`);
    console.log(`Number of Days: ${new Set(allInsights.map(i => i.date)).size}`);
    console.log(`Number of Accounts: ${Object.keys(byAccount).length}`);
    
    // Check for missing data
    console.log('\n🔍 DATA QUALITY CHECK:\n');
    
    const withSpend = allInsights.filter(i => i.adSpend > 0).length;
    const withRevenue = allInsights.filter(i => i.metaRevenue > 0).length;
    const withBoth = allInsights.filter(i => i.adSpend > 0 && i.metaRevenue > 0).length;
    
    console.log(`Records with Ad Spend: ${withSpend}/${allInsights.length}`);
    console.log(`Records with Revenue: ${withRevenue}/${allInsights.length}`);
    console.log(`Records with Both: ${withBoth}/${allInsights.length}`);
    
    if (withRevenue === 0) {
      console.log('\n⚠️  WARNING: No Meta revenue data found!');
      console.log('   This means Meta Pixel is not tracking purchases.');
      console.log('   ROAS will fall back to blended calculation.');
    }
    
    console.log('\n✅ Test completed!\n');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
  }
}

testMetaAdSpend();
