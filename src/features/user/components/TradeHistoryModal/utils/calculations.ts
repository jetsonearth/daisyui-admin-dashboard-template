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
    const priceRange = maxPrice - effectiveMinPrice;
    metrics.efficiency = {
        entry: priceRange !== 0 ? (maxPrice - entryPrice) / priceRange : 0,
        exit: priceRange !== 0 ? 1 - (maxPrice - exitPrice) / priceRange : 0,
        total: priceRange !== 0 ? (exitPrice - entryPrice) / priceRange : 0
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
    const priceRange = effectiveMaxPrice - minPrice;
    metrics.efficiency = {
        entry: priceRange !== 0 ? 1 - (entryPrice - minPrice) / priceRange : 0,
        exit: priceRange !== 0 ? (exitPrice - minPrice) / priceRange : 0,
        total: priceRange !== 0 ? (entryPrice - exitPrice) / priceRange : 0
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
        // Set initial price data even if we don't have an exit price
        newMetrics.price = {
            entry: entryPrice,
            exit: exitPrice,
            avgCost: avgCost,
            stopLoss: parseFloat(tradeDetails.stopLossPrice)
        };

        if (!entryPrice || entryPrice === 0) return newMetrics;

        const riskPerShare = Math.abs(entryPrice - parseFloat(tradeDetails.stopLossPrice));
        if (!riskPerShare || riskPerShare === 0) return newMetrics;

        // Calculate risk
        newMetrics.risk = {
            perShare: riskPerShare,
            total: riskPerShare * totalShares
        };

        // If we don't have an exit price, we can't calculate full metrics
        if (!exitPrice) return newMetrics;

        try {
            // Wait for min/max prices
            const { minPrice, maxPrice } = await onMetricsSubmit(0, 0);
            
            if (!minPrice || !maxPrice || minPrice === 0 || maxPrice === 0) {
                return newMetrics;
            }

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
            if (newMetrics.mfe?.price && newMetrics.mae?.price) {
                const availableRange = Math.abs(newMetrics.mfe.price - newMetrics.mae.price);
                newMetrics.atr = {
                    dollars: availableRange * totalShares,
                    r: availableRange / riskPerShare
                };
            }

            return newMetrics;
        } catch (error) {
            console.error('Error getting min/max prices:', error);
            return newMetrics;
        }
    } catch (error) {
        console.error('Error calculating metrics:', error);
        return newMetrics;
    }
};