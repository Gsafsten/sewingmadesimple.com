// SQLite table creation for local development
// This file is required by app.js when using SQLite

module.exports = async function setupSQLite(db) {
    try {
        // Parent Information Table
        await db.schema.createTable('parent_info', (table) => {
            table.increments('parentid').primary();
            table.string('parentfirstname', 255).notNullable();
            table.string('parentlastname', 255).notNullable();
            table.text('email');
            table.text('cellphone');
            table.string('waiver', 1);
            table.timestamp('created_at').defaultTo(db.fn.now());
        });

        // Street Address Table
        await db.schema.createTable('street', (table) => {
            table.increments('addressid').primary();
            table.text('streetaddress');
            table.string('city', 255);
            table.string('state', 2);
            table.string('zipcode', 20);
            table.integer('parentid');
            table.timestamp('created_at').defaultTo(db.fn.now());
            table.foreign('parentid').references('parentid').inTable('parent_info').onDelete('CASCADE');
        });

        // Class Information Table
        await db.schema.createTable('class_info', (table) => {
            table.increments('classid').primary();
            table.text('classinformation');
            table.dateTime('classdate');
            table.timestamp('created_at').defaultTo(db.fn.now());
        });

        // Child Information Table
        await db.schema.createTable('child_info', (table) => {
            table.increments('childid').primary();
            table.string('childfirstname', 255).notNullable();
            table.string('childlastname', 255).notNullable();
            table.integer('childage');
            table.integer('parentid');
            table.integer('classid');
            table.timestamp('created_at').defaultTo(db.fn.now());
            table.foreign('parentid').references('parentid').inTable('parent_info').onDelete('CASCADE');
            table.foreign('classid').references('classid').inTable('class_info').onDelete('SET NULL');
        });

        // Sessions Table
        await db.schema.createTable('Sessions', (table) => {
            table.increments('Sessionid').primary();
            table.string('Sessionname', 255).notNullable();
            table.text('Sessiondesc');
            table.date('startdate');
            table.date('enddate');
            table.time('starttime');
            table.time('endtime');
            table.integer('numseats');
            table.string('season', 50);
            table.integer('max_projects_limit').defaultTo(3);
            table.integer('enrolled_count').defaultTo(0);
            table.timestamp('created_at').defaultTo(db.fn.now());
        });

        // Registrations Table
        await db.schema.createTable('registrations', (table) => {
            table.increments('id').primary();
            table.string('first_name', 255).notNullable();
            table.string('last_name', 255).notNullable();
            table.text('email');
            table.text('phone');
            table.date('birthdate');
            table.integer('child_id');
            table.integer('street_id');
            table.integer('class_id');
            table.integer('Sessionid');
            table.string('status', 20).defaultTo('pending');
            table.string('user_type', 20).defaultTo('new'); // 'new' or 'returning'
            table.text('notes');
            table.timestamp('created_at').defaultTo(db.fn.now());
            table.foreign('child_id').references('childid').inTable('child_info').onDelete('CASCADE');
            table.foreign('street_id').references('addressid').inTable('street').onDelete('CASCADE');
            table.foreign('class_id').references('classid').inTable('class_info').onDelete('SET NULL');
            table.foreign('Sessionid').references('Sessionid').inTable('Sessions').onDelete('SET NULL');
            table.index('status');
            table.index('created_at');
        });

        // Authentication Table
        await db.schema.createTable('authentication', (table) => {
            table.increments('id').primary();
            table.string('username', 255).unique().notNullable();
            table.string('password', 255).notNullable();
            table.boolean('is_admin').defaultTo(1);
            table.timestamp('created_at').defaultTo(db.fn.now());
        });

        console.log('✓ New feature tables created successfully');
    } catch (e) {
        // Tables may already exist, continue
    }

    // Create new feature tables if they don't exist (separate from old table creation)
    try {
        const hasHomepageImages = await db.schema.hasTable('homepage_images');
        if (!hasHomepageImages) {
            await db.schema.createTable('homepage_images', (table) => {
                table.increments('id').primary();
                table.string('image_path', 500).notNullable();
                table.integer('display_order').defaultTo(0);
                table.text('alt_text').nullable();
                table.timestamp('created_at').defaultTo(db.fn.now());
                table.timestamp('updated_at').defaultTo(db.fn.now());
            });
            console.log('✓ Created homepage_images table');
        }
    } catch (e) {
        console.warn('Could not create homepage_images table:', e.message);
    }

    try {
        const hasProjects = await db.schema.hasTable('projects');
        if (!hasProjects) {
            await db.schema.createTable('projects', (table) => {
                table.increments('id').primary();
                table.string('project_name', 255).notNullable();
                table.string('image_path', 500).notNullable();
                table.enum('category', ['Beginner Sewer', 'Returning Sewer']).notNullable();
                table.text('description').nullable();
                table.timestamp('created_at').defaultTo(db.fn.now());
                table.timestamp('updated_at').defaultTo(db.fn.now());
            });
            console.log('✓ Created projects table');
        }
    } catch (e) {
        console.warn('Could not create projects table:', e.message);
    }

    try {
        const hasEventProjects = await db.schema.hasTable('event_projects');
        if (!hasEventProjects) {
            await db.schema.createTable('event_projects', (table) => {
                table.increments('id').primary();
                table.integer('Sessionid').notNullable();
                table.integer('project_id').notNullable();
                table.integer('display_order').defaultTo(0);
                table.timestamp('created_at').defaultTo(db.fn.now());
                table.foreign('Sessionid').references('Sessionid').inTable('Sessions').onDelete('CASCADE');
                table.foreign('project_id').references('id').inTable('projects').onDelete('CASCADE');
                table.unique(['Sessionid', 'project_id']);
            });
            console.log('✓ Created event_projects table');
        }
    } catch (e) {
        console.warn('Could not create event_projects table:', e.message);
    }

    try {
        const hasRegistrationProjects = await db.schema.hasTable('registration_projects');
        if (!hasRegistrationProjects) {
            await db.schema.createTable('registration_projects', (table) => {
                table.increments('id').primary();
                table.integer('registration_id').notNullable();
                table.integer('project_id').notNullable();
                table.timestamp('created_at').defaultTo(db.fn.now());
                table.foreign('registration_id').references('id').inTable('registrations').onDelete('CASCADE');
                table.foreign('project_id').references('id').inTable('projects').onDelete('CASCADE');
                table.unique(['registration_id', 'project_id']);
            });
            console.log('✓ Created registration_projects table');
        }
    } catch (e) {
        console.warn('Could not create registration_projects table:', e.message);
    }

    try {
        const hasMailingLists = await db.schema.hasTable('mailing_lists');
        if (!hasMailingLists) {
            await db.schema.createTable('mailing_lists', (table) => {
                table.increments('id').primary();
                table.string('name', 255).notNullable().unique();
                table.text('description').nullable();
                table.timestamp('created_at').defaultTo(db.fn.now());
                table.timestamp('updated_at').defaultTo(db.fn.now());
            });
            console.log('✓ Created mailing_lists table');
        }
    } catch (e) {
        console.warn('Could not create mailing_lists table:', e.message);
    }

    try {
        const hasMailingListEmails = await db.schema.hasTable('mailing_list_emails');
        if (!hasMailingListEmails) {
            await db.schema.createTable('mailing_list_emails', (table) => {
                table.increments('id').primary();
                table.integer('mailing_list_id').notNullable();
                table.text('email').notNullable();
                table.timestamp('added_at').defaultTo(db.fn.now());
                table.foreign('mailing_list_id').references('id').inTable('mailing_lists').onDelete('CASCADE');
                table.unique(['mailing_list_id', 'email']);
            });
            console.log('✓ Created mailing_list_emails table');
        }
    } catch (e) {
        console.warn('Could not create mailing_list_emails table:', e.message);
    }

    try {

        // Insert default admin user
        // Password: admin123 (bcrypt hashed)
        const bcrypt = require('bcryptjs');
        const hashedPassword = await bcrypt.hash('admin123', 10);
        
        await db('authentication').insert({
            username: 'admin',
            password: hashedPassword,
            is_admin: 1
        }).catch(() => {
            // Ignore if already exists
        });

        // Insert test session
        await db('Sessions').insert({
            Sessionname: 'Summer Camp 2025',
            Sessiondesc: 'Introduction to Sewing for Kids',
            startdate: '2025-06-15',
            enddate: '2025-06-20',
            starttime: '09:00:00',
            endtime: '12:00:00',
            numseats: 10,
            season: 'Summer',
            max_projects_limit: 3
        }).catch(() => {
            // Ignore if already exists
        });

        // Insert sample homepage images - ONLY if they don't already exist
        // Check if images have already been inserted to prevent duplicates
        const imageCount = await db('homepage_images').count('* as count').first();
        if (imageCount.count === 0) {
            await db('homepage_images').insert([
                // First Summer Sewer Projects (Beginner)
                { image_path: 'Pillowcase.gif', display_order: 1, alt_text: 'Pillow Case (Day 1)' },
                { image_path: 'Patchwork Pillow.jpg', display_order: 2, alt_text: 'Patchwork Pillow (Day 2)' },
                { image_path: 'Beach bag.gif', display_order: 3, alt_text: 'Beach Bag / Pillow Case (Day 3)' },
                { image_path: 'PJ Pants.gif', display_order: 4, alt_text: 'PJ Pants / Capris (Day 4 & 5)' },
                // Returning Sewer Projects - Row 1 (Bags and purses)
                { image_path: 'Favorite Team Bag.gif', display_order: 5, alt_text: 'Favorite Team Bag' },
                { image_path: 'Sports Bag.jpg', display_order: 6, alt_text: 'Sports Bag' },
                { image_path: 'SleepOver Bag.gif', display_order: 7, alt_text: 'Sleep Over Bag' },
                // Row 2 - Bags and purses
                { image_path: 'Sling Bag.gif', display_order: 8, alt_text: 'Sling Bag' },
                { image_path: 'Ella\'s Purse.gif', display_order: 9, alt_text: 'Ella\'s Purse' },
                { image_path: 'Simple Purse.gif', display_order: 10, alt_text: 'Simple Purse' },
                { image_path: 'Two Tone Tote Bag.jpg', display_order: 11, alt_text: 'Two Tone Tote Bag' },
                // Row 3 - Advanced bags
                { image_path: 'Owl Purse.jpg', display_order: 12, alt_text: 'Owl Purse' },
                { image_path: 'Crossover Purse.gif', display_order: 13, alt_text: 'Crossover Purse' },
                { image_path: 'Duffle Bag.jpg', display_order: 14, alt_text: 'Duffle Bag' },
                { image_path: 'Zipper Pouch.jpg', display_order: 15, alt_text: 'Zipper Pouch' },
                // Row 4 - Backpacks
                { image_path: 'Cinch Backpack.jpg', display_order: 16, alt_text: 'Cinch Backpack' },
                { image_path: 'Library Bag.png', display_order: 17, alt_text: 'Library Bag' },
                { image_path: 'Vera Bradley Bag.jpg', display_order: 18, alt_text: 'Vera Bradley Bag' },
                { image_path: 'Quilted Charm Bag.png', display_order: 19, alt_text: 'Quilted Charm Bag' },
                // Row 5 - More bags and accessories
                { image_path: 'Large Zipper Bag.png', display_order: 20, alt_text: 'Large Zipper Bag' },
                { image_path: 'Drawstring Backpack.gif', display_order: 21, alt_text: 'Drawstring Backpack' },
                { image_path: 'Chloe\'s Purse.png', display_order: 22, alt_text: 'Chloe\'s Purse' },
                { image_path: 'Flat Bottom Zipper Bag.jpg', display_order: 23, alt_text: 'Flat Bottom Zipper Bag' },
                // Row 6 - Specialty bags
                { image_path: 'Confetti Vinyl Bag.jpg', display_order: 24, alt_text: 'Confetti Vinyl Bag' },
                { image_path: 'Cross Body Bag.png', display_order: 25, alt_text: 'Cross Body Bag' },
                { image_path: 'Easy Zipper Purse.jpg', display_order: 26, alt_text: 'Easy Zipper Purse' },
                { image_path: 'Beach Towel Pants for Swimmers.jpg', display_order: 27, alt_text: 'Beach Towel Pants for Swimmers' },
                // Row 7 - Clothing (skirts)
                { image_path: 'Jr Misses Ditsy Skirt.png', display_order: 28, alt_text: 'Jr Misses Ditsy Skirt' },
                { image_path: 'Sweatshirt and Shorts.jpg', display_order: 29, alt_text: 'Sweatshirt and Shorts' },
                { image_path: 'Misses Summer Skirts.jpg', display_order: 30, alt_text: 'Misses Summer Skirts' },
                { image_path: 'PJ Shorts.png', display_order: 31, alt_text: 'PJ Shorts' },
            // Row 8 - Clothing (bottoms)
            { image_path: 'PJ Capris.gif', display_order: 32, alt_text: 'PJ Capris' },
            { image_path: 'PJ Long Pants.gif', display_order: 33, alt_text: 'PJ Long Pants' },
            { image_path: 'Children\'s Girls Top With Sleeves.jpg', display_order: 34, alt_text: 'Children\'s Girls Top With Sleeves' },
            { image_path: 'Jr Misses Pocket Skirt.gif', display_order: 35, alt_text: 'Jr/Misses Pocket Skirt' },
            // Row 9 - More clothing
            { image_path: 'Modern Elastic Skirt.gif', display_order: 36, alt_text: 'Modern Elastic Skirt' },
            { image_path: 'Straight Skirt.gif', display_order: 37, alt_text: 'Straight Skirt' },
            { image_path: 'Fleece Robes.jpg', display_order: 38, alt_text: 'Fleece Robes' },
            { image_path: 'Capri Joggers.jpg', display_order: 39, alt_text: 'Capri Joggers' },
            // Row 10 - Children's clothing
            { image_path: 'Childrens Joggers.png', display_order: 40, alt_text: 'Childrens Joggers' },
            { image_path: 'Fleece Zip Up Onesie.gif', display_order: 41, alt_text: 'Fleece Zip Up Onesie' },
            { image_path: 'Girls and Juniors Skirts.jpg', display_order: 42, alt_text: 'Girls and Juniors Skirts' },
            { image_path: 'Children\'s Summer Top.jpg', display_order: 43, alt_text: 'Children\'s Summer Top' },
            // Row 11 - Lounge wear and skirts
            { image_path: 'Children Adult Lounge Pants.jpg', display_order: 44, alt_text: 'Children Adult Lounge Pants' },
            { image_path: 'Children\'s Maxi Skirt.jpg', display_order: 45, alt_text: 'Children\'s Maxi Skirt' },
            { image_path: 'Jr Misses Long Maxi Skirt.gif', display_order: 46, alt_text: 'Jr Misses Long Maxi Skirt' },
            { image_path: 'Fleece Sweatshirt.gif', display_order: 47, alt_text: 'Fleece Sweatshirt' },
            // Row 12 - Fleece outerwear
            { image_path: 'Fleece Jacket with Zipper.png', display_order: 48, alt_text: 'Fleece Jacket with Zipper' },
            { image_path: 'Beach or Flowerpot Table Runner.png', display_order: 49, alt_text: 'Beach or Flowerpot Table Runner' },
            { image_path: 'Water Bottle Holder.jpg', display_order: 50, alt_text: 'Water Bottle Holder' },
            { image_path: 'Ferdinand the Frog.jpg', display_order: 51, alt_text: 'Ferdinand the Frog' },
            // Row 13 - Plushies (frogs and marine animals)
            { image_path: 'Wendy the Whale.gif', display_order: 52, alt_text: 'Wendy the Whale' },
            { image_path: 'Sloth.jpg', display_order: 53, alt_text: 'Sloth' },
            { image_path: 'Wallace the Whale.jpg', display_order: 54, alt_text: 'Wallace the Whale' },
            { image_path: 'Koala Bear.jpg', display_order: 55, alt_text: 'Koala Bear' },
            // Row 14 - Plushies (bears and llama)
            { image_path: 'Panda Bear.jpg', display_order: 56, alt_text: 'Panda Bear' },
            { image_path: 'Llama.gif', display_order: 57, alt_text: 'Llama' },
            { image_path: 'Baby Yoda.jpg', display_order: 58, alt_text: 'Baby Yoda' },
            { image_path: 'Casey the Crab.jpg', display_order: 59, alt_text: 'Casey the Crab' },
            // Row 15 - Plushies (dogs and creatures)
            { image_path: 'Dachshund Dave.jpg', display_order: 60, alt_text: 'Dachshund Dave' },
            { image_path: 'Fleece Dolphin.gif', display_order: 61, alt_text: 'Fleece Dolphin' },
            { image_path: 'Dinosaur.gif', display_order: 62, alt_text: 'Dinosaur' },
            { image_path: 'Name Pillow.jpg', display_order: 63, alt_text: 'Name Pillow' },
            // Row 16 - More plushies
            { image_path: 'Shoulder Dragon.jpg', display_order: 64, alt_text: 'Shoulder Dragon' },
            { image_path: 'Hugging Stuffed Fleece Animals.gif', display_order: 65, alt_text: 'Hugging Stuffed Fleece Animals' },
            { image_path: 'Chunky Puppy.gif', display_order: 66, alt_text: 'Chunky Puppy' },
            { image_path: 'Fleece Pug.jpg', display_order: 67, alt_text: 'Fleece Pug' },
            // Row 17 - Cats and scooter bags
            { image_path: 'Stuffed Cat.jpg', display_order: 68, alt_text: 'Stuffed Cat' },
            { image_path: 'Scooter Buddy Bag.jpg', display_order: 69, alt_text: 'Scooter Buddy Bag' },
            { image_path: 'Fleece Puppy.jpg', display_order: 70, alt_text: 'Fleece Puppy' },
            { image_path: 'Standing Dog.jpg', display_order: 71, alt_text: 'Standing Dog' },
            // Row 18 - Gnomes and pillows
            { image_path: 'Patriotic Gnome.gif', display_order: 72, alt_text: 'Patriotic Gnome' },
            { image_path: 'Unicorn Pillow.jpg', display_order: 73, alt_text: 'Unicorn Pillow' },
            { image_path: 'Puffy Penguin.gif', display_order: 74, alt_text: 'Puffy Penguin' },
            { image_path: 'Narwhal.jpg', display_order: 75, alt_text: 'Narwhal' },
            // Row 19 - More pillows and bags
            { image_path: 'Crocodile Pillow.jpg', display_order: 76, alt_text: 'Crocodile Pillow' },
            { image_path: 'Flip Flop Pillow.jpg', display_order: 77, alt_text: 'Flip Flop Pillow' },
            { image_path: 'Reading Pillow.jpg', display_order: 78, alt_text: 'Reading Pillow' },
            { image_path: 'Bike Handlebar Bag.jpg', display_order: 79, alt_text: 'Bike Handlebar Bag' },
            // Row 20 - Beach and kangaroo items
            { image_path: 'Beach Towel Backpack.png', display_order: 80, alt_text: 'Beach Towel Backpack' },
            { image_path: 'Kangaroo.png', display_order: 81, alt_text: 'Kangaroo' },
            { image_path: 'Hanging Room Organizer.png', display_order: 82, alt_text: 'Hanging Room Organizer' },
            { image_path: 'Square Patchwork Pillow.jpg', display_order: 83, alt_text: 'Square Patchwork Pillow' },
            // Row 21 - Home decor items
            { image_path: 'Flower Fleece Pillow.gif', display_order: 84, alt_text: 'Flower Fleece Pillow' },
            { image_path: 'Beginner Quilt.jpg', display_order: 85, alt_text: 'Beginner Quilt' },
            { image_path: 'Bedside Organizer.gif', display_order: 86, alt_text: 'Bedside Organizer' },
            { image_path: 'Doll Sleeping Bag.jpg', display_order: 87, alt_text: 'Doll Sleeping Bag' },
            // Row 22 - Beach items and quilts
            { image_path: 'More Than a Beach Towel.png', display_order: 88, alt_text: 'More Than a Beach Towel' },
            { image_path: 'Taco.jpg', display_order: 89, alt_text: 'Taco' },
            { image_path: 'Stripped Lounge Quilt.gif', display_order: 90, alt_text: 'Stripped Lounge Quilt' },
            { image_path: 'Poseable Dogs.jpg', display_order: 91, alt_text: 'Poseable Dogs' },
            // Row 23 - Table runners and doll items
            { image_path: 'Patriotic Table Runner.gif', display_order: 92, alt_text: 'Patriotic Table Runner' },
            { image_path: 'American Girl Doll Blanket and Pillow.jpg', display_order: 93, alt_text: 'American Girl Doll Blanket and Pillow' },
            { image_path: 'Hobby Apron.png', display_order: 94, alt_text: 'Hobby Apron' },
            { image_path: 'Unicorn Dancer.jpg', display_order: 95, alt_text: 'Unicorn Dancer' },
            // Row 24 - Cats and dragons
            { image_path: 'Striped Cat.jpg', display_order: 96, alt_text: 'Striped Cat' },
            { image_path: 'Stuffed Dragons.jpg', display_order: 97, alt_text: 'Stuffed Dragons' },
            { image_path: 'Fleece Cat.jpg', display_order: 98, alt_text: 'Fleece Cat' },
            { image_path: 'Beach Gnome.jpg', display_order: 99, alt_text: 'Beach Gnome' },
            // Row 25 - Travel pillows
            { image_path: 'Fleece Travel Pillow.png', display_order: 100, alt_text: 'Fleece Travel Pillow' },
            { image_path: 'Neck Pillow.jpg', display_order: 101, alt_text: 'Neck Pillow' },
            { image_path: 'Owl Neck Pillow.jpg', display_order: 102, alt_text: 'Owl Neck Pillow' },
            { image_path: 'Penguin Neck Pillow.gif', display_order: 103, alt_text: 'Penguin Neck Pillow' },
            // Row 26 - Various neck pillow options
            { image_path: 'Various Neck Pillows.gif', display_order: 104, alt_text: 'Various Neck Pillows' }
            ]).catch(() => {
                // Ignore if already exist
            });
        }

        // Insert sample beginner projects
        await db('projects').insert([
            { project_name: 'Pillow Case', image_path: 'Pillowcase.gif', category: 'Beginner Sewer', description: 'Learn to sew a simple pillow case' },
            { project_name: 'Patchwork Pillow', image_path: 'Patchwork Pillow.jpg', category: 'Beginner Sewer', description: 'Create a colorful patchwork pillow' },
            { project_name: 'Simple Purse', image_path: 'Simple Purse.gif', category: 'Returning Sewer', description: 'Sew your own stylish purse' }
        ]).catch(() => {
            // Ignore if already exist
        });

        console.log('✓ Sample data inserted successfully');
    } catch (e) {
        console.error('Error inserting sample data:', e.message);
    }
};
