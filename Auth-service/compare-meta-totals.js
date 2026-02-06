/**
 * Compare Meta Totals - Detailed Analysis
 * 
 * This script compares our database totals with Meta's reported totals
 * to identify where discrepancies exist
 */

require('dotenv').config();
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, ScanCommand } = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'ap-south-1'
});

const dynamoDB = DynamoDBDocumentClient.from(client);

async function compareMetaTotals() {
  try {
    console.log('🔍 Comparing Meta Totals...\n');
    
    const userId = '61d31d1a-a0c1-7076-812f-d55319141da2';
    const startDate = '2026-01-05';
    const endDate = '2026-02-03';
    
    // Meta's reported total
    const metaTotal = 260341.17;
    
    console.log(`Date Range: ${startDate} to ${endDate}`);
    console.log(`Meta Ads Manager Total: ₹${metaTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n`);
    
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
    
    console.log('📅 DAILY SPEND BREAKDOWN:\n');
    console.log('Date       | Ad Spend   | Running Total | Notes');
    console.log('-----------|------------|---------------|------------------');
    
    let runningTotal = 0;
    const dailySpends = [];
    
    sorted.forEach(insight => {
      const spend = insight.adSpend || 0;
      runningTotal += spend;
      dailySpends.push({ date: insight.date, spend });
      
      console.log(
        `${insight.date} | ₹${spend.toFixed(2).padStart(9)} | ` +
        `₹${runningTotal.toFixed(2).padStart(12)} | `
      );
    });
    
    console.log('-----------|------------|---------------|------------------');
    console.log(`TOTAL      | ₹${runningTotal.toFixed(2).padStart(9)} |               |`);
    
    const difference = runningTotal - metaTotal;
    const percentDiff = (difference / metaTotal) * 100;
    
    console.log('\n📊 COMPARISON:\n');
    console.log(`Our Database Total:     ₹${runningTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
    console.log(`Meta Ads Manager Total: ₹${metaTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
    console.log(`Difference:             ₹${Math.abs(difference).toLocaleString('en-IN', { minimumFractionDigits: 2 })} ${difference > 0 ? '(higher)' : '(lower)'}`);
    console.log(`Percentage Difference:  ${Math.abs(percentDiff).toFixed(4)}%`);
    
    console.log('\n🔍 ANALYSIS:\n');
    
    if (Math.abs(difference) < 1) {
      console.log('✅ Difference is negligible (< ₹1) - likely rounding');
    } else if (Math.abs(difference) < 10) {
      console.log('⚠️  Small difference (< ₹10) - likely rounding across multiple days');
    } else if (Math.abs(difference) < 100) {
      console.log('⚠️  Moderate difference (< ₹100) - check individual dates');
    } else {
      console.log('❌ Significant difference (> ₹100) - investigate further');
    }
    
    // Check if it's a rounding issue
    const avgDailyDiff = difference / sorted.length;
    console.log(`\nAverage difference per day: ₹${avgDailyDiff.toFixed(4)}`);
    
    if (Math.abs(avgDailyDiff) < 0.1) {
      console.log('✅ This is likely a rounding issue across all dates');
      console.log('   Meta API returns values with 2 decimal places');
      console.log('   Small rounding differences accumulate over time');
    }
    
    // Suggest solutions
    console.log('\n💡 POSSIBLE CAUSES:\n');
    console.log('1. Rounding: Meta API returns 2 decimals, accumulates over 30 days');
    console.log('2. Time Zone: Data synced at different times');
    console.log('3. Date Range: Meta might include/exclude boundary dates differently');
    console.log('4. Currency Conversion: If account uses multiple currencies');
    console.log('5. Adjustments: Meta may have applied refunds/adjustments');
    
    console.log('\n🔧 RECOMMENDATIONS:\n');
    
    if (Math.abs(percentDiff) < 0.1) {
      console.log('✅ Difference is < 0.1% - This is acceptable');
      console.log('   No action needed - this is normal variance');
    } else {
      console.log('⚠️  Difference is > 0.1% - Consider:');
      console.log('   1. Check date range in Meta (exact start/end dates)');
      console.log('   2. Verify time zone settings');
      console.log('   3. Check if Meta shows "Estimated" vs "Final" data');
      console.log('   4. Re-sync data one more time');
    }
    
    // Check for Feb 3 data
    const feb3 = sorted.find(i => i.date === '2026-02-03');
    if (feb3) {
      console.log('\n⚠️  NOTE: Feb 3, 2026 data is included (₹' + feb3.adSpend.toFixed(2) + ')');
      console.log('   If Meta shows data only until Feb 2, exclude this date:');
      const withoutFeb3 = runningTotal - feb3.adSpend;
      console.log(`   Total without Feb 3: ₹${withoutFeb3.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
      console.log(`   Difference: ₹${Math.abs(withoutFeb3 - metaTotal).toFixed(2)}`);
    }
    
    console.log('\n✅ Analysis completed!\n');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
  }
}

compareMetaTotals();
