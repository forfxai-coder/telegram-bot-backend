import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

if (!BOT_TOKEN) {
  throw new Error('TELEGRAM_BOT_TOKEN is not set in environment variables');
}

/**
 * Verifies Telegram WebApp initData using TELEGRAM_BOT_TOKEN
 * @param {string} initData - The initData string from Telegram WebApp
 * @returns {Object|null} - Parsed user data if valid, null otherwise
 */
export function verifyTelegramInitData(initData) {
  try {
    if (!initData || typeof initData !== 'string') {
      console.error('Invalid initData type:', typeof initData);
      return null;
    }

    // Parse initData
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    
    if (!hash) {
      console.error('No hash found in initData');
      return null;
    }
    
    params.delete('hash');

    // Sort parameters and create data check string
    const dataCheckString = Array.from(params.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join('\n');

    // Create secret key using WebAppData and BOT_TOKEN
    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(BOT_TOKEN)
      .digest();

    // Calculate hash
    const calculatedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    // Verify hash
    if (calculatedHash !== hash) {
      return null;
    }

    // Check auth_date (should be within last 24 hours)
    const authDate = parseInt(params.get('auth_date'));
    const currentTime = Math.floor(Date.now() / 1000);
    const timeDiff = currentTime - authDate;

    // Allow 24 hours validity
    if (timeDiff > 86400) {
      return null;
    }

    // Parse user data
    const userStr = params.get('user');
    if (!userStr) {
      console.error('No user data found in initData');
      return null;
    }

    let user;
    try {
      user = JSON.parse(userStr);
    } catch (parseError) {
      console.error('Error parsing user data:', parseError);
      return null;
    }
    
    if (!user || !user.id) {
      console.error('Invalid user data structure');
      return null;
    }

    return {
      id: user.id,
      first_name: user.first_name,
      last_name: user.last_name || null,
      username: user.username || null,
      language_code: user.language_code || null,
      is_premium: user.is_premium || false,
      photo_url: user.photo_url || null
    };
  } catch (error) {
    console.error('Error verifying Telegram initData:', error);
    return null;
  }
}

/**
 * Extracts user information from verified initData
 * @param {string} initData - The initData string from Telegram WebApp
 * @returns {Object|null} - User data if valid, null otherwise
 */
export function extractUserFromInitData(initData) {
  return verifyTelegramInitData(initData);
}
