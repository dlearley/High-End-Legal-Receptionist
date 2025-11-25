const { initializeDatabase } = require('./connection');
const { db } = require('./connection');

async function migrate() {
  try {
    console.log('Starting database migration...');
    
    // Initialize database connection
    await initializeDatabase();
    
    console.log('Migration completed successfully!');
    
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    // Close database connection
    await db.destroy();
    process.exit(0);
  }
}

// Run migration if called directly
if (require.main === module) {
  migrate();
}

module.exports = { migrate };