# Security & Setup Guide - Sewing Camp MySQL Application

## 🔒 Security Enhancements Implemented

Your application now includes multiple layers of security:

### 1. **Data Encryption (AES-256)**
- ✅ All sensitive PII encrypted at rest:
  - Email addresses
  - Phone numbers
  - Street addresses
  - Zip codes
- Encryption key: `ENCRYPTION_SECRET` environment variable
- Data encrypted before storing in MySQL
- Automatically decrypted when displaying in admin panel

### 2. **Password Security**
- ✅ Bcrypt hashing required (no plaintext passwords allowed)
- ✅ 5 login attempts per 15 minutes (brute force protection)
- ✅ Passwords stored with salt rounds: 12

### 3. **Web Application Security**
- ✅ **Helmet.js** - Security headers protection
- ✅ **CSRF Tokens** - Cross-Site Request Forgery protection on all forms
- ✅ **Rate Limiting** - Global rate limit: 100 requests/15 min per IP
- ✅ **Input Validation** - Joi schema validation on all inputs
- ✅ **SQL Injection Prevention** - Knex.js parameterized queries
- ✅ **Secure Sessions** - HttpOnly, SameSite-Strict cookies
- ✅ **HTTPS-only Sessions** - In production (set `NODE_ENV=production`)

### 4. **Database Security**
- ✅ MySQL connection by default on Bluehost
- ✅ UTF-8 character set (utf8mb4) for safe data encoding
- ✅ Timezone standardization (UTC)
- ✅ Connection pooling (max 10 concurrent connections)

---

## 📋 Prerequisites

Before deploying on Bluehost, you need:

1. **Node.js Installation** on Bluehost OR host Node.js elsewhere
2. **MySQL Database** (Bluehost provides this with all hosting plans)
3. **Environment Variables** configured
4. **Email Configuration** (optional but recommended)

---

## 🔧 Setup Instructions

### Step 1: Get Bluehost MySQL Credentials

**Option A: Using Bluehost's cPanel**

1. Log into your Bluehost cPanel
2. Find **MySQL Databases** section
3. Create a new database:
   - **Database Name**: `sewing_camp` (or any name)
   - **Database User**: Create a new user with a strong password
   - **Host**: Usually `localhost` on shared hosting

4. Collect these credentials:
   ```
   DB_HOST=localhost
   DB_USER=your_username
   DB_PASSWORD=your_strong_password
   DB_NAME=sewing_camp
   ```

### Step 2: Create Database Tables

**IMPORTANT: This is only needed if migrating from PostgreSQL**

If you're starting fresh, run this SQL in Bluehost's **phpMyAdmin**:

```sql
-- Parent Information Table
CREATE TABLE parent_info (
    parentid INT AUTO_INCREMENT PRIMARY KEY,
    parentfirstname VARCHAR(255) NOT NULL,
    parentlastname VARCHAR(255) NOT NULL,
    email LONGTEXT,  -- Encrypted
    cellphone LONGTEXT,  -- Encrypted
    waiver CHAR(1),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Street Address Table
CREATE TABLE street (
    addressid INT AUTO_INCREMENT PRIMARY KEY,
    streetaddress LONGTEXT,  -- Encrypted
    city VARCHAR(255),
    state VARCHAR(2),
    zipcode VARCHAR(20),  -- Encrypted
    parentid INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (parentid) REFERENCES parent_info(parentid) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Class Information Table
CREATE TABLE class_info (
    classid INT AUTO_INCREMENT PRIMARY KEY,
    classinformation TEXT,
    classdate DATETIME,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Child Information Table
CREATE TABLE child_info (
    childid INT AUTO_INCREMENT PRIMARY KEY,
    childfirstname VARCHAR(255) NOT NULL,
    childlastname VARCHAR(255) NOT NULL,
    childage INT,
    parentid INT,
    classid INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (parentid) REFERENCES parent_info(parentid) ON DELETE CASCADE,
    FOREIGN KEY (classid) REFERENCES class_info(classid) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sessions Table
CREATE TABLE Sessions (
    Sessionid INT AUTO_INCREMENT PRIMARY KEY,
    Sessionname VARCHAR(255) NOT NULL,
    Sessiondesc TEXT,
    startdate DATE,
    enddate DATE,
    starttime TIME,
    endtime TIME,
    numseats INT,
    season VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Registrations Table
CREATE TABLE registrations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    first_name VARCHAR(255) NOT NULL,
    last_name VARCHAR(255) NOT NULL,
    email LONGTEXT,  -- Encrypted
    phone LONGTEXT,  -- Encrypted
    birthdate DATE,
    child_id INT,
    street_id INT,
    class_id INT,
    Sessionid INT,
    status VARCHAR(20) DEFAULT 'pending',  -- pending, approved, rejected
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (child_id) REFERENCES child_info(childid) ON DELETE CASCADE,
    FOREIGN KEY (street_id) REFERENCES street(addressid) ON DELETE CASCADE,
    FOREIGN KEY (class_id) REFERENCES class_info(classid) ON DELETE SET NULL,
    FOREIGN KEY (Sessionid) REFERENCES Sessions(Sessionid) ON DELETE SET NULL,
    INDEX idx_status (status),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Authentication Table (Admin Users)
CREATE TABLE authentication (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,  -- MUST be bcrypt-hashed
    is_admin BOOLEAN DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create admin user (password must be bcrypt-hashed)
-- Use the generate_bcrypt_hash.py script to generate a hash
-- INSERT INTO authentication (username, password, is_admin) 
-- VALUES ('admin', '$2b$12$PASTE_BCRYPT_HASH_HERE', 1);
```

