const knex = require('knex');

const db = knex({
    client: 'sqlite3',
    connection: {
        filename: './sewing_camp.db'
    },
    useNullAsDefault: true
});

async function cleanupDuplicates() {
    try {
        console.log('Starting cleanup...');
        
        // Get all duplicate image paths
        const duplicates = await db('homepage_images')
            .select('image_path')
            .groupBy('image_path')
            .count('* as cnt')
            .having(db.raw('cnt > 1'));
        
        console.log(`Found ${duplicates.length} images with duplicates`);
        
        // For each duplicate, keep only the one with the lowest ID
        for (const dup of duplicates) {
            const keepId = await db('homepage_images')
                .where('image_path', dup.image_path)
                .min('id as min_id')
                .first();
            
            await db('homepage_images')
                .where('image_path', dup.image_path)
                .andWhere('id', '>', keepId.min_id)
                .del();
        }
        
        // Verify
        const remaining = await db('homepage_images')
            .select('image_path')
            .groupBy('image_path')
            .count('* as cnt')
            .having(db.raw('cnt > 1'));
        
        console.log(`Done! Remaining duplicates: ${remaining.length}`);
        
        const totalCount = await db('homepage_images').count('* as count').first();
        console.log(`Total images in database: ${totalCount.count}`);
        
        process.exit(0);
    } catch (err) {
        console.error('Error:', err.message);
        process.exit(1);
    }
}

cleanupDuplicates();
