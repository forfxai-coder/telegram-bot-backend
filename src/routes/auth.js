import express from 'express';
import { extractUserFromInitData } from '../utils/telegram.js';
import { supabase } from '../supabase.js';
import { generateToken } from '../middleware/auth.js';

const router = express.Router();

/**
 * POST /auth/telegram
 * Verify Telegram WebApp initData and create user if not exists
 * Issue JWT token with: user_id, telegram_id, role
 */
router.post('/telegram', async (req, res) => {
  try {
    const { initData } = req.body;

    if (!initData) {
      return res.status(400).json({ error: 'initData is required' });
    }

    // Verify Telegram WebApp initData using TELEGRAM_BOT_TOKEN
    const telegramUser = extractUserFromInitData(initData);

    if (!telegramUser) {
      return res.status(401).json({ error: 'Invalid or expired initData' });
    }

    // Check if user exists
    let { data: user, error: userError } = await supabase
      .from('users')
      .select('*')
      .eq('telegram_id', telegramUser.id)
      .single();

    if (userError && userError.code !== 'PGRST116') {
      // PGRST116 is "not found" error
      console.error('Error checking user:', userError);
      return res.status(500).json({ error: 'Database error' });
    }

    // Check if user is admin
    let role = 'user';
    const { data: admin } = await supabase
      .from('admins')
      .select('id')
      .eq('telegram_id', telegramUser.id)
      .single();

    if (admin) {
      role = 'admin';
    }

    // Create or update user
    if (!user) {
      // New user - create account in Supabase
      const { data: newUser, error: createError } = await supabase
        .from('users')
        .insert({
          telegram_id: telegramUser.id,
          username: telegramUser.username,
          first_name: telegramUser.first_name
        })
        .select()
        .single();

      if (createError) {
        console.error('Error creating user:', createError);
        return res.status(500).json({ error: 'Failed to create user' });
      }

      user = newUser;
    } else {
      // Update existing user info
      const { data: updatedUser, error: updateError } = await supabase
        .from('users')
        .update({
          username: telegramUser.username,
          first_name: telegramUser.first_name
        })
        .eq('id', user.id)
        .select()
        .single();

      if (updateError) {
        console.error('Error updating user:', updateError);
        // Continue with existing user data if update fails
      } else {
        user = updatedUser;
      }
    }

    // Issue JWT token with user_id, telegram_id, role
    const token = generateToken(user, role);

    // Return user data and token
    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        telegram_id: user.telegram_id,
        username: user.username,
        first_name: user.first_name,
        balance: parseFloat(user.balance || 0),
        total_invested: parseFloat(user.total_invested || 0),
        total_earned: parseFloat(user.total_earned || 0),
        role: role
      }
    });
  } catch (error) {
    console.error('Auth error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
});

export default router;
