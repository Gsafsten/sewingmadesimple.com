//Garrett Safsten, Will Knudson, Willard Richards, and Logan Johnson
// This is the server side .js file that contains all the routes and logic for the Sewing Camp web application.
// Load environment variables from .env file
require('dotenv').config();

// Import required Node.js packages for the Express server
const express = require("express");
const session = require("express-session");
const path = require("path");
const knex = require("knex");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const csrf = require("csurf");
const Joi = require("joi");
const crypto = require("crypto");
const CryptoJS = require("crypto-js");
const multer = require("multer");
const sharp = require("sharp");
const fs = require("fs");

// Initialize bcrypt for password hashing
let bcrypt = null;
let bcryptAvailable = false;
try {
    bcrypt = require('bcryptjs');
    bcryptAvailable = true;
} catch (e) {
    console.warn('Optional dependency bcryptjs is not installed.');
    process.exit(1); // CRITICAL: Bcrypt required for security
}

// --- OPTIONAL EMAIL SETUP FOR NOTIFICATIONS ---
// Initialize nodemailer for sending confirmation emails
let nodemailer = null;
try {
    nodemailer = require('nodemailer');
} catch (e) {
    console.warn('Optional dependency nodemailer is not installed. Emails will not send. Run: npm install nodemailer');
}

// Configure Email Transporter for Gmail service
// NOTE: For Gmail, you often need an "App Password" if 2FA is on.
const transporter = nodemailer ? nodemailer.createTransport({
    service: 'gmail', // or your email provider
    auth: {
        user: process.env.EMAIL_USER, 
        pass: process.env.EMAIL_PASS
    }
}) : null;

// Helper function: Send Email
// Sends email notifications to users and admin
// If nodemailer is not installed, it logs the email to console instead
async function sendEmail(to, subject, text) {
    if (!transporter) {
        console.log(`[Mock Email] To: ${to} | Subject: ${subject} | Body: ${text}`);
        return;
    }
    try {
        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: to,
            subject: subject,
            text: text
        });
        console.log(`Email sent to ${to}`);
    } catch (err) {
        console.error("Failed to send email:", err);
    }
}

// Admin Email for Notifications - used when sending alerts to admin
const ADMIN_EMAIL = process.env.EMAIL_USER;

// --- DATA ENCRYPTION/DECRYPTION FUNCTIONS ---
// Encrypts sensitive PII: emails, phone numbers, addresses
// Uses AES-256 encryption with environment secret
const ENCRYPTION_SECRET = process.env.ENCRYPTION_SECRET;
if (!ENCRYPTION_SECRET) {
    console.error('FATAL: ENCRYPTION_SECRET is not set in environment variables. Refusing to start.');
    process.exit(1);
}

function encryptData(plaintext) {
    if (!plaintext) return null;
    try {
        return CryptoJS.AES.encrypt(String(plaintext), ENCRYPTION_SECRET).toString();
    } catch (err) {
        console.error("Encryption error:", err);
        return plaintext; // Fallback to unencrypted if error
    }
}

function decryptData(ciphertext) {
    if (!ciphertext) return null;
    try {
        const bytes = CryptoJS.AES.decrypt(ciphertext, ENCRYPTION_SECRET);
        return bytes.toString(CryptoJS.enc.Utf8) || null;
    } catch (err) {
        console.error('Decryption failed — returning null to prevent data exposure.', err);
        return null;
    }
}

// --- HTML SANITIZATION HELPER ---
// Escapes HTML special characters to prevent XSS
// Used when displaying user-provided data like special_requests, notes
function escapeHtml(text) {
    if (!text) return '';
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return String(text).replace(/[&<>"']/g, m => map[m]);
}

// --- DATABASE-AGNOSTIC HELPER FUNCTIONS ---
// formatDateForSearch: Converts database specific DATE_FORMAT calls to database-agnostic format
// For MySQL: Uses DATE_FORMAT(column, '%Y-%m-%d')
// For SQLite: Uses strftime('%Y-%m-%d', column)
function formatDateForSearch(column) {
    if (isDevelopment && dbClient === 'sqlite3') {
        return `strftime('%Y-%m-%d', ${column})`;
    } else {
        return `DATE_FORMAT(${column}, '%Y-%m-%d')`;
    }
}

// --- INPUT VALIDATION SCHEMAS ---
// Joi schemas for validating user input before processing
// --- VALIDATION SCHEMAS ---
// Enhanced with comprehensive edge case handling
const US_STATE_CODES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA', 
    'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 
    'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 
    'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 
    'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY', 'DC'];

const registrationSchema = Joi.object({
    first_name: Joi.string().min(1).max(50).pattern(/^[a-zA-Z\s\-'\.]+$/).trim().required(),
    last_name: Joi.string().min(1).max(50).pattern(/^[a-zA-Z\s\-'\.]+$/).trim().required(),
    birthdate: Joi.date().max('now').required(),  // CRITICAL FIX: Prevent future dates
    age: Joi.number().integer().min(0).max(120).optional(),
    parent_first_name: Joi.string().min(1).max(50).pattern(/^[a-zA-Z\s\-'\.]+$/).trim().required(),
    parent_last_name: Joi.string().min(1).max(50).pattern(/^[a-zA-Z\s\-'\.]+$/).trim().required(),
    email: Joi.string().email().max(254).lowercase().trim().required(),  // CRITICAL FIX: Max email length + lowercase for deduplication
    phone: Joi.string().pattern(/^[\d\-\+\(\) ]*\d[\d\-\+\(\) ]*$/).min(10).max(20).trim().required(),  // CRITICAL FIX: Require at least 1 digit, allow spaces/dashes between
    street_address: Joi.string().min(5).max(100).trim().required(),
    city: Joi.string().min(1).max(50).pattern(/^[a-zA-Z\s\-'\.]+$/).trim().required(),
    state: Joi.string().length(2).uppercase().valid(...US_STATE_CODES).required(),  // CRITICAL FIX: Validate state codes
    zipcode: Joi.string().pattern(/^\d{5}(?:-\d{4})?$/).required(),
    special_requests: Joi.string().max(500).trim().optional(),  // Trimmed, will be sanitized on display
    season: Joi.string().max(20).trim().optional(),
    selected_session: Joi.number().integer().min(1).optional()  // CRITICAL FIX: Session ID must be positive
});

const loginSchema = Joi.object({
    username: Joi.string().alphanum().min(3).max(30).trim().required(),
    password: Joi.string().min(8).max(128).required()  // Password NOT trimmed - spaces are significant
});

const app = express();

// --- DATABASE CONNECTION SETUP ---
// Connect to SQLite for local development, MySQL for production
let db = null;
let dbConnected = false;
let isDevelopment = process.env.NODE_ENV !== 'production';
let dbClient = isDevelopment ? 'sqlite3' : 'mysql2';

// Async function to initialize the database
async function initializeDatabase() {
    try {
        if (isDevelopment) {
            // SQLite for local development
            db = knex({
                client: 'sqlite3',
                connection: {
                    filename: './sewing_camp.db'
                },
                useNullAsDefault: true,
                pool: { min: 0, max: 10 }
            });
            
            // Initialize database tables (creates them if they don't exist)
            console.log('Ensuring all database tables exist...');
            await require('./setup_sqlite.js')(db);
            
            dbConnected = true;
            console.log('✓ Database (SQLite) connected successfully.');
        } else {
            // MySQL for production (Bluehost)
            // Validate production database credentials
            if (!process.env.DB_PASSWORD) {
                console.error('FATAL: DB_PASSWORD is not set in production environment. Refusing to start.');
                process.exit(1);
            }
            db = knex({
                client: "mysql2",
                connection: {
                    host: process.env.DB_HOST || 'localhost',
                    port: process.env.DB_PORT || 3306,
                    user: process.env.DB_USER || 'root',
                    password: process.env.DB_PASSWORD,
                    database: process.env.DB_NAME || 'sewing_camp',
                    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
                    charset: 'utf8mb4',
                    timezone: 'Z'
                },
                pool: { min: 0, max: 10 }
            });

            // Test database connection
            await db.raw('SELECT 1');
            dbConnected = true;
            console.log('✓ Database (MySQL) connected successfully.');
        }
    } catch (err) {
        console.error('✗ Failed to initialize database:', err.message);
        process.exit(1);
    }
}

// --- MIDDLEWARE CONFIGURATION ---
// Security Headers with Content Security Policy enabled in all environments
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", "data:"],
            connectSrc: ["'self'"],
            fontSrc: ["'self'", "https://fonts.googleapis.com", "https://fonts.gstatic.com"],
            objectSrc: ["'none'"],
            frameSrc: ["'none'"],
        },
    },
    crossOriginEmbedderPolicy: false
}));

// Serve static files from the /public folder (JS, CSS, etc.)
app.use(express.static(path.join(__dirname, 'public')));

// Serve static images from the /images folder
app.use('/images', express.static(path.join(__dirname, 'images')));

// Set EJS as the view engine for rendering HTML templates
app.set("view engine", "ejs");

// Middleware to parse form data (URL-encoded and JSON)
app.use(express.urlencoded({ extended: true, limit: '10kb' })); // Limit payload size
app.use(express.json({ limit: '10kb' }));

// Rate Limiting - Prevent brute force attacks
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: 'Too many requests from this IP, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
});
app.use(limiter);

// Stricter rate limiting for login attempts
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 login attempts
    message: 'Too many login attempts, please try again later.',
    skipSuccessfulRequests: true,
});

// Rate limiting for admin routes
const adminLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 50, // 50 admin requests per IP per window
    message: 'Too many admin requests, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
});

