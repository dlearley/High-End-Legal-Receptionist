# Deployment Guide

## Production Deployment

### Prerequisites
- Node.js 16+ LTS
- PostgreSQL 12+ with TimescaleDB extension
- Redis 6+
- PM2 (Process Manager)
- Nginx (Reverse Proxy)
- SSL Certificate

### Environment Setup

1. **Server Preparation**
```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PostgreSQL
sudo apt install postgresql postgresql-contrib

# Install Redis
sudo apt install redis-server

# Install PM2
sudo npm install -g pm2

# Install Nginx
sudo apt install nginx
```

2. **Database Setup**
```bash
# Switch to postgres user
sudo -i postgres

# Create database
createdb luxe_legal_analytics

# Create user
createuser luxe_legal;

# Grant permissions
psql -d luxe_legal_analytics -c "GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO luxe_legal;"
psql -d luxe_legal_analytics -c "GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO luxe_legal;"

# Install TimescaleDB extension
psql -d luxe_legal_analytics -c "CREATE EXTENSION IF NOT EXISTS timescaledb;"
```

3. **Redis Configuration**
```bash
# Edit Redis configuration
sudo nano /etc/redis/redis.conf

# Update these settings:
maxmemory 256mb
maxmemory-policy allkeys-lru
save 900 1
save 300 10
save 60 10000

# Restart Redis
sudo systemctl restart redis-server
```

### Application Deployment

1. **Clone and Build**
```bash
# Clone repository
git clone <repository-url>
cd luxe-front-legal-analytics

# Install dependencies
npm install
cd client && npm install && cd ..

# Configure environment
cp .env.example .env
nano .env

# Build frontend
npm run build
```

2. **Environment Configuration**
```bash
# Production .env configuration
NODE_ENV=production
PORT=3000

# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=luxe_legal_analytics
DB_USER=luxe_legal
DB_PASSWORD=your_secure_password

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# Security
JWT_SECRET=your_super_secure_jwt_secret_key_here
JWT_EXPIRES_IN=24h

# Analytics
DATA_RETENTION_DAYS=365
```

3. **Database Migration**
```bash
# Run migrations
npm run migrate

# Seed initial data
npm run db:seed
```

### Process Management

1. **PM2 Configuration**
```bash
# Create PM2 ecosystem file
nano ecosystem.config.js
```

```javascript
module.exports = {
  apps: [{
    name: 'luxe-legal-analytics',
    script: 'server/index.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true,
    max_memory_restart: '1G',
    node_args: '--max-old-space-size=1024'
  }]
};
```

2. **Start Application**
```bash
# Create logs directory
mkdir logs

# Start with PM2
pm2 start ecosystem.config.js

# Save PM2 configuration
pm2 save

# Setup PM2 startup script
pm2 startup
```

### Nginx Configuration

1. **Create Nginx Config**
```bash
sudo nano /etc/nginx/sites-available/luxe-legal-analytics
```

```nginx
server {
    listen 80;
    server_name your-domain.com www.your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com www.your-domain.com;

    # SSL Configuration
    ssl_certificate /path/to/ssl/certificate.crt;
    ssl_certificate_key /path/to/ssl/private.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512:ECDHE-RSA-AES256-GCM-SHA384:DHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;

    # Security Headers
    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload";

    # Client Upload Size
    client_max_body_size 10M;

    # Frontend Static Files
    location / {
        root /path/to/luxe-front-legal-analytics/client/build;
        index index.html index.htm;
        try_files $uri $uri/ /index.html;
        
        # Cache static assets
        location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }
    }

    # API Proxy
    location /api/ {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 86400;
    }

    # WebSocket Proxy
    location /socket.io/ {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

2. **Enable Site**
```bash
# Enable site
sudo ln -s /etc/nginx/sites-available/luxe-legal-analytics /etc/nginx/sites-enabled/

# Test configuration
sudo nginx -t

