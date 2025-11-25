const { initializeDatabase } = require('./connection');
const { db } = require('./connection');

async function seed() {
  try {
    console.log('Starting database seeding...');
    
    // Initialize database connection
    await initializeDatabase();
    
    // Run seed files
    await db.seed.run();
    
    console.log('Seeding completed successfully!');
    
  } catch (error) {
    console.error('Seeding failed:', error);
    process.exit(1);
  } finally {
    // Close database connection
    await db.destroy();
    process.exit(0);
  }
}

// Run seeding if called directly
if (require.main === module) {
  seed();
}

module.exports = { seed };