import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

async function setupDevelopment() {
  console.log('🚀 Setting up LuxeFront Legal Edition development environment...\n');

  try {
    // Check if .env exists
    if (!fs.existsSync('.env')) {
      console.log('📝 Creating .env file from template...');
      fs.copyFileSync('.env.example', '.env');
      console.log('✅ .env file created. Please update with your configuration.\n');
    } else {
      console.log('✅ .env file already exists.\n');
    }

    // Install dependencies
    console.log('📦 Installing dependencies...');
    execSync('npm install', { stdio: 'inherit' });
    console.log('✅ Dependencies installed.\n');

    // Create logs directory
    if (!fs.existsSync('logs')) {
      console.log('📁 Creating logs directory...');
      fs.mkdirSync('logs');
      console.log('✅ Logs directory created.\n');
    }

    // Check if database is available (basic check)
    console.log('🔍 Checking database configuration...');
    try {
      execSync('psql --version', { stdio: 'pipe' });
      console.log('✅ PostgreSQL client found.\n');
    } catch {
      console.log('⚠️  PostgreSQL client not found. Please install PostgreSQL.\n');
    }

    // Check Redis
    console.log('🔍 Checking Redis configuration...');
    try {
      execSync('redis-cli --version', { stdio: 'pipe' });
      console.log('✅ Redis client found.\n');
    } catch {
      console.log('⚠️  Redis client not found. Please install Redis.\n');
    }

    console.log('🎉 Development setup completed!\n');
    console.log('Next steps:');
    console.log('1. Update .env file with your database and Redis credentials');
    console.log('2. Create PostgreSQL database: createdb luxefront_legal');
    console.log('3. Run migrations: npm run migrate');
    console.log('4. Start development server: npm run dev\n');
    
    console.log('📚 Available commands:');
    console.log('  npm run dev      - Start development server');
    console.log('  npm run build    - Build for production');
    console.log('  npm run test     - Run tests');
    console.log('  npm run migrate  - Run database migrations');
    console.log('  npm run lint     - Run linting');
    console.log('  npm run format   - Format code\n');

  } catch (error) {
    console.error('❌ Setup failed:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  setupDevelopment();
}

export { setupDevelopment };