import express from 'express';
import { supabase } from '../supabase.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { calculateDailyROI } from '../services/roiService.js';
import { getPackageType, getROIPercent } from '../services/roiService.js';
import { distributeReferralCommission } from '../services/referralService.js';

const router = express.Router();

// All routes require authentication and admin role (role = admin check)
router.use(authenticate);
router.use(requireAdmin);

/**
 * POST /admin/approve-deposit
 * Approve deposit request
 */
router.post('/approve-deposit', async (req, res) => {
  try {
    const { transaction_id } = req.body;

    if (!transaction_id) {
      return res.status(400).json({ error: 'transaction_id is required' });
    }

    // Get transaction
    const { data: transaction, error: transError } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', transaction_id)
      .eq('type', 'deposit')
      .single();

    if (transError || !transaction) {
      return res.status(404).json({ error: 'Deposit transaction not found' });
    }

    if (transaction.status !== 'pending') {
      return res.status(400).json({ error: 'Transaction is not pending' });
    }

    // Get user
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('*')
      .eq('id', transaction.user_id)
      .single();

    if (userError) {
      return res.status(500).json({ error: 'Failed to fetch user' });
    }

    const depositAmount = parseFloat(transaction.amount);

    // Determine package type and ROI
    const packageType = getPackageType(depositAmount);
    if (!packageType) {
      return res.status(400).json({ error: 'Invalid deposit amount for any package' });
    }

    const roiPercent = getROIPercent(packageType);

    // Create investment
    const { data: investment, error: invError } = await supabase
      .from('investments')
      .insert({
        user_id: user.id,
        amount: depositAmount,
        package_type: packageType,
        daily_roi_percent: roiPercent,
        status: 'active'
      })
      .select()
      .single();

    if (invError) {
      console.error('Error creating investment:', invError);
      return res.status(500).json({ error: 'Failed to create investment' });
    }

    // Update user balance and total_invested
    const newBalance = (parseFloat(user.balance || 0) + depositAmount).toFixed(2);
    const newTotalInvested = (parseFloat(user.total_invested || 0) + depositAmount).toFixed(2);

    const { error: updateError } = await supabase
      .from('users')
      .update({
        balance: newBalance,
        total_invested: newTotalInvested
      })
      .eq('id', user.id);

    if (updateError) {
      console.error('Error updating user:', updateError);
      return res.status(500).json({ error: 'Failed to update user balance' });
    }

    // Update transaction status
    const { error: updateTransError } = await supabase
      .from('transactions')
      .update({
        status: 'approved',
        admin_id: req.user.user_id
      })
      .eq('id', transaction_id);

    if (updateTransError) {
      console.error('Error updating transaction:', updateTransError);
      // Continue even if this fails
    }

    // Distribute referral commission
    try {
      await distributeReferralCommission(user.id, depositAmount, transaction_id);
    } catch (refError) {
      console.error('Error distributing referral commission:', refError);
      // Don't fail the deposit approval if referral commission fails
    }

    res.json({
      success: true,
      message: 'Deposit approved and investment created',
      investment: {
        id: investment.id,
        amount: parseFloat(investment.amount),
        package_type: investment.package_type,
        daily_roi_percent: parseFloat(investment.daily_roi_percent),
        status: investment.status
      }
    });
  } catch (error) {
    console.error('Error approving deposit:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /admin/approve-withdrawal
 * Approve withdrawal request
 */
router.post('/approve-withdrawal', async (req, res) => {
  try {
    const { transaction_id } = req.body;

    if (!transaction_id) {
      return res.status(400).json({ error: 'transaction_id is required' });
    }

    // Get transaction
    const { data: transaction, error: transError } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', transaction_id)
      .eq('type', 'withdrawal')
      .single();

    if (transError || !transaction) {
      return res.status(404).json({ error: 'Withdrawal transaction not found' });
    }

    if (transaction.status !== 'pending') {
      return res.status(400).json({ error: 'Transaction is not pending' });
    }

    // Get user
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('balance')
      .eq('id', transaction.user_id)
      .single();

    if (userError) {
      return res.status(500).json({ error: 'Failed to fetch user' });
    }

    const withdrawalAmount = parseFloat(transaction.amount);
    const balance = parseFloat(user.balance || 0);

    if (balance < withdrawalAmount) {
      return res.status(400).json({ error: 'User has insufficient balance' });
    }

    // Deduct from user balance
    const newBalance = (balance - withdrawalAmount).toFixed(2);

    const { error: updateError } = await supabase
      .from('users')
      .update({ balance: newBalance })
      .eq('id', transaction.user_id);

    if (updateError) {
      console.error('Error updating user balance:', updateError);
      return res.status(500).json({ error: 'Failed to update user balance' });
    }

    // Update transaction status
    const { error: updateTransError } = await supabase
      .from('transactions')
      .update({
        status: 'approved',
        admin_id: req.user.user_id
      })
      .eq('id', transaction_id);

    if (updateTransError) {
      console.error('Error updating transaction:', updateTransError);
      return res.status(500).json({ error: 'Failed to update transaction' });
    }

    res.json({
      success: true,
      message: 'Withdrawal approved',
      transaction: {
        id: transaction.id,
        amount: withdrawalAmount,
        status: 'approved'
      }
    });
  } catch (error) {
    console.error('Error approving withdrawal:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /admin/run-roi
 * Manual trigger for ROI calculation
 */
router.post('/run-roi', async (req, res) => {
  try {
    const result = await calculateDailyROI();

    if (result.success) {
      res.json({
        success: true,
        message: 'ROI calculation completed',
        processed: result.processed,
        errors: result.errors
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.error || 'ROI calculation failed'
      });
    }
  } catch (error) {
    console.error('Error running ROI:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /admin/users
 * See user list
 */
router.get('/users', async (req, res) => {
  try {
    const { page = 1, limit = 50, search } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = supabase
      .from('users')
      .select('*')
      .order('created_at', { ascending: false })
      .range(offset, offset + parseInt(limit) - 1);

    if (search) {
      query = query.or(`username.ilike.%${search}%,first_name.ilike.%${search}%,telegram_id.eq.${search}`);
    }

    const { data: users, error } = await query;

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch users' });
    }

    // Get total count
    const { count } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true });

    res.json({
      success: true,
      users: users.map(u => ({
        id: u.id,
        telegram_id: u.telegram_id,
        username: u.username,
        first_name: u.first_name,
        balance: parseFloat(u.balance || 0),
        total_invested: parseFloat(u.total_invested || 0),
        total_earned: parseFloat(u.total_earned || 0),
        created_at: u.created_at
      })),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count || 0
      }
    });
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /admin/investments
 * See investments
 */
router.get('/investments', async (req, res) => {
  try {
    const { page = 1, limit = 50, status, user_id } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = supabase
      .from('investments')
      .select(`
        *,
        users (
          id,
          telegram_id,
          username,
          first_name
        )
      `)
      .order('created_at', { ascending: false })
      .range(offset, offset + parseInt(limit) - 1);

    if (status) {
      query = query.eq('status', status);
    }

    if (user_id) {
      query = query.eq('user_id', user_id);
    }

    const { data: investments, error } = await query;

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch investments' });
    }

    // Get total count
    let countQuery = supabase
      .from('investments')
      .select('*', { count: 'exact', head: true });

    if (status) {
      countQuery = countQuery.eq('status', status);
    }

    if (user_id) {
      countQuery = countQuery.eq('user_id', user_id);
    }

    const { count } = await countQuery;

    res.json({
      success: true,
      investments: investments.map(inv => ({
        id: inv.id,
        user: inv.users,
        amount: parseFloat(inv.amount),
        package_type: inv.package_type,
        daily_roi_percent: parseFloat(inv.daily_roi_percent),
        status: inv.status,
        created_at: inv.created_at,
        updated_at: inv.updated_at
      })),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count || 0
      }
    });
  } catch (error) {
    console.error('Error fetching investments:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /admin/transactions
 * See transactions
 */
router.get('/transactions', async (req, res) => {
  try {
    const { page = 1, limit = 50, type, status, user_id } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = supabase
      .from('transactions')
      .select(`
        *,
        users (
          id,
          telegram_id,
          username,
          first_name
        )
      `)
      .order('created_at', { ascending: false })
      .range(offset, offset + parseInt(limit) - 1);

    if (type) {
      query = query.eq('type', type);
    }

    if (status) {
      query = query.eq('status', status);
    }

    if (user_id) {
      query = query.eq('user_id', user_id);
    }

    const { data: transactions, error } = await query;

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch transactions' });
    }

    // Get total count
    let countQuery = supabase
      .from('transactions')
      .select('*', { count: 'exact', head: true });

    if (type) {
      countQuery = countQuery.eq('type', type);
    }

    if (status) {
      countQuery = countQuery.eq('status', status);
    }

    if (user_id) {
      countQuery = countQuery.eq('user_id', user_id);
    }

    const { count } = await countQuery;

    res.json({
      success: true,
      transactions: transactions.map(t => ({
        id: t.id,
        user: t.users,
        type: t.type,
        amount: parseFloat(t.amount),
        status: t.status,
        referral_level: t.referral_level,
        notes: t.notes,
        admin_id: t.admin_id,
        created_at: t.created_at,
        updated_at: t.updated_at
      })),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count || 0
      }
    });
  } catch (error) {
    console.error('Error fetching transactions:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
