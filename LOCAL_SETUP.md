# 🚀 XAMPP + MySQL Local Setup Guide

## Step 1: Download & Install XAMPP (5 minutes)

### Download
1. Go to: **https://www.apachefriends.org/**
2. Click **Download** for **Windows**
3. Choose the latest version (e.g., XAMPP 8.2.x)
4. Save the `.exe` file (~200MB)

### Install
1. Run the installer
2. Click through the wizard:
   - Accept all defaults
   - Install location: `C:\xampp` (default)
   - Components: Select **MySQL** (Apache/PHP optional)
3. Click **Finish**

### Verify Installation
Open File Explorer → `C:\xampp` should exist

---

## Step 2: Start MySQL (1 minute)

### Start XAMPP Control Panel
1. Open **XAMPP Control Panel** from Start Menu
2. You'll see a window with "Apache", "MySQL", "FileZilla", "Tomcat"
3. Click the **Start** button next to **MySQL**

You should see:
```
MySQL - Status: Running
MySQL - PID: 1234
```

**MySQL is now running locally!** ✅

---

## Step 3: Create Your Database (3 minutes)

### Using phpMyAdmin (Easiest)

1. Open your browser and go to: **http://localhost/phpmyadmin**
   - If it doesn't load, make sure Apache is also running in XAMPP

2. Click **SQL** tab at top

3. Copy the entire contents of **setup_mysql.sql** from your project folder

4. Paste it into the SQL box

5. Click **Go** (blue button at bottom)

**You should see:**
```
Query successful
```

This creates all your tables + a test session + a test admin user.

### Verify Tables Created

1. In left sidebar, click **sewing_camp** database
2. You should see tables:
   - parent_info
   - street
   - class_info
   - child_info
   - Sessions
   - registrations
   - authentication

All ✅

---

## Step 4: Generate Admin Password (2 minutes)

Open PowerShell in your project folder:

```powershell
cd "c:\Users\garre\OneDrive\Desktop\Mom's New Website"
python generate_bcrypt_hash.py "admin123"
```

You'll get output like:
```
Bcrypt Hash: $2b$12$Z1F1bvZyEy8Y8d1e9g9h9h9h9h9h9h9h9h9h9h9h9h9h9h9h9
```

**Copy this hash** (the long string starting with `$2b$12$`)

### Update Admin Password in Database

1. Go back to **phpMyAdmin** → **SQL** tab
2. Paste this command, replacing `PASTE_YOUR_HASH_HERE`:

```sql
UPDATE authentication SET password='PASTE_YOUR_HASH_HERE' WHERE username='admin';
```

3. Click **Go**

Now your admin login is:
- **Username:** admin
- **Password:** admin123

---

## Step 5: Start Your Node.js App (1 minute)

Open PowerShell and run:

```powershell
cd "c:\Users\garre\OneDrive\Desktop\Mom's New Website"
npm start
```

You should see:
```
✓ Database (MySQL) connected successfully.
Server running on port:3000
```

**If you see this, you're good!** ✅

If you see an error, check:
- Is MySQL running in XAMPP? (check Control Panel)
- Are you in the correct folder?
- Did you run `npm install`?

---

## Step 6: Test Your App (2 minutes)

### Open Your App

Open browser and go to: **http://localhost:3000**

You should see the sewing camp homepage.

### Test Features

#### 1. View Camp Schedule
- Click **Camp Schedule**
- You should see the test session: "Summer Camp 2025"
- It shows "0" registrations (encrypted data)

#### 2. Register as a User
- Click **Register**
- Fill out the form with test data:
  - First Name: Johnny
  - Last Name: Doe
  - Birthdate: 01/15/2015
  - Parent Name: Jane Doe
  - Email: jane@example.com
  - Phone: 555-123-4567
  - Address: 123 Main St
  - City: Springfield
  - State: IL
  - Zipcode: 62701
  - Session: Select "Summer Camp 2025"
- Click Submit

You should see: **"Registration successful!"** ✅

#### 3. Login as Admin
- Click **Login**
- Username: `admin`
- Password: `admin123`
- Click **Login**

You should see the **Admin Dashboard** with your registration!

#### 4. Verify Data is Encrypted
- Go to phpMyAdmin
- Click **registrations** table
- Look at the `email` or `phone` columns
- You should see encrypted text like: `U2FsdGVkX1ZVblVuU2FsdGVkWA==...`

This confirms encryption is working! ✅

---

## 🎯 You're Now Ready!

Your local setup is complete with:
- ✅ MySQL database running locally
- ✅ All tables created
- ✅ App connected to local MySQL
- ✅ Admin user created
- ✅ Data encrypted
- ✅ Registrations working

---

## 📝 Important Files to Know

| File | Purpose |
|------|---------|
| **.env** | Your local credentials (don't commit to GitHub) |
| **setup_mysql.sql** | Database schema |
| **generate_bcrypt_hash.py** | Create password hashes |
| **app.js** | Your Node.js server |
| **views/** | HTML templates (EJS) |

---

## 🚀 When You're Ready for Production

When you want to go live on Bluehost:

1. Create MySQL database on Bluehost cPanel
2. Update `.env` with Bluehost credentials
3. Deploy app code (no changes needed!)
4. Same app, different database = instant production

---

## 🆘 Troubleshooting

### "Cannot connect to MySQL"
- Check MySQL is running in XAMPP Control Panel (green checkmark)
- Make sure `.env` has correct credentials

### "Port 3000 already in use"
```powershell
# Kill the process using port 3000
fuser -k 3000/tcp
# Or just change PORT in .env to 3001
```

### "ENCRYPTION_SECRET not set"
- Check your `.env` file exists
- Verify ENCRYPTION_SECRET line is there

### "npm ERR! not found: python"
- Install Python from python.org
- Or use `python3` instead of `python`

---

**You're all set! Enjoy developing locally with a production-ready database! 🎉**
