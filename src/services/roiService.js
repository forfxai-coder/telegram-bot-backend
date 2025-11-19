import cron from 'node-cron';
import { supabase } from '../supabase.js';
import { distributeReferralCommission } from './referralService.js';

/**
 * Package ROI configurations
 * Package 1: $35–$499 → 0.5% per day
 * Package 2: $500–$4,999 → 1% per day
 * Package 3: $5,000–$100,000 → 2% per day
 */
const PACKAGE_ROI = {
  1: { min: 35, max: 499, percent: 0.5 },
  2: { min: 500, max: 4999, percent: 1.0 },
  3: { min: 5000, max: 100000, percent: 2.0 }
};

/**
 * Determine package type based on investment amount
 * @param {number} amount - Investment amount
 * @returns {number|null} - Package type (1, 2, or 3) or null if invalid
 */
export function getPackageType(amount) {
  if (amount >= 35 && amount <= 499) {
    return 1;
  } else if (amount >= 500 && amount <= 4999) {
    return 2;
  } else if (amount >= 5000 && amount <= 100000) {
    return 3;
  }
  return null;
}

/**
 * Get ROI percentage for a package type
 * @param {number} packageType - Package type (1, 2, or 3)
 * @returns {number} - ROI percentage
 */
export function getROIPercent(packageType) {
  return PACKAGE_ROI[packageType]?.percent || 0;
}

/**
 * Calculate and distribute daily ROI for all active investments
 * Runs daily at 8PM IST using node-cron
 * For each active investment → calculate ROI → credit to wallet → save in roi_history
 * Also trigger referral commissions on ROI
 */
export async function calculateDailyROI() {
  try {
    console.log('Starting daily ROI calculation...');

    // Get all active investments
    const { data: investments, error: investmentsError } = await supabase
      .from('investments')
      .select('*')
      .eq('status', 'active');

    if (investmentsError) {
      console.error('Error fetching investments:', investmentsError);
      return { success: false, error: investmentsError.message };
    }

    if (!investments || investments.length === 0) {
      console.log('No active investments found');
      return { success: true, processed: 0 };
    }

    const today = new Date().toISOString().split('T')[0];
    let processed = 0;
    let errors = 0;

    for (const investment of investments) {
      try {
        // Check if ROI already calculated for today
        const { data: existingROI } = await supabase
          .from('roi_history')
          .select('id')
          .eq('user_id', investment.user_id)
          .eq('investment_id', investment.id)
          .eq('date', today)
          .single();

        if (existingROI) {
          console.log(`ROI already calculated for investment ${investment.id} today`);
          continue;
        }

        // Calculate ROI amount
        const roiAmount = (parseFloat(investment.amount) * parseFloat(investment.daily_roi_percent)) / 100;

        // Get user current balance
        const { data: user, error: userError } = await supabase
          .from('users')
          .select('balance, total_earned')
          .eq('id', investment.user_id)
          .single();

        if (userError) {
          console.error(`Error fetching user ${investment.user_id}:`, userError);
          errors++;
          continue;
        }

        // Update user balance and total_earned
        const newBalance = (parseFloat(user.balance) + roiAmount).toFixed(2);
        const newTotalEarned = (parseFloat(user.total_earned) + roiAmount).toFixed(2);

        const { error: updateError } = await supabase
          .from('users')
          .update({
            balance: newBalance,
            total_earned: newTotalEarned
          })
          .eq('id', investment.user_id);

        if (updateError) {
          console.error(`Error updating user balance ${investment.user_id}:`, updateError);
          errors++;
          continue;
        }

        // Record ROI in history
        const { error: roiHistoryError } = await supabase
          .from('roi_history')
          .insert({
            user_id: investment.user_id,
            investment_id: investment.id,
            amount: roiAmount,
            date: today
          });

        if (roiHistoryError) {
          console.error(`Error recording ROI history for investment ${investment.id}:`, roiHistoryError);
          errors++;
          continue;
        }

        // Create ROI transaction
        const { data: roiTransaction, error: transError } = await supabase
          .from('transactions')
          .insert({
            user_id: investment.user_id,
            type: 'roi',
            amount: roiAmount,
            status: 'completed',
            investment_id: investment.id,
            notes: `Daily ROI from investment ${investment.id}`
          })
          .select()
          .single();

        if (transError) {
          console.error(`Error creating ROI transaction for investment ${investment.id}:`, transError);
          // Don't fail the whole process if transaction creation fails
        }

        // Trigger referral commissions on ROI
        if (roiTransaction) {
          try {
            await distributeReferralCommission(investment.user_id, roiAmount, roiTransaction.id);
          } catch (refError) {
            console.error(`Error distributing referral commission for ROI ${roiTransaction.id}:`, refError);
            // Don't fail ROI calculation if referral commission fails
          }
        }

        processed++;
        console.log(`ROI calculated for user ${investment.user_id}, investment ${investment.id}: $${roiAmount}`);
      } catch (error) {
        console.error(`Error processing investment ${investment.id}:`, error);
        errors++;
      }
    }

    console.log(`Daily ROI calculation completed. Processed: ${processed}, Errors: ${errors}`);
    return { success: true, processed, errors };
  } catch (error) {
    console.error('Error in calculateDailyROI:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Start cron job for daily ROI at 8PM IST (2:30 PM UTC)
 * IST is UTC+5:30, so 8PM IST = 2:30 PM UTC
 */
export function startROICronJob() {
  // Cron expression: 30 14 * * * (2:30 PM UTC daily)
  // This equals 8:00 PM IST
  cron.schedule('30 14 * * *', async () => {
    console.log('Cron job triggered: Calculating daily ROI...');
    await calculateDailyROI();
  }, {
    scheduled: true,
    timezone: 'UTC'
  });

  console.log('ROI cron job scheduled: Daily at 8:00 PM IST (2:30 PM UTC)');
}

/**
 * Initialize ROI service
 */
export function initializeROIService() {
  startROICronJob();
  console.log('ROI Service initialized');
}
