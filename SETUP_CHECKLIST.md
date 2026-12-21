# ✅ LOCAL SETUP CHECKLIST

Complete each step below:

## 1️⃣ Install XAMPP
- [ ] Download XAMPP from https://www.apachefriends.org/
- [ ] Run installer
- [ ] Accept defaults
- [ ] Verify C:\xampp exists

## 2️⃣ Start MySQL
- [ ] Open XAMPP Control Panel
- [ ] Click **Start** next to MySQL
- [ ] See "MySQL - Running" status

## 3️⃣ Create Database
- [ ] Open http://localhost/phpmyadmin in browser
- [ ] Click **SQL** tab
- [ ] Open file: **setup_mysql.sql** (in your project folder)
- [ ] Copy all SQL code
- [ ] Paste into phpMyAdmin SQL box
- [ ] Click **Go**
- [ ] Verify tables created (sewing_camp database)

## 4️⃣ Generate Admin Password
In PowerShell in your project folder:
```powershell
python generate_bcrypt_hash.py "admin123"
```
- [ ] Copy the "Bcrypt Hash" output
- [ ] Go back to phpMyAdmin
- [ ] Run SQL:
```sql
UPDATE authentication SET password='PASTE_YOUR_HASH_HERE' WHERE username='admin';
```
- [ ] Click **Go**

## 5️⃣ Start Your App
In PowerShell in your project folder:
```powershell
npm start
```
- [ ] See "Database (MySQL) connected successfully"
- [ ] See "Server running on port:3000"

## 6️⃣ Test Your App
- [ ] Open http://localhost:3000 in browser
- [ ] Click **Camp Schedule** - see test session
- [ ] Click **Register** - fill form, submit
- [ ] Go to **http://localhost:3000/login**
- [ ] Login with admin / admin123
- [ ] See your registration in admin panel

## 7️⃣ Verify Encryption
- [ ] Go to phpMyAdmin
- [ ] Click **registrations** table
- [ ] See encrypted email/phone (looks like gibberish)
- [ ] Admin panel shows decrypted data

---

## 🎉 Expected Results

### When MySQL starts:
```
XAMPP Control Panel shows "Running" next to MySQL
```

### When app starts:
```
✓ Database (MySQL) connected successfully.
Server running on port:3000
```

### When you login:
```
Admin username: admin
Admin password: admin123
```

### On registration:
```
Email and phone are encrypted in database
But show as normal text in admin panel
```

---

## ⏱️ Total Time: ~15 minutes

- XAMPP install: 5 min
- Create database: 3 min
- Generate password: 2 min
- Start app & test: 5 min

---

**Ready? Start with Step 1!** 👇

Once you complete all steps, let me know and we'll make sure everything is working perfectly!
