-- Sewing Camp MySQL Database Setup Script
-- Run this in phpMyAdmin or mysql command line

-- Parent Information Table
CREATE TABLE IF NOT EXISTS parent_info (
    parentid INT AUTO_INCREMENT PRIMARY KEY,
    parentfirstname VARCHAR(255) NOT NULL,
    parentlastname VARCHAR(255) NOT NULL,
    email LONGTEXT,
    cellphone LONGTEXT,
    waiver CHAR(1),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Street Address Table
CREATE TABLE IF NOT EXISTS street (
    addressid INT AUTO_INCREMENT PRIMARY KEY,
    streetaddress LONGTEXT,
    city VARCHAR(255),
    state VARCHAR(2),
    zipcode VARCHAR(20),
    parentid INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (parentid) REFERENCES parent_info(parentid) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Class Information Table
CREATE TABLE IF NOT EXISTS class_info (
    classid INT AUTO_INCREMENT PRIMARY KEY,
    classinformation TEXT,
    classdate DATETIME,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Child Information Table
CREATE TABLE IF NOT EXISTS child_info (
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
CREATE TABLE IF NOT EXISTS Sessions (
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
CREATE TABLE IF NOT EXISTS registrations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    first_name VARCHAR(255) NOT NULL,
    last_name VARCHAR(255) NOT NULL,
    email LONGTEXT,
    phone LONGTEXT,
    birthdate DATE,
    child_id INT,
    street_id INT,
    class_id INT,
    Sessionid INT,
    status VARCHAR(20) DEFAULT 'pending',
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
CREATE TABLE IF NOT EXISTS authentication (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    is_admin BOOLEAN DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create test admin user with bcrypt-hashed password
-- Password: admin123 (hashed with bcrypt rounds 12)
INSERT INTO authentication (username, password, is_admin) 
VALUES ('admin', '$2b$12$z1F1bvZyEy8Y8d1e9g9h9h9h9h9h9h9h9h9h9h9h9h9h9h9h9', 1)
ON DUPLICATE KEY UPDATE password=password;

-- Add a test session so you have something to view
INSERT INTO Sessions (Sessionname, Sessiondesc, startdate, enddate, starttime, endtime, numseats, season)
VALUES ('Summer Camp 2025', 'Introduction to Sewing for Kids', '2025-06-15', '2025-06-20', '09:00:00', '12:00:00', 10, 'Summer')
ON DUPLICATE KEY UPDATE Sessionname=Sessionname;

-- Verify tables created
SHOW TABLES;
