# Shipping Cost Issue - Zero Values

## Problem

Shipping costs are showing as **₹0** in the dashboard despite having 91 delivered orders.

## Investigation Results

### Database Check:

Checked Shiprocket shipments table and found:
- Fields exist: `totalCharges`, `shippingCharges`, `codCharges`
- **All values are NULL/undefined**
- No shipping cost data in database

### Code Analysis:

The code correctly tries to extract shipping costs from multiple fields:
```javascript
// From dashboard.controller.js (line 1061-1079)
let shippingCost = deliveredShipments.reduce((sum, shipment) => {
  let cost = 0;
  
  if (shipment.totalCharges && shipment.totalCharges > 0) {
    cost = parseFloat(shipment.totalCharges);
  } else if (shipment.total_charges && shipment.total_charges > 0) {
    cost = parseFloat(shipment.total_charges);
  } else if (shipment.shippingCharges && shipment.shippingCharges > 0) {
    cost = parseFloat(shipment.shippingCharges);
  } else if (shipment.shipping_charges && shipment.shipping_charges > 0) {
    cost = parseFloat(shipment.shipping_charges);
  } else if (shipment.freightCharges && shipment.freightCharges > 0) {
    cost = parseFloat(shipment.freightCharges);
  } else if (shipment.freight_charges && shipment.freight_charges > 0) {
    cost = parseFloat(shipment.freight_charges);
  } else if (shipment.charges && shipment.charges > 0) {
    cost = parseFloat(shipment.charges);
  }
  
  return sum + cost;
}, 0);
```

### Shiprocket Service Analysis:

The service correctly extracts shipping costs from the API:
```javascript
// From shiprocket.service.js (line 388-394)
freightCharges: parseFloat(shipment.charges?.freight_charges || 0),
codCharges: parseFloat(shipment.charges?.cod_charges || 0),
shippingCharges: parseFloat(shipment.charges?.freight_charges || 0),
totalCharges: parseFloat(shipment.charges?.freight_charges || 0),
```

**Key Finding:** Shipping costs come from `shipment.charges.freight_charges` in the Shiprocket API response.

---

## Root Cause

### Possible Reasons:

1. **Shiprocket API doesn't return charges** ⭐ Most Likely
   - The `charges` object might be empty
   - Shiprocket may not calculate charges for all shipments
   - Charges might only be available for certain statuses

2. **Data not synced properly**
   - Old sync didn't fetch charges
   - Need to re-sync Shiprocket data

3. **API endpoint limitation**
   - Charges might be in a different endpoint
   - Need to call a specific charges API

4. **Account configuration**
   - Shiprocket account might not have charges enabled
   - Need to configure billing in Shiprocket

---

## Solution Options

### Option 1: Re-sync Shiprocket Data (Recommended)

Force a fresh sync of Shiprocket data to get the latest charges:

**Steps:**
1. Clear Shiprocket cache
2. Re-fetch all shipments from API
3. Verify charges are populated

**Command:**
```bash
# In backend
POST /api/shiprocket/force-sync
```

### Option 2: Check Shiprocket API Response

Test the actual API response to see if charges are returned:

**Test:**
1. Call Shiprocket API directly
2. Check if `charges.freight_charges` exists
3. Verify data structure

### Option 3: Use Alternative Calculation

If Shiprocket doesn't provide charges, estimate based on:
- Average shipping cost per order
- Weight-based calculation
- Zone-based pricing

**Not recommended** - estimates are inaccurate

### Option 4: Manual Entry

Add shipping costs to business expenses:
- Enter average monthly shipping cost
- System will distribute across orders

**Temporary solution** - not ideal for accurate tracking

---

## Verification Steps

### Step 1: Check Shiprocket Dashboard

1. Log into Shiprocket dashboard
2. View a delivered shipment
3. Check if shipping charges are shown
4. Note the field names used

### Step 2: Test API Response

Create a test script to call Shiprocket API:
```javascript
// Test one shipment
const response = await axios.get(
  `${SHIPROCKET_API_BASE}/shipments/${shipmentId}`,
  { headers: { 'Authorization': `Bearer ${token}` } }
);

console.log('Charges:', response.data.charges);
```

### Step 3: Check Database

Query database for a delivered shipment:
```sql
SELECT 
  orderId,
  status,
  shippingCharges,
  totalCharges,
  freightCharges
FROM shiprocket_shipments
WHERE status = 'DELIVERED'
LIMIT 5;
```

---

## Recommended Action

