import express from 'express';
import { supabase } from '../supabase.js';
import { authenticate } from '../middleware/auth.js';
import { getPackageType, getROIPercent } from '../services/roiService.js';
import { getReferralTree, createReferralRelationship } from '../services/referralService.js';
import { distributeReferralCommission } from '../services/referralService.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

/**
 * GET /user/profile
 * Get user profile with wallet, roi, investments
 */
router.get('/profile', async (req, res) => {
  try {
    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', req.user.user_id)
      .single();

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch user profile' });
    }

    // Get active investments
    const { data: investments, error: invError } = await supabase
      .from('investments')
      .select('*')
      .eq('user_id', req.user.user_id)
      .eq('status', 'active');

    if (invError) {
      console.error('Error fetching investments:', invError);
    }

    // Get total ROI earned
    const { data: roiTransactions, error: roiError } = await supabase
      .from('transactions')
      .select('amount')
      .eq('user_id', req.user.user_id)
      .eq('type', 'roi')
      .eq('status', 'completed');

    const totalROI = roiTransactions?.reduce((sum, t) => sum + parseFloat(t.amount), 0) || 0;

    res.json({
      success: true,
      user: {
        id: user.id,
        telegram_id: user.telegram_id,
        username: user.username,
        first_name: user.first_name,
        balance: parseFloat(user.balance || 0),
        total_invested: parseFloat(user.total_invested || 0),
        total_earned: parseFloat(user.total_earned || 0)
      },
      wallet: {
        balance: parseFloat(user.balance || 0),
        total_invested: parseFloat(user.total_invested || 0),
        total_earned: parseFloat(user.total_earned || 0),
        total_roi: totalROI
      },
      investments: {
        active: investments?.length || 0,
        list: investments?.map(inv => ({
          id: inv.id,
          amount: parseFloat(inv.amount),
          package_type: inv.package_type,
          daily_roi_percent: parseFloat(inv.daily_roi_percent),
          status: inv.status,
          created_at: inv.created_at
        })) || []
      }
    });
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /user/deposit
 * Create deposit request
 */
router.post('/deposit', async (req, res) => {
  try {
    const { amount, referrer_code } = req.body;

    if (!amount || isNaN(amount) || amount < 35) {
      return res.status(400).json({ error: 'Minimum deposit amount is $35' });
    }

    if (amount > 100000) {
      return res.status(400).json({ error: 'Maximum deposit amount is $100,000' });
    }

    // Check package type
    const packageType = getPackageType(amount);
    if (!packageType) {
      return res.status(400).json({ error: 'Invalid deposit amount for any package' });
    }

    // Get user
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('*')
      .eq('id', req.user.user_id)
      .single();

    if (userError) {
      return res.status(500).json({ error: 'Failed to fetch user' });
    }

    // Handle referral code if provided
    if (referrer_code && !user.referrer_id) {
      // Find referrer by telegram_id or username
      const { data: referrer, error: refError } = await supabase
        .from('users')
        .select('id')
        .or(`telegram_id.eq.${referrer_code},username.eq.${referrer_code}`)
        .single();

      if (!refError && referrer && referrer.id !== user.id) {
        // Set referrer
        await supabase
          .from('users')
          .update({ referrer_id: referrer.id })
          .eq('id', user.id);

        // Create referral relationship
        await createReferralRelationship(referrer.id, user.id);
      }
    }

    // Create deposit transaction
    const { data: transaction, error: transError } = await supabase
      .from('transactions')
      .insert({
        user_id: user.id,
        type: 'deposit',
        amount: parseFloat(amount),
        status: 'pending'
      })
      .select()
      .single();

    if (transError) {
      console.error('Error creating deposit transaction:', transError);
      return res.status(500).json({ error: 'Failed to create deposit request' });
    }

    res.json({
      success: true,
      message: 'Deposit request created. Waiting for admin approval.',
      transaction: {
        id: transaction.id,
        amount: parseFloat(transaction.amount),
        status: transaction.status,
        created_at: transaction.created_at
      }
    });
  } catch (error) {
    console.error('Error creating deposit:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /user/deposits
 * List deposits
 */
router.get('/deposits', async (req, res) => {
  try {
    const { data: transactions, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('user_id', req.user.user_id)
      .eq('type', 'deposit')
      .order('created_at', { ascending: false });

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch deposits' });
    }

    res.json({
      success: true,
      deposits: transactions.map(t => ({
        id: t.id,
        amount: parseFloat(t.amount),
        status: t.status,
        created_at: t.created_at,
        updated_at: t.updated_at
      }))
    });
  } catch (error) {
    console.error('Error fetching deposits:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /user/withdraw
 * Create withdrawal request (min $10)
 */
router.post('/withdraw', async (req, res) => {
  try {
    const { amount } = req.body;

    if (!amount || isNaN(amount) || amount < 10) {
      return res.status(400).json({ error: 'Minimum withdrawal amount is $10' });
    }

    // Get user balance
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('balance')
      .eq('id', req.user.user_id)
      .single();

    if (userError) {
      return res.status(500).json({ error: 'Failed to fetch user balance' });
    }

    const balance = parseFloat(user.balance || 0);

    if (balance < amount) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }

    // Create withdrawal transaction
    const { data: transaction, error: transError } = await supabase
      .from('transactions')
      .insert({
        user_id: req.user.user_id,
        type: 'withdrawal',
        amount: parseFloat(amount),
        status: 'pending'
      })
      .select()
      .single();

    if (transError) {
      console.error('Error creating withdrawal transaction:', transError);
      return res.status(500).json({ error: 'Failed to create withdrawal request' });
    }

    res.json({
      success: true,
      message: 'Withdrawal request created. Waiting for admin approval.',
      transaction: {
        id: transaction.id,
        amount: parseFloat(transaction.amount),
        status: transaction.status,
        created_at: transaction.created_at
      }
    });
  } catch (error) {
    console.error('Error creating withdrawal:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /user/referrals
 * Return 15-level referral tree
 */
router.get('/referrals', async (req, res) => {
  try {
    const referralTree = await getReferralTree(req.user.user_id);

    // Calculate statistics
    let totalReferrals = 0;
    let totalInvested = 0;
    let totalEarned = 0;

    for (const level in referralTree) {
      const referrals = referralTree[level];
      totalReferrals += referrals.length;
      referrals.forEach(ref => {
        totalInvested += ref.total_invested;
        totalEarned += ref.total_earned;
      });
    }

    // Get referral earnings
    const { data: referralTransactions, error: transError } = await supabase
      .from('transactions')
      .select('amount, referral_level')
      .eq('user_id', req.user.user_id)
      .eq('type', 'referral')
      .eq('status', 'completed');

    const totalReferralEarnings = referralTransactions?.reduce(
      (sum, t) => sum + parseFloat(t.amount),
      0
    ) || 0;

    res.json({
      success: true,
      referral_tree: referralTree,
      statistics: {
        total_referrals: totalReferrals,
        total_invested_by_referrals: totalInvested,
        total_earned_by_referrals: totalEarned,
        total_referral_earnings: totalReferralEarnings
      }
    });
  } catch (error) {
    console.error('Error fetching referrals:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /user/transactions
 * List all transactions
 */
router.get('/transactions', async (req, res) => {
  try {
    const { type, status, limit = 50 } = req.query;

    let query = supabase
      .from('transactions')
      .select('*')
      .eq('user_id', req.user.user_id)
      .order('created_at', { ascending: false })
      .limit(parseInt(limit));

    if (type) {
      query = query.eq('type', type);
    }

    if (status) {
      query = query.eq('status', status);
    }

    const { data: transactions, error } = await query;

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch transactions' });
    }

    res.json({
      success: true,
      transactions: transactions.map(t => ({
        id: t.id,
        type: t.type,
        amount: parseFloat(t.amount),
        status: t.status,
        referral_level: t.referral_level,
        notes: t.notes,
        created_at: t.created_at,
        updated_at: t.updated_at
      }))
    });
  } catch (error) {
    console.error('Error fetching transactions:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