// Rate limiting for public registration (prevent spam registrations)
const registrationLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 10, // 10 registrations per hour per IP
    message: 'Too many registration attempts from this IP, please try again later.',
    skipSuccessfulRequests: true, // Skip counting successful registrations
    standardHeaders: true,
    legacyHeaders: false,
});

// Rate limiting for API endpoints (prevent scraping/enumeration)
const apiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 30, // 30 API requests per minute per IP
    message: 'Too many API requests from this IP, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
});

// Rate limiting for file uploads (prevent disk exhaustion)
const uploadLimiter = rateLimit({
    windowMs: 10 * 60 * 1000, // 10 minutes
    max: 5, // 5 upload attempts per 10 minutes per IP
    message: 'Too many upload attempts from this IP, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
});

// Configure session management with security hardening
app.use(session({
    secret: process.env.SESSION_SECRET || (() => {
        console.error('ERROR: SESSION_SECRET not set in .env - security compromised!');
        process.exit(1);
    })(),
    resave: false,
    saveUninitialized: false,
    cookie: { 
        secure: process.env.NODE_ENV === 'production' ? true : false, // HTTPS only in production
        httpOnly: true, // Prevent XSS attacks
        sameSite: 'strict', // CSRF protection
        maxAge: 1000 * 60 * 60 * 24 // 24 hours
    }
}));

// Idle session timeout middleware - logs out users after 30 minutes of inactivity
app.use((req, res, next) => {
    if (req.session.user) {
        const now = Date.now();
        const idleLimit = 30 * 60 * 1000; // 30 minutes
        if (req.session.lastActivity && (now - req.session.lastActivity) > idleLimit) {
            req.session.destroy((err) => {
                if (err) console.error('Session destruction error:', err);
                return res.redirect('/login');
            });
        } else {
            req.session.lastActivity = now;
        }
    }
    next();
});

// CSRF Protection - Must come after session middleware
// Applied to all routes including file uploads
const csrfProtection = csrf({ cookie: false });
app.use(csrfProtection);

// Apply rate limiter to admin routes (50 requests per 15 minutes)
app.use('/admin', adminLimiter);

// --- MULTER FILE UPLOAD CONFIGURATION ---
// Configure Multer for image uploads (for homepage gallery and projects)
// Ensure /images directory exists
const imagesDir = path.join(__dirname, 'images');
if (!fs.existsSync(imagesDir)) {
    fs.mkdirSync(imagesDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, imagesDir);
    },
    filename: (req, file, cb) => {
        // Generate unique filename: timestamp + random + original name
        const unique = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, unique + path.extname(file.originalname));
    }
});

const uploadFilter = (req, file, cb) => {
    // Accept image files only
    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    if (allowedMimes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Invalid file type. Only images are allowed.'));
    }
};

const upload = multer({
    storage: storage,
    fileFilter: uploadFilter,
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB max
});

// Configure multer for project endpoint - use .any() to accept all fields
const uploadProjectFields = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }
}).any();

// --- ADMIN AUTHENTICATION MIDDLEWARE ---
// Middleware to check if user is authenticated and is admin
function requireAdmin(req, res, next) {
    if (!req.session.user || !req.session.user.is_admin) {
        return res.status(403).json({ error: 'Admin access required' });
    }
    next();
}

// --- IMAGE DIMENSION VALIDATION MIDDLEWARE ---
// Middleware to validate image dimensions (minimum 200x200, maximum 4000x4000)
async function validateImageDimensions(req, res, next) {
    if (!req.files || req.files.length === 0) {
        return next();
    }

    try {
        for (const file of req.files) {
            if (file.mimetype && file.mimetype.startsWith('image/')) {
                const metadata = await sharp(file.path).metadata();
                const MIN_WIDTH = 200;
                const MIN_HEIGHT = 200;
                const MAX_WIDTH = 4000;
                const MAX_HEIGHT = 4000;

                if (metadata.width < MIN_WIDTH || metadata.height < MIN_HEIGHT) {
                    fs.unlinkSync(file.path); // Delete invalid image
                    return res.status(400).json({ error: `Image dimensions must be at least ${MIN_WIDTH}x${MIN_HEIGHT} pixels` });
                }

                if (metadata.width > MAX_WIDTH || metadata.height > MAX_HEIGHT) {
                    fs.unlinkSync(file.path); // Delete invalid image
                    return res.status(400).json({ error: `Image dimensions must not exceed ${MAX_WIDTH}x${MAX_HEIGHT} pixels` });
                }
            }
        }
        next();
    } catch (err) {
        console.error('Image dimension validation error:', err);
        // Clean up uploaded files on error
        if (req.files) {
            req.files.forEach(file => {
                try { fs.unlinkSync(file.path); } catch (e) { }
            });
        }
        return res.status(400).json({ error: 'Failed to validate image dimensions' });
    }
}

// Make user data available to all views (for navigation/auth checks)
app.use((req, res, next) => {
    res.locals.user = req.session.user || null;
    res.locals.csrfToken = req.csrfToken(); // Add CSRF token to all views
    res.locals.escape = escapeHtml;  // Add sanitization function for templates
    next();
});

// --- PUBLIC ROUTES (NO LOGIN REQUIRED) ---
// Home page - displays sewing camp information
app.get("/", (req, res) => res.render("index"));

// Camp information page
app.get("/campinfo", (req, res) => res.render("campinfo"));

// Schedule/Sessions page - displays all available sewing camp sessions
// Fetches sessions from database and calculates enrollment count
app.get("/campschedule", async (req, res) => {
    if (!dbConnected) {
        return res.render("campschedule", { 
            sessions: [], 
            user: req.session.user || null 
        });
    }
    try {
        // Query sessions with enrollment counts (excluding rejected registrations)
        const sessions = await db('Sessions')
            .leftJoin('registrations', 'Sessions.Sessionid', 'registrations.Sessionid')
            .select(
                'Sessions.Sessionid',
                'Sessions.Sessionname',
                'Sessions.Sessiondesc',
                'Sessions.startdate',
                'Sessions.enddate',
                'Sessions.starttime',
                'Sessions.endtime',
                'Sessions.numseats',
                'Sessions.season', 
                db.raw("COUNT(CASE WHEN registrations.status != 'rejected' THEN 1 END) as enrolled_count")
            )
            .groupBy('Sessions.Sessionid')
            .orderBy('Sessions.startdate', 'asc');
        
        res.render("campschedule", { 
            sessions: sessions, 
            user: req.session.user || null 
        });
    } catch (err) {
        console.error("Error fetching schedule:", err);
        res.render("campschedule", { 
            sessions: [], 
            user: req.session.user || null 
        });
    }
});

// Contact us page
app.get("/contactus", (req, res) => res.render("contactus"));

// Registration information page
app.get("/registrations", (req, res) => res.render("registrations"));

// Redirect old registration path to new one
app.get("/registration", (req, res) => res.redirect("/register"));

// --- REGISTRATION ROUTES (PUBLIC) ---

// GET: Display registration form with available sessions
app.get("/register", async (req, res) => {
    let sessions = [];
    if (dbConnected) {
        try {
            sessions = await db('Sessions')
                .leftJoin('registrations', 'Sessions.Sessionid', 'registrations.Sessionid')
                .select(
                    'Sessions.*', 
                    db.raw("COUNT(CASE WHEN registrations.status != 'rejected' THEN 1 END) as enrolled_count")
                )
                .groupBy('Sessions.Sessionid')
                .orderBy('startdate', 'asc');
        } catch (err) {
            console.error("Error fetching sessions for register:", err);
        }
    }
    res.render("register", { 
        success_message: "", 
        error_message: "", 
        sessions: sessions,
        isAdmin: false
    });
});

// POST: Handle new participant registration
// Creates parent info, address, child info, and registration records
// Sends email notifications to parent and admin


// --- AUTHENTICATION ROUTES ---
// GET: Display login page
app.get('/login', (req, res) => {
    if (req.session.user) return res.redirect('/admin');
    res.render('login', { success_message: '', error_message: '' });
});

// POST: Handle login credentials
// Validates username and password against authentication table
// Uses bcrypt-hashed passwords only (plaintext passwords removed for security)
app.post('/login', loginLimiter, async (req, res) => {
    const { username, password } = req.body;
    if (!dbConnected) return res.render('login', { success_message: '', error_message: 'Database unavailable.' });

    // Validate input
    const { error, value } = loginSchema.validate({ username, password });
    if (error) {
        return res.render('login', { success_message: '', error_message: 'Invalid credentials.' });
    }

    try {
        // Fetch user from authentication table
        const user = await db('authentication').where({ username }).first();
        if (!user) {
            return res.render('login', { success_message: '', error_message: 'Invalid credentials.' });
        }

        // Check password - requires bcrypt (plaintext removed)
        if (!bcryptAvailable) {
            console.error('CRITICAL: Bcrypt not available for password comparison!');
            return res.render('login', { success_message: '', error_message: 'Authentication system error.' });
        }

        let match = false;
        // Only accept bcrypt-hashed passwords ($2a$, $2b$, $2x$, $2y$ prefixes)
        if (user.password.match(/^\$2[aby]\$/)) {
            match = await bcrypt.compare(password, user.password);
        } else {
            console.warn('Plaintext password detected for user:', username);
            return res.render('login', { success_message: '', error_message: 'Invalid credentials.' });
        }

        // If password matches, create session and redirect to admin dashboard
        if (match) {
            req.session.user = { 
                id: user.id, 
                username: user.username, 
                is_admin: user.is_admin,
                loginTime: new Date() 
            };
            console.log(`✓ User logged in: ${username}`);
            return res.redirect('/admin');
        } else {
            const anonymizedUsername = username ? username.substring(0, 2) + '***' : 'unknown';
            console.warn(`Failed login attempt for user: ${anonymizedUsername}`);
            return res.render('login', { success_message: '', error_message: 'Invalid credentials.' });
        }
    } catch (err) {
        console.error('Login error:', err);
        res.render('login', { success_message: '', error_message: 'Login error.' });
    }
});

