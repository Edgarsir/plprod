# Shiprocket Automatic Token Refresh

## Overview

Shiprocket API tokens expire every **10 days**. To avoid manual token renewal, we've implemented automatic token refresh that runs transparently in the background.

## How It Works

### 1. Token Storage
When you connect Shiprocket in Settings, we securely store:
- ✅ API Token (expires in 10 days)
- ✅ Email (for auto-refresh)
- ✅ Password (encrypted, for auto-refresh)
- ✅ Expiry Date (`expiresAt`)

### 2. Automatic Refresh Trigger
Before every API call, the system checks:
- Is token expired?
- Is token expiring within 24 hours?

If YES → **Automatic refresh is triggered**

### 3. Refresh Process
```
1. System detects token expiring soon
2. Uses stored email/password to request new token
3. Shiprocket API returns fresh token (valid for 10 days)
4. New token is saved to database
5. API call proceeds with new token
```

### 4. Fallback Behavior
If auto-refresh fails:
- System returns old token
- API call proceeds (may fail with 401)
- User sees error message: "Shiprocket token expired. Please reconnect in Settings."

## User Experience

### ✅ With Auto-Refresh (Default)
- Connect Shiprocket once in Settings
- System automatically refreshes token every 10 days
- **No manual intervention needed**

### ⚠️ Without Auto-Refresh (Legacy Connections)
- If you connected Shiprocket before this feature was added
- Token expires after 10 days
- You must manually reconnect in Settings

**Solution:** Reconnect Shiprocket in Settings to enable auto-refresh

## Security

### Credential Storage
- Email: Stored in plain text (required for API)
- Password: Stored in database (AWS DynamoDB with encryption at rest)
- Token: Stored in database (rotated every 10 days)

### Best Practices
- Use a dedicated Shiprocket account for API access
- Enable 2FA on your main Shiprocket account
- Regularly review connected apps in Shiprocket dashboard

## Technical Details

### Token Expiry Check
Location: `controllers/shiprocket-dashboard.controller.js`

```javascript
async function getShiprocketToken(userId) {
  // 1. Fetch token from database
  // 2. Check if expires within 24 hours
  // 3. If yes, auto-refresh using stored credentials
  // 4. Return fresh token
}
```

### Refresh Logic
- **Check Window:** 24 hours before expiry
- **Refresh Endpoint:** `https://apiv2.shiprocket.in/v1/external/auth/login`
- **New Token Validity:** 10 days from refresh
- **Retry Logic:** If refresh fails, return old token (graceful degradation)

### Error Handling
Location: `services/shiprocket.service.js`

```javascript
// If API returns 401 Unauthorized
if (error.response.status === 401) {
  throw new Error('Shiprocket token expired. Please reconnect in Settings.');
}
```

## Monitoring

### Success Indicators
- ✅ Dashboard loads shipping data without errors
- ✅ Shipping costs display correctly
- ✅ No "token expired" errors in logs

### Failure Indicators
- ❌ Dashboard shows "Please connect Shiprocket"
- ❌ Shipping costs show as ₹0
- ❌ Console logs: "Token expired or invalid"

### Logs to Check
```bash
# Backend logs
🔄 Shiprocket token expired or expiring soon
🔑 Auto-refreshing Shiprocket token for user: [userId]
✅ Token refreshed successfully, new expiry: [date]

# Or if failed
❌ Token refresh failed: [error]
⚠️  Token expired but no stored credentials for auto-refresh
```

## Troubleshooting

### Issue: Shipping costs still showing ₹0 after reconnecting

**Solution:**
1. Go to Settings → Shipping
2. Disconnect Shiprocket
3. Reconnect with email and password
4. Wait 5 seconds for sync
5. Refresh dashboard

### Issue: "Token expired" error despite recent connection

**Possible Causes:**
- Shiprocket password was changed
- Shiprocket account was locked/suspended
- Network issue during refresh

**Solution:**
1. Verify Shiprocket credentials at app.shiprocket.in
2. Reconnect in Settings with correct credentials
3. Check backend logs for specific error

### Issue: Auto-refresh not working

**Check:**
1. Are email and password stored in database?
   ```sql
   SELECT email, password FROM shipping_connections WHERE userId = '[userId]'
   ```
2. Is `expiresAt` field present?
3. Check backend logs for refresh attempts

## Migration Guide

### For Existing Users (Connected Before This Feature)

Your existing Shiprocket connection will continue to work until the token expires (10 days from connection).

**To enable auto-refresh:**
1. Go to Settings → Shipping
2. Click "Disconnect Shiprocket"
3. Click "Connect Shiprocket"
4. Enter your email and password
5. Click "Connect"

✅ Auto-refresh is now enabled!

## API Reference

### Shiprocket Login Endpoint
```
POST https://apiv2.shiprocket.in/v1/external/auth/login
Content-Type: application/json

{
  "email": "your-email@example.com",
  "password": "your-password"
}

Response:
{
  "token": "eyJ0eXAiOiJKV1QiLCJhbGc...",
  "first_name": "John",
  "last_name": "Doe",
  "company_id": 12345
}
```

### Token Validity
- **Duration:** 10 days from generation
- **Refresh Window:** 24 hours before expiry
- **Max Requests:** Unlimited (rate limited by Shiprocket)

## Future Enhancements

### Planned Features
- [ ] Email notification 2 days before token expiry
- [ ] Dashboard indicator showing token expiry date
- [ ] Manual "Refresh Token" button in Settings
- [ ] Token refresh history/audit log
- [ ] Support for Shiprocket API keys (if available)

### Considerations
- Implement token refresh queue for multiple concurrent requests
- Add exponential backoff for failed refresh attempts
- Store refresh attempts in database for monitoring

## Support

### Need Help?
- Check backend logs for detailed error messages
- Verify Shiprocket credentials at app.shiprocket.in
- Contact support with error logs and user ID

### Related Documentation
- [SHIPPING_COST_ISSUE.md](./SHIPPING_COST_ISSUE.md) - Shipping cost troubleshooting
- [SHIPROCKET_DASHBOARD_TROUBLESHOOTING.md](./SHIPROCKET_DASHBOARD_TROUBLESHOOTING.md) - Dashboard issues

---

**Last Updated:** February 3, 2026
**Feature Status:** ✅ Active
**Applies To:** All Shiprocket connections made after this date
