import { supabase } from '../supabase.js';

/**
 * Referral commission percentages by level
 */
const REFERRAL_COMMISSIONS = {
  1: 10.0,
  2: 5.0,
  3: 3.0,
  4: 2.0,
  5: 1.0,
  6: 0.5,
  7: 0.5,
  8: 0.5,
  9: 0.5,
  10: 0.5,
  11: 0.25,
  12: 0.25,
  13: 0.25,
  14: 0.25,
  15: 0.25
};

/**
 * Get referral chain for a user (up to 15 levels)
 * @param {string} userId - User ID
 * @returns {Array} - Array of referrer IDs from level 1 to 15
 */
export async function getReferralChain(userId) {
  const chain = [];
  let currentUserId = userId;
  let level = 1;

  while (level <= 15) {
    // Get referrer of current user
    const { data: user, error } = await supabase
      .from('users')
      .select('referrer_id')
      .eq('id', currentUserId)
      .single();

    if (error || !user || !user.referrer_id) {
      break;
    }

    chain.push({
      referrer_id: user.referrer_id,
      level: level
    });

    currentUserId = user.referrer_id;
    level++;
  }

  return chain;
}

/**
 * Distribute referral commission for a deposit
 * @param {string} userId - User who made the deposit
 * @param {number} depositAmount - Deposit amount
 * @param {string} transactionId - Transaction ID of the deposit
 */
export async function distributeReferralCommission(userId, depositAmount, transactionId) {
  try {
    const referralChain = await getReferralChain(userId);

    if (referralChain.length === 0) {
      return;
    }

    const commissions = [];

    for (const { referrer_id, level } of referralChain) {
      const commissionPercent = REFERRAL_COMMISSIONS[level];
      if (!commissionPercent) continue;

      const commissionAmount = (depositAmount * commissionPercent) / 100;

      // Update referrer's balance
      const { error: balanceError } = await supabase.rpc('increment_balance', {
        user_id: referrer_id,
        amount: commissionAmount
      });

      // If RPC doesn't exist, use update query
      if (balanceError) {
        const { data: user, error: fetchError } = await supabase
          .from('users')
          .select('balance, total_earned')
          .eq('id', referrer_id)
          .single();

        if (fetchError) {
          console.error(`Error fetching user ${referrer_id}:`, fetchError);
          continue;
        }

        const { error: updateError } = await supabase
          .from('users')
          .update({
            balance: (parseFloat(user.balance) + commissionAmount).toFixed(2),
            total_earned: (parseFloat(user.total_earned) + commissionAmount).toFixed(2)
          })
          .eq('id', referrer_id);

        if (updateError) {
          console.error(`Error updating balance for user ${referrer_id}:`, updateError);
          continue;
        }
      }

      // Create referral transaction
      const { error: transError } = await supabase
        .from('transactions')
        .insert({
          user_id: referrer_id,
          type: 'referral',
          amount: commissionAmount,
          status: 'completed',
          referral_level: level,
          notes: `Referral commission from level ${level}`
        });

      if (transError) {
        console.error(`Error creating referral transaction for user ${referrer_id}:`, transError);
      }

      commissions.push({
        referrer_id,
        level,
        amount: commissionAmount
      });
    }

    return commissions;
  } catch (error) {
    console.error('Error distributing referral commission:', error);
    throw error;
  }
}

/**
 * Get referral tree for a user (all referred users up to 15 levels)
 * @param {string} userId - User ID
 * @returns {Object} - Referral tree structure
 */
export async function getReferralTree(userId) {
  try {
    const tree = {};

    // Get all referrals at each level
    for (let level = 1; level <= 15; level++) {
      const { data: referrals, error } = await supabase
        .from('referrals')
        .select(`
          referred_id,
          level,
          users:referred_id (
            id,
            telegram_id,
            username,
            first_name,
            total_invested,
            total_earned
          )
        `)
        .eq('referrer_id', userId)
        .eq('level', level);

      if (error) {
        console.error(`Error fetching referrals at level ${level}:`, error);
        continue;
      }

      if (referrals && referrals.length > 0) {
        tree[level] = referrals.map(ref => ({
          user_id: ref.referred_id,
          telegram_id: ref.users?.telegram_id,
          username: ref.users?.username,
          first_name: ref.users?.first_name,
          total_invested: parseFloat(ref.users?.total_invested || 0),
          total_earned: parseFloat(ref.users?.total_earned || 0)
        }));
      }
    }

    return tree;
  } catch (error) {
    console.error('Error getting referral tree:', error);
    throw error;
  }
}

/**
 * Create referral relationship
 * @param {string} referrerId - Referrer user ID
 * @param {string} referredId - Referred user ID
 */
export async function createReferralRelationship(referrerId, referredId) {
  try {
    // Get the level by traversing up the chain
    const referralChain = await getReferralChain(referredId);
    const level = referralChain.length + 1;

    if (level > 15) {
      return null; // Max level reached
    }

    // Check if relationship already exists
    const { data: existing } = await supabase
      .from('referrals')
      .select('id')
      .eq('referrer_id', referrerId)
      .eq('referred_id', referredId)
      .single();

    if (existing) {
      return existing;
    }

    // Create referral relationship
    const { data, error } = await supabase
      .from('referrals')
      .insert({
        referrer_id: referrerId,
        referred_id: referredId,
        level: level
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating referral relationship:', error);
      return null;
    }

    return data;
  } catch (error) {
    console.error('Error in createReferralRelationship:', error);
    return null;
  }
}