// GET: Logout - destroy session and redirect to home
app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

// --- ADMIN ROUTES (CRUD - Create, Read, Update, Delete) ---
// All admin routes require an authenticated user session

// 1. READ (Admin Dashboard) - Display all registrations with search capability
// Shows pending registrations separately for quick approval workflow
// Supports multi-term search across multiple fields (name, email, session, dates, etc)
app.get('/admin', async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) return res.redirect('/login');

    const searchQuery = req.query.search || '';

    try {
        // Build query with joins to get all related data (parent, child, address, session info)
        let query = db('registrations')
            .leftJoin('child_info', 'registrations.child_id', 'child_info.childid')
            .leftJoin('street', 'registrations.street_id', 'street.addressid')
            .leftJoin('class_info', 'registrations.class_id', 'class_info.classid')
            .leftJoin('parent_info', 'child_info.parentid', 'parent_info.parentid')
            .leftJoin('Sessions', 'registrations.Sessionid', 'Sessions.Sessionid')
            .select(
                'registrations.id as reg_id',
                'registrations.first_name',
                'registrations.last_name',
                'registrations.email',
                'registrations.phone',
                'registrations.birthdate',
                'registrations.created_at',
                'registrations.notes', 
                'registrations.status', 
                'child_info.childage',
                'street.streetaddress',
                'street.city',
                'street.state',
                'street.zipcode',
                'parent_info.parentfirstname',
                'parent_info.parentlastname',
                'parent_info.waiver',
                'class_info.classinformation as special_requests',
                'Sessions.Sessionname',
                'Sessions.startdate as session_start',
                'Sessions.enddate as session_end',
                'Sessions.starttime as session_stime',
                'Sessions.endtime as session_etime',
                'Sessions.season'
            );
        
        // Apply search filter if search query provided
        if (searchQuery) {
            // Split search by comma or space for flexible multi-term searches
            // Example: "John Summer" or "Smith, 2025" both work
            const terms = searchQuery.split(/[\s,]+/).map(t => t.trim()).filter(t => t.length > 0);

            if (terms.length > 0) {
                // Search across all relevant fields with case-insensitive matching
                // SQLite uses LIKE (case-insensitive by default)
                // MySQL also uses LIKE (case-insensitive by default)
                // SECURITY: All search patterns are parameterized by Knex query builder
                // No direct SQL concatenation - safe from SQL injection
                query.where(builder => {
                    terms.forEach(term => {
                        const pattern = `%${term}%`;
                        builder.orWhere(subBuilder => {
                            subBuilder.where('registrations.first_name', 'like', pattern)
                                .orWhere('registrations.last_name', 'like', pattern)
                                .orWhere('parent_info.parentfirstname', 'like', pattern)
                                .orWhere('parent_info.parentlastname', 'like', pattern)
                                .orWhere('registrations.email', 'like', pattern)
                                .orWhere('registrations.phone', 'like', pattern)
                                .orWhere('street.streetaddress', 'like', pattern)
                                .orWhere('street.city', 'like', pattern)
                                .orWhere('Sessions.Sessionname', 'like', pattern)
                                .orWhere('Sessions.season', 'like', pattern)
                                .orWhere('registrations.notes', 'like', pattern);
                            
                            // Add database-specific date formatting
                            if (isDevelopment && dbClient === 'sqlite3') {
                                // SQLite uses strftime()
                                subBuilder.orWhereRaw("strftime('%Y-%m-%d', registrations.birthdate) LIKE ?", [pattern])
                                    .orWhereRaw("strftime('%Y-%m-%d', registrations.created_at) LIKE ?", [pattern])
                                    .orWhereRaw("strftime('%Y-%m-%d', Sessions.startdate) LIKE ?", [pattern])
                                    .orWhereRaw("strftime('%Y-%m-%d', Sessions.enddate) LIKE ?", [pattern]);
                            } else {
                                // MySQL uses DATE_FORMAT()
                                subBuilder.orWhereRaw("DATE_FORMAT(registrations.birthdate, '%Y-%m-%d') LIKE ?", [pattern])
                                    .orWhereRaw("DATE_FORMAT(registrations.created_at, '%Y-%m-%d') LIKE ?", [pattern])
                                    .orWhereRaw("DATE_FORMAT(Sessions.startdate, '%Y-%m-%d') LIKE ?", [pattern])
                                    .orWhereRaw("DATE_FORMAT(Sessions.enddate, '%Y-%m-%d') LIKE ?", [pattern]);
                            }
                        });
                    });
                });
            }
        }

        // Sort by creation date (newest first)
        query.orderBy('registrations.created_at', 'desc');
        const registrations = await query;

        // Decrypt encrypted fields for display
        const decryptedRegistrations = registrations.map(r => ({
            ...r,
            email: decryptData(r.email),
            phone: decryptData(r.phone),
            streetaddress: decryptData(r.streetaddress),
            zipcode: decryptData(r.zipcode)
        }));

        // Fetch projects for each registration (with error handling)
        const registrationsWithProjects = await Promise.all(decryptedRegistrations.map(async (reg) => {
            try {
                const projects = await db('projects')
                    .innerJoin('registration_projects', 'projects.id', 'registration_projects.project_id')
                    .where('registration_projects.registration_id', reg.reg_id)
                    .select('projects.id', 'projects.project_name', 'projects.category', 'projects.image_path');
                
                return { ...reg, projects: projects || [] };
            } catch (err) {
                console.error(`Error fetching projects for registration ${reg.reg_id}:`, err);
                // Return registration without projects if fetch fails
                return { ...reg, projects: [] };
            }
        }));

        // Separate pending registrations (awaiting approval) from processed ones
        const pendingRegs = registrationsWithProjects.filter(r => r.status === 'pending');
        const processedRegs = registrationsWithProjects.filter(r => r.status !== 'pending');

        // Generate comma-separated email list for bulk email functionality
        const allEmails = [...new Set(decryptedRegistrations.map(r => r.email).filter(e => e))].join(',');

        // Fetch all available sessions for filtering dropdown
        const allSessions = await db('Sessions')
            .where('startdate', '>=', new Date())
            .orderBy('startdate', 'asc');

        res.render('admin', { 
            registrations: processedRegs, 
            pendingRegs: pendingRegs, 
            user: req.session.user, 
            searchQuery,
            emailList: allEmails,
            sessions: allSessions
        });
    } catch (err) {
        console.error('Admin Fetch Error:', err);
        res.render('admin', { registrations: [], pendingRegs: [], user: req.session.user, error: "Error loading data", searchQuery: '', emailList: '' });
    }
});

// ROUTE: Update Personal Notes (AJAX) - Admin can add notes to registrations
app.post('/admin/update-note', async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) return res.status(401).json({ error: 'Unauthorized' });
    const { reg_id, notes } = req.body;
    try {
        await db('registrations').where('id', reg_id).update({ notes: notes });
        res.json({ success: true });
    } catch (err) {
        console.error("Error updating note:", err);
        res.status(500).json({ error: 'Failed to update note' });
    }
});

// ===== MAILING LIST MANAGEMENT ROUTES =====

// ROUTE: View all mailing lists
app.get('/admin/mailing-lists', async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) return res.redirect('/login');
    try {
        const mailingLists = await db('mailing_lists').orderBy('created_at', 'desc');
        
        // Get email count for each list
        const listsWithCounts = await Promise.all(mailingLists.map(async (list) => {
            const emailCount = await db('mailing_list_emails').where('mailing_list_id', list.id).count('id as cnt').first();
            return { ...list, email_count: emailCount?.cnt || 0 };
        }));

        res.render('mailing_lists', { 
            mailingLists: listsWithCounts, 
            user: req.session.user 
        });
    } catch (err) {
        console.error('Error fetching mailing lists:', err);
        res.status(500).json({ error: 'Error loading mailing lists' });
    }
});

// ROUTE: Create new mailing list
app.post('/admin/mailing-lists', async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) return res.status(401).json({ error: 'Unauthorized' });
    const { name, description } = req.body;
    
    if (!name || name.trim() === '') {
        return res.status(400).json({ error: 'List name is required' });
    }

    try {
        await db('mailing_lists').insert({
            name: name.trim(),
            description: description?.trim() || null
        });
        res.json({ success: true, message: 'Mailing list created successfully' });
    } catch (err) {
        if (err.message.includes('UNIQUE')) {
            return res.status(400).json({ error: 'A list with this name already exists' });
        }
        console.error('Error creating mailing list:', err);
        res.status(500).json({ error: 'Failed to create mailing list' });
    }
});

