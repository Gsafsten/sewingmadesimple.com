# ⚡ BLUEHOST DEPLOYMENT QUICK REFERENCE

## 🚀 One-Page Deployment Summary

### Phase 1: Database Setup (10 mins)
```
cPanel → MySQL Databases
├─ Create: sewing_camp
├─ Create User: sewing_admin
├─ Add Permission
└─ Note DB_HOST, DB_USER, DB_PASSWORD, DB_NAME
```

### Phase 2: GitHub Setup (5 mins)
```
GitHub → New Private Repo
└─ git push to: moms-sewing-camp-website
```

### Phase 3: Enable Node.js (5 mins)
```
cPanel → Node.js Manager
├─ Create Application
├─ App Startup File: app.js
├─ Node version: 18.x or 20.x
└─ Note: Port number shown
```

### Phase 4: Deploy Code (10 mins)
```bash
cd public_html
git clone https://github.com/YOUR-USERNAME/moms-sewing-camp-website.git camp
cd camp
npm install
```

### Phase 5: Configure Environment (5 mins)
```bash
nano .env
# Add:
NODE_ENV=production
DB_HOST=<from step 1>
DB_USER=<from step 1>
DB_PASSWORD=<from step 1>
DB_NAME=<from step 1>
ENCRYPTION_SECRET=<generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
SESSION_SECRET=<generate: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))">
```

### Phase 6: Database Import (5 mins)
```
cPanel → phpMyAdmin
├─ Select sewing_camp database
├─ Import tab
├─ Choose setup_mysql.sql
└─ Go
```

### Phase 7: Set Admin Password (2 mins)
```bash
# Locally: python generate_bcrypt_hash.py "your_password"
# Copy hash, then in phpMyAdmin:
UPDATE authentication SET password='HASH_HERE' WHERE username='admin';
```

### Phase 8: Start Application (2 mins)
```bash
cd ~/public_html/camp
npm start &
```

### Phase 9: Configure Domain (3 mins)
```
cPanel → Addon Domains or Subdomains
├─ Create: camp.yourdomain.com
├─ Document Root: /public_html/camp
└─ Add Domain
```

### Phase 10: Verify & Secure (8 mins)
```
✅ Visit https://yourdomain.com
✅ Test registration
✅ Login to admin
✅ Enable HTTPS (AutoSSL)
✅ Set App Mode: Production
```

---

## 📋 ENVIRONMENT VARIABLES TEMPLATE

```env
# =========================
# BLUEHOST PRODUCTION CONFIG
# =========================

# Mode
NODE_ENV=production
PORT=3000
TRUST_PROXY=true

# Database (from cPanel MySQL setup)
DB_HOST=localhost
DB_USER=garrett_sewing_admin
DB_PASSWORD=YOUR_MYSQL_PASSWORD_HERE
DB_NAME=garrett_sewing_camp
DB_PORT=3306
DB_SSL=false

# Security - GENERATE NEW FOR PRODUCTION
# Command: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
ENCRYPTION_SECRET=YOUR_NEW_SECRET_HERE
SESSION_SECRET=YOUR_NEW_SECRET_HERE

# Email (optional)
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-app-password
```

---

## 🔍 VERIFICATION CHECKLIST

| Item | Command/Check | Expected Result |
|------|--------------|-----------------|
| Node running | `ps aux \| grep node` | Shows: `/node app.js` |
| Database connected | Visit homepage | Page loads, sessions display |
| Registration works | Fill & submit form | Redirects to success page |
| Admin login works | `/login` → admin dashboard | See registrations list |
| Encryption works | View database + admin | DB encrypted, admin shows readable |
| Rate limiting active | Rapid registration attempts | Get "Too many attempts" message |
| HTTPS working | Check domain URL | Green 🔒 lock visible |
| Database backup | cPanel Backup section | Backups scheduled daily |

---

## 🆘 COMMON ISSUES & FIXES

| Issue | Fix |
|-------|-----|
| "Cannot find module" | Run: `npm install` in project folder |
| "Database connection failed" | Check DB credentials in .env match cPanel |
| "Port already in use" | Kill process: `pkill -f "node app.js"` then `npm start &` |
| "Permission denied" | Ensure .env readable: `chmod 644 .env` |
| "HTTPS not working" | Enable AutoSSL in cPanel, wait 15 mins |
| "App won't start" | Check logs: tail -f ~/.pm2/logs/app-error.log |

---

## 💾 BACKUP & RESTORE

### Create Manual Backup
```bash
# Backup database
cd ~/public_html/camp
mysqldump -u username_sewing_admin -p username_sewing_camp > backup.sql

# Backup entire app
cd ~/public_html
tar -czf camp-backup.tar.gz camp/
```

### Restore from Backup
```bash
# Restore database (do this in phpMyAdmin Import tab)
# Or via command line:
mysql -u username_sewing_admin -p username_sewing_camp < backup.sql

# Restore app files
cd ~/public_html
tar -xzf camp-backup.tar.gz
cd camp && npm install
npm start &
```

---

## 📱 Access Points

| Purpose | URL |
|---------|-----|
| Public site | `https://yourdomain.com` |
| Admin panel | `https://yourdomain.com/login` |
| phpMyAdmin | `https://yourdomain.com:2083/` (from cPanel) |
| cPanel | `https://yourdomain.com:2083/` |
| File Manager | cPanel → File Manager |
| Terminal | cPanel → Terminal |

---

## 🚨 EMERGENCY PROCEDURES

### If App Crashes
```bash
# 1. Stop the app
pkill -f "node app.js"

# 2. Check logs
tail -50 ~/.pm2/logs/app-error.log

# 3. Restart
cd ~/public_html/camp
npm start &

# 4. Verify running
ps aux | grep node
```

### If Database Crashes
```bash
# In cPanel:
1. Go to MySQL Databases
2. Verify database is listed
3. Try connecting in phpMyAdmin
4. If failed, contact Bluehost support
```

### If Stuck
```bash
# Nuclear option - full restart:
1. pkill -f "node app.js"
2. cd ~/public_html/camp
3. rm -rf node_modules package-lock.json
4. npm install
5. npm start &
6. ps aux | grep node
```

---

## 📞 BLUEHOST SUPPORT

- **Phone**: Available in cPanel dashboard
- **Chat**: cPanel → Contact Support → Chat
- **Important**: Keep these ready:
  - Your Bluehost account number
  - Domain name
  - Error message (copy entire text)
  - Steps to reproduce issue

---

## ✨ YOU'RE LIVE! 

Congratulations! Your camp registration website is now deployed to Bluehost with:
- ✅ Production MySQL database
- ✅ Rate limiting on all endpoints
- ✅ Input validation hardening  
- ✅ XSS prevention
- ✅ SSL/HTTPS encryption
- ✅ Auto backups
- ✅ Admin panel with full CRUD

**Next Steps**:
1. Test thoroughly with real data
2. Gather feedback from users
3. Monitor logs regularly
4. Set up email notifications
5. Plan future features

---

**Last Updated**: April 20, 2026  
**Version**: 1.0  
**Status**: Ready to Deploy ✅
