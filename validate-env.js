import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '.env') });

console.log('🔍 Validating .env file...\n');

const errors = [];
const warnings = [];

// Check PORT
const port = process.env.PORT;
if (!port || port === '3000') {
  warnings.push('⚠️  PORT: Using default (3000) - this is fine');
} else {
  console.log('✅ PORT:', port);
}

// Check NODE_ENV
const nodeEnv = process.env.NODE_ENV;
if (!nodeEnv) {
  warnings.push('⚠️  NODE_ENV: Not set - will default to development');
} else {
  console.log('✅ NODE_ENV:', nodeEnv);
}

// Check JWT_SECRET
const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.includes('your-super-secret') || jwtSecret.length < 32) {
  errors.push('❌ JWT_SECRET: Must be set to a strong random string (at least 32 characters)');
} else {
  console.log('✅ JWT_SECRET: Set (length:', jwtSecret.length, 'characters)');
}

// Check TELEGRAM_BOT_TOKEN
const botToken = process.env.TELEGRAM_BOT_TOKEN;
if (!botToken || botToken.includes('your-telegram-bot-token')) {
  errors.push('❌ TELEGRAM_BOT_TOKEN: Must be set to your actual Telegram bot token');
} else if (!botToken.includes(':') || botToken.length < 40) {
  errors.push('❌ TELEGRAM_BOT_TOKEN: Invalid format (should be like: 123456789:ABCdef...)');
} else {
  console.log('✅ TELEGRAM_BOT_TOKEN: Set (format looks correct)');
}

// Check SUPABASE_URL
const supabaseUrl = process.env.SUPABASE_URL;
if (!supabaseUrl || supabaseUrl.includes('your-supabase-project-url')) {
  errors.push('❌ SUPABASE_URL: Must be set to your Supabase project URL');
} else if (!supabaseUrl.startsWith('https://') || !supabaseUrl.includes('.supabase.co')) {
  errors.push('❌ SUPABASE_URL: Invalid format (should be: https://xxxxx.supabase.co)');
} else {
  console.log('✅ SUPABASE_URL: Set');
}

// Check SUPABASE_SERVICE_ROLE_KEY
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseKey || supabaseKey.includes('your-supabase-service-role-key')) {
  errors.push('❌ SUPABASE_SERVICE_ROLE_KEY: Must be set to your Supabase service role key');
} else if (!supabaseKey.startsWith('eyJ') || supabaseKey.length < 100) {
  errors.push('❌ SUPABASE_SERVICE_ROLE_KEY: Invalid format (should be a long JWT token starting with eyJ...)');
} else {
  console.log('✅ SUPABASE_SERVICE_ROLE_KEY: Set (format looks correct)');
}

console.log('\n' + '='.repeat(50) + '\n');

if (warnings.length > 0) {
  warnings.forEach(w => console.log(w));
  console.log('');
}

if (errors.length > 0) {
  console.log('❌ VALIDATION FAILED:\n');
  errors.forEach(e => console.log(e));
  console.log('\n📝 Please update your .env file with the correct values.');
  process.exit(1);
} else {
  console.log('✅ All environment variables are properly configured!');
  process.exit(0);
}

