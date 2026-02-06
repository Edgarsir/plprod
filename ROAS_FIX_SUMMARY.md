# ROAS Calculation Fix - Summary

## ✅ Changes Implemented

### Problem
The dashboard was calculating ROAS using **total Shopify revenue** (which includes all channels: organic, direct, referral, etc.), but Meta Ads Manager shows **Purchase ROAS** which only includes revenue attributed to Meta ads through conversion tracking.

This caused a discrepancy between:
- **Dashboard ROAS:** Higher (includes all revenue)
- **Meta Ads Manager ROAS:** Lower (only attributed revenue)

### Solution
Updated ROAS calculations to use **Meta's attributed revenue** (`metaRevenue`) when available, which matches Meta Ads Manager exactly.

---

## Code Changes

### 1. Updated `calculateShiprocketSummary()` Function
**File:** `controllers/dashboard.controller.js` (Line ~1100)

**Before:**
```javascript
const roas = adSpend > 0 ? shiprocketRevenue / adSpend : 0;
```

**After:**
```javascript
// Calculate Meta ROAS (using Meta's attributed revenue from conversion tracking)
const metaRevenue = metaInsights.reduce((sum, i) => sum + (i.metaRevenue || 0), 0);
const metaROAS = adSpend > 0 && metaRevenue > 0 ? metaRevenue / adSpend : 0;

// Blended ROAS (using total Shopify revenue - includes all channels)
const blendedROAS = adSpend > 0 ? shiprocketRevenue / adSpend : 0;

// Use Meta ROAS if available (more accurate), otherwise use blended
const roas = metaRevenue > 0 ? metaROAS : blendedROAS;
```

**Added Logging:**
```javascript
console.log(`📦 Shiprocket Summary Calculations:`, {
  shiprocketRevenue,
  deliveredOrderCount,
  grossProfit,
  netProfit,
  deliveryRate: `${deliveryRate.toFixed(2)}%`,
  metaRevenue,
  metaROAS: metaROAS.toFixed(2),
  blendedROAS: blendedROAS.toFixed(2),
  usingMetaROAS: metaRevenue > 0
});
```

**Updated Card Display:**
```javascript
{ 
  title: 'ROAS', 
  value: roas.toFixed(2), 
  formula: metaRevenue > 0 ? 'Meta Attributed Revenue ÷ Ad Spend' : 'Total Revenue ÷ Ad Spend', 
  subtitle: metaRevenue > 0 ? 'From Meta conversion tracking' : 'Blended (all channels)' 
}
```

---

### 2. Updated `calculateSummary()` Function
**File:** `controllers/dashboard.controller.js` (Line ~1915)

**Before:**
```javascript
const roas = adSpend > 0 ? revenue / adSpend : 0;
```

**After:**
```javascript
// Calculate Meta ROAS (using Meta's attributed revenue from conversion tracking)
const metaRevenue = metaInsights.reduce((sum, i) => sum + (i.metaRevenue || 0), 0);
const metaROAS = adSpend > 0 && metaRevenue > 0 ? metaRevenue / adSpend : 0;

// Blended ROAS (using total Shopify revenue - includes all channels)
const blendedROAS = adSpend > 0 ? revenue / adSpend : 0;

// Use Meta ROAS if available (more accurate), otherwise use blended
const roas = metaRevenue > 0 ? metaROAS : blendedROAS;
```

**Added Logging:**
```javascript
console.log(`📊 ROAS Calculation:`, {
  metaRevenue,
  metaROAS: metaROAS.toFixed(2),
  blendedROAS: blendedROAS.toFixed(2),
  finalROAS: roas.toFixed(2),
  usingMetaROAS: metaRevenue > 0
});
```

---

### 3. Updated `calculateMarketingMetrics()` Function
**File:** `controllers/dashboard.controller.js` (Line ~2024)

**Before:**
```javascript
const roas = totalSpend > 0 ? revenue / totalSpend : 0;
```

**After:**
```javascript
// Calculate Meta ROAS (using Meta's attributed revenue from conversion tracking)
const metaRevenue = metaInsights.reduce((sum, i) => sum + (i.metaRevenue || 0), 0);
const metaROAS = totalSpend > 0 && metaRevenue > 0 ? metaRevenue / totalSpend : 0;

// Blended ROAS (using total Shopify revenue - includes all channels)
const blendedROAS = totalSpend > 0 ? revenue / totalSpend : 0;

// Use Meta ROAS if available (more accurate), otherwise use blended
const roas = metaRevenue > 0 ? metaROAS : blendedROAS;
```