// ROUTE: View mailing list details
app.get('/admin/mailing-lists/:id', async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) return res.redirect('/login');
    const listId = req.params.id;

    try {
        const list = await db('mailing_lists').where('id', listId).first();
        if (!list) {
            return res.status(404).json({ error: 'Mailing list not found' });
        }

        const emails = await db('mailing_list_emails')
            .where('mailing_list_id', listId)
            .orderBy('added_at', 'desc');

        res.render('mailing_list_detail', { 
            list: list, 
            emails: emails, 
            user: req.session.user,
            csrfToken: req.csrfToken(),
            listName: list.name,
            listDescription: list.description,
            listId: list.id,
            emailCount: emails.length,
            createdAt: list.created_at
        });
    } catch (err) {
        console.error('Error fetching mailing list:', err);
        res.status(500).json({ error: 'Error loading mailing list' });
    }
});

// ROUTE: Add single email to mailing list
app.post('/admin/mailing-lists/:id/add-email', async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) return res.status(401).json({ error: 'Unauthorized' });
    const listId = req.params.id;
    const { email } = req.body;

    if (!email || !email.trim()) {
        return res.status(400).json({ error: 'Email is required' });
    }

    try {
        await db('mailing_list_emails').insert({
            mailing_list_id: listId,
            email: email.trim().toLowerCase()
        });
        res.json({ success: true, message: 'Email added to list' });
    } catch (err) {
        if (err.message.includes('UNIQUE')) {
            return res.status(400).json({ error: 'This email is already in the list' });
        }
        console.error('Error adding email:', err);
        res.status(500).json({ error: 'Failed to add email' });
    }
});

// ROUTE: Add bulk emails to mailing list (paste multiple emails)
app.post('/admin/mailing-lists/:id/add-emails-bulk', async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) return res.status(401).json({ error: 'Unauthorized' });
    const listId = req.params.id;
    const { emails } = req.body;

    if (!emails || typeof emails !== 'string') {
        return res.status(400).json({ error: 'Emails are required' });
    }

    try {
        // Parse emails - split by comma, newline, or semicolon and clean
        const emailList = emails
            .split(/[,\n;]+/)
            .map(e => e.trim().toLowerCase())
            .filter(e => e && e.includes('@'));

        if (emailList.length === 0) {
            return res.status(400).json({ error: 'No valid emails found' });
        }

        let added = 0;
        let duplicates = 0;

        for (const email of emailList) {
            try {
                await db('mailing_list_emails').insert({
                    mailing_list_id: listId,
                    email: email
                });
                added++;
            } catch (err) {
                if (err.message.includes('UNIQUE')) {
                    duplicates++;
                } else {
                    throw err;
                }
            }
        }

        res.json({ 
            success: true, 
            message: `Added ${added} emails${duplicates > 0 ? ` (${duplicates} duplicates skipped)` : ''}` 
        });
    } catch (err) {
        console.error('Error adding bulk emails:', err);
        res.status(500).json({ error: 'Failed to add emails' });
    }
});

// ROUTE: Remove email from mailing list
app.post('/admin/mailing-lists/:id/remove-email/:emailId', async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) return res.status(401).json({ error: 'Unauthorized' });
    const emailId = req.params.emailId;

    try {
        await db('mailing_list_emails').where('id', emailId).delete();
        res.json({ success: true, message: 'Email removed from list' });
    } catch (err) {
        console.error('Error removing email:', err);
        res.status(500).json({ error: 'Failed to remove email' });
    }
});

// ROUTE: Delete entire mailing list
app.post('/admin/mailing-lists/:id/delete', async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) return res.status(401).json({ error: 'Unauthorized' });
    const listId = req.params.id;

    try {
        await db('mailing_lists').where('id', listId).delete();
        res.json({ success: true, message: 'Mailing list deleted successfully' });
    } catch (err) {
        console.error('Error deleting mailing list:', err);
        res.status(500).json({ error: 'Failed to delete mailing list' });
    }
});

// ROUTE: Approve Registration - Update status to 'approved' and send permanent acceptance email to parent
app.post('/admin/approve/:id', async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) return res.redirect('/login');
    const regId = req.params.id;

    try {
        await db.transaction(async (trx) => {
            // Update registration status to approved (permanent spot)
            await trx('registrations').where('id', regId).update({ status: 'approved' });

            // Fetch registration and related session details for email
            const reg = await trx('registrations')
                .join('parent_info', 'registrations.id', '=', 'registrations.id') 
                .leftJoin('child_info', 'registrations.child_id', 'child_info.childid')
                .leftJoin('parent_info as pi', 'child_info.parentid', 'pi.parentid')
                .leftJoin('Sessions', 'registrations.Sessionid', 'Sessions.Sessionid')
                .select(
                    'registrations.first_name', 
                    'registrations.last_name',
                    'registrations.email',
                    'pi.parentfirstname',
                    'pi.parentlastname',
                    'Sessions.Sessionname',
                    'Sessions.startdate',
                    'Sessions.enddate',
                    'Sessions.starttime',
                    'Sessions.endtime'
                )
                .where('registrations.id', regId)
                .first();

            // Send permanent acceptance email with payment confirmation
            if (reg) {
                const dateStr = `${new Date(reg.startdate).toLocaleDateString()} - ${new Date(reg.enddate).toLocaleDateString()}`;
                
                // Helper function to convert 24-hour time to 12-hour format with AM/PM
                const formatT = (t) => {
                    if (!t) return '';
                    let [hours, minutes] = t.split(':');
                    hours = parseInt(hours);
                    const ampm = hours >= 12 ? 'PM' : 'AM';
                    hours = hours % 12;
                    hours = hours ? hours : 12; 
                    return `${hours}:${minutes}${ampm}`;
                };
                const timeStr = `${formatT(reg.starttime)} and ${formatT(reg.endtime)}`;

                const msg = `Hello ${reg.parentfirstname}!\n\nWonderful news! We have received your payment, and I'm thrilled to officially confirm that ${reg.first_name} ${reg.last_name} has a permanently reserved spot in my ${reg.Sessionname} class!\n\nClass Details:\nDates: ${dateStr}\nTime: ${timeStr} daily\n\nYour spot is now officially confirmed and permanently reserved. We're so excited to have ${reg.first_name} join us!\n\nIf you have any questions or concerns before camp starts, please feel free to reach out.\n\nI can't wait to see you soon!\n\nWarm regards,\nJennifer\n\n---\nContact Information:\nEmail: jensafsten@gmail.com\nPhone: (301)-514-3887`;

                sendEmail(reg.email, "Payment Confirmed - Your Spot is Permanently Reserved!", msg);
            }
        });

        res.redirect('/admin');
    } catch (err) {
        console.error("Error approving:", err);
        res.redirect('/admin');
    }
});

// ROUTE: Reject Registration - Update status to 'rejected'
app.post('/admin/reject/:id', async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) return res.redirect('/login');
    try {
        await db('registrations').where('id', req.params.id).update({ status: 'rejected' });
        res.redirect('/admin');
    } catch (err) {
        console.error("Error rejecting:", err);
        res.redirect('/admin');
    }
});

// 2. CREATE (Add New Registration from Admin)
// Admin can manually add new participants without needing approval
// Registrations added by admin are auto-approved
app.get('/admin/add', async (req, res) => {
    // Redirect to the new admin registration form that uses the same form as public registration
    res.redirect('/admin/register');
});

// POST: Process new registration from admin form
// Creates all related records and auto-approves the registration
app.post('/admin/add', async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) return res.redirect('/login');
    const { first_name, last_name, birthdate, age, parent_first_name, parent_last_name, email, phone, street_address, city, state, zipcode, special_requests, selected_session, agree } = req.body;

    // Validate input
    const { error, value } = registrationSchema.validate({
        first_name, last_name, birthdate, age, parent_first_name, parent_last_name,
        email, phone, street_address, city, state, zipcode, special_requests, selected_session
    });

    if (error) {
        console.warn('Validation error in admin add:', error.details);
        return res.send("Invalid input: " + error.message);
    }

    try {
        await db.transaction(async (trx) => {
            // Insert parent information with encrypted fields
            const [parentRes] = await trx('parent_info').insert({ 
                parentfirstname: parent_first_name, 
                parentlastname: parent_last_name, 
                email: encryptData(email), // Encrypted
                cellphone: encryptData(phone), // Encrypted
                waiver: agree ? 'Y' : 'N' 
            }).returning('parentid');
            const parentId = parentRes?.parentid || parentRes;

            // Insert street address with encrypted fields
            const [streetRes] = await trx('street').insert({ 
                streetaddress: encryptData(street_address), // Encrypted
                city: city, 
                state: state, 
                zipcode: encryptData(zipcode), // Encrypted
                parentid: parentId 
            }).returning('addressid');
            const streetId = streetRes?.addressid || streetRes;

            // Insert class information
            const [classRes] = await trx('class_info').insert({ 
                classinformation: special_requests, 
                classdate: new Date() 
            }).returning('classid');
            const classId = classRes?.classid || classRes;

            // Insert child information
            const [childRes] = await trx('child_info').insert({ 
                childfirstname: first_name, 
                childlastname: last_name, 
                childage: age ? parseInt(age) : null, 
                parentid: parentId, 
                classid: classId 
            }).returning('childid');
            const childId = childRes?.childid || childRes;

            // Insert registration with 'approved' status (auto-approved for admin additions)
            await trx('registrations').insert({ 
                first_name, 
                last_name, 
                email: encryptData(email), // Encrypted
                phone: encryptData(phone), // Encrypted
                birthdate, 
                child_id: childId, 
                street_id: streetId, 
                class_id: classId, 
                Sessionid: selected_session ? parseInt(selected_session) : null,
                created_at: new Date(),
                status: 'approved'
            });
        });
        console.log(`✓ Admin added new registration for: ${first_name} ${last_name}`);
        res.redirect('/admin');
    } catch (err) {
        console.error("Admin Add Error:", err);
        res.send("Error adding record: " + err.message);
    }
});

