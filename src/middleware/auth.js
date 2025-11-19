import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { supabase } from '../supabase.js';

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is not set in environment variables');
}

/**
 * Middleware to verify JWT token
 */
export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.substring(7);

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = decoded;
      next();
    } catch (error) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  } catch (error) {
    console.error('Auth middleware error:', error);
    return res.status(500).json({ error: 'Authentication error' });
  }
};

/**
 * Middleware to check if user is admin (role = admin)
 */
export const requireAdmin = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Check if user has admin role in JWT
    if (req.user.role === 'admin') {
      return next();
    }

    // Also check if user is admin in database
    const { data: admin, error } = await supabase
      .from('admins')
      .select('id')
      .eq('telegram_id', req.user.telegram_id)
      .single();

    if (error || !admin) {
      return res.status(403).json({ error: 'Admin access required' });
    }

    req.admin = admin;
    next();
  } catch (error) {
    console.error('Admin middleware error:', error);
    return res.status(500).json({ error: 'Authorization error' });
  }
};

/**
 * Generate JWT token for user with user_id, telegram_id, and role
 */
export function generateToken(user, role = 'user') {
  return jwt.sign(
    {
      user_id: user.id,
      telegram_id: user.telegram_id,
      username: user.username,
      role: role
    },
    JWT_SECRET,
    { expiresIn: '30d' }
  );
}
