# Shiprocket Dashboard Troubleshooting Guide

## Why am I seeing zeros in the Shiprocket Dashboard?

The Shiprocket Dashboard shows zeros when there's no data to display. Here are the most common reasons and solutions:

### 1. No Shiprocket Connection ⚠️

**Problem**: User hasn't connected their Shiprocket account
**Solution**: 
- Go to Settings/Integrations
- Connect your Shiprocket account
- Enter your Shiprocket API token

**How to check**: Look for this message in browser console:
```
⚠️ No Shiprocket connection found for user: [userId]
```

### 2. No Orders in Date Range 📅

**Problem**: Selected date range has no orders
**Solution**:
- Try expanding the date range (e.g., last 3 months)
- Check if orders exist in Shiprocket for that period
- Verify the date format in Shiprocket API

**How to check**: Look for this message in browser console:
```
📦 Fetched 0 shipments from Shiprocket API
```

### 3. No Delivered Orders 📦

**Problem**: Orders exist but none are marked as "delivered"
**Solution**:
- Check order statuses in Shiprocket dashboard
- Wait for orders to be delivered
- Verify status mapping in the code

**How to check**: Look for this message in browser console:
```
📦 Shiprocket Summary: 0 delivered out of X total shipments
```

### 4. API Connection Issues 🔌

**Problem**: Shiprocket API is not responding or token is invalid
**Solution**:
- Verify Shiprocket API token is valid
- Check internet connection
- Check Shiprocket API status

**How to check**: Look for error messages in browser console:
```
❌ Error fetching Shiprocket shipments: [error message]
```

## Testing the Dashboard

### Test with Mock Data
Run this command to test with sample data:
```bash
node test-with-sample-data.js
```

### Test API Connection
Run this command to test Shiprocket API:
```bash
node test-shiprocket-api.js
```

### Test Dashboard Controller
Run this command to test the controller:
```bash
node test-dashboard-mock.js
```

## Expected Data Flow (with DynamoDB Caching)

**New Cache-First Architecture (Feb 2026)**:

1. **User connects Shiprocket** → Token saved to `shipping_connections` table
2. **Dashboard loads** → System checks `shiprocket_shipments` DynamoDB table first
3. **Cache check**:
   - If **cached data exists and is fresh (< 1 hour)** → Return cached data immediately ⚡
   - If **cache is stale (> 1 hour)** → Fetch from Shiprocket API, update cache
   - If **no cache exists** → Fetch from Shiprocket API, save to cache
4. **API call (if needed)** → Fetches data from Shiprocket Orders + Shipments APIs
5. **Data saved** → Fresh data stored in `shiprocket_shipments` table with `syncedAt` timestamp
6. **Metrics calculated** → Revenue, profit, delivery rate, etc.
7. **Data displayed** → Charts and cards show the metrics

### Benefits of DynamoDB Caching:
- **Faster response times** - Cached data loads in ~50-200ms vs 2-5s for API calls
- **Reduced Shiprocket API calls** - Only 1 API call per hour per user instead of every request
- **Improved reliability** - If Shiprocket API is slow/down, stale cache is returned
- **Cost savings** - Fewer API calls mean lower rate limit usage

### Cache Tables:
- `shiprocket_shipments` - Stores all shipment/order data (userId + shipmentId as keys)
- `shiprocket_sync_meta` - Tracks sync metadata (last sync time, record count)

### Forcing Fresh Data:
To bypass cache and get fresh data, pass `forceRefresh=true` query parameter:
```
GET /api/dashboard?startDate=2025-01-01&endDate=2025-01-31&forceRefresh=true
```

## Common Status Codes

Shiprocket uses these status codes:
- `6, 7, 8` = Delivered (shows in revenue)
- `3, 4` = In Transit/Out for Delivery (not counted in revenue)
- `1, 2` = Pickup Pending/Scheduled (not counted in revenue)
- `9, 10` = RTO (Return to Origin)
- `5` = Cancelled

## Revenue Calculation

The dashboard calculates revenue from **delivered orders only**:
- Uses `order.total` field from Shiprocket API
- Fallback to `order.orderValue`, `order.codCharges`, etc.
- Only counts orders with status codes 6, 7, or 8
- COGS estimated as 40% of revenue

## Need Help?

1. Check browser console for error messages
2. Run the test scripts to verify functionality
3. Verify Shiprocket connection in database
4. Check if orders exist in the selected date range
5. Ensure orders are marked as "delivered" in Shiprocket
6. Check metadata.dataSource in API response to see if data came from cache or API