// 3. UPDATE (Edit Existing Registration)
// GET: Display form with existing registration data pre-filled
app.get('/admin/edit/:id', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const regId = req.params.id;

    try {
        // Fetch available sessions
        let sessions = [];
        if (dbConnected) {
             sessions = await db('Sessions')
                .leftJoin('registrations', 'Sessions.Sessionid', 'registrations.Sessionid')
                .select('Sessions.*', db.raw("COUNT(CASE WHEN registrations.status != 'rejected' THEN 1 END) as enrolled_count"))
                .groupBy('Sessions.Sessionid')
                .orderBy('startdate', 'asc');
        }

        // Fetch the registration record with all related data
        const record = await db('registrations')
            .leftJoin('child_info', 'registrations.child_id', 'child_info.childid')
            .leftJoin('street', 'registrations.street_id', 'street.addressid')
            .leftJoin('class_info', 'registrations.class_id', 'class_info.classid')
            .leftJoin('parent_info', 'child_info.parentid', 'parent_info.parentid')
            .select(
                'registrations.id as reg_id',
                'registrations.first_name',
                'registrations.last_name',
                'registrations.email',
                'registrations.phone',
                'registrations.birthdate',
                'registrations.Sessionid', 
                'child_info.childage',
                'child_info.childid',
                'street.streetaddress',
                'street.city',
                'street.state',
                'street.zipcode',
                'street.addressid',
                'parent_info.parentfirstname',
                'parent_info.parentlastname',
                'parent_info.parentid',
                'parent_info.waiver',
                'class_info.classinformation as special_requests',
                'class_info.classid'
            )
            .where('registrations.id', regId)
            .first();

        if (!record) return res.send("Record not found");
        
        // Decrypt encrypted fields for display in edit form
        const decryptedRecord = {
            ...record,
            email: decryptData(record.email),
            phone: decryptData(record.phone),
            streetaddress: decryptData(record.streetaddress),
            zipcode: decryptData(record.zipcode)
        };
        
        res.render('admin_edit', { record: decryptedRecord, sessions }); 
    } catch (err) {
        console.error("Edit Fetch Error:", err);
        res.redirect('/admin');
    }
});

// POST: Process updates to existing registration
// Updates parent info, address, child info, and registration details
app.post('/admin/edit/:id', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const regId = req.params.id;
    const { first_name, last_name, birthdate, age, parent_first_name, parent_last_name, email, phone, street_address, city, state, zipcode, special_requests, child_id, parent_id, address_id, class_id, selected_session, agree } = req.body;

    // Validate input
    const { error, value } = registrationSchema.validate({
        first_name, last_name, birthdate, age, parent_first_name, parent_last_name,
        email, phone, street_address, city, state, zipcode, special_requests, selected_session
    });

    if (error) {
        console.warn('Validation error in admin edit:', error.details);
        return res.send("Invalid input: " + error.message);
    }

    try {
        // Update each table if the corresponding ID is provided
        await db.transaction(async (trx) => {
            // Update parent information with encrypted fields
            if (parent_id) {
                await trx('parent_info').where('parentid', parent_id).update({ 
                    parentfirstname: parent_first_name, 
                    parentlastname: parent_last_name, 
                    email: encryptData(email), // Encrypted
                    cellphone: encryptData(phone), // Encrypted
                    waiver: agree ? 'Y' : 'N'
                });
            }
            // Update address with encrypted fields
            if (address_id) {
                await trx('street').where('addressid', address_id).update({ 
                    streetaddress: encryptData(street_address), // Encrypted
                    city: city, 
                    state: state, 
                    zipcode: encryptData(zipcode) // Encrypted
                });
            }
            // Update class information (special requests)
            if (class_id) {
                await trx('class_info').where('classid', class_id).update({ classinformation: special_requests });
            }
            // Update child information
            if (child_id) {
                await trx('child_info').where('childid', child_id).update({ 
                    childfirstname: first_name, 
                    childlastname: last_name, 
                    childage: age 
                });
            }
            // Update main registration record with encrypted fields
            await trx('registrations').where('id', regId).update({ 
                first_name, 
                last_name, 
                email: encryptData(email), // Encrypted
                phone: encryptData(phone), // Encrypted
                birthdate,
                Sessionid: selected_session ? parseInt(selected_session) : null
            });
        });
        console.log(`✓ Admin updated registration: ${regId}`);
        res.redirect('/admin');
    } catch (err) {
        console.error("Update Error:", err);
        res.send("Error updating record");
    }
});

// 4. DELETE - Remove a registration and related data
app.post('/admin/delete/:id', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const regId = req.params.id;

    try {
        // Delete the registration record (cascade delete handles related data)
        await db('registrations').where('id', regId).del();
        res.redirect('/admin');
    } catch (err) {
        console.error("Delete Error:", err);
        res.redirect('/admin');
    }
});

// --- ADMIN REGISTRATION ROUTES (Admin Creating Registrations) ---

// GET: Display registration form for admin to create registrations
// Uses the same form as public registration, but admin can add any sewer
app.get("/admin/register", async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) {
        return res.redirect('/login');
    }

    let sessions = [];
    if (dbConnected) {
        try {
            sessions = await db('Sessions')
                .leftJoin('registrations', 'Sessions.Sessionid', 'registrations.Sessionid')
                .select(
                    'Sessions.*', 
                    db.raw("COUNT(CASE WHEN registrations.status != 'rejected' THEN 1 END) as enrolled_count")
                )
                .groupBy('Sessions.Sessionid')
                .orderBy('startdate', 'asc');
        } catch (err) {
            console.error("Error fetching sessions for admin register:", err);
        }
    }
    res.render("register", { 
        success_message: "", 
        error_message: "", 
        sessions: sessions,
        isAdmin: true
    });
});

