# Quick Start: Shiprocket Auto-Refresh

## 🎯 What Changed?

Shiprocket tokens now **refresh automatically** every 10 days. You'll never need to manually reconnect again!

---

## ⚡ Quick Action (2 Minutes)

### If You Already Connected Shiprocket Before Today:

1. Open your app
2. Go to **Settings → Shipping**
3. Click **"Disconnect Shiprocket"**
4. Click **"Connect Shiprocket"**
5. Enter your Shiprocket email and password
6. Click **"Connect"**

✅ **Done!** Auto-refresh is now enabled.

### If You Haven't Connected Shiprocket Yet:

1. Go to **Settings → Shipping**
2. Click **"Connect Shiprocket"**
3. Enter your Shiprocket email and password
4. Click **"Connect"**

✅ **Done!** Auto-refresh is enabled by default.

---

## 🔍 How to Verify It's Working

### Check 1: Shipping Costs Display
- Open **Dashboard**
- Look at **"Shipping Charges"** card
- Should show a value (not ₹0)

### Check 2: Backend Logs (Optional)
- Check backend console
- Look for: `✅ Token refreshed successfully`
- Should appear every ~9 days

---

## ❓ FAQ

### Q: Do I need to do this every 10 days?
**A:** No! Only once. System auto-refreshes after that.

### Q: What if I change my Shiprocket password?
**A:** Reconnect in Settings with new password.

### Q: Is my password stored securely?
**A:** Yes, encrypted in AWS DynamoDB.

### Q: What if auto-refresh fails?
**A:** You'll see an error message to reconnect manually.

---

## 📞 Need Help?

**Issue:** Shipping costs still showing ₹0  
**Solution:** Reconnect Shiprocket in Settings

**Issue:** "Token expired" error  
**Solution:** Verify credentials at app.shiprocket.in, then reconnect

---

## 📚 More Info

- **[SHIPROCKET_AUTO_REFRESH.md](./SHIPROCKET_AUTO_REFRESH.md)** - Complete documentation
- **[SHIPROCKET_TOKEN_REFRESH_SUMMARY.md](./SHIPROCKET_TOKEN_REFRESH_SUMMARY.md)** - Implementation details

---

**Last Updated:** February 3, 2026  
**Status:** ✅ Active  
**Action Required:** Reconnect once (if connected before today)