# Restart Nginx
sudo systemctl restart nginx
```

### SSL Certificate (Let's Encrypt)

1. **Install Certbot**
```bash
sudo apt install certbot python3-certbot-nginx
```

2. **Obtain Certificate**
```bash
sudo certbot --nginx -d your-domain.com -d www.your-domain.com
```

3. **Auto-Renewal**
```bash
sudo crontab -e
# Add this line:
0 12 * * * /usr/bin/certbot renew --quiet
```

### Monitoring and Maintenance

1. **PM2 Monitoring**
```bash
# Monitor application
pm2 monit

# View logs
pm2 logs luxe-legal-analytics

# Restart application
pm2 restart luxe-legal-analytics

# View status
pm2 status
```

2. **Database Maintenance**
```bash
# Create backup script
nano backup.sh
```

```bash
#!/bin/bash
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/backups"
DB_NAME="luxe_legal_analytics"

# Create backup directory
mkdir -p $BACKUP_DIR

# Backup database
pg_dump -h localhost -U luxe_legal $DB_NAME > $BACKUP_DIR/backup_$DATE.sql

# Compress backup
gzip $BACKUP_DIR/backup_$DATE.sql

# Remove old backups (keep last 7 days)
find $BACKUP_DIR -name "backup_*.sql.gz" -mtime +7 -delete

echo "Backup completed: backup_$DATE.sql.gz"
```

```bash
# Make executable
chmod +x backup.sh

# Add to cron (daily at 2 AM)
crontab -e
# Add: 0 2 * * * /path/to/backup.sh
```

3. **Log Rotation**
```bash
sudo nano /etc/logrotate.d/luxe-legal-analytics
```

```
/path/to/luxe-front-legal-analytics/logs/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 0644 www-data www-data
    postrotate
        pm2 reloadLogs
    endscript
}
```

### Performance Optimization

1. **Database Optimization**
```sql
-- Create indexes for better performance
CREATE INDEX CONCURRENTLY idx_call_events_time ON call_events(event_time);
CREATE INDEX CONCURRENTLY idx_call_events_call_id ON call_events(call_id);
CREATE INDEX CONCURRENTLY idx_sentiment_analysis_churn_risk ON sentiment_analysis(churn_risk);
CREATE INDEX CONCURRENTLY idx_performance_metrics_time_type ON performance_metrics(metric_time, metric_type);
```

2. **Redis Optimization**
```bash
# Monitor Redis usage
redis-cli info memory
redis-cli info stats

# Optimize memory usage
redis-cli CONFIG SET maxmemory-policy allkeys-lru
```

3. **Node.js Optimization**
```bash
# Enable cluster mode
pm2 start ecosystem.config.js --env production

# Monitor memory usage
pm2 monit
```

### Health Checks

1. **Application Health**
```bash
# Check if application is running
curl -f http://localhost:3000/health || exit 1

# Check WebSocket connection
curl -i -N -H "Connection: Upgrade" \
     -H "Upgrade: websocket" \
     -H "Sec-WebSocket-Key: SGVsbG8sIHdvcmxkIQ==" \
     -H "Sec-WebSocket-Version: 13" \
     http://localhost:3000/socket.io/
```

2. **Database Health**
```bash
# Check database connection
psql -h localhost -U luxe_legal -d luxe_legal_analytics -c "SELECT 1;"

# Check table sizes
psql -h localhost -U luxe_legal -d luxe_legal_analytics -c "
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size
FROM pg_tables 
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
"
```

### Troubleshooting

1. **Common Issues**
- **High Memory Usage**: Check for memory leaks in Node.js processes
- **Database Slowdown**: Analyze slow queries and add appropriate indexes
- **WebSocket Issues**: Verify Nginx configuration for WebSocket proxying
- **SSL Problems**: Check certificate validity and Nginx SSL configuration

2. **Log Analysis**
```bash
# Application logs
tail -f logs/combined.log

# Nginx logs
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log

# System logs
sudo journalctl -u nginx -f
sudo journalctl -u redis-server -f
```

This deployment guide ensures a production-ready setup with proper security, monitoring, and maintenance procedures.