// POST: Handle admin registration creation
// Admins can create registrations for new or returning sewers, marks registration as admin-created
app.post("/admin/register", async (req, res) => {
    if (!req.session.user || !req.session.user.is_admin) {
        return res.redirect('/login');
    }

    const { first_name, last_name, birthdate, age, parent_first_name, parent_last_name, email, phone, street_address, city, state, zipcode, special_requests, season, selected_session, user_type, selected_projects } = req.body;

    if (!dbConnected) {
        return res.render("register", { success_message: "", error_message: "Database unavailable.", sessions: [], isAdmin: true });
    }

    // Validate input using Joi schema
    const { error, value } = registrationSchema.validate({
        first_name, last_name, birthdate, age, parent_first_name, parent_last_name,
        email, phone, street_address, city, state, zipcode, special_requests, season, selected_session
    });

    if (error) {
        console.warn('Validation error:', error.details);
        return res.render("register", { 
            success_message: "", 
            error_message: "Invalid input. Please check your data.", 
            sessions: [],
            isAdmin: true
        });
    }

    try {
        // Fetch sessions for the form re-render
        let sessions = [];
        try {
            sessions = await db('Sessions')
                .leftJoin('registrations', 'Sessions.Sessionid', 'registrations.Sessionid')
                .select('Sessions.*', db.raw("COUNT(CASE WHEN registrations.status != 'rejected' THEN 1 END) as enrolled_count"))
                .groupBy('Sessions.Sessionid')
                .orderBy('startdate', 'asc');
        } catch (e) {}

        // CHECK FOR EXACT DUPLICATES - same child, same session, not rejected
        const existingReg = await db('registrations')
            .where('first_name', first_name)
            .where('last_name', last_name)
            .where('birthdate', birthdate)
            .where('Sessionid', parseInt(selected_session) || null)
            .where('status', '!=', 'rejected')
            .first();
        
        if (existingReg) {
            return res.render("register", {
                success_message: "",
                error_message: "This child is already registered for this session. Please select a different session.",
                sessions: sessions,
                isAdmin: true
            });
        }

        // CRITICAL FIX: CHECK SESSION CAPACITY BEFORE REGISTRATION
        if (selected_session) {
            const sessionCapacity = await db('Sessions')
                .where('Sessionid', parseInt(selected_session))
                .select('max_capacity')
                .first();

            if (sessionCapacity?.max_capacity) {
                const enrolledCount = await db('registrations')
                    .where('Sessionid', parseInt(selected_session))
                    .where('status', '!=', 'rejected')
                    .count('id as cnt')
                    .first();

                if ((enrolledCount?.cnt || 0) >= sessionCapacity.max_capacity) {
                    return res.render("register", {
                        success_message: "",
                        error_message: "This session is currently full. Please select a different session.",
                        sessions: sessions,
                        isAdmin: true
                    });
                }
            }
        }

        let sessionDetails = null;
        let parentId = null;
        let registrationId = null;

        await db.transaction(async (trx) => {
            // Insert parent information with encrypted sensitive fields
            const [parentRes] = await trx('parent_info').insert({ 
                parentfirstname: parent_first_name, 
                parentlastname: parent_last_name, 
                parentemail: encryptData(email), // Encrypted
                parentphone: encryptData(phone) // Encrypted
            }).returning('parentid');
            parentId = parentRes?.parentid || parentRes;

            // Insert street address with encrypted fields
            const [streetRes] = await trx('street').insert({ 
                streetaddress: encryptData(street_address), // Encrypted
                city: city, 
                state: state, 
                zipcode: encryptData(zipcode), // Encrypted
                parentid: parentId 
            }).returning('addressid');
            const streetId = streetRes?.addressid || streetRes;

            // Insert class information (special requests)
            const [classRes] = await trx('class_info').insert({ 
                classinformation: special_requests, 
                classdate: new Date() 
            }).returning('classid');
            const classId = classRes?.classid || classRes;

            // Insert child information linked to parent
            const [childRes] = await trx('child_info').insert({ 
                childfirstname: first_name, 
                childlastname: last_name, 
                childage: age ? parseInt(age) : null, 
                parentid: parentId, 
                classid: classId 
            }).returning('childid');
            const childId = childRes?.childid || childRes;

            // Insert registration with pending status (awaiting admin approval)
            const regRes = await trx('registrations').insert({ 
                first_name, 
                last_name, 
                email: encryptData(email), // Encrypted in registrations too
                phone: encryptData(phone), // Encrypted
                birthdate, 
                child_id: childId, 
                street_id: streetId, 
                class_id: classId, 
                Sessionid: selected_session ? parseInt(selected_session) : null,
                created_at: new Date(),
                status: 'pending',
                user_type: user_type || 'new',
                notes: 'Created by admin'
            }).returning('id');
            registrationId = regRes[0];

            // If user_type is "new", automatically assign beginner projects
            if (user_type === 'new') {
                const beginnerProjects = await trx('projects')
                    .where('category', 'Beginner Sewer')
                    .select('id');

                for (const project of beginnerProjects) {
                    await trx('registration_projects').insert({
                        registration_id: registrationId,
                        project_id: project.id
                    });
                }
            } else if (user_type === 'returning' && selected_projects) {
                // If user_type is "returning", save their selected projects
                const projectIds = Array.isArray(selected_projects) 
                    ? selected_projects.map(p => parseInt(p))
                    : selected_projects.split(',').map(p => parseInt(p.trim())).filter(p => !isNaN(p));

                for (const projectId of projectIds) {
                    await trx('registration_projects').insert({
                        registration_id: registrationId,
                        project_id: projectId
                    });
                }
            }

            // Fetch session details for confirmation
            if (selected_session) {
                sessionDetails = await trx('Sessions').where('Sessionid', selected_session).first();
            }
        });

        // Render confirmation 
        res.render("register", {
            success_message: `✅ Registration created successfully for ${first_name} ${last_name}!`,
            error_message: "",
            sessions: sessions,
            isAdmin: true
        });

    } catch (err) {
        console.error("Error in admin registration:", err);
        
        let sessions = [];
        try {
            sessions = await db('Sessions')
                .leftJoin('registrations', 'Sessions.Sessionid', 'registrations.Sessionid')
                .select('Sessions.*', db.raw("COUNT(CASE WHEN registrations.status != 'rejected' THEN 1 END) as enrolled_count"))
                .groupBy('Sessions.Sessionid')
                .orderBy('startdate', 'asc');
        } catch (e) {
            // ignore
        }

        res.render("register", { 
            success_message: "", 
            error_message: "Error saving registration: " + err.message, 
            sessions: sessions,
            isAdmin: true
        });
    }
});

// --- ADMIN SCHEDULE ROUTES (Manage Camp Sessions) ---

// A. GET: Display form to add new session
app.get('/admin/schedule/add', requireAdmin, async (req, res) => {
    try {
        const projects = await db('projects').orderBy('project_name', 'asc');
        res.render('admin_schedule_add', { projects: projects });
    } catch (err) {
        res.send("Error loading projects: " + err.message);
    }
});

// B. POST: Create new session in the database
// Sessions define the camps available for registration
app.post('/admin/schedule/add', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const { Sessionname, Sessiondesc, startdate, enddate, starttime, endtime, numseats, season, max_projects_limit, session_projects } = req.body;

    try {
        // Insert new session record
        const result = await db('Sessions').insert({
            Sessionname,
            Sessiondesc,
            startdate,
            enddate,
            starttime,
            endtime,
            numseats: numseats ? parseInt(numseats) : null,
            season: season || 'Summer',
            max_projects_limit: max_projects_limit ? parseInt(max_projects_limit) : 3
        });

        const sessionId = result[0];

        // Link projects to the session if any were provided
        if (session_projects) {
            const projectIds = session_projects.split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id));
            
            for (let i = 0; i < projectIds.length; i++) {
                await db('event_projects').insert({
                    Sessionid: sessionId,
                    project_id: projectIds[i],
                    display_order: i + 1
                });
            }
        }

        res.redirect('/campschedule');
    } catch (err) {
        console.error("Error adding session:", err);
        res.send("Error adding session: " + err.message);
    }
});

// C. GET: Display form to edit existing session
// Fetches session details and pre-populates the form
app.get('/admin/schedule/edit/:id', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const sessionId = req.params.id;

    try {
        // Fetch the session record by ID
        const session = await db('Sessions').where('Sessionid', sessionId).first();
        if (!session) return res.send("Session not found");
        res.render('admin_schedule_edit', { session });
    } catch (err) {
        console.error("Error fetching session for edit:", err);
        res.redirect('/campschedule');
    }
});

// D. POST: Update existing session
// Modifies session details like name, dates, times, and capacity
app.post('/admin/schedule/edit/:id', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const sessionId = req.params.id;
    const { Sessionname, Sessiondesc, startdate, enddate, starttime, endtime, numseats, season } = req.body;

    try {
        // Update the session record with new information
        await db('Sessions').where('Sessionid', sessionId).update({
            Sessionname,
            Sessiondesc,
            startdate,
            enddate,
            starttime,
            endtime,
            numseats: numseats ? parseInt(numseats) : null,
            season: season || 'Summer'
        });
        res.redirect('/campschedule');
    } catch (err) {
        console.error("Error updating session:", err);
        res.send("Error updating session: " + err.message);
    }
});

// E. POST: Delete session from database
// Removes session and associated registrations may be affected
app.post('/admin/schedule/delete/:id', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const sessionId = req.params.id;

    try {
        // Delete the session record
        await db('Sessions').where('Sessionid', sessionId).del();
        res.redirect('/campschedule');
    } catch (err) {
        console.error("Error deleting session:", err);
        res.send("Error deleting session (it might be linked to registrations): " + err.message);
    }
});

// F. POST: Create a new project with image upload
// Projects are the activities/sewing projects available in sessions
// Disabled: Duplicate route - use the later one at line 1430 instead

// G. POST: Link project to a session
// This creates the relationship between projects and sessions
app.post('/admin/schedule/:sessionid/projects/add', requireAdmin, async (req, res) => {
    try {
        const { sessionid } = req.params;
        const { project_id } = req.body;

        if (!project_id) {
            return res.status(400).json({ error: 'Project ID is required' });
        }

        // Check if project already linked to session
        const existing = await db('event_projects')
            .where('Sessionid', sessionid)
            .where('project_id', project_id)
            .first();

        if (existing) {
            return res.json({ success: true, message: 'Project already linked to session' });
        }

        // Get max display_order for this session
        const maxOrder = await db('event_projects')
            .where('Sessionid', sessionid)
            .max('display_order as max_order')
            .first();
        
        const nextOrder = (maxOrder && maxOrder.max_order) ? maxOrder.max_order + 1 : 1;

        // Insert the link
        await db('event_projects').insert({
            Sessionid: sessionid,
            project_id: project_id,
            display_order: nextOrder
        });

        res.json({ success: true, message: 'Project linked to session' });
    } catch (err) {
        console.error("Error linking project:", err);
        res.status(500).json({ error: 'Error linking project: ' + err.message });
    }
});

// ========== NEW FEATURE ROUTES (Features 1-4) ==========

// --- FEATURE 1: HOMEPAGE GALLERY MANAGEMENT ---

