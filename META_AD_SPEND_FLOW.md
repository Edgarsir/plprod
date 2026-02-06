# Meta Ad Spend Data Flow

## ✅ CONFIRMED: Ad Spend is Coming Directly from Meta API

### Complete Data Flow:

```
Meta/Facebook Ads Platform
         ↓
Facebook Graph API (v23.0)
         ↓
meta-sync.service.js (Sync Service)
         ↓
DynamoDB Table: meta_insights
         ↓
dashboard.controller.js (getMetaInsights)
         ↓
Dashboard Calculations
         ↓
Frontend Display
```

---

## 1. Data Source: Facebook Graph API

**API Endpoint:**
```
https://graph.facebook.com/v23.0/{accountId}/insights
```

**Fields Fetched:**
- `spend` → Stored as `adSpend` in database
- `impressions`
- `reach`
- `clicks`
- `cpc` (Cost Per Click)
- `cpm` (Cost Per Mille)
- `ctr` (Click Through Rate)
- `frequency`
- `actions` (conversions, link clicks)
- `action_values` (purchase revenue)

**Key Field:** `insight.spend` from Meta API → `adSpend` in database

---

## 2. Sync Service: meta-sync.service.js

### Daily Sync (Automated)
- **Trigger:** Runs daily via `sync-scheduler.service.js`
- **Data:** Fetches yesterday's ad spend data
- **Process:**
  ```javascript
  async dailySync(userId) {
    // 1. Get Meta connection & access token
    // 2. For each ad account:
    //    - Fetch yesterday's insights from Meta API
    //    - Extract spend: parseFloat(insight.spend || 0)
    //    - Save to DynamoDB as adSpend
  }
  ```

### 3-Month Historical Sync
- **Trigger:** Manual or during initial setup
- **Data:** Fetches last 3 months of daily data
- **Pagination:** Handles Meta API pagination to get ALL data
- **Process:**
  ```javascript
  async fetch3MonthsData(userId) {
    // 1. Calculate date range (last 3 months)
    // 2. For each ad account:
    //    - Fetch daily insights with pagination
    //    - Extract spend from each day
    //    - Save all records to DynamoDB
  }
  ```

### Data Extraction (Line 241-243):
```javascript
const item = {
  userId: recordUserId,
  date,
  adAccountId,
  adSpend: parseFloat(insight.spend || 0),  // ← Direct from Meta API
  impressions: parseInt(insight.impressions || 0),
  reach: parseInt(insight.reach || 0),
  linkClicks: parseInt(linkClicks),
  // ... other metrics
};
```

---

## 3. Database Storage: DynamoDB

**Table:** `meta_insights`

**Schema:**
```javascript
{
  userId: string,           // Primary key
  date: string,             // YYYY-MM-DD
  adAccountId: string,      // Meta ad account ID
  adSpend: number,          // ← THE AD SPEND VALUE
  impressions: number,
  reach: number,
  linkClicks: number,
  metaRevenue: number,
  createdAt: timestamp,
  updatedAt: timestamp
}
```

---

## 4. Dashboard Retrieval: dashboard.controller.js

### Function: `getMetaInsights(userId, startDate, endDate)`

**Process:**
```javascript
// 1. Scan DynamoDB for user's Meta insights in date range
const command = new ScanCommand({
  TableName: 'meta_insights',
  FilterExpression: 'userId = :userId AND #date BETWEEN :startDate AND :endDate',
  ProjectionExpression: 'userId, #date, adSpend, reach, linkClicks, ...'
});

// 2. Return array of insights with adSpend values
return sortedInsights; // Each has adSpend from Meta API
```

**Debug Logging (Lines 549-554):**
```javascript
console.log(`📊 Meta Ad Spend (All accounts):`);
sortedInsights.forEach(insight => {
  console.log(`   ${insight.date} (${insight.adAccountId}): ₹${insight.adSpend || 0}`);
});
const totalAdSpend = sortedInsights.reduce((sum, insight) => sum + (insight.adSpend || 0), 0);
console.log(`   Total Ad Spend: ₹${totalAdSpend}`);
```

---

## 5. Dashboard Calculations

### Used in Multiple Functions:

**calculateSummary()** - Line 1839:
```javascript
const adSpend = metaInsights.reduce((sum, insight) => 
  sum + parseFloat(insight.adSpend || insight.spend || 0), 0
);
```

**calculateFinancialBreakdown()** - Line 2610:
```javascript
const adSpend = metaInsights.reduce((sum, insight) => 
  sum + (insight.adSpend || 0), 0
);
```

**calculateShiprocketSummary()** - Line 1058:
```javascript
const adSpend = metaInsights.reduce((sum, insight) => 
  sum + (insight.adSpend || 0), 0
);
```

---

## 6. Verification Points

### ✅ Check 1: Meta API Response
The sync service logs show successful API calls:
```
✅ Meta sync completed!
   Records synced: 8
```

### ✅ Check 2: Database Storage
Each record in `meta_insights` table has:
- `adSpend` field populated from `insight.spend`
- Direct mapping: Meta API `spend` → DB `adSpend`

### ✅ Check 3: Dashboard Retrieval
The `getMetaInsights()` function logs:
```
📊 Meta Ad Spend (All accounts):
   2026-01-05 (889786217551799): ₹2508
   2026-01-06 (889786217551799): ₹3012
   ...
   Total Ad Spend: ₹25,350
```

### ✅ Check 4: Calculation Usage
All dashboard calculations use `metaInsights` array with `adSpend` values directly from Meta API.

---

## Summary

**YES, Meta ad spend is coming directly from Meta's API:**

1. ✅ **Source:** Facebook Graph API `/insights` endpoint
2. ✅ **Field:** `spend` field from Meta API response
3. ✅ **Sync:** Automated daily sync + 3-month historical sync
4. ✅ **Storage:** DynamoDB `meta_insights` table as `adSpend`
5. ✅ **Usage:** Dashboard calculations sum up `adSpend` from all insights
6. ✅ **Accuracy:** Direct 1:1 mapping, no estimates or calculations

**Data Path:**
```
Meta API spend → adSpend in DB → metaInsights array → Dashboard calculations → Frontend display
```

**No Manual Input:** The ad spend values are NOT manually entered or estimated. They are fetched directly from Meta's advertising platform via their official Graph API.

---

## How to Verify in Your System

1. **Check Meta Connection:**
   - Go to Settings → Meta Ads
   - Ensure ad account is connected

2. **Check Sync Status:**
   - Backend logs show daily sync results
   - Look for: "✅ Meta sync completed!"

3. **Check Database:**
   - Query `meta_insights` table
   - Verify `adSpend` values exist for your date range

4. **Check Dashboard Logs:**
   - Backend logs show: "📊 Meta Ad Spend (All accounts):"
   - Shows daily breakdown of ad spend by account

5. **Trigger Manual Sync:**
   - POST `/api/meta/sync-data`
   - Fetches latest 3 months of data from Meta API