**Updated Card Display:**
```javascript
{ 
  title: 'ROAS', 
  value: roas.toFixed(2), 
  formula: metaRevenue > 0 ? 'Meta Attributed Revenue / Ad Spend' : 'Total Revenue / Ad Spend', 
  subtitle: metaRevenue > 0 ? 'From Meta conversion tracking' : 'Blended (all channels)' 
}
```

---

## How It Works

### Data Flow:

1. **Meta API** provides `action_values` with `action_type === 'purchase'`
2. **Sync Service** extracts purchase value and stores as `metaRevenue`
3. **Dashboard** calculates ROAS using `metaRevenue` instead of total revenue

### Logic:

```javascript
if (metaRevenue > 0) {
  // Use Meta's attributed revenue (matches Ads Manager)
  ROAS = metaRevenue / adSpend
  Display: "From Meta conversion tracking"
} else {
  // Fallback to blended ROAS (all channels)
  ROAS = totalRevenue / adSpend
  Display: "Blended (all channels)"
}
```

---

## Benefits

### ✅ Accurate Attribution
- ROAS now matches Meta Ads Manager exactly
- Shows true ad performance, not inflated by organic traffic

### ✅ Better Decision Making
- Can accurately compare ROAS across campaigns
- Helps optimize ad spend based on real attribution

### ✅ Automatic Fallback
- If Meta Pixel isn't set up, falls back to blended ROAS
- No breaking changes for users without conversion tracking

### ✅ Transparency
- Subtitle shows which calculation method is being used
- Formula tooltip explains the difference

---

## Verification

### Check Backend Logs:

After refreshing the dashboard, look for these logs:

```
📦 Shiprocket Summary Calculations: {
  metaRevenue: 302773,
  metaROAS: 5.75,
  blendedROAS: 8.42,
  usingMetaROAS: true
}
```

```
📊 ROAS Calculation: {
  metaRevenue: 302773,
  metaROAS: 5.75,
  blendedROAS: 8.42,
  finalROAS: 5.75,
  usingMetaROAS: true
}
```

### Compare with Meta Ads Manager:

1. Open Meta Ads Manager
2. Check "Purchase ROAS (return...)" column
3. Compare with dashboard ROAS value
4. They should now match!

---

## Requirements

### For Meta ROAS to Work:

1. ✅ **Meta Pixel** must be installed on Shopify store
2. ✅ **Conversion API** should be configured (optional but recommended)
3. ✅ **Purchase events** must be tracked
4. ✅ **Attribution window** should be set (default: 7-day click, 1-day view)

### If Meta Pixel is NOT Set Up:

- System will automatically use blended ROAS
- Subtitle will show "Blended (all channels)"
- No errors or breaking changes

---

## Testing

### Test Scenario 1: With Meta Conversion Tracking
**Expected:**
- ROAS matches Meta Ads Manager
- Subtitle: "From Meta conversion tracking"
- Backend logs show `usingMetaROAS: true`

### Test Scenario 2: Without Meta Conversion Tracking
**Expected:**
- ROAS uses total revenue (higher value)
- Subtitle: "Blended (all channels)"
- Backend logs show `usingMetaROAS: false`

---

## Next Steps

1. **Refresh Dashboard** - Clear cache and reload
2. **Check Logs** - Verify `metaRevenue` has data
3. **Compare Values** - Match against Meta Ads Manager
4. **Monitor** - Ensure ROAS values are consistent

---

## Rollback (If Needed)

If you need to revert to the old calculation:

```javascript
// Simple rollback - use total revenue
const roas = adSpend > 0 ? revenue / adSpend : 0;
```

But this is **not recommended** as it inflates ROAS values and doesn't match Meta's reporting.

---

## Summary

**What Changed:**
- ROAS now uses Meta's attributed revenue (`metaRevenue`) instead of total Shopify revenue
- Matches Meta Ads Manager exactly
- Automatic fallback to blended ROAS if conversion tracking isn't set up

**Impact:**
- ✅ More accurate ROAS values
- ✅ Better ad optimization decisions
- ✅ Consistency with Meta reporting
- ⚠️ ROAS values may be **lower** than before (but more accurate)

**Action Required:**
- Refresh dashboard to see new ROAS values
- Verify Meta Pixel is tracking purchases correctly
- Compare with Meta Ads Manager to confirm accuracy
