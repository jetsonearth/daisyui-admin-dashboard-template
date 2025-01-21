import { TradeDetails, MetricsState, DIRECTIONS } from '../../../types';

interface TradeBaseValues {
    totalShares: number;
    remainingShares: number;
    totalCost: number;
    entryPrice: number;
    avgCost: number;
    trimmedPercentage: number;
    exitPrice: number | null;
    realizedGain: number;
    realizedPercentage: number;
}

interface MetricsCalculationParams {
    avgCost: number;
    entryPrice: number;
    exitPrice: number;
    minPrice: number;
    maxPrice: number;
    totalShares: number;
    riskPerShare: number;
}

export const tradeMetricsService = {
    calculateTradeBaseValues(actions: any[]): TradeBaseValues {
        let totalShares = 0;
        let remainingShares = 0;
        let totalCost = 0;
        let entryPrice = 0;
        let avgCost = 0;
        let trimmedPercentage = 0;
        let exitPrice = null;
        let realizedGain = 0;
        let realizedPercentage = 0;

        // Find first entry price
        const firstBuyAction = actions.find(a => a.type === 'BUY');
        if (firstBuyAction) {
            entryPrice = parseFloat(firstBuyAction.price);
        }

        console.log("🎯 FIRST ENTRY CALCULATION:", {
            firstBuyAction: firstBuyAction ? {
                type: firstBuyAction.type,
                price: firstBuyAction.price,
                shares: firstBuyAction.shares,
                date: firstBuyAction.date
            } : null,
            entryPrice
        });

        for (const action of actions) {
            const shares = parseFloat(action.shares);
            const price = parseFloat(action.price);

            console.log("🎯 PROCESSING ACTION:", {
                type: action.type,
                shares,
                price,
                currentTotalShares: totalShares,
                currentAvgCost: avgCost
            });

            if (action.type === 'BUY') {
                totalShares += shares;
                remainingShares += shares;
                totalCost += shares * price;
                if (totalShares > 0) {
                    avgCost = totalCost / totalShares;
                    if (entryPrice === 0) {
                        entryPrice = price;
                    }
                }
            } else {
                remainingShares -= shares;
                trimmedPercentage = ((totalShares - remainingShares) / totalShares) * 100;
                // Calculate realized PnL for this sell
                const gainOnThisSell = (price - avgCost) * shares;
                realizedGain += gainOnThisSell;
                realizedPercentage = (realizedGain / (avgCost * totalShares)) * 100;
                if (remainingShares === 0) {
                    exitPrice = price;
                }
            }
        }

        console.log("🎯 FINAL TRADE VALUES:", {
            totalShares,
            remainingShares,
            entryPrice,
            avgCost,
            exitPrice,
            realizedGain,
            realizedPercentage,
            totalCost
        });

        return {
            totalShares,
            remainingShares,
            entryPrice,
            exitPrice,
            avgCost,
            totalCost,
            trimmedPercentage,
            realizedGain,
            realizedPercentage
        };
    },

    calculateLongTradeMetrics(
        metrics: MetricsState,
        params: MetricsCalculationParams,
        stopLossPrice: number,
        realizedGain: number
    ) {
        const { avgCost, entryPrice, exitPrice, minPrice, maxPrice, totalShares, riskPerShare } = params;

        // MAE calculations - use stop loss if price went below it
        // const effectiveMinPrice = stopLossPrice && minPrice < stopLossPrice
        //     ? stopLossPrice  // If price went below stop loss, use stop loss as MAE
        //     : minPrice;     // Otherwise use actual lowest price

        const maeDiff = Math.max(0, entryPrice - minPrice);
        metrics.mae = {
            price: minPrice,
            r: maeDiff / riskPerShare,
            dollars: maeDiff * totalShares,
        };

        // MFE calculations - no capping for profit potential
        const mfeDiff = Math.max(0, maxPrice - entryPrice);
        metrics.mfe = {
            price: maxPrice,
            r: mfeDiff / riskPerShare,
            dollars: mfeDiff * totalShares,
        };

        // ETD calculations - no capping, want to see full potential missed
        const etdDiff = Math.max(0, maxPrice - exitPrice);
        metrics.etd = {
            dollars: etdDiff * totalShares,
            r: etdDiff / riskPerShare,
        };

        // RDT calculations - no capping for target potential
        const target = entryPrice + (5 * riskPerShare);
        const rdtDiff = target - maxPrice;
        metrics.rdt = {
            dollars: rdtDiff * totalShares,
            r: rdtDiff / riskPerShare,
        };

        // RDS calculations - use effective min price since it's risk-related
        const rdsDiff = Math.max(0, minPrice - stopLossPrice);
        metrics.rds = {
            dollars: rdsDiff * totalShares,
            r: rdsDiff / riskPerShare,
        };

        // Efficiency calculations
        metrics.efficiency = {
            entry: (maxPrice - entryPrice) / (maxPrice - minPrice),
            exit: 1 - (maxPrice - exitPrice) / (maxPrice - minPrice),
            total: (exitPrice - entryPrice) / (maxPrice - minPrice)
        };

        metrics.realized = {
            target: target,
            gain: realizedGain,
            percentage: (realizedGain / (avgCost * totalShares)) * 100,
            rrr: realizedGain / (riskPerShare * totalShares)
        };
        console.log("REALIZED: ", metrics.realized);

    },

    calculateShortTradeMetrics(
        metrics: MetricsState,
        params: MetricsCalculationParams,
        stopLossPrice: number,
        realizedGain: number
    ) {
        const { avgCost, entryPrice, exitPrice, minPrice, maxPrice, totalShares, riskPerShare } = params;

        // For short trades, stop loss is our ceiling
        // const effectiveMaxPrice = stopLossPrice && maxPrice > stopLossPrice
        //     ? stopLossPrice  // If price went above stop loss, use stop loss as MAE
        //     : maxPrice;     // Otherwise use actual highest price

        // MAE calculations - use stop loss if price went above it
        const maeDiff = Math.max(0, maxPrice - entryPrice);
        metrics.mae = {
            price: maxPrice,
            r: maeDiff / riskPerShare,
            dollars: maeDiff * totalShares,
        };

        // MFE calculations
        const mfeDiff = Math.max(0, entryPrice - minPrice);
        metrics.mfe = {
            price: minPrice,
            r: mfeDiff / riskPerShare,
            dollars: mfeDiff * totalShares,
        };

        // ETD calculations for shorts
        const etdDiff = Math.max(0, exitPrice - minPrice);
        metrics.etd = {
            dollars: etdDiff * totalShares,
            r: etdDiff / riskPerShare,
        };

        // RDT calculations for shorts (5R target)
        const target = entryPrice - (5 * riskPerShare);
        const rdtDiff = minPrice - target;
        metrics.rdt = {
            dollars: rdtDiff * totalShares,
            r: rdtDiff / riskPerShare,
        };

        // RDS calculations for shorts
        const rdsDiff = Math.max(0, stopLossPrice - maxPrice);
        metrics.rds = {
            dollars: rdsDiff * totalShares,
            r: rdsDiff / riskPerShare,
        };

        // Efficiency calculations for short trades
        metrics.efficiency = {
            entry: 1 - (entryPrice - minPrice) / (maxPrice - minPrice),  // How much of the move we captured from entry
            exit: (exitPrice - minPrice) / (maxPrice - minPrice),  // How much we captured to exit
            total: (entryPrice - exitPrice) / (maxPrice - minPrice)  // Total efficiency of the trade
        };

        metrics.realized = {
            target: target,
            gain: realizedGain,
            percentage: (realizedGain / (avgCost * totalShares)) * 100,
            rrr: realizedGain / (riskPerShare * totalShares)
        };
    },

    async calculateMetrics(
        tradeDetails: TradeDetails,
        entryPrice: number,
        avgCost: number,
        exitPrice: number | null,
        totalShares: number,
        remainingShares: number,
        setCalculationStage: (stage: string | null) => void,
        setShowMetrics: (show: boolean) => void,
        setMetricsModalProps: (props: any) => void,
        existingTrade: any,
        currentMetrics: MetricsState
    ): Promise<MetricsState> {
        const newMetrics = { ...currentMetrics };
        const isLongTrade = tradeDetails.direction === DIRECTIONS.LONG;

        try {
            if (!exitPrice) return newMetrics;

            // If this is an existing trade, check its current metrics
            if (existingTrade?.mae_price && existingTrade?.mfe_price) {
                // Return metrics from existing trade
                return {
                    mae: {
                        price: Number(existingTrade.mae_price),
                        r: Number(existingTrade.mae_r),
                        dollars: Number(existingTrade.mae_dollars),
                        ticks: Number(existingTrade.mae_ticks)
                    },
                    mfe: {
                        price: Number(existingTrade.mfe_price),
                        r: Number(existingTrade.mfe_r),
                        dollars: Number(existingTrade.mfe_dollars),
                        ticks: Number(existingTrade.mfe_ticks)
                    },
                    efficiency: {
                        entry: Number(existingTrade.entry_efficiency),
                        exit: Number(existingTrade.exit_efficiency),
                        total: Number(existingTrade.total_efficiency)
                    },
                    atr: {
                        dollars: Number(existingTrade.atr),
                        r: Number(existingTrade.atr) / Number(existingTrade.risk_per_share)
                    },
                    etd: {
                        dollars: Number(existingTrade.etd_dollars),
                        r: Number(existingTrade.etd_r),
                        ticks: Number(existingTrade.etd_ticks)
                    },
                    rdt: {
                        dollars: Number(existingTrade.rdt_dollars),
                        r: Number(existingTrade.rdt_r),
                        ticks: Number(existingTrade.rdt_ticks)
                    },
                    rds: {
                        dollars: Number(existingTrade.rds_dollars),
                        r: Number(existingTrade.rds_r),
                        ticks: Number(existingTrade.rds_ticks)
                    },
                    risk: {
                        perShare: Number(existingTrade.risk_per_share),
                        total: Number(existingTrade.current_risk_amount)
                    },
                    realized: {
                        target: Number(existingTrade.r_target_5),
                        gain: Number(existingTrade.realized_pnl),
                        percentage: Number(existingTrade.realized_pnl_percentage),
                        rrr: Number(existingTrade.risk_reward_ratio)
                    },
                    price: {
                        entry: Number(existingTrade.entry_price),
                        exit: Number(existingTrade.exit_price),
                        avgCost: Number(existingTrade.entry_price),
                        stopLoss: Number(existingTrade.stop_loss_price)
                    }
                };
            }

            setCalculationStage('fetching');
            const entryDate = new Date(tradeDetails.actions[0].date);
            const exitDate = exitPrice
                ? new Date(tradeDetails.actions[tradeDetails.actions.length - 1].date)
                : new Date();

            setShowMetrics(true);

            return new Promise((resolve) => {
                setMetricsModalProps({
                    ticker: tradeDetails.ticker,
                    entryDate,
                    exitDate,
                    onPricesSubmit: async (minPrice: number, maxPrice: number) => {
                        if (minPrice === 0 && maxPrice === 0) {
                            setCalculationStage(null);
                            resolve(newMetrics);
                            return;
                        }

                        setCalculationStage('calculating');

                        // Get the first entry price for risk calculation
                        const firstAction = tradeDetails.actions.find(action => 
                            isLongTrade ? action.type === 'BUY' : action.type === 'SELL'
                        );
                        const firstEntryPrice = firstAction ? parseFloat(firstAction.price) : entryPrice;
                        
                        // Calculate risk per share based on first entry price, not average cost
                        const riskPerShare = Math.abs(firstEntryPrice - parseFloat(tradeDetails.stopLossPrice));

                        // Set prices
                        newMetrics.price = {
                            entry: entryPrice,
                            exit: exitPrice,
                            avgCost: avgCost,
                            stopLoss: parseFloat(tradeDetails.stopLossPrice)
                        };

                        // Calculate risk
                        newMetrics.risk = {
                            perShare: riskPerShare,
                            total: riskPerShare * totalShares
                        };

                        const params = {
                            avgCost,
                            entryPrice: firstEntryPrice, // Use first entry price for calculations
                            exitPrice,
                            minPrice,
                            maxPrice,
                            totalShares,
                            riskPerShare
                        };

                        const baseValues = this.calculateTradeBaseValues(tradeDetails.actions);
                        if (isLongTrade) {
                            this.calculateLongTradeMetrics(newMetrics, params, parseFloat(tradeDetails.stopLossPrice), baseValues.realizedGain);
                        } else {
                            this.calculateShortTradeMetrics(newMetrics, params, parseFloat(tradeDetails.stopLossPrice), baseValues.realizedGain);
                        }

                        // Calculate ATR
                        const availableRange = Math.abs(newMetrics.mfe.price - newMetrics.mae.price);
                        newMetrics.atr = {
                            dollars: availableRange * totalShares,
                            r: availableRange / riskPerShare
                        };

                        setShowMetrics(false);
                        setCalculationStage(null);
                        resolve(newMetrics);
                    }
                });
            });
        } catch (error) {
            console.error('Error calculating metrics:', error);
            setCalculationStage(null);
            return newMetrics;
        }
    }
};