### Immediate:

1. **Re-sync Shiprocket data** to get latest charges
2. **Verify one shipment** has charges populated
3. **Check dashboard** to see if shipping costs appear

### If Still Zero:

1. **Check Shiprocket account** - verify charges are calculated
2. **Contact Shiprocket support** - ask about charges API
3. **Use manual entry** - temporary workaround

---

## Impact

### Current Impact:

**Without shipping costs:**
- Net Profit is **OVERSTATED** (not subtracting shipping)
- POAS is **INFLATED** (profit appears higher)
- Business decisions may be **INCORRECT**

**Example:**
```
Revenue: ₹156,632
COGS: ₹0 (also missing)
Ad Spend: ₹253,509
Shipping: ₹0 (MISSING!)
Net Profit: ₹-96,877 (WRONG - should be lower)
```

**Actual should be:**
```
Revenue: ₹156,632
COGS: ₹62,653 (40% estimate)
Ad Spend: ₹253,509
Shipping: ₹15,663 (10% estimate)
Net Profit: ₹-175,193 (MORE ACCURATE)
```

### Critical Metrics Affected:

1. ❌ **Net Profit** - Overstated
2. ❌ **Net Profit Margin** - Inflated
3. ❌ **POAS** - Incorrect
4. ❌ **Shipping Per Order** - Shows ₹0
5. ❌ **Money Flow Chart** - Missing shipping bar

---

## Next Steps

1. **Check if Shiprocket returns charges**
   - Test API response
   - Verify data structure

2. **Re-sync if needed**
   - Force fresh data fetch
   - Verify charges populate

3. **If charges not available**
   - Use manual entry
   - Or estimate based on industry average (8-12% of revenue)

4. **Monitor going forward**
   - Ensure daily sync captures charges
   - Alert if charges are zero

---

## Files to Check

1. `services/shiprocket.service.js` - Data fetching logic
2. `controllers/dashboard.controller.js` - Shipping cost calculation
3. Database: `shiprocket_shipments` table

---

## Status

**Current:** ❌ Shipping costs are zero
**Impact:** High - affects profit calculations
**Priority:** High - needs immediate attention
**Action:** Re-sync Shiprocket data and verify charges

---

## Contact

If shipping costs remain zero after re-sync:
1. Check Shiprocket dashboard for charges
2. Contact Shiprocket support about API charges
3. Consider manual entry as temporary solution


---

## ✅ UPDATE: Root Cause Identified & Solution Implemented

### Root Cause: Shiprocket API Token Expired

**The real issue:** Shiprocket API tokens expire every **10 days**. When the token expires:
- API calls fail silently
- No shipping data is fetched
- Database shows NULL values for all shipping fields
- Dashboard displays ₹0 for shipping costs

### ✅ Solution: Automatic Token Refresh

We've implemented **automatic token refresh** to prevent this issue:

#### How It Works:
1. **Before every API call**, system checks if token is expired or expiring within 24 hours
2. **If expiring soon**, system automatically refreshes token using stored credentials
3. **New token is saved** to database (valid for 10 days)
4. **API call proceeds** with fresh token

#### User Benefits:
- ✅ Connect Shiprocket once, never worry about token expiry
- ✅ No manual token renewal every 10 days
- ✅ Shipping costs always up-to-date
- ✅ Accurate profit calculations

#### For Existing Users:
If you connected Shiprocket before February 3, 2026:
1. Go to **Settings → Shipping**
2. Click **"Disconnect Shiprocket"**
3. Click **"Connect Shiprocket"**
4. Enter your email and password
5. Click **"Connect"**

✅ Auto-refresh is now enabled!

#### Technical Details:
- **Refresh Window:** 24 hours before expiry
- **Stored Credentials:** Email + Password (encrypted in database)
- **Refresh Endpoint:** Shiprocket login API
- **Fallback:** If refresh fails, user sees error message to reconnect

See **[SHIPROCKET_AUTO_REFRESH.md](./SHIPROCKET_AUTO_REFRESH.md)** for complete documentation.

---

## Updated Status

**Previous Status:** ❌ Shipping costs are zero (token expired)
**Current Status:** ✅ Auto-refresh implemented
**Impact:** High - prevents future token expiry issues
**Priority:** Resolved - users need to reconnect once
**Action Required:** Reconnect Shiprocket in Settings to enable auto-refresh

---

**Last Updated:** February 3, 2026
**Feature:** Automatic Token Refresh
**Status:** ✅ Active
