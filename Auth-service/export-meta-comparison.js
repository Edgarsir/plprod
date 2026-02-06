/**
 * Export Meta Comparison CSV
 * 
 * Creates a CSV file you can compare with Meta Ads Manager export
 */

require('dotenv').config();
const fs = require('fs');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, ScanCommand } = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'ap-south-1'
});

const dynamoDB = DynamoDBDocumentClient.from(client);

async function exportComparison() {
  try {
    console.log('📊 Exporting Meta Comparison Data...\n');
    
    const userId = '61d31d1a-a0c1-7076-812f-d55319141da2';
    const startDate = '2026-01-05';
    const endDate = '2026-02-03';
    
    // Fetch all insights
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
    
    // Sort by date
    const sorted = allInsights.sort((a, b) => a.date.localeCompare(b.date));
    
    // Create CSV
    const csvLines = [];
    csvLines.push('Date,Our Ad Spend,Meta Ad Spend (fill this),Difference,Our Revenue,Meta Revenue (fill this),Our ROAS,Meta ROAS (fill this)');
    
    sorted.forEach(insight => {
      const spend = (insight.adSpend || 0).toFixed(2);
      const revenue = (insight.metaRevenue || 0).toFixed(2);
      const roas = insight.adSpend > 0 ? (insight.metaRevenue / insight.adSpend).toFixed(2) : '0.00';
      
      csvLines.push(`${insight.date},${spend},,=C2-B2,${revenue},,${roas},`);
    });
    
    // Add totals row
    const totalSpend = sorted.reduce((sum, i) => sum + (i.adSpend || 0), 0).toFixed(2);
    const totalRevenue = sorted.reduce((sum, i) => sum + (i.metaRevenue || 0), 0).toFixed(2);
    const totalRoas = totalSpend > 0 ? (totalRevenue / totalSpend).toFixed(2) : '0.00';
    
    csvLines.push(`TOTAL,${totalSpend},,=C${sorted.length + 2}-B${sorted.length + 2},${totalRevenue},,${totalRoas},`);
    
    const csv = csvLines.join('\n');
    
    // Save to file
    const filename = 'meta-comparison.csv';
    fs.writeFileSync(filename, csv);
    
    console.log(`✅ Exported to: ${filename}\n`);
    console.log('📋 INSTRUCTIONS:\n');
    console.log('1. Open the CSV file in Excel/Google Sheets');
    console.log('2. Export your Meta Ads Manager data for the same date range');
    console.log('3. Copy Meta\'s "Amount Spent" column to column C');
    console.log('4. Copy Meta\'s "Purchase ROAS" column to column H');
    console.log('5. Column D will automatically show differences');
    console.log('6. Compare the totals at the bottom\n');
    
    // Also print summary
    console.log('📊 OUR DATA SUMMARY:\n');
    console.log(`Date Range: ${startDate} to ${endDate}`);
    console.log(`Total Days: ${sorted.length}`);
    console.log(`Total Ad Spend: ₹${totalSpend}`);
    console.log(`Total Revenue: ₹${totalRevenue}`);
    console.log(`Overall ROAS: ${totalRoas}x\n`);
    
    console.log('🔍 WHAT TO CHECK IN META:\n');
    console.log('1. Date range matches exactly');
    console.log('2. Account level (not campaign level)');
    console.log('3. Currency is INR');
    console.log('4. Time zone is consistent');
    console.log('5. No filters applied\n');
    
    console.log('✅ Export completed!\n');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
  }
}

exportComparison();
