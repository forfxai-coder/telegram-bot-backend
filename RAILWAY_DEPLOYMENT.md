# Railway Deployment Guide

This guide will help you deploy the Telegram ROI WebApp backend to Railway.

## Prerequisites

- Railway account (sign up at https://railway.app)
- All environment variables ready (see ENV_VARS.md)
- Git repository with your backend code

## Deployment Steps

### 1. Prepare Your Repository

Ensure your backend folder contains:
- ✅ `Dockerfile`
- ✅ `railway.json`
- ✅ `package.json`
- ✅ `src/` directory with all source files
- ✅ `.env` file (for local testing only - don't commit!)

### 2. Deploy to Railway

#### Option A: Deploy via Railway Dashboard

1. Go to https://railway.app and create a new project
2. Click "New Project" → "Deploy from GitHub repo"
3. Select your repository
4. Railway will detect the Dockerfile automatically
5. Configure environment variables (see step 3)

#### Option B: Deploy via Railway CLI

```bash
# Install Railway CLI
npm i -g @railway/cli

# Login to Railway
railway login

# Initialize project
railway init

# Deploy
railway up
```

### 3. Configure Environment Variables

In Railway dashboard, go to your service → Variables tab, and add:

**Required Variables:**
```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrsTUVwxyz
JWT_SECRET=your-strong-random-secret-here
```

**Optional Variables:**
```
CORS_ORIGIN=https://your-webapp-domain.com,https://another-domain.com
```

**Note:** Railway automatically sets:
- `PORT` - Don't set this manually
- `NODE_ENV=production` - Don't set this manually

### 4. Verify Deployment

1. Check Railway logs for:
   - `Server is running on port XXXX`
   - `Environment: production`
   - `ROI cron job scheduled for daily at 8:00 PM IST (2:30 PM UTC)`

2. Test the health endpoint:
   ```bash
   curl https://your-railway-app.railway.app/health
   ```
   Should return: `{"status":"ok","timestamp":"..."}`

3. Test authentication endpoint (from your frontend):
   ```bash
   curl -X POST https://your-railway-app.railway.app/auth/telegram \
     -H "Content-Type: application/json" \
     -d '{"initData":"your-telegram-initdata"}'
   ```

### 5. Update Frontend

Update your frontend `.env` file:
```
VITE_API_BASE_URL=https://your-railway-app.railway.app
```

## Important Notes

### ROI Cron Job

- The cron job runs daily at **8:00 PM IST (2:30 PM UTC)**
- Railway servers run in UTC timezone
- The cron job is configured correctly for UTC
- You can manually trigger ROI calculation via: `POST /admin/run-roi`

### CORS Configuration

- Set `CORS_ORIGIN` to your production WebApp domain(s)
- Multiple domains: comma-separated (no spaces)
- Example: `https://app.vercel.app,https://app.netlify.app`

### Database

- Ensure your Supabase database is accessible from Railway
- Run `schema.sql` in Supabase SQL editor if not already done
- Add admin users to `admins` table manually

### Monitoring

- Check Railway logs regularly
- Monitor `/health` endpoint
- Set up Railway alerts for deployment failures

## Troubleshooting

### Server won't start
- Check environment variables are set correctly
- Verify all required env vars are present
- Check Railway logs for error messages

### CORS errors
- Verify `CORS_ORIGIN` is set correctly
- Check that your frontend domain matches exactly
- Ensure no trailing slashes in CORS_ORIGIN

### ROI cron not working
- Verify cron job initialization in logs
- Check Railway logs at 2:30 PM UTC daily
- Manually trigger via `/admin/run-roi` endpoint

### Database connection issues
- Verify `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
- Check Supabase project is active
- Ensure service role key (not anon key) is used

## Production Checklist

- [ ] All environment variables set in Railway
- [ ] CORS_ORIGIN configured for production domain
- [ ] Health endpoint responding
- [ ] Authentication endpoint working
- [ ] Database schema applied
- [ ] Admin users added to database
- [ ] Frontend updated with production API URL
- [ ] ROI cron job scheduled correctly
- [ ] Monitoring and alerts configured

## Support

For Railway-specific issues, check:
- Railway Documentation: https://docs.railway.app
- Railway Discord: https://discord.gg/railway

For backend issues, check:
- Application logs in Railway dashboard
- Health endpoint status
- Environment variable configuration