// GET: Fetch all homepage images (for rendering on homepage)
app.get('/api/homepage-images', apiLimiter, async (req, res) => {
    try {
        const images = await db('homepage_images').orderBy('display_order', 'asc');
        res.json(images);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET: Admin page to edit homepage gallery
app.get('/admin/homepage', async (req, res) => {
    try {
        if (!req.session.user || !req.session.user.is_admin) {
            return res.redirect('/login');
        }
        const images = await db('homepage_images').orderBy('display_order', 'asc');
        res.render('admin_homepage', { images: images });
    } catch (err) {
        res.send("Error loading homepage editor: " + err.message);
    }
});

// POST: Upload new homepage image
app.post('/admin/homepage/upload', uploadLimiter, requireAdmin, upload.single('image'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }
        
        // Get the max display_order and increment
        const maxOrder = await db('homepage_images').max('display_order as max_order').first();
        const nextOrder = (maxOrder && maxOrder.max_order) ? maxOrder.max_order + 1 : 1;
        
        const imagePath = req.file.filename; // Store only filename, /images is served statically
        const result = await db('homepage_images').insert({
            image_path: imagePath,
            display_order: nextOrder,
            alt_text: req.body.alt_text || 'Gallery image'
        });
        
        res.json({ 
            success: true,
            id: result[0],
            image_path: imagePath,
            display_order: nextOrder
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE: Remove homepage image
app.post('/admin/homepage/delete/:id', requireAdmin, async (req, res) => {
    try {
        const image = await db('homepage_images').where('id', req.params.id).first();
        if (!image) {
            return res.status(404).json({ error: 'Image not found' });
        }
        
        // Delete file from filesystem
        const filePath = path.join(imagesDir, image.image_path);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
        
        // Delete from database
        await db('homepage_images').where('id', req.params.id).del();
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT: Reorder homepage images
app.post('/admin/homepage/reorder', requireAdmin, async (req, res) => {
    try {
        const { ordered_ids } = req.body; // Array of image IDs in new order
        
        // Update display_order for each image
        for (let i = 0; i < ordered_ids.length; i++) {
            await db('homepage_images').where('id', ordered_ids[i]).update({
                display_order: i + 1,
                updated_at: db.fn.now()
            });
        }
        
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- FEATURE 2: PROJECT CREATION AND MANAGEMENT ---

// GET: Admin projects management page
app.get('/admin/projects', requireAdmin, async (req, res) => {
    try {
        const projects = await db('projects').orderBy('created_at', 'desc');
        res.render('admin_projects', { projects: projects, csrfToken: req.csrfToken() });
    } catch (err) {
        res.send("Error loading projects: " + err.message);
    }
});

// POST: Create new project
app.post('/admin/projects/create', uploadLimiter, requireAdmin, uploadProjectFields, validateImageDimensions, async (req, res) => {
    try {
        // Find the image file - it comes in as 'image' not 'project_image'
        const projectImageFile = req.files?.find(f => f.fieldname === 'image' || f.fieldname === 'project_image');
        
        if (!projectImageFile) {
            return res.status(400).json({ error: 'Project image is required' });
        }
        
        const { project_name, category, description } = req.body;
        
        if (!project_name || !category) {
            return res.status(400).json({ error: 'Project name and category are required' });
        }
        
        const result = await db('projects').insert({
            project_name: project_name,
            image_path: projectImageFile.filename,
            category: category,
            description: description || ''
        });
        
        res.json({
            success: true,
            id: result[0],
            project_name: project_name,
            image_path: projectImageFile.filename,
            category: category
        });
    } catch (err) {
        console.error('Project creation error:', err);
        res.status(500).json({ error: err.message || 'Error creating project' });
    }
});

// DELETE: Remove project
app.post('/admin/projects/delete/:id', requireAdmin, async (req, res) => {
    try {
        const project = await db('projects').where('id', req.params.id).first();
        if (!project) {
            return res.status(404).json({ error: 'Project not found' });
        }
        
        // Delete file from filesystem
        const filePath = path.join(imagesDir, project.image_path);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
        
        // Delete all event_projects and registration_projects linked to this project
        await db('registration_projects').where('project_id', req.params.id).del();
        await db('event_projects').where('project_id', req.params.id).del();
        
        // Delete the project
        await db('projects').where('id', req.params.id).del();
        
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- FEATURE 2: LINK PROJECTS TO EVENTS ---

// GET: Manage projects for a specific session/event
app.get('/admin/schedule/projects/:sessionid', requireAdmin, async (req, res) => {
    try {
        const session = await db('Sessions').where('Sessionid', req.params.sessionid).first();
        if (!session) {
            return res.status(404).send('Session not found');
        }
        
        const projects = await db('projects');
        const linkedProjects = await db('event_projects')
            .where('Sessionid', req.params.sessionid)
            .orderBy('display_order', 'asc');
        
        res.render('admin_session_projects', {
            session: session,
            projects: projects,
            linkedProjects: linkedProjects
        });
    } catch (err) {
        res.send("Error loading session projects: " + err.message);
    }
});

// POST: Add project to event
app.post('/admin/schedule/projects/:sessionid/add', requireAdmin, async (req, res) => {
    try {
        const { project_id } = req.body;
        
        // Get max display_order
        const maxOrder = await db('event_projects')
            .where('Sessionid', req.params.sessionid)
            .max('display_order as max_order')
            .first();
        const nextOrder = (maxOrder && maxOrder.max_order) ? maxOrder.max_order + 1 : 1;
        
        await db('event_projects').insert({
            Sessionid: req.params.sessionid,
            project_id: project_id,
            display_order: nextOrder
        });
        
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST: Remove project from event
app.post('/admin/schedule/projects/:sessionid/remove/:project_id', requireAdmin, async (req, res) => {
    try {
        await db('event_projects')
            .where('Sessionid', req.params.sessionid)
            .where('project_id', req.params.project_id)
            .del();
        
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST: Update max project limit for session
app.post('/admin/schedule/:sessionid/max-projects', requireAdmin, async (req, res) => {
    try {
        const { max_projects_limit } = req.body;
        
        await db('Sessions').where('Sessionid', req.params.sessionid).update({
            max_projects_limit: max_projects_limit
        });
        
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- FEATURE 3 & 4: REGISTRATION FLOW WITH PROJECTS ---

// GET: Fetch projects available for a session (API endpoint for registration page)
app.get('/api/session/:sessionid/projects', apiLimiter, async (req, res) => {
    try {
        const session = await db('Sessions').where('Sessionid', req.params.sessionid).first();
        
        if (!session) {
            return res.status(404).json({ error: 'Session not found' });
        }
        
        const eventProjects = await db('event_projects')
            .where('Sessionid', req.params.sessionid)
            .orderBy('display_order', 'asc')
            .select('project_id');
        
        const projectIds = eventProjects.map(ep => ep.project_id);
        
        if (projectIds.length === 0) {
            return res.json({
                projects: [],
                beginner_projects: [],
                returning_projects: [],
                max_projects_limit: session.max_projects_limit || 3,
                startdate: session.startdate,
                enddate: session.enddate,
                Sessionname: session.Sessionname
            });
        }
        
        const projects = await db('projects')
            .whereIn('id', projectIds)
            .orderBy('category', 'asc');
        
        res.json({
            projects: projects,
            max_projects_limit: session.max_projects_limit || 3,
            beginner_projects: projects.filter(p => p.category === 'Beginner Sewer'),
            returning_projects: projects.filter(p => p.category === 'Returning Sewer'),
            startdate: session.startdate,
            enddate: session.enddate,
            Sessionname: session.Sessionname
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST: Updated registration route - now saves user_type and selected projects
// This handles the conditional registration flow for new vs returning sewers
app.post("/register", registrationLimiter, async (req, res) => {
    const { first_name, last_name, birthdate, age, parent_first_name, parent_last_name, email, phone, street_address, city, state, zipcode, special_requests, season, selected_session, user_type, selected_projects } = req.body;

    if (!dbConnected) {
        return res.render("register", { success_message: "", error_message: "Database unavailable.", sessions: [], isAdmin: false });
    }

    // Validate input using Joi schema
    const { error, value } = registrationSchema.validate({
        first_name, last_name, birthdate, age, parent_first_name, parent_last_name,
        email, phone, street_address, city, state, zipcode, special_requests, season, selected_session
    });

    if (error) {
        console.warn('Validation error:', error.details);
        return res.render("register", { 
            success_message: "", 
            error_message: "Invalid input. Please check your data.", 
            sessions: [],
            isAdmin: false
        });
    }

    try {
        // CHECK FOR EXACT DUPLICATES - same child, same session, not rejected
        const existingReg = await db('registrations')
            .where('first_name', first_name)
            .where('last_name', last_name)
            .where('birthdate', birthdate)
            .where('Sessionid', parseInt(selected_session) || null)
            .where('status', '!=', 'rejected')
            .first();
        
        if (existingReg) {
            // Fetch sessions for the form re-render
            let sessions = [];
            try {
                sessions = await db('Sessions')
                    .leftJoin('registrations', 'Sessions.Sessionid', 'registrations.Sessionid')
                    .select('Sessions.*', db.raw("COUNT(CASE WHEN registrations.status != 'rejected' THEN 1 END) as enrolled_count"))
                    .groupBy('Sessions.Sessionid')
                    .orderBy('startdate', 'asc');
            } catch(e) {}
            
            return res.render("register", {
                success_message: "",
                error_message: "This child is already registered for this session. Please select a different session or contact us if you need to modify an existing registration.",
                sessions: sessions,
                isAdmin: false
            });
        }

        // CRITICAL FIX: CHECK SESSION CAPACITY BEFORE REGISTRATION
        if (selected_session) {
            const sessionCapacity = await db('Sessions')
                .where('Sessionid', parseInt(selected_session))
                .select('max_capacity')
                .first();

            if (sessionCapacity?.max_capacity) {
                const enrolledCount = await db('registrations')
                    .where('Sessionid', parseInt(selected_session))
                    .where('status', '!=', 'rejected')
                    .count('id as cnt')
                    .first();

                if ((enrolledCount?.cnt || 0) >= sessionCapacity.max_capacity) {
                    // Fetch sessions for form re-render
                    let sessions = [];
                    try {
                        sessions = await db('Sessions')
                            .leftJoin('registrations', 'Sessions.Sessionid', 'registrations.Sessionid')
                            .select('Sessions.*', db.raw("COUNT(CASE WHEN registrations.status != 'rejected' THEN 1 END) as enrolled_count"))
                            .groupBy('Sessions.Sessionid')
                            .orderBy('startdate', 'asc');
                    } catch(e) {}

                    return res.render("register", {
                        success_message: "",
                        error_message: "This session is currently full. Please select a different session.",
                        sessions: sessions,
                        isAdmin: false
                    });
                }
            }
        }
        
        let sessionDetails = null;
        let registrationId = null;
        
        await db.transaction(async (trx) => {
            // Insert parent information with encrypted sensitive fields
            const [parentRes] = await trx('parent_info').insert({ 
                parentfirstname: parent_first_name, 
                parentlastname: parent_last_name, 
                email: encryptData(email), // Encrypted
                cellphone: encryptData(phone), // Encrypted
                waiver: 'Y' 
            }).returning('parentid');
            const parentId = parentRes?.parentid || parentRes;

            // Insert street address with encrypted fields
            const [streetRes] = await trx('street').insert({ 
                streetaddress: encryptData(street_address), // Encrypted
                city: city, 
                state: state, 
                zipcode: encryptData(zipcode), // Encrypted
                parentid: parentId 
            }).returning('addressid');
            const streetId = streetRes?.addressid || streetRes;

            // Insert class information (special requests)
            const [classRes] = await trx('class_info').insert({ 
                classinformation: special_requests, 
                classdate: new Date() 
            }).returning('classid');
            const classId = classRes?.classid || classRes;

            // Insert child information linked to parent
            const [childRes] = await trx('child_info').insert({ 
                childfirstname: first_name, 
                childlastname: last_name, 
                childage: age ? parseInt(age) : null, 
                parentid: parentId, 
                classid: classId 
            }).returning('childid');
            const childId = childRes?.childid || childRes;

            // Insert registration with pending status (awaiting admin approval)
            // NEW: Add user_type field to store 'new' or 'returning' sewer designation
            const [regRes] = await trx('registrations').insert({ 
                first_name, 
                last_name, 
                email: encryptData(email), // Encrypted in registrations too
                phone: encryptData(phone), // Encrypted
                birthdate, 
                child_id: childId, 
                street_id: streetId, 
                class_id: classId, 
                Sessionid: selected_session ? parseInt(selected_session) : null,
                user_type: user_type || 'new', // Store user type: 'new' or 'returning'
                created_at: new Date(),
                status: 'pending'
            }).returning('id');
            registrationId = regRes?.id || regRes;

            // --- NEW: HANDLE PROJECT SELECTION ---
            // If user_type is "new", automatically assign beginner projects for THIS SESSION
            if (user_type === 'new') {
                const beginnerProjects = await trx('projects')
                    .innerJoin('event_projects', 'projects.id', 'event_projects.project_id')
                    .where('event_projects.Sessionid', selected_session)
                    .where('projects.category', 'Beginner Sewer')
                    .select('projects.id')
                    .distinct();

                const projectIds = beginnerProjects.map(p => p.id);
                const uniqueProjectIds = [...new Set(projectIds)]; // Remove any duplicates

                for (const projectId of uniqueProjectIds) {
                    // Check if this project is already linked to this registration
                    const existing = await trx('registration_projects')
                        .where('registration_id', registrationId)
                        .where('project_id', projectId)
                        .first();
                    
                    if (!existing) {
                        await trx('registration_projects').insert({
                            registration_id: registrationId,
                            project_id: projectId
                        });
                    }
                }
            } else if (user_type === 'returning' && selected_projects) {
                // If user_type is "returning", save their selected projects
                const projectIds = Array.isArray(selected_projects) 
                    ? selected_projects.map(p => parseInt(p))
                    : selected_projects.split(',').map(p => parseInt(p.trim())).filter(p => !isNaN(p));

                const uniqueProjectIds = [...new Set(projectIds)]; // Remove any duplicates

                for (const projectId of uniqueProjectIds) {
                    // Check if this project is already linked to this registration
                    const existing = await trx('registration_projects')
                        .where('registration_id', registrationId)
                        .where('project_id', projectId)
                        .first();
                    
                    if (!existing) {
                        await trx('registration_projects').insert({
                            registration_id: registrationId,
                            project_id: projectId
                        });
                    }
                }
            }

            // --- SEND NOTIFICATION EMAILS ---
            if (selected_session) {
                // Fetch session details for email
                sessionDetails = await trx('Sessions').where('Sessionid', selected_session).first();
                if (sessionDetails) {
                    const sessionStr = `${sessionDetails.Sessionname} (${new Date(sessionDetails.startdate).toLocaleDateString()} - ${new Date(sessionDetails.enddate).toLocaleDateString()})`;

                    // Helper to convert 24-hour time to 12-hour format
                    const formatTime = (t) => {
                        if (!t) return '';
                        let [hours, minutes] = t.split(':');
                        hours = parseInt(hours);
                        const ampm = hours >= 12 ? 'PM' : 'AM';
                        hours = hours % 12;
                        hours = hours ? hours : 12;
                        return `${hours}:${minutes}${ampm}`;
                    };
                    const timeStr = `${formatTime(sessionDetails.starttime)} - ${formatTime(sessionDetails.endtime)}`;

                    // Determine if this is a one-day class or multi-day camp
                    const startDate = new Date(sessionDetails.startdate);
                    const endDate = new Date(sessionDetails.enddate);
                    const dayDifference = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24));
                    const isCamp = dayDifference > 0; // Multi-day camp
                    const programType = isCamp ? 'sewing camp' : 'sewing class';
                    const programTypeCapital = isCamp ? 'Sewing Camp' : 'Sewing Class';

                    // Email to Parent - confirmation of registration received with session details (from Jennifer)
                    const parentMsg = `Hello ${parent_first_name}!\n\nThank you so much for registering ${first_name} ${last_name} for my ${programType}! I'm thrilled to have them join us.\n\nI've received your registration for ${sessionDetails.Sessionname} (${timeStr} daily, ${sessionStr}). Your spot is temporarily reserved pending payment. Once payment is received or a payment arrangement is finalized, your registration will be officially confirmed and your spot permanently reserved.\n\nI'll be in touch soon with next steps!\n\nWarm regards,\nJennifer\n\n---\nContact Information:\nEmail: jensafsten@gmail.com\nPhone: (301)-514-3887`;
                    sendEmail(email, `Registration Received - ${programTypeCapital}`, parentMsg);

                    // Email to Admin (Jennifer) - notify about new pending registration with special requests
                    const specialRequestsText = special_requests ? `\n\nParent Requests/Notes: ${special_requests}` : '';
                    const adminMsg = `You have a new participant in the queue awaiting your approval for ${sessionStr}.\n\nChild: ${first_name} ${last_name}\nParent: ${parent_first_name} ${parent_last_name}\nEmail: ${email}\nPhone: ${phone}${specialRequestsText}`;
                    sendEmail(ADMIN_EMAIL, "New Participant in Queue", adminMsg);
                }
            }
        });
        
        // Render confirmation page with session details
        res.render("registration_complete", { 
            child_name: first_name,
            session_name: sessionDetails?.Sessionname || 'Your selected session',
            session_time: sessionDetails ? (() => {
                const formatTime = (t) => {
                    if (!t) return '';
                    let [hours, minutes] = t.split(':');
                    hours = parseInt(hours);
                    const ampm = hours >= 12 ? 'PM' : 'AM';
                    hours = hours % 12;
                    hours = hours ? hours : 12;
                    return `${hours}:${minutes}${ampm}`;
                };
                return `${formatTime(sessionDetails.starttime)} - ${formatTime(sessionDetails.endtime)}`;
            })() : '',
            session_dates: sessionDetails ? `${new Date(sessionDetails.startdate).toLocaleDateString()} - ${new Date(sessionDetails.enddate).toLocaleDateString()}` : ''
        });

    } catch (err) {
        console.error("Registration error:", err);
        let sessions = [];
        try { 
            sessions = await db('Sessions')
                .leftJoin('registrations', 'Sessions.Sessionid', 'registrations.Sessionid')
                .select('Sessions.*', db.raw("COUNT(CASE WHEN registrations.status != 'rejected' THEN 1 END) as enrolled_count"))
                .groupBy('Sessions.Sessionid')
                .orderBy('startdate', 'asc');
        } catch(e){}
        
        res.render("register", { success_message: "", error_message: "Error saving registration.", sessions: sessions, isAdmin: false });
    }
});

// --- ERROR HANDLING MIDDLEWARE ---
// Handle CSRF errors gracefully for AJAX requests
app.use((err, req, res, next) => {
    if (err.code === 'EBADCSRFTOKEN') {
        // CSRF token errors - check if it's an API request
        if (req.path.startsWith('/admin/') && (req.is('json') || req.xhr)) {
            return res.status(403).json({ error: 'Invalid CSRF token' });
        }
        // For regular form submissions, render error page
        return res.status(403).send('Invalid CSRF token');
    }
    // Pass other errors to Express default error handler
    next(err);
});

// --- SERVER STARTUP ---
// Initialize database first, then start the Express server on the configured port
const port = process.env.PORT || 3000;

initializeDatabase().then(() => {
    app.listen(port, () => console.log(`Server running on port:${port}`));
}).catch(err => {
    console.error('Failed to start server:', err);
    process.exit(1);
});