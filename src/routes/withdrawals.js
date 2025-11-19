import express from 'express';
import { supabase } from '../supabase.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

/**
 * GET /withdrawals
 * Get user's withdrawal history
 */
router.get('/', async (req, res) => {
  try {
    const { status } = req.query;

    let query = supabase
      .from('transactions')
      .select('*')
      .eq('user_id', req.user.user_id)
      .eq('type', 'withdrawal')
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    const { data: withdrawals, error } = await query;

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch withdrawals' });
    }

    res.json({
      success: true,
      withdrawals: withdrawals.map(w => ({
        id: w.id,
        amount: parseFloat(w.amount),
        status: w.status,
        notes: w.notes,
        created_at: w.created_at,
        updated_at: w.updated_at
      }))
    });
  } catch (error) {
    console.error('Error fetching withdrawals:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /withdrawals/:id
 * Get specific withdrawal details
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const { data: withdrawal, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', id)
      .eq('user_id', req.user.user_id)
      .eq('type', 'withdrawal')
      .single();

    if (error || !withdrawal) {
      return res.status(404).json({ error: 'Withdrawal not found' });
    }

    res.json({
      success: true,
      withdrawal: {
        id: withdrawal.id,
        amount: parseFloat(withdrawal.amount),
        status: withdrawal.status,
        notes: withdrawal.notes,
        created_at: withdrawal.created_at,
        updated_at: withdrawal.updated_at
      }
    });
  } catch (error) {
    console.error('Error fetching withdrawal:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

