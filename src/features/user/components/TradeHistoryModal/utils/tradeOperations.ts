import { supabase } from '../../../../../config/supabaseClient';
import { Trade, TradeDetails, TRADE_STATUS } from '../../../../../types';
import { metricsService } from '../../../../../features/metrics/metricsService';
import { capitalService } from '../../../../../services/capitalService';
import { toast } from 'react-toastify';
import { calculateTradeBaseValues } from './calculations';

export const deleteTrade = async (
    existingTrade: Trade,
    onClose: () => void,
    onTradeAdded: () => void
) => {
    try {
        // First reverse the capital impact
        await metricsService.handleTradeDelete(existingTrade);

        // Then delete the trade from database
        const { error } = await supabase
            .from('trades')
            .delete()
            .eq('id', existingTrade.id);

        if (error) throw error;

        toast.success('Trade deleted successfully');
        onClose();
        onTradeAdded();
    } catch (error) {
        console.error('Error deleting trade:', error);
        toast.error('Failed to delete trade');
    }
};

export const submitTrade = async (
    tradeDetails: TradeDetails,
    existingTrade: Trade | null,
    metrics: any,
    setMetrics: (metrics: any) => void,
    setCalculationStage: (stage: string | null) => void,
    setShowMetrics: (show: boolean) => void,
    onClose: () => void,
    onTradeAdded?: () => void,
    onSave?: () => void
) => {
    try {
        // Initialize metrics structure if it's undefined
        if (!metrics.efficiency) {
            metrics.efficiency = {
                entry: 0,
                exit: 0,
                total: 0
            };
        }
        if (!metrics.mae) {
            metrics.mae = {
                price: 0,
                r: 0,
                dollars: 0
            };
        }
        if (!metrics.mfe) {
            metrics.mfe = {
                price: 0,
                r: 0,
                dollars: 0
            };
        }
        if (!metrics.rdt) {
            metrics.rdt = {
                dollars: 0,
                r: 0
            };
        }
        if (!metrics.rds) {
            metrics.rds = {
                dollars: 0,
                r: 0
            };
        }
        if (!metrics.etd) {
            metrics.etd = {
                dollars: 0,
                r: 0
            };
        }
        if (!metrics.realized) {
            metrics.realized = {
                target: 0,
                gain: 0,
                rrr: 0
            };
        }

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            toast.error('Please log in to add trades');
            return;
        }

        // Calculate base trade values
        const { totalShares, remainingShares, entryPrice, exitPrice, avgCost, totalCost, trimmedPercentage, realizedGain, realizedPercentage } = calculateTradeBaseValues(tradeDetails.actions);

        // Prepare trade data for database
        const updatedTrade = {
            ticker: tradeDetails.ticker,
            direction: tradeDetails.direction,
            asset_type: tradeDetails.assetType,
            stop_loss_price: tradeDetails.stopLossPrice,
            trailing_stoploss: tradeDetails.trailingStopLoss || null,
            strategy: tradeDetails.strategy || null,
            setups: tradeDetails.setups.length > 0 ? tradeDetails.setups : null,
            user_id: user.id,
            created_at: new Date().toISOString(),
            entry_datetime: tradeDetails.actions[0].date.toISOString(),
            entry_price: avgCost,
            total_shares: totalShares,
            total_cost: avgCost * totalShares,
            remaining_shares: remainingShares,
            trimmed_percentage: trimmedPercentage,
            status: remainingShares > 0 ? TRADE_STATUS.OPEN : TRADE_STATUS.CLOSED,
            risk_per_share: Math.abs(entryPrice - parseFloat(tradeDetails.stopLossPrice)),
            ...(remainingShares === 0 && {
                exit_datetime: tradeDetails.actions[tradeDetails.actions.length - 1].date.toISOString()
            }),

            // Calculate holding period in days
            holding_period: exitPrice ?
                Math.ceil((tradeDetails.actions[tradeDetails.actions.length - 1].date.getTime() -
                    tradeDetails.actions[0].date.getTime()) / (1000 * 60 * 60 * 24)) : 0,

            // Add all metrics fields
            mae_price: metrics.mae.price,
            mae_r: metrics.mae.r,
            mae_dollars: metrics.mae.dollars,
            mfe_price: metrics.mfe.price,
            mfe_r: metrics.mfe.r,
            mfe_dollars: metrics.mfe.dollars,
            entry_efficiency: metrics.efficiency.entry,
            exit_efficiency: metrics.efficiency.exit,
            total_efficiency: metrics.efficiency.total,
            rdt_dollars: metrics.rdt.dollars,
            rdt_r: metrics.rdt.r,
            rds_dollars: metrics.rds.dollars,
            rds_r: metrics.rds.r,
            etd_dollars: metrics.etd.dollars,
            etd_r: metrics.etd.r,
            r_target_5: metrics.realized.target,
            realized_pnl: realizedGain,
            realized_pnl_percentage: realizedPercentage,
            risk_reward_ratio: metrics.realized.rrr,
            outcome_status: remainingShares === 0
                ? metrics.realized.gain > 0
                    ? 1  // winning trade
                    : metrics.realized.gain < 0
                        ? -1  // losing trade
                        : 0   // wash trade
                : null,  // trade not closed yet

            action_types: tradeDetails.actions.map(a => a.type),
            action_datetimes: tradeDetails.actions.map(a => a.date.toISOString()),
            action_prices: tradeDetails.actions.map(a => parseFloat(a.price)),
            action_shares: tradeDetails.actions.map(a => parseFloat(a.shares))
        };

        let result;
        if (existingTrade) {
            const { data, error } = await supabase
                .from('trades')
                .update(updatedTrade)
                .eq('id', existingTrade.id)
                .eq('user_id', user.id)
                .select();

            if (error) throw error;
            result = data;

            // Recalculate metrics after modifying an existing trade
            await metricsService.handleTradeModification(user.id, result[0]);
            toast.success('Trade updated successfully!');
        } else {
            const { data, error } = await supabase
                .from('trades')
                .insert(updatedTrade)
                .select();

            if (error) throw error;
            result = data;
            toast.success('Trade added successfully!');
        }

        // Handle capital changes and metrics updates
        if (result[0].status === TRADE_STATUS.CLOSED || metrics.realized.gain !== 0) {
            await capitalService.handleRealizedPnL(result[0]);
        }

        if (remainingShares === 0) {
            const allTrades = await metricsService.fetchTrades();
            const closedTrades = allTrades.filter(t => t.status === TRADE_STATUS.CLOSED);

            if (closedTrades.length > 0) {
                const performanceMetrics = await metricsService.calculateTradePerformanceMetrics(closedTrades);
                await metricsService.upsertPerformanceMetrics(user.id, performanceMetrics);
            }
        }

        onTradeAdded?.();
        if (onSave) onSave();
        onClose();
    } catch (error) {
        console.error('Error submitting trade:', error);
        toast.error(existingTrade ? 'Failed to update trade' : 'Failed to add trade');
        setCalculationStage(null);
        setShowMetrics(false);
    }
};
