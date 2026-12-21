# 🚀 Bluehost Deployment Guide - Complete Steps

**Application**: Camp Registration Website  
**Database**: MySQL (Bluehost hosted)  
**Runtime**: Node.js  
**Estimated Time**: 45-60 minutes

---

## 📋 PRE-DEPLOYMENT CHECKLIST

Before starting, verify you have:
- [ ] Bluehost account with cPanel access
- [ ] Domain name configured (or using bluehost.com subdomain)
- [ ] Git installed on your local machine
- [ ] This entire folder committed to a private GitHub repository
- [ ] All rate limiting security fixes applied ✅
- [ ] Input validation hardening applied ✅
- [ ] All critical security fixes in place ✅

**IMPORTANT**: Do NOT commit `.env` file to GitHub. Use only `.env.example`.

---

## 🔑 PHASE 1: BLUEHOST SETUP

### Step 1.1: Access Your Bluehost cPanel

1. Go to **https://www.bluehost.com** and login
2. Click **Log In** (top right)
3. Enter your email and password
4. Click **My Products**
5. Find your hosting account → Click **Manage**
6. You should now see **cPanel Dashboard**

### Step 1.2: Create MySQL Database

1. In cPanel, search for **"MySQL Databases"** (scroll down under Databases section)
2. Click **"MySQL Databases"**
3. Under "Create New Database":
   - **Database Name**: `sewing_camp` (Bluehost prefixes it with your username)
   - Click **"Create Database"**
   - You'll see: `username_sewing_camp`
   - **SAVE THIS NAME** - you'll need it in .env

### Step 1.3: Create MySQL User & Set Password

1. Under "MySQL Users":
   - **Username**: `sewing_admin` 
   - **Password**: Generate a STRONG password (12+ chars, mixed case, numbers, symbols)
     - Example: `Bh#Camp2026@Secure!`
   - Click **"Create User"**
   - **SAVE THIS PASSWORD** - you'll need it in .env

### Step 1.4: Add User to Database

1. Under "Add User to Database":
   - **User**: Select `username_sewing_admin`
   - **Database**: Select `username_sewing_camp`
   - Click **"Add"**
2. Check ALL permissions boxes that appear
3. Click **"Make Changes"**
4. Confirm the message shows "User added successfully"

### Step 1.5: Get MySQL Connection Details

