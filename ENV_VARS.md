# Environment Variables for Railway Deployment

This document lists all required and optional environment variables for the Telegram ROI WebApp backend.

## Required Environment Variables

### 1. SUPABASE_URL
- **Description**: Your Supabase project URL
- **Format**: `https://xxxxx.supabase.co`
- **Example**: `https://cfybvteljcfbrzylahxo.supabase.co`
- **Where to find**: Supabase Dashboard → Settings → API → Project URL

### 2. SUPABASE_SERVICE_ROLE_KEY
- **Description**: Supabase service role key (NOT anon key - backend needs service role for admin operations)
- **Format**: JWT token starting with `eyJ...`
- **Example**: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`
- **Where to find**: Supabase Dashboard → Settings → API → service_role key
- **⚠️ Important**: Keep this secret! Never expose it in frontend code.

### 3. TELEGRAM_BOT_TOKEN
- **Description**: Your Telegram Bot Token from BotFather
- **Format**: `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`
- **Example**: `8478936709:AAGrRlNVb6totqn7J8gx6fSl-6kcB30i1gs`
- **Where to find**: Telegram → @BotFather → /mybots → API Token

### 4. JWT_SECRET
- **Description**: Secret key for signing JWT tokens (should be a strong random string)
- **Format**: Any string (recommended: 32+ characters)
- **Example**: `b02e6337d0d2a204b5218af20aa10e98130dfa77a5826f7082c74dae466bc872`
- **⚠️ Important**: Use a strong, random secret. Generate with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

## Optional Environment Variables

### 5. PORT
- **Description**: Server port (Railway sets this automatically)
- **Default**: `3000`
- **Note**: Railway will automatically set this, but you can override if needed

### 6. NODE_ENV
- **Description**: Node environment (Railway sets this automatically)
- **Default**: `production` (on Railway)
- **Options**: `development`, `production`
- **Note**: Railway sets this to `production` automatically

### 7. CORS_ORIGIN
- **Description**: Comma-separated list of allowed origins for CORS
- **Format**: `https://your-webapp-domain.com,https://another-domain.com`
- **Example**: `https://your-telegram-webapp.vercel.app,https://your-telegram-webapp.netlify.app`
- **Default**: `http://localhost:5173,http://localhost:3000` (development only)
- **⚠️ Important**: Set this to your production WebApp domain(s) when deploying

## Environment Variables NOT Used

The following variables are sometimes mentioned but are NOT used by the backend:

- ❌ `SUPABASE_ANON_KEY` - Backend uses service role key, not anon key
- ❌ `ADMIN_TELEGRAM_IDS` - Admins are stored in database, not env vars
- ❌ `TIMEZONE` - Cron jobs use UTC (Railway default)

## Setting Environment Variables in Railway

1. Go to your Railway project dashboard
2. Select your backend service
3. Click on the "Variables" tab
4. Add each required variable:
   - Click "New Variable"
   - Enter variable name (e.g., `SUPABASE_URL`)
   - Enter variable value
   - Click "Add"

## Verification

After setting all variables, verify they're loaded correctly:

1. Check Railway logs for startup messages
2. The server should log: `Environment: production`
3. Test the `/health` endpoint: Should return `{"status":"ok",...}`
4. Test authentication: Should work with Telegram initData

## Security Notes

- ✅ Never commit `.env` files to git
- ✅ Use Railway's secure environment variable storage
- ✅ Rotate `JWT_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` periodically
- ✅ Keep `TELEGRAM_BOT_TOKEN` secret
- ✅ Use strong, random values for `JWT_SECRET`

