# ROAS Calculation Issue & Solution

## Problem Identified

Looking at the Meta Ads Manager screenshot, Meta shows **"Purchase ROAS (return...)"** which is calculated as:

```
Meta ROAS = Purchase Conversion Value / Amount Spent
```

However, our system is currently calculating ROAS as:

```
Current ROAS = Shopify Revenue / Ad Spend
```

This creates a discrepancy because:
1. **Meta ROAS** uses only revenue attributed to Meta ads (tracked conversions)
2. **Our ROAS** uses total Shopify revenue (includes organic, direct, other channels)

---

## Current Implementation

### What We Fetch from Meta API:

**File:** `services/meta-sync.service.js` (Line 203)

```javascript
fields: 'date_start,date_stop,spend,impressions,reach,clicks,cpc,cpm,ctr,frequency,actions,action_values'
```

**What We Store:**
- `adSpend` ← from `insight.spend`
- `metaPurchases` ← from `actions` where `action_type === 'purchase'`
- `metaRevenue` ← from `action_values` where `action_type === 'purchase'`

### Current ROAS Calculation:

**File:** `controllers/dashboard.controller.js` (Line 1106, 1915, 1996)

```javascript
// Using Shopify revenue (WRONG for Meta ROAS comparison)
const roas = adSpend > 0 ? shiprocketRevenue / adSpend : 0;
const roas = adSpend > 0 ? revenue / adSpend : 0;
```

---

## The Correct Approach

### Option 1: Use Meta's Attributed Revenue (Recommended)

Calculate ROAS using Meta's conversion tracking data:

```javascript
// Use Meta's tracked purchase value
const metaRevenue = metaInsights.reduce((sum, i) => sum + (i.metaRevenue || 0), 0);
const adSpend = metaInsights.reduce((sum, i) => sum + (i.adSpend || 0), 0);
const metaROAS = adSpend > 0 ? metaRevenue / adSpend : 0;
```

**Pros:**
- ✅ Matches Meta Ads Manager exactly
- ✅ Shows true ad attribution
- ✅ Helps optimize ad campaigns

**Cons:**
- ⚠️ Requires Meta Pixel/Conversion API to be properly set up
- ⚠️ May show 0 if conversion tracking isn't configured

### Option 2: Show Both ROAS Values

Display two different ROAS metrics:

1. **Meta ROAS** - Using Meta's attributed revenue (matches Ads Manager)
2. **Blended ROAS** - Using total Shopify revenue (current calculation)

```javascript
// Meta ROAS (attributed revenue only)
const metaRevenue = metaInsights.reduce((sum, i) => sum + (i.metaRevenue || 0), 0);
const metaROAS = adSpend > 0 ? metaRevenue / adSpend : 0;

// Blended ROAS (all revenue)
const blendedROAS = adSpend > 0 ? totalRevenue / adSpend : 0;
```

---

## Why There's a Difference

From your screenshot, I can see campaigns with ROAS values like:
- 4.14
- 8.58
- 6.47
- 6.36
- 8.17
- 5.75

These are **Purchase ROAS** values calculated by Meta based on:
- Purchases tracked through Meta Pixel
- Conversion API events
- Attribution window (typically 7-day click, 1-day view)

Your current system calculates ROAS using:
- **ALL Shopify revenue** (including organic, direct, referral, etc.)
- Not just revenue attributed to Meta ads

This means your ROAS will be **higher** than Meta's because you're crediting all revenue to the ads, not just the attributed portion.

---

## Recommended Solution

### Step 1: Check if Meta Conversion Tracking is Set Up

First, verify if `metaRevenue` has data:

```javascript
// Check in backend logs
console.log('Meta Revenue:', metaInsights.reduce((sum, i) => sum + (i.metaRevenue || 0), 0));
```

### Step 2: Update ROAS Calculation

**File:** `controllers/dashboard.controller.js`

Update the ROAS calculation to use Meta's attributed revenue:

```javascript
// Calculate Meta ROAS (attributed revenue)
const metaRevenue = metaInsights.reduce((sum, i) => sum + (i.metaRevenue || 0), 0);
const metaROAS = adSpend > 0 && metaRevenue > 0 ? metaRevenue / adSpend : 0;

// Fallback to blended ROAS if no Meta revenue tracking
const blendedROAS = adSpend > 0 ? revenue / adSpend : 0;

// Use Meta ROAS if available, otherwise use blended
const roas = metaRevenue > 0 ? metaROAS : blendedROAS;
```

### Step 3: Add Both Metrics to Dashboard

Show both values for transparency:

```javascript
{ 
  title: 'Meta ROAS', 
  value: metaROAS.toFixed(2), 
  formula: 'Meta Attributed Revenue ÷ Ad Spend',
  subtitle: 'From Meta conversion tracking'
},
{ 
  title: 'Blended ROAS', 
  value: blendedROAS.toFixed(2), 
  formula: 'Total Revenue ÷ Ad Spend',
  subtitle: 'All revenue sources'
}
```

---

## Implementation Priority

### High Priority:
1. ✅ Verify Meta Pixel/Conversion API is set up
2. ✅ Check if `metaRevenue` field has data
3. ✅ Update ROAS calculation to use `metaRevenue`

### Medium Priority:
4. Show both Meta ROAS and Blended ROAS
5. Add tooltips explaining the difference

### Low Priority:
6. Add conversion tracking setup guide if `metaRevenue` is 0

---

## Quick Check

Run this query to see if you have Meta revenue data:

```javascript
// In backend logs, check:
const totalMetaRevenue = metaInsights.reduce((sum, i) => sum + (i.metaRevenue || 0), 0);
console.log('Total Meta Revenue:', totalMetaRevenue);
console.log('Total Ad Spend:', metaInsights.reduce((sum, i) => sum + (i.adSpend || 0), 0));
console.log('Meta ROAS:', totalMetaRevenue / adSpend);
```

If `metaRevenue` is 0, you need to:
1. Set up Meta Pixel on your Shopify store
2. Configure Conversion API
3. Wait for data to populate (24-48 hours)

---

## Summary

**Current Issue:**
- System uses Shopify revenue for ROAS (includes all channels)
- Meta Ads Manager uses attributed revenue only (tracked conversions)
- This creates a discrepancy

**Solution:**
- Use `metaRevenue` field (already being fetched and stored)
- Calculate ROAS as: `metaRevenue / adSpend`
- This will match Meta Ads Manager exactly

**Next Steps:**
1. Check if `metaRevenue` has data
2. Update ROAS calculation
3. Test and verify against Meta Ads Manager
