import { supabase } from '../../../config/supabaseClient';
import { toast } from 'react-toastify';
import { metricsService } from '../../../features/metrics/metricsService';
import { capitalService } from '../../../services/capitalService';
import { TradeDetails, MetricsState, TRADE_STATUS } from '../../../types';
import { tradeMetricsService } from './tradeMetricsService';

export const tradeSubmissionService = {
    async submitTrade(
        tradeDetails: TradeDetails,
        existingTrade: any,
        metrics: MetricsState,
        setMetrics: (metrics: MetricsState) => void,
        onTradeAdded: () => void,
        onSave: () => void,
        onClose: () => void,
        setCalculationStage: (stage: string | null) => void,
        setShowMetrics: (show: boolean) => void,
        setMetricsModalProps: (props: any) => void,
        initialMetricsState: MetricsState
    ) {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                toast.error('Please log in to add trades');
                return;
            }

            // Calculate base trade values using the metrics service
            const { totalShares, remainingShares, entryPrice, exitPrice, avgCost, totalCost, trimmedPercentage, realizedGain, realizedPercentage } = 
                tradeMetricsService.calculateTradeBaseValues(tradeDetails.actions);

            // Calculate metrics using the metrics service
            const updatedMetrics = await tradeMetricsService.calculateMetrics(
                tradeDetails,
                entryPrice,
                avgCost,
                exitPrice,
                totalShares,
                remainingShares,
                setCalculationStage,
                setShowMetrics,
                setMetricsModalProps,
                initialMetricsState
            );

            setMetrics(updatedMetrics);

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

                holding_period: exitPrice ?
                    Math.ceil((tradeDetails.actions[tradeDetails.actions.length - 1].date.getTime() -
                        tradeDetails.actions[0].date.getTime()) / (1000 * 60 * 60 * 24)) : 0,

                mae_price: updatedMetrics.mae.price,
                mae_r: updatedMetrics.mae.r,
                mae_dollars: updatedMetrics.mae.dollars,

                mfe_price: updatedMetrics.mfe.price,
                mfe_r: updatedMetrics.mfe.r,
                mfe_dollars: updatedMetrics.mfe.dollars,

                entry_efficiency: updatedMetrics.efficiency.entry,
                exit_efficiency: updatedMetrics.efficiency.exit,
                total_efficiency: updatedMetrics.efficiency.total,

                rdt_dollars: updatedMetrics.rdt.dollars,
                rdt_r: updatedMetrics.rdt.r,

                rds_dollars: updatedMetrics.rds.dollars,
                rds_r: updatedMetrics.rds.r,

                etd_dollars: updatedMetrics.etd.dollars,
                etd_r: updatedMetrics.etd.r,

                r_target_5: updatedMetrics.realized.target,
                realized_pnl: realizedGain,
                realized_pnl_percentage: realizedPercentage,
                risk_reward_ratio: updatedMetrics.realized.rrr,
                outcome_status: remainingShares === 0
                    ? updatedMetrics.realized.gain > 0
                        ? 1  // winning trade
                        : updatedMetrics.realized.gain < 0
                            ? -1  // losing trade
                            : 0   // wash trade
                    : null,  // trade not closed yet

                action_types: tradeDetails.actions.map(a => a.type),
                action_datetimes: tradeDetails.actions.map(a => a.date.toISOString()),
                action_prices: tradeDetails.actions.map(a => parseFloat(a.price)),
                action_shares: tradeDetails.actions.map(a => parseFloat(a.shares))
            };

            let result: any;
            if (existingTrade) {
                console.log('📊 Updating existing trade:', existingTrade.id);
                const { data, error } = await supabase
                    .from('trades')
                    .update(updatedTrade)
                    .eq('id', existingTrade.id)
                    .eq('user_id', user.id)
                    .select();

                if (error) throw error;
                result = data;
                console.log('📊 Trade updated successfully:', result[0].id);
            } else {
                console.log('📊 Creating new trade');
                const { data, error } = await supabase
                    .from('trades')
                    .insert(updatedTrade)
                    .select();

                if (error) throw error;
                result = data;
                console.log('📊 New trade created:', result[0].id);
            }

            // Handle closed trades
            if (result[0].status === TRADE_STATUS.CLOSED) {
                // Calculate efficiencies with the trade's prices
                await metricsService.handleTradeModification(user.id, result[0]);
            }

            toast.success(existingTrade ? 'Trade updated successfully!' : 'Trade added successfully!');

            // Handle capital changes for historical trades
            if (result[0].status === TRADE_STATUS.CLOSED || updatedMetrics.realized.gain !== 0) {
                await capitalService.handleRealizedPnL(result[0]);
            }

            // Update metrics when trade is closed
            if (remainingShares === 0) {
                const allTrades = await metricsService.fetchTrades();
                const closedTrades = allTrades.filter(t => t.status === TRADE_STATUS.CLOSED);

                if (closedTrades.length > 0) {
                    const performanceMetrics = await metricsService.calculateTradePerformanceMetrics(closedTrades);
                    await metricsService.upsertPerformanceMetrics(user.id, {
                        ...performanceMetrics,
                        currentStreak: performanceMetrics.currentStreak,
                        longestWinStreak: performanceMetrics.longestWinStreak,
                        longestLossStreak: performanceMetrics.longestLossStreak
                    });
                }
            }

            onTradeAdded?.();
            if (onSave) onSave();
            onClose();
        } catch (error) {
            console.error('❌ Error in tradeSubmissionService:', error);
            toast.error(existingTrade ? 'Failed to update trade' : 'Failed to add trade');
            throw error;
        }
    }
};