### Step 3: Generate Admin Password Hash

Use the included Python script to create a bcrypt hash for your admin password:

```bash
python generate_bcrypt_hash.py "your_admin_password_here"
```

Output example:
```
Bcrypt Hash: $2b$12$abcdef1234567890abcdef1234567890abcdef1234567890ab
```

Then insert this user into the authentication table:

```sql
INSERT INTO authentication (username, password, is_admin) 
VALUES ('admin', '$2b$12$abcdef1234567890abcdef1234567890abcdef1234567890ab', 1);
```

### Step 4: Create Environment File

Create a `.env` file in your project root with these variables:

```env
# Database Configuration (Bluehost MySQL)
DB_HOST=localhost
DB_USER=your_mysql_username
DB_PASSWORD=your_mysql_password
DB_NAME=sewing_camp
DB_PORT=3306
DB_SSL=false

# Encryption Secret (CRITICAL - change this!)
# Generate a strong secret: use a password manager or: openssl rand -base64 32
ENCRYPTION_SECRET=your_base64_encoded_secret_key_here_minimum_32_chars

# Session Secret (CRITICAL - change this!)
SESSION_SECRET=your_session_secret_key_minimum_32_characters_long

# Email Configuration (for notifications)
EMAIL_USER=your_gmail_address@gmail.com
EMAIL_PASS=your_gmail_app_password

# Server Configuration
NODE_ENV=production
PORT=3000
```

**⚠️ CRITICAL: Generate Strong Secrets**

