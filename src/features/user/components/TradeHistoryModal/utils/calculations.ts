import { Action, MetricsState, TradeDetails } from '../../../../../types';
import { DIRECTIONS } from '../../../../../types';

const initialMetricsState: MetricsState = {
    mae: null,
    mfe: null,
    etd: null,
    rdt: null,
    rds: null,
    atr: null,
    efficiency: null,
    realized: null,
    price: null,
    risk: null
};

export const calculateTradeBaseValues = (actions: Action[]) => {
    let totalShares = 0;
    let remainingShares = 0;
    let totalCost = 0;
    let entryPrice = 0;
    let avgCost = 0;
    let trimmedPercentage = 0;
    let exitPrice = null;
    let realizedGain = 0;
    let realizedPercentage = 0;

    for (const action of actions) {
        const shares = parseFloat(action.shares);
        const price = parseFloat(action.price);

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
            trimmedPercentage = (remainingShares / totalShares) * 100;
            // Calculate realized PnL for this sell
            const gainOnThisSell = (price - avgCost) * shares;
            realizedGain += gainOnThisSell;
            realizedPercentage = (realizedGain / (avgCost * totalShares)) * 100;
            if (remainingShares === 0) {
                exitPrice = price;
            }
        }
    }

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
};

export const calculateLongTradeMetrics = (
    metrics: MetricsState,
    params: {
        entryPrice: number;
        exitPrice: number;
        minPrice: number;
        maxPrice: number;
        totalShares: number;
        riskPerShare: number;
        stopLossPrice: number;
    }
) => {
    const { entryPrice, exitPrice, minPrice, maxPrice, totalShares, riskPerShare, stopLossPrice } = params;

    // MAE calculations - use stop loss if price went below it
    const effectiveMinPrice = stopLossPrice && minPrice < stopLossPrice
        ? stopLossPrice  // If price went below stop loss, use stop loss as MAE
        : minPrice;     // Otherwise use actual lowest price

    const maeDiff = Math.max(0, entryPrice - effectiveMinPrice);
    metrics.mae = {
        price: effectiveMinPrice,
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
    const rdsDiff = Math.max(0, effectiveMinPrice - stopLossPrice);
    metrics.rds = {
        dollars: rdsDiff * totalShares,
        r: rdsDiff / riskPerShare,
    };

    // Efficiency calculations
    metrics.efficiency = {
        entry: (maxPrice - entryPrice) / (maxPrice - effectiveMinPrice),
        exit: 1 - (maxPrice - exitPrice) / (maxPrice - effectiveMinPrice),
        total: (exitPrice - entryPrice) / (maxPrice - effectiveMinPrice)
    };

    // Realized gain calculations
    const realizedDiff = exitPrice - entryPrice;
    metrics.realized = {
        target: target,
        gain: realizedDiff * totalShares,
        percentage: (realizedDiff / entryPrice) * 100,
        rrr: realizedDiff / riskPerShare
    };
};

export const calculateShortTradeMetrics = (
    metrics: MetricsState,
    params: {
        entryPrice: number;
        exitPrice: number;
        minPrice: number;
        maxPrice: number;
        totalShares: number;
        riskPerShare: number;
        stopLossPrice: number;
    }
) => {
    const { entryPrice, exitPrice, minPrice, maxPrice, totalShares, riskPerShare, stopLossPrice } = params;

    // For short trades, stop loss is our ceiling
    const effectiveMaxPrice = stopLossPrice && maxPrice > stopLossPrice
        ? stopLossPrice  // If price went above stop loss, use stop loss as MAE
        : maxPrice;     // Otherwise use actual highest price

    // MAE calculations - use stop loss if price went above it
    const maeDiff = Math.max(0, effectiveMaxPrice - entryPrice);
    metrics.mae = {
        price: effectiveMaxPrice,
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
    const rdsDiff = Math.max(0, stopLossPrice - effectiveMaxPrice);
    metrics.rds = {
        dollars: rdsDiff * totalShares,
        r: rdsDiff / riskPerShare,
    };

    // Efficiency calculations for short trades
    metrics.efficiency = {
        entry: 1 - (entryPrice - minPrice) / (effectiveMaxPrice - minPrice),  // How much of the move we captured from entry
        exit: (exitPrice - minPrice) / (effectiveMaxPrice - minPrice),  // How much we captured to exit
        total: (entryPrice - exitPrice) / (effectiveMaxPrice - minPrice)  // Total efficiency of the trade
    };

    // Realized gain calculations for shorts
    const realizedDiff = entryPrice - exitPrice;
    metrics.realized = {
        target: target,
        gain: realizedDiff * totalShares,
        percentage: (realizedDiff / entryPrice) * 100,
        rrr: realizedDiff / riskPerShare
    };
};

export const calculateMetrics = async (
    tradeDetails: TradeDetails,
    entryPrice: number,
    avgCost: number,
    exitPrice: number | null,
    totalShares: number,
    remainingShares: number,
    onMetricsSubmit: (minPrice: number, maxPrice: number) => Promise<void>
): Promise<MetricsState> => {
    const newMetrics = { ...initialMetricsState };
    const isLongTrade = tradeDetails.direction === DIRECTIONS.LONG;

    try {
        if (!exitPrice) return newMetrics;

        const entryDate = new Date(tradeDetails.actions[0].date);
        const exitDate = exitPrice
            ? new Date(tradeDetails.actions[tradeDetails.actions.length - 1].date)  // Use actual exit date if closed
            : new Date();  // Use current date if still open    

        // Create a promise that will resolve when the user submits prices
        return new Promise((resolve) => {
            onMetricsSubmit(async (minPrice: number, maxPrice: number) => {
                if (minPrice === 0 && maxPrice === 0) {
                    resolve(newMetrics);
                    return;
                }

                const riskPerShare = Math.abs(entryPrice - parseFloat(tradeDetails.stopLossPrice));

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
                    entryPrice,
                    exitPrice,
                    minPrice,
                    maxPrice,
                    totalShares,
                    riskPerShare,
                    stopLossPrice: parseFloat(tradeDetails.stopLossPrice)
                };

                if (isLongTrade) {
                    calculateLongTradeMetrics(newMetrics, params);
                } else {
                    calculateShortTradeMetrics(newMetrics, params);
                }

                // Calculate ATR using effective prices
                const availableRange = Math.abs(newMetrics.mfe.price - newMetrics.mae.price);
                newMetrics.atr = {
                    dollars: availableRange * totalShares,
                    r: availableRange / riskPerShare
                };

                resolve(newMetrics);
            });
        });

    } catch (error) {
        console.error('Error calculating metrics:', error);
        return newMetrics;
    }
};