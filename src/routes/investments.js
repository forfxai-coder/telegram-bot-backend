import express from 'express';
import { supabase } from '../supabase.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

/**
 * GET /investments
 * Get user's investments
 */
router.get('/', async (req, res) => {
  try {
    const { status } = req.query;

    let query = supabase
      .from('investments')
      .select('*')
      .eq('user_id', req.user.user_id)
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    const { data: investments, error } = await query;

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch investments' });
    }

    res.json({
      success: true,
      investments: investments.map(inv => ({
        id: inv.id,
        amount: parseFloat(inv.amount),
        package_type: inv.package_type,
        daily_roi_percent: parseFloat(inv.daily_roi_percent),
        status: inv.status,
        created_at: inv.created_at,
        updated_at: inv.updated_at
      }))
    });
  } catch (error) {
    console.error('Error fetching investments:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /investments/:id
 * Get specific investment details
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const { data: investment, error } = await supabase
      .from('investments')
      .select('*')
      .eq('id', id)
      .eq('user_id', req.user.user_id)
      .single();

    if (error || !investment) {
      return res.status(404).json({ error: 'Investment not found' });
    }

    // Get ROI history for this investment
    const { data: roiHistory, error: roiError } = await supabase
      .from('roi_history')
      .select('*')
      .eq('investment_id', id)
      .order('date', { ascending: false })
      .limit(30);

    if (roiError) {
      console.error('Error fetching ROI history:', roiError);
    }

    res.json({
      success: true,
      investment: {
        id: investment.id,
        amount: parseFloat(investment.amount),
        package_type: investment.package_type,
        daily_roi_percent: parseFloat(investment.daily_roi_percent),
        status: investment.status,
        created_at: investment.created_at,
        updated_at: investment.updated_at
      },
      roi_history: roiHistory?.map(r => ({
        id: r.id,
        amount: parseFloat(r.amount),
        date: r.date,
        created_at: r.created_at
      })) || []
    });
  } catch (error) {
    console.error('Error fetching investment:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