```bash
# Generate ENCRYPTION_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate SESSION_SECRET
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### Step 5: Install Dependencies

```bash
npm install
```

This will install all required packages including:
- Security libraries (helmet, csurf, express-rate-limit, joi, crypto-js)
- MySQL driver (mysql2)
- Existing dependencies (express, bcryptjs, etc.)

### Step 6: Test Database Connection

Run the app locally first to test:

```bash
npm start
```

You should see:
```
✓ Database (MySQL) connected successfully.
Server running on port:3000
```

---

## 🚀 Deployment on Bluehost

### Option A: Using Bluehost's Node.js Support

1. **SSH into your Bluehost account**
   ```bash
   ssh your_username@your_domain.com
   ```

2. **Navigate to app directory**
   ```bash
   cd public_html/path-to-app
   ```

3. **Install dependencies**
   ```bash
   npm install
   ```

4. **Create .env file** in the root directory

5. **Start via PM2 (recommended for keeping app running)**
   ```bash
   npm install -g pm2
   pm2 start app.js --name "sewing-camp"
   pm2 startup
   pm2 save
   ```

### Option B: If Bluehost Doesn't Support Node.js

Deploy to a separate Node.js host (recommended):
- **Railway.app** - $5/month minimum
- **Render.com** - Free tier available
- **DigitalOcean** - $5/month

Keep your MySQL database on Bluehost, run Node.js elsewhere.

---

## 🔑 Environment Variable Best Practices

### Never commit `.env` to version control:

Create `.gitignore`:
```
node_modules/
.env
.DS_Store
```

### On Production Server:

Use a `.env.production` file with production-level secrets:
- Long, random encryption keys (32+ characters)
- Complex session secrets
- Strong database passwords (20+ characters with uppercase, numbers, special chars)

---

## 🧪 Testing Security

### 1. Test Input Validation

Try submitting these in a registration form:
```
- Special characters: <script>alert('xss')</script>
- SQL injection: '; DROP TABLE users; --
- Invalid email: @example
- Invalid phone: abc-def
```

All should be rejected with validation errors.

### 2. Test Login Rate Limiting

Try logging in 6 times with wrong password. After 5 attempts, you'll get:
```
"Too many login attempts, please try again later."
```

### 3. View Encrypted Data

In phpMyAdmin, open the `registrations` table. The email and phone columns will show:
```
U2FsdGVkX1ZVblVuU2FsdGVkWFZVblVuU2FsdGVkWA==...
```

This is encrypted. Only the app can read it.

---

## 📊 Database Schema Changes (PostgreSQL → MySQL)

### What Changed:

| Feature | PostgreSQL | MySQL |
|---------|-----------|-------|
| **Encryption** | None | ✅ New AES-256 |
| **Data Types** | SERIAL (auto-increment) | INT AUTO_INCREMENT |
| **Dates** | DATE | DATE (same) |
| **Strings** | VARCHAR | VARCHAR (utf8mb4) |
| **Full-text Search** | ILIKE operator | LIKE operator |
| **Date Functions** | TO_CHAR() | DATE_FORMAT() |
| **Constraints** | CASCADE DELETE | ON DELETE CASCADE |
| **Charsets** | UTF-8 | utf8mb4 (fuller UTF-8) |

---

## 🆘 Troubleshooting

### "Database connection failed"

**Check:**
1. Credentials in `.env` are correct
2. MySQL service is running on Bluehost
3. Database and user exist in cPanel
4. User has privileges to database

### "ENCRYPTION_SECRET not set in .env"

**Fix:**
1. Generate a secret: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
2. Add to `.env`: `ENCRYPTION_SECRET=your_generated_secret`

### "Password doesn't work" during login

**Check:**
1. Password is bcrypt-hashed (must start with `$2a$`, `$2b$`, `$2x$`, or `$2y$`)
2. Use `generate_bcrypt_hash.py` script
3. Plaintext passwords are now rejected for security

### Data showing as encrypted in admin panel

**This is normal!** The data is encrypted in database but automatically decrypted by the app:
1. Encrypted in MySQL: `U2FsdGVkX1Z...`
2. Displayed in form: Decrypted automatically
3. Sent via email: Sent in plain text (safe via SMTP)

### CSRF token errors on forms

**Ensure:**
1. All forms include `<input type="hidden" name="_csrf" value="<%= csrfToken %>">`
2. Forms use POST method (not GET)
3. Middleware is loaded in correct order

---

## 🔐 Maintenance & Monitoring

### Monthly Security Tasks:

1. **Backup Database**
   ```bash
   # On Bluehost
   mysqldump -u username -p database_name > backup.sql
   ```

2. **Check for Failed Login Attempts**
   - Review server logs for repeated 401 errors
   - Check rate limit violations

3. **Update Node.js Packages**
   ```bash
   npm outdated  # Check for updates
   npm update    # Update packages
   ```

4. **Rotate Encryption Secret**
   - If compromised, generate new `ENCRYPTION_SECRET`
   - Old data will need re-encryption script

### Log Files to Monitor:

- `/var/log/nodejs/app.log` (if available)
- Application console output (PM2 logs)
- Bluehost error logs

---

## 📞 Support

### Security Issues:

If you discover a security vulnerability:
1. DO NOT commit to public repo
2. Document the issue
3. Create a private security fix

### Database Performance:

If the site gets slow:
1. Add index on frequently searched fields
2. Archive old registrations
3. Upgrade Bluehost
4. Consider separate hosting for Node.js

---

## ✅ Deployment Checklist

Before going live:

- [ ] `.env` file created with strong secrets
- [ ] Database tables created via phpMyAdmin
- [ ] Admin user created with bcrypt password
- [ ] `npm install` completed
- [ ] App tested locally (`npm start`)
- [ ] Database connection verified
- [ ] All forms include CSRF token
- [ ] Bcrypt installed (`npm list bcryptjs`)
- [ ] Rate limiting working (test with rapid requests)
- [ ] Encryption working (check encrypted values in database)
- [ ] Admin login works
- [ ] Admin can decrypt and view registrations
- [ ] Emails sending (check with test registration)
- [ ] HTTPS enabled on domain (Bluehost AutoSSL)
- [ ] `NODE_ENV=production` set on Bluehost

---

## 🎉 You're Secure!

Your application now has enterprise-level security for a minimal cost.

**Cost Breakdown:**
- Bluehost hosting: ~$2.99-5.99/month
- MySQL database: Included
- SSL/HTTPS: Included (Bluehost AutoSSL)
- **Total: $3-6/month**

All data is encrypted, passwords are hashed, and the database is protected from common attacks.
