import { supabase } from '../../../config/supabaseClient';
import { toast } from 'react-toastify';
import { metricsService } from '../../../features/metrics/metricsService';
import { capitalService } from '../../../services/capitalService';
import { TradeDetails, MetricsState, TRADE_STATUS, DIRECTIONS, Trade } from '../../../types';
import { tradeMetricsService } from './tradeMetricsService';

export const tradeSubmissionService = {
    async submitTrade(
        tradeDetails: TradeDetails,
        existingTrade: Trade | null,
        metrics: MetricsState,
        setMetrics: (metrics: MetricsState) => void,
        onTradeAdded: () => void,
        onSave: () => void,
        onClose: () => void,
        setCalculationStage: (stage: string | null) => void,
        setShowMetrics: (show: boolean) => void,
        setMetricsModalProps: (props: any) => void,
        initialMetricsState: MetricsState,
        setIsLoading: (loading: boolean) => void
    ) 
    {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                toast.error('Please log in to add trades');
                if (setIsLoading) setIsLoading(false);
                return;
            }

            // Validate actions array
            if (!tradeDetails.actions || tradeDetails.actions.length === 0) {
                throw new Error('Trade must have at least one action');
            }

            // Validate each action has required fields
            for (const action of tradeDetails.actions) {
                if (!action.type || !action.shares || !action.price || !action.date) {
                    throw new Error('Each trade action must have type, shares, price and date');
                }
            }

            const isNewTrade = !existingTrade;

            // Calculate base trade values using the metrics service
            const { totalShares, remainingShares, entryPrice, exitPrice, avgCost, trimmedPercentage, realizedGain, realizedPercentage } = 
                tradeMetricsService.calculateTradeBaseValues(tradeDetails.actions);

            console.log("🎯 TRADE ACTIONS:", tradeDetails.actions);

            // Find first entry price (first buy for long, first sell for short)
            const firstAction = tradeDetails.actions.find(action => 
                tradeDetails.direction === DIRECTIONS.LONG ? action.type === 'BUY' : action.type === 'SELL'
            );
            const firstEntryPrice = firstAction ? parseFloat(firstAction.price) : entryPrice;
            const stopLossPrice = parseFloat(tradeDetails.stopLossPrice);
            const riskPerShare = Math.abs(firstEntryPrice - stopLossPrice);

            console.log("🎯 RISK CALCULATION:", {
                direction: tradeDetails.direction,
                firstEntryPrice,
                avgCost,
                stopLossPrice,
                riskPerShare,
                firstAction: firstAction ? {
                    type: firstAction.type,
                    price: firstAction.price,
                    shares: firstAction.shares,
                    date: firstAction.date
                } : null
            });

            console.log("Calculating... This is after user enter the MAE and MFE prices");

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
                existingTrade,
                metrics
            );

            console.log("Updated Metrics for Trade Submission:", updatedMetrics);
            setMetrics(updatedMetrics);

            // Default metrics if not calculated
            const defaultMetrics = {
                mae: { price: 0, r: 0, dollars: 0 },
                mfe: { price: 0, r: 0, dollars: 0 },
                efficiency: { entry: 0, exit: 0, total: 0 },
                etd: { dollars: 0, r: 0 },
                rdt: { dollars: 0, r: 0 },
                rds: { dollars: 0, r: 0 },
                realized: { target: 0, gain: 0, percentage: 0, rrr: 0 }
            };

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
                risk_per_share: riskPerShare,
                ...(remainingShares === 0 && {
                    exit_datetime: tradeDetails.actions[tradeDetails.actions.length - 1].date.toISOString()
                }),

                holding_period: exitPrice ?
                    Math.ceil((tradeDetails.actions[tradeDetails.actions.length - 1].date.getTime() -
                        tradeDetails.actions[0].date.getTime()) / (1000 * 60 * 60 * 24)) : 0,

                mae_price: updatedMetrics?.mae?.price || defaultMetrics.mae.price,
                mae_r: updatedMetrics?.mae?.r || defaultMetrics.mae.r,
                mae_dollars: updatedMetrics?.mae?.dollars || defaultMetrics.mae.dollars,

                mfe_price: updatedMetrics?.mfe?.price || defaultMetrics.mfe.price,
                mfe_r: updatedMetrics?.mfe?.r || defaultMetrics.mfe.r,
                mfe_dollars: updatedMetrics?.mfe?.dollars || defaultMetrics.mfe.dollars,

                entry_efficiency: updatedMetrics?.efficiency?.entry || defaultMetrics.efficiency.entry,
                exit_efficiency: updatedMetrics?.efficiency?.exit || defaultMetrics.efficiency.exit,
                total_efficiency: updatedMetrics?.efficiency?.total || defaultMetrics.efficiency.total,

                rdt_dollars: updatedMetrics?.rdt?.dollars || defaultMetrics.rdt.dollars,
                rdt_r: updatedMetrics?.rdt?.r || defaultMetrics.rdt.r,

                rds_dollars: updatedMetrics?.rds?.dollars || defaultMetrics.rds.dollars,
                rds_r: updatedMetrics?.rds?.r || defaultMetrics.rds.r,

                etd_dollars: updatedMetrics?.etd?.dollars || defaultMetrics.etd.dollars,
                etd_r: updatedMetrics?.etd?.r || defaultMetrics.etd.r,

                r_target_5: updatedMetrics?.realized?.target || defaultMetrics.realized.target,
                realized_pnl: realizedGain,
                realized_pnl_percentage: realizedPercentage,
                risk_reward_ratio: updatedMetrics?.realized?.rrr || defaultMetrics.realized.rrr,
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
                action_shares: tradeDetails.actions.map(a => parseFloat(a.shares)),

                applied_entry_tags: tradeDetails.selectedEntryTags || [],
                applied_market_tags: tradeDetails.selectedMarketTags || [],
                applied_management_tags: tradeDetails.selectedManagementTags || [],
                applied_mistake_tags: tradeDetails.selectedMistakeTags || [],
                applied_strength_tags: tradeDetails.selectedStrengthTags || [],

                entry_notes: tradeDetails.entryNotes || '',
                context_notes: tradeDetails.contextNotes || '',
                management_notes: tradeDetails.managementNotes || '',
                mistake_notes: tradeDetails.mistakeNotes || '',
                strength_notes: tradeDetails.strengthNotes || ''
            };

            console.log('📊 Build updateTrade metric object:', updatedTrade);

            let result: any;
            if (existingTrade) {
                console.log('Updating existing trade with data:', updatedTrade);
                const { data, error } = await supabase
                    .from('trades')
                    .update(updatedTrade)
                    .eq('id', existingTrade.id)
                    .eq('user_id', user.id)
                    .select();

                if (error) {
                    console.error('Supabase update error:', error);
                    console.error('Error details:', error.details, error.hint, error.message);
                    throw error;
                }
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
            
            // Always update exposure metrics when a trade is added/modified
            await metricsService.handleTradeModification(user.id, result[0]);

            // If this is a modification of an existing trade, check for deleted closing actions
            if (existingTrade && existingTrade.action_types) {
                // Get all closing actions (SELL for longs, BUY for shorts)
                const oldClosingActions = existingTrade.action_types
                    .map((type: string, index: number) => ({
                        type,
                        date: existingTrade.action_datetimes[index],
                        price: existingTrade.action_prices[index],
                        shares: existingTrade.action_shares[index]
                    }))
                    .filter((action: any) => {
                        if (existingTrade.direction === DIRECTIONS.LONG) {
                            return action.type === 'SELL';
                        } else {
                            return action.type === 'BUY';
                        }
                    });

                const newClosingActions = tradeDetails.actions
                    .filter(action => {
                        if (existingTrade.direction === DIRECTIONS.LONG) {
                            return action.type === 'SELL';
                        } else {
                            return action.type === 'BUY';
                        }
                    })
                    .map(action => ({
                        type: action.type,
                        date: action.date.toISOString(),
                        price: parseFloat(action.price),
                        shares: parseFloat(action.shares)
                    }));

                // Find deleted closing actions by comparing old and new
                const deletedClosingActions = oldClosingActions.filter(oldAction => 
                    !newClosingActions.some(newAction => 
                        newAction.date === oldAction.date && 
                        newAction.price === oldAction.price && 
                        newAction.shares === oldAction.shares
                    )
                );

                // Handle each deleted closing action
                for (const deletedAction of deletedClosingActions) {
                    console.log('Found deleted closing action:', { 
                        deletedAction,
                        tradeDirection: existingTrade.direction
                    });
                    await capitalService.handleDeletedClosingAction(result[0], deletedAction);
                }
            }

            // Handle realized PnL for either:
            // 1. Completely closed trades
            // 2. Partial take-profits (when we have a closing action but trade is still open)
            if (result[0].realized_pnl && (result[0].status === TRADE_STATUS.CLOSED || 
                (tradeDetails.actions[tradeDetails.actions.length - 1].type === 'SELL' && result[0].direction === DIRECTIONS.LONG) || 
                (tradeDetails.actions[tradeDetails.actions.length - 1].type === 'BUY' && result[0].direction === DIRECTIONS.SHORT))) {
                console.log("Handling realized PnL:", {
                    status: result[0].status,
                    realizedPnl: result[0].realized_pnl,
                    remainingShares: result[0].remaining_shares
                });
                await capitalService.handleRealizedPnL(result[0]);
            }

            // Update metrics when trade is closed
            if (remainingShares === 0) {
                console.log('🎯 Trade closed, updating performance metrics...');
                const allTrades = await metricsService.fetchTrades({
                    columns: [
                        'realized_pnl',
                        'realized_pnl_percentage',
                        'action_prices',
                        'stop_loss_price',
                        'total_shares',
                        'status',
                        'entry_price',
                        'exit_price',
                        'direction',
                        'outcome_status',
                        'ticker',
                        'trade_id'
                    ]
                });
                console.log('📊 All trades fetched:', allTrades.length);
                const closedTrades = allTrades.filter(t => t.status === TRADE_STATUS.CLOSED);
                console.log('📊 Closed trades:', closedTrades.length);

                if (closedTrades.length > 0) {
                    console.log('🧮 Calculating performance metrics...');
                    const performanceMetrics = await metricsService.calculateTradePerformanceMetrics(closedTrades);
                    console.log('📈 Performance metrics calculated:', performanceMetrics);
                    
                    console.log('💾 Upserting performance metrics...');
                    await metricsService.upsertPerformanceMetrics(user.id, {
                        ...performanceMetrics,
                        currentStreak: performanceMetrics.currentStreak,
                        longestWinStreak: performanceMetrics.longestWinStreak,
                        longestLossStreak: performanceMetrics.longestLossStreak
                    });
                    console.log('✅ Performance metrics updated successfully');
                }

                // Only hide loading after success toast and callbacks
                if (setIsLoading) {
                    setIsLoading(false);
                }
            }

            // Clear all caches after trade modification
            localStorage.removeItem('portfolio_complete_cache');
            localStorage.removeItem('trades_cache');
            console.log('🧹 Cleared all caches after trade modification');

            // If successful, update UI and close modal
            toast.success(isNewTrade ? "Trade created successfully!" : "Trade updated successfully!");

            // Call callbacks if they exist
            if (onTradeAdded) onTradeAdded();
            if (onSave) onSave();
            if (onClose) onClose();
            
        } catch (error) {
            toast.error("Failed to save trade");
            // Hide loading on error
            if (setIsLoading) {
                setIsLoading(false);
            }
            throw error;
        }
    },

    async deleteTrade(trade: any) {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                toast.error('Please log in to delete trades');
                return;
            }

            // Notify deletion start
            toast.loading('Deleting trade...', {
                id: 'trade-deletion',
                duration: Infinity,
                icon: '🗑️',
                style: {
                    background: 'var(--base-100)',
                    color: 'var(--base-content)',
                    borderRadius: '0.5rem',
                    padding: '1rem',
                }
            });

            // If trade is closed, we need to reverse the capital changes
            if (trade.status === TRADE_STATUS.CLOSED) {
                await capitalService.handleDeletedClosingAction(trade, {
                    type: trade.direction === DIRECTIONS.LONG ? 'SELL' : 'BUY',
                    date: trade.exit_datetime,
                    price: trade.exit_price,
                    shares: trade.total_shares
                });
            }

            // Delete the trade
            const { error } = await supabase
                .from('trades')
                .delete()
                .match({ id: trade.id });

            if (error) throw error;

            // Update metrics after deletion
            const allTrades = await metricsService.fetchTrades({
                columns: [
                    'realized_pnl',
                    'realized_pnl_percentage',
                    'action_prices',
                    'stop_loss_price',
                    'total_shares',
                    'status'
                ]
            });
            const closedTrades = allTrades.filter(t => t.status === TRADE_STATUS.CLOSED);

            if (closedTrades.length > 0) {
                const performanceMetrics = await metricsService.calculateTradePerformanceMetrics(closedTrades);
                await metricsService.upsertPerformanceMetrics(user.id, performanceMetrics);
            }

            toast.dismiss('trade-deletion');
            toast.success('Trade deleted successfully');
            return true;
        } catch (error) {
            console.error('Error deleting trade:', error);
            toast.dismiss('trade-deletion');
            toast.error('Failed to delete trade');
            throw error;
        }
    }
};
