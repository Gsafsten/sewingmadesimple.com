# ⚡ QUICK START - 5 MINUTE SETUP

**Goal:** Get your secure MySQL app running on Bluehost for ~$3/month

---

## 🚀 Step 1: Get MySQL Credentials from Bluehost (5 min)

1. Log into **cPanel** at `yourdomain.com:2083`
2. Find **MySQL Databases**
3. Create:
   - Database: `sewing_camp`
   - User: Create a strong password
   - Add user to database with ALL privileges

**Save these:**
```
DB_HOST=localhost
DB_USER=your_username
DB_PASSWORD=your_password
DB_NAME=sewing_camp
```

---

## 🔑 Step 2: Generate Security Keys (2 min)

Open PowerShell and run:

```powershell
# Generate ENCRYPTION_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate SESSION_SECRET  
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

**Save the output.**

---

## 📝 Step 3: Create .env File (1 min)

In your project folder, create `.env`:

```env
DB_HOST=localhost
DB_USER=your_username_here
DB_PASSWORD=your_password_here
DB_NAME=sewing_camp
DB_PORT=3306
DB_SSL=false

ENCRYPTION_SECRET=paste_your_64_char_hex_here
SESSION_SECRET=paste_your_128_char_hex_here

EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_gmail_app_password

NODE_ENV=production
PORT=3000
```

---

## 📦 Step 4: Install Dependencies (1 min)

```bash
npm install
```

---

## 🗄️ Step 5: Create Database Tables (2 min)

1. Go to Bluehost cPanel → **phpMyAdmin**
2. Select your `sewing_camp` database
3. Click **SQL** tab
4. Copy/paste the SQL from `SECURITY_AND_SETUP.md` (under "Create Database Tables")
5. Click **Go**

---

## 🔐 Step 6: Create Admin User (2 min)

Generate password hash:

```bash
python generate_bcrypt_hash.py "admin_password_123"
```

Copy the hash output. In phpMyAdmin SQL tab, run:

```sql
INSERT INTO authentication (username, password, is_admin) 
VALUES ('admin', 'PASTE_HASH_HERE', 1);
```

---

## ✅ Step 7: Test Locally (1 min)

```bash
npm start
```

Should see:
```
✓ Database (MySQL) connected successfully.
Server running on port:3000
```

Visit: `http://localhost:3000`

---

## 🌐 Step 8: Deploy to Bluehost (varies)

**Option A - If Bluehost supports Node.js:**
- SSH to Bluehost
- Copy your app code
- Run `npm install`
- Use PM2 to keep it running (see SECURITY_AND_SETUP.md)

**Option B - If Bluehost doesn't support Node.js (Recommended):**
- Deploy to Railway/Render (free tier available)
- Keep MySQL on Bluehost
- Connect via connection string

---

## 🔓 First Login

- **URL:** `yourdomain.com/login`
- **Username:** `admin`
- **Password:** The one you generated

---

## 📊 What's Secure Now

✅ All data encrypted (email, phone, address)  
✅ Passwords bcrypt-hashed  
✅ Rate limiting (5 login attempts)  
✅ CSRF protection on all forms  
✅ Input validation on all fields  
✅ Security headers added  

---

## 📖 Full Documentation

- **SECURITY_AND_SETUP.md** - Complete setup guide
- **CHANGES.md** - What changed from original version

---

## 💰 Cost

- Bluehost: $2.99-5.99/month ✅
- MySQL: Included ✅
- SSL/HTTPS: Included ✅
- **Total: $3-6/month**

---

## 🆘 Stuck?

1. **Can't connect to database?**
   - Check Bluehost cPanel credentials
   - Verify user was added to database

2. **App won't start?**
   - Check .env file exists
   - Run: `npm install bcryptjs mysql2`

3. **Can't login?**
   - Check bcrypt hash is correct
   - Verify INSERT statement executed in phpMyAdmin

4. **Emails not sending?**
   - Check EMAIL_USER and EMAIL_PASS in .env
   - Gmail requires "App Passwords" (not your regular password)

---

**You're done! Your app is now more secure than 95% of websites for less than $5/month.** 🎉