From cPanel MySQL Databases page, note:
- **DB_HOST**: Usually `localhost` (or sometimes `127.0.0.1`)
- **DB_USER**: `username_sewing_admin` (full name with prefix)
- **DB_PASSWORD**: The password you created
- **DB_NAME**: `username_sewing_camp` (full name with prefix)
- **DB_PORT**: `3306` (default, don't change)

**Example (.env values)**:
```
DB_HOST=localhost
DB_USER=garrett_sewing_admin
DB_PASSWORD=Bh#Camp2026@Secure!
DB_NAME=garrett_sewing_camp
DB_PORT=3306
DB_SSL=false
```

---

## 📁 PHASE 2: SET UP GIT & GITHUB

### Step 2.1: Create Private GitHub Repository

1. Go to **https://github.com/new**
2. **Repository name**: `moms-sewing-camp-website`
3. **Description**: "Mom's Sewing Camp Registration Website"
4. **Visibility**: 🔒 **PRIVATE** (not public)
5. **Add .gitignore**: Node
6. Click **"Create repository"**

### Step 2.2: Connect Your Local Repository

In PowerShell, navigate to your project folder:

```powershell
# Remove old git if needed
Remove-Item .git -Recurse -Force

# Initialize new git
git init

# Add all files except .env
git add .
git commit -m "Initial commit: Camp registration app with security hardening"

# Add GitHub as remote (replace YOUR-USERNAME with your GitHub username)
git remote add origin https://github.com/YOUR-USERNAME/moms-sewing-camp-website.git

# Push to GitHub
git branch -M main
git push -u origin main
```

**Important**: Verify `.env` is NOT in git:
```powershell
git ls-files | findstr ".env"
# Should have NO output (empty)
```

---

## 🌐 PHASE 3: BLUEHOST NODE.JS SETUP

### Step 3.1: Enable Node.js in cPanel

1. In cPanel, search for **"Node.js Manager"**
2. Click **"Node.js Manager"**
3. If it prompts to create an account, click **"Create"**
4. You'll see "Application" section

### Step 3.2: Create Node.js Application

1. Click **"Create Application"**
2. Configure:
   - **App Mode**: Development (can change to Production later)
   - **Node.js version**: 18.x or 20.x (higher is better)
   - **App URL**: Leave as default or use your domain
   - **App Startup File**: `app.js`
   - **Application Root**: (will be set in next step)
3. Click **"Create"**
4. Note the **port number** shown (usually 3000 or higher)

### Step 3.3: Set Up Application Root (Using Terminal)

Skip this for now - we'll handle it via cPanel file manager and terminal access.

---

## 📤 PHASE 4: DEPLOY CODE TO BLUEHOST

### Step 4.1: Access File Manager via cPanel

1. In cPanel, click **"File Manager"**
2. Navigate to **"public_html"** folder
3. You'll see existing files/folders
4. Create a new folder called `camp` (or use `public_html` directly)

### Step 4.2: Deploy Via Git (Recommended Method)

#### Terminal Access Setup:

1. In cPanel, search for **"Terminal"**
2. Click **"Terminal"**
3. You now have SSH access to your server

#### Deploy Steps:

```bash
# Navigate to your web root
cd public_html

# Clone your GitHub repository
git clone https://github.com/YOUR-USERNAME/moms-sewing-camp-website.git camp

# Navigate into project folder
cd camp

# Install dependencies
npm install

# Verify Node modules installed
ls node_modules | head -20
# Should show many package folders
```

### Step 4.3: Create .env File on Bluehost

In the terminal, create your production .env file:

```bash
# Navigate to project folder
cd ~/public_html/camp

# Create .env file using nano editor
nano .env
```

**Paste this content** (with your actual values):

```
# Production Environment
NODE_ENV=production

# Database Configuration - From Step 1.5
DB_HOST=localhost
DB_USER=garrett_sewing_admin
DB_PASSWORD=Bh#Camp2026@Secure!
DB_NAME=garrett_sewing_camp
DB_PORT=3306
DB_SSL=false

# Encryption Secret - KEEP THESE RANDOM!
# Generate new ones: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
ENCRYPTION_SECRET=YOUR_NEW_ENCRYPTION_SECRET_HERE
SESSION_SECRET=YOUR_NEW_SESSION_SECRET_HERE

# Email Configuration (Optional)
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-app-password

# Server Port
PORT=3000

# Trust Proxy (Important for Bluehost)
TRUST_PROXY=true
```

**To save the file**:
- Press `CTRL + X`
- Type `Y` (yes)
- Press `ENTER` (confirm filename)

### Step 4.4: Generate New Encryption Secrets

In terminal, run:

```bash
# Generate ENCRYPTION_SECRET
node -e "console.log('ENCRYPTION_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"

# Generate SESSION_SECRET  
node -e "console.log('SESSION_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
```

Copy these values and update your .env file:

```bash
# Edit .env again
nano .env

# Replace the placeholder values
# ENCRYPTION_SECRET=<paste_here>
# SESSION_SECRET=<paste_here>

# Save with CTRL+X, Y, ENTER
```

**⚠️ NEVER commit these secrets to GitHub!**

---

## 🗄️ PHASE 5: SET UP DATABASE ON BLUEHOST

### Step 5.1: Import Database Schema

1. In cPanel, go to **"phpMyAdmin"**
2. On the left sidebar, click your database (`username_sewing_camp`)
3. Click the **"Import"** tab
4. Click **"Choose File"**
5. Select `setup_mysql.sql` from your local project
6. Click **"Go"**
7. Wait for success message: "Import has been executed successfully"

### Step 5.2: Create Admin Account

1. Still in phpMyAdmin
2. Click **"SQL"** tab
3. Copy and paste this SQL:

```sql
SELECT * FROM authentication WHERE username='admin';
```

4. Click **"Go"** to verify admin exists
5. If admin EXISTS, generate new password:

```bash
# On your local machine, run:
python generate_bcrypt_hash.py "YOUR_NEW_ADMIN_PASSWORD"
# Copy the bcrypt hash output
```

6. Back in phpMyAdmin SQL tab, run:

```sql
UPDATE authentication 
SET password='PASTE_BCRYPT_HASH_HERE' 
WHERE username='admin';
```

7. Click **"Go"**

**Note**: Save your admin password securely. You'll use this to login.

---

## ▶️ PHASE 6: START THE APPLICATION

### Step 6.1: Start Node.js App

Back in terminal, in your project folder:

```bash
# Make sure you're in the right folder
pwd
# Should show: /home/username/public_html/camp

# Start the server (run in background)
npm start &

# Verify it started
ps aux | grep node
# Should show node app.js running
```

### Step 6.2: Check If App Is Running

```bash
# Check if port is listening
netstat -tlnp | grep 3000

# Should show:
# tcp  0  0 127.0.0.1:3000  0.0.0.0:*  LISTEN  1234/node
```

### Step 6.3: Configure Domain/Subdomain Routing

In cPanel:
1. Go to **"Addon Domains"** or **"Subdomains"**
2. Create subdomain: `camp.yourdomain.com`
3. **Document Root**: `/public_html/camp`
4. Click **"Add Domain"**

In Node.js Manager:
1. Find your application in list
2. Click **"Edit"**
3. Set **App URL** to your domain or subdomain
4. Click **"Save"**

---

## 🧪 PHASE 7: TEST THE DEPLOYMENT

### Step 7.1: Test Connection

Visit your application:
- **URL**: `https://yourdomain.com` (or `https://camp.yourdomain.com`)
- You should see the homepage
- **Expected**: Camp schedule displays, etc.

### Step 7.2: Test Registration

1. Click **"Camp Schedule"**
   - Should see sessions from database
2. Click **"Register"**
   - Should see registration form
3. Fill out a test registration
4. Submit the form
   - Should redirect to success page

### Step 7.3: Test Admin Panel

1. Go to `/login` (or click Login)
2. **Username**: `admin`
3. **Password**: The password you set
4. Should see admin dashboard with registrations
5. Verify test registration is there
6. Check that email/phone are ENCRYPTED in database but DECRYPTED in admin view

### Step 7.4: Database Verification

In cPanel phpMyAdmin:
1. Click database name
2. Click **"registrations"** table
3. View your test data
4. Notice `email` and `phone` columns should show encrypted text (looks like: `U2FsdGVkX1...`)
5. In admin panel, these same fields display as readable email/phone ✅

---

## 🔒 PHASE 8: SECURITY HARDENING FOR PRODUCTION

### Step 8.1: Set App Mode to Production

In cPanel Node.js Manager:
1. Click on your application
2. Change **App Mode**: from Development → **Production**
3. Click **"Save"**

### Step 8.2: Enable HTTPS

1. In cPanel, go to **"AutoSSL"** or **"SSL/TLS"**
2. If not already enabled, click **"Issue"** or **"Auto-Subscribe"**
3. Wait 10-15 minutes for certificate to generate
4. Verify green 🔒 lock appears on your domain

### Step 8.3: Force HTTPS Redirect

In your app, express will automatically handle this with Helmet middleware ✅ (already configured)

### Step 8.4: Rate Limiting Verification

Test rate limiting is working:

```bash
# From your local machine, test registration endpoint
# Try sending 11+ registration requests in 1 hour
# Should get: "Too many registration attempts from this IP"

# Test API endpoint
# Try 31+ requests in 1 minute to /api/homepage-images
# Should get: "Too many API requests from this IP"

# Test upload endpoint
# Try 6+ uploads in 10 minutes
# Should get: "Too many upload attempts from this IP"
```

---

## 📊 PHASE 9: MONITORING & MAINTENANCE

### Monitor Application Health

In terminal, periodically check:

```bash
# Check if application is still running
ps aux | grep "node app.js"

# View recent application logs
tail -f /path/to/logs/app.log

# Check server resources
top -b -n 1 | head -20
```

### Database Backups

Set up automatic backups in cPanel:
1. Go to **"Backup"**
2. Schedule daily backups
3. Or manually backup in phpMyAdmin:
   - Database → **Export**
   - Format: **SQL**
   - Click **"Go"**

### Restart Application If Needed

```bash
# Kill the process
pkill -f "node app.js"

# Wait 5 seconds
sleep 5

# Restart
npm start &
```

---

## 🆘 TROUBLESHOOTING

### Problem: "Connection refused" at domain

**Solution**:
1. Check if Node.js app is running:
   ```bash
   ps aux | grep node
   ```
2. If not running, start it:
   ```bash
   cd ~/public_html/camp && npm start &
   ```
3. Check .env file has correct values:
   ```bash
   cat .env | grep DB_
   ```

### Problem: "Database connection failed"

**Solution**:
1. Verify MySQL is running (Bluehost control panel)
2. Check .env has correct `DB_USER`, `DB_PASSWORD`, `DB_NAME`
3. Test connection in phpMyAdmin - if it works there, .env is wrong
4. Common issue: `DB_HOST` should be `localhost` not IP address

### Problem: "Too many connections" error

**Solution**:
1. Reduce connection pool in app.js (line ~195):
   ```javascript
   pool: { min: 0, max: 5 }  // Reduce from 10 to 5
   ```
2. Deploy changes and restart

### Problem: "Permission denied" when running npm install

**Solution**:
```bash
# Fix npm permissions
npm config set prefix ~/.npm-global
export PATH=~/.npm-global/bin:$PATH

# Try install again
npm install
```

### Problem: HTTPS not working / Mixed content error

**Solution**:
1. Ensure AutoSSL is active in cPanel
2. Force HTTPS in .env: Add
   ```
   HTTPS_REDIRECT=true
   ```
3. Check Helmet CSP in app.js allows your domain

### Problem: "Application not responding" 

**Solution**:
1. Increase Node.js app timeout in cPanel Node.js Manager
2. Check server memory usage:
   ```bash
   free -h
   ```
3. If memory full, restart application:
   ```bash
   pkill -f "node app.js"
   npm start &
   ```

---

## 📝 POST-DEPLOYMENT CHECKLIST

Before giving access to users, verify:

- [ ] HTTPS enabled (green 🔒 lock visible)
- [ ] Application loads without errors
- [ ] Registration form works end-to-end
- [ ] Admin login works with your password
- [ ] Admin can see registrations
- [ ] Email/phone encrypted in database ✅
- [ ] Email/phone decrypted in admin panel ✅
- [ ] Rate limiting active (test registration endpoint)
- [ ] Database backups configured
- [ ] Error logging set up
- [ ] Admin notified of new registrations (if email configured)

---

## 🎉 DEPLOYMENT COMPLETE!

Your camp registration website is now live on Bluehost! 

**Quick Reference**:
- **Admin URL**: `https://yourdomain.com/login`
- **Admin Username**: `admin`
- **Admin Password**: (the one you set in database)
- **Database**: MySQL on Bluehost
- **Rate Limits**: Enabled ✅
- **Encryption**: Active ✅

---

## 📞 SUPPORT & NEXT STEPS

### If Something Goes Wrong:
1. Check terminal logs: `tail -f ~/.pm2/logs/app-error.log`
2. Check cPanel error logs
3. Verify .env credentials
4. Restart application
5. Contact Bluehost support for server-level issues

### Future Enhancements:
- [ ] Set up PM2 for process management (auto-restart on crash)
- [ ] Configure email notifications for registrations
- [ ] Add analytics dashboard
- [ ] Implement session backup/export feature
- [ ] Add payment processing (if needed for registration fees)

---

## 📚 Important Files Reference

| File | Purpose |
|------|---------|
| `.env` | Environment variables (DO NOT COMMIT) |
| `app.js` | Main server file |
| `setup_mysql.sql` | Database schema |
| `package.json` | Dependencies |
| `.gitignore` | Git exclusions |

---

**Last Updated**: April 20, 2026  
**Version**: 1.0 - Ready for Production Deployment  
**Status**: ✅ All security fixes applied and rate limiting active
