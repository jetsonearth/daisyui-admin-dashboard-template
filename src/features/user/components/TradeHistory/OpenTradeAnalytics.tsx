import React, { useMemo, useState } from 'react';
import { TradeDetails, Action, Trade } from '../../../../types';
import { ArrowTrendingUpIcon, ArrowTrendingDownIcon, ChartBarIcon } from '@heroicons/react/24/outline';
import { metricsService } from '../../../metrics/metricsService';
import {
    BarChart3,
    DollarSign,
    TrendingUp,
    Percent,
    Scale,
    Target,
    Thermometer,
    LineChart,
    AlertTriangle,
    ArrowDownRight,
    ArrowUpRight
} from 'lucide-react';

interface MetricItemProps {
    label: string;
    value: string | number;
    description?: string;
    type?: string;
}

const MetricsCard: React.FC<{ metrics: MetricItemProps[], title?: string }> = ({ metrics, title }) => {
    return (
        <div className="card bg-base-300 shadow-lg">
            {title && (
                <div className="px-4 py-3 border-b border-base-300">
                    <h3 className="text-sm font-medium text-base-content/70">{title}</h3>
                </div>
            )}
            <div className="grid grid-cols-4 divide-x divide-base-300">
                {metrics.map((metric, index) => (
                    <div key={index} className="px-4 py-1">
                        <div className="text-xs text-base-content/60 mb-1">{metric.label}</div>
                        <div className={`text-lg font-bold ${metric.type === 'success' ? 'text-success' :
                            metric.type === 'error' ? 'text-error' :
                                metric.type === 'warning' ? 'text-warning' :
                                    'text-base-content'
                            }`}>
                            {metric.value}
                        </div>
                        {metric.description && (
                            <div className="text-xs text-base-content/50 mt-4">{metric.description}</div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
};

const formatPrice = (value: number | string | undefined | null): string => {
    if (value === undefined || value === null) return '$0.00';
    const numValue = typeof value === 'string' ? parseFloat(value) : value;
    if (isNaN(numValue)) return '$0.00';
    return `$${numValue.toFixed(2)}`;
};

const formatR = (value: number | undefined | null): string => {
    if (value === undefined || value === null) return 'R 0.00';
    return `R ${value.toFixed(2)}`;
};

const formatPercentage = (value: number | undefined | null): string => {
    if (value === undefined || value === null) return '0.00%';
    return `${value.toFixed(2)}%`;
};

const calculateCurrentPosition = (actions: Action[]) => {
    let shares = 0;
    let totalCost = 0;

    const validActions = actions.filter(action =>
        action.shares && !isNaN(parseFloat(action.shares)) &&
        action.price && !isNaN(parseFloat(action.price))
    );

    validActions.forEach(action => {
        const actionShares = parseFloat(action.shares);
        const actionPrice = parseFloat(action.price);

        if (action.type === 'BUY') {
            shares += actionShares;
            totalCost += actionShares * actionPrice;
        } else {
            shares -= actionShares;
            totalCost -= actionShares * actionPrice;
        }
    });

    const avgCost = shares > 0 ? totalCost / shares : 0;

    return {
        shares,
        avgCost,
        totalCost
    };
};

interface PredictiveMetrics {
    projectedPnL: number;
    realizedRRR: number;
    committedRisk: number;
    committedHeat: number;
    isWin: boolean;
    totalShares: number;
    avgCost: number;
    portfolioWeight: number;
    trimmedPercentage: number;
}

interface OpenTradeAnalyticsProps {
    tradeDetails: TradeDetails;
    existingTrade: Trade;
    currentAction: Action | null;
    isActionValid: boolean;
    currentPrice: number;
    currentCapital: number;
    trailingStopLoss?: number;
}

export const OpenTradeAnalytics: React.FC<OpenTradeAnalyticsProps> = ({
    tradeDetails,
    existingTrade,
    currentAction,
    isActionValid,
    currentPrice: defaultCurrentPrice,
    currentCapital,
    trailingStopLoss
}) => {
    // Use custom current price from tradeDetails if available, otherwise use default
    const currentPrice = tradeDetails.currentPrice ? parseFloat(tradeDetails.currentPrice) : defaultCurrentPrice;

    const currentPosition = useMemo(() =>
        calculateCurrentPosition(tradeDetails.actions),
        [tradeDetails.actions]
    );

    const initialPosition = useMemo(() => {
        const originalActions = tradeDetails.actions.filter(action =>
            action !== currentAction
        );
        return calculateCurrentPosition(originalActions);
    }, [tradeDetails.actions, currentAction]);

    const predictiveMetrics = useMemo(() => {
        const { shares: currentShares, avgCost } = initialPosition;
        const actionShares = currentAction?.shares ? parseFloat(currentAction.shares) : 0;
        const actionPrice = currentAction?.price ? parseFloat(currentAction.price) : 0;
        const stopLoss = trailingStopLoss || tradeDetails.stopLossPrice;

        // Calculate total shares after action
        const totalShares = currentAction ? (
            currentAction.type === 'BUY'
                ? currentShares + actionShares
                : Math.max(0, currentShares - actionShares)
        ) : currentShares;

        // Calculate new average cost only for relevant actions
        let newAvgCost = existingTrade.entry_price;
        if (currentAction && !isNaN(actionPrice) && !isNaN(actionShares)) {
            if (
                (tradeDetails.direction === 'LONG' && currentAction.type === 'BUY') ||
                (tradeDetails.direction === 'SHORT' && currentAction.type === 'SELL')
            ) {
                const totalCost = (currentShares * existingTrade.entry_price) + (actionShares * actionPrice);
                newAvgCost = totalCost / (currentShares + actionShares);
            }
        }

        // Calculate committed risk based on entry position
        const committedShares = currentAction?.type === 'BUY' ? currentShares + actionShares : currentShares;
        const committedRisk = committedShares * tradeDetails.riskPerShare;
        const committedHeat = (committedRisk / currentCapital) * 100;

        // Calculate projected P&L combining all components
        let projectedPnL = existingTrade.realized_pnl || 0;  // Start with existing realized P&L

        // Add P&L from current action if valid
        if (currentAction && isActionValid) {
            if (tradeDetails.direction === 'LONG' && currentAction.type === 'SELL') {
                projectedPnL += actionShares * (actionPrice - existingTrade.entry_price);
            } else if (tradeDetails.direction === 'SHORT' && currentAction.type === 'BUY') {
                projectedPnL += actionShares * (existingTrade.entry_price - actionPrice);
            }
        }

        // Add P&L from remaining shares at stop loss
        const remainingPnL = tradeDetails.direction === 'LONG'
            ? totalShares * (stopLoss - newAvgCost)
            : totalShares * (newAvgCost - stopLoss);
        projectedPnL += remainingPnL;

        // Calculate RRR based on total projected P&L
        const realizedRRR = committedRisk > 0 ? projectedPnL / committedRisk : 0;

        // Calculate portfolio weight based on current price
        const portfolioWeight = (totalShares * currentPrice / currentCapital) * 100;

        // Calculate trimmed percentage
        let trimmedPercentage = existingTrade.trimmed_percentage || 0;
        if (currentAction && !isNaN(actionShares)) {
            const originalShares = existingTrade.total_shares;
            if (
                (tradeDetails.direction === 'LONG' && currentAction.type === 'SELL') ||
                (tradeDetails.direction === 'SHORT' && currentAction.type === 'BUY')
            ) {
                trimmedPercentage = (actionShares / originalShares) * 100;
            }
        }

        return {
            projectedPnL,
            realizedRRR,
            committedRisk,
            committedHeat,
            isWin: projectedPnL > 0,
            totalShares,
            avgCost: newAvgCost,
            portfolioWeight,
            trimmedPercentage
        };
    }, [initialPosition, currentAction, isActionValid, trailingStopLoss, tradeDetails, existingTrade, currentPrice, currentCapital]);

    const positionStats = useMemo(() => [
        {
            label: 'Total Shares',
            value: predictiveMetrics.totalShares.toString(),
            description: 'Current position size'
        },
        {
            label: 'Average Cost',
            value: formatPrice(predictiveMetrics.avgCost),
            description: 'Average entry price'
        },
        {
            label: 'Portfolio Weight',
            value: formatPercentage(predictiveMetrics.portfolioWeight),
            description: 'Position size vs portfolio'
        },
        {
            label: 'Trimmed %',
            value: formatPercentage(predictiveMetrics.trimmedPercentage),
            description: 'Percentage of position trimmed'
        }
    ], [predictiveMetrics]);

    return (
        <div className="space-y-4">
            <div className="prose max-w-none">
                <h2 className="text-2xl font-semibold mb-2">Predictive Analytics</h2>
                <p className="text-md text-base-content/70 mb-6">
                    Analyze your position's risk and potential outcomes based on your stop loss and planned actions.
                </p>
            </div>

            <div className={`alert ${predictiveMetrics.isWin ? 'bg-success/20' : 'bg-error/20'} border-300/30`}>
                <div className="flex items-center gap-4">
                    {predictiveMetrics.isWin ? (
                        <ArrowUpRight className="w-8 h-8 text-success" />
                    ) : (
                        <ArrowDownRight className="w-8 h-8 text-error" />
                    )}
                    <div>
                        <div className="font-bold text-xl">
                            {predictiveMetrics.isWin ? 'Winning Trade' : 'Losing Trade'}
                        </div>
                        <div className="text-sm opacity-70">
                            Based on realized P&L vs. committed risk
                        </div>
                    </div>
                </div>
            </div>

            <MetricsCard
                title="Position Stats"
                metrics={positionStats}
            />

            {currentAction && (
                <div className="alert bg-primary/30 border-300/30">
                    <div>
                        <div className="font-medium">Analyzing Trading Action</div>
                        <div className="text-sm text-base-content/70">
                            {currentAction.type === 'BUY' ? 'Buying' : 'Selling'} {currentAction.shares} shares @ {formatPrice(Number(currentAction.price))}
                        </div>
                    </div>
                </div>
            )}

            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <h3 className="text-lg font-medium text-base-content/70">Position Outcome</h3>
                    <div className="card bg-base-200 shadow-lg">
                        <div className="grid grid-cols-1 divide-y divide-base-300">
                            <div className="px-4 py-3">
                                <div className="text-xs text-base-content/60 mb-1">Projected P&L</div>
                                <div className={`text-lg font-bold ${predictiveMetrics.projectedPnL > 0 ? 'text-success' : 'text-error'}`}>
                                    {formatPrice(predictiveMetrics.projectedPnL)}
                                </div>
                                <div className="text-xs text-base-content/50 mt-1">Total P&L including stop loss</div>
                            </div>
                            <div className="px-4 py-3">
                                <div className="text-xs text-base-content/60 mb-1">RRR</div>
                                <div className={`text-lg font-bold ${predictiveMetrics.realizedRRR >= 1 ? 'text-success' : 'text-warning'}`}>
                                    {predictiveMetrics.realizedRRR.toFixed(2)}
                                </div>
                                <div className="text-xs text-base-content/50 mt-1">Risk-reward ratio</div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="space-y-2 relative">
                    <div className="absolute -left-2 top-0 bottom-0 w-[1px] bg-base-300"></div>
                    <h3 className="text-lg font-medium text-base-content/70">Committed Risk</h3>
                    <div className="card bg-base-200 shadow-lg">
                        <div className="grid grid-cols-1 divide-y divide-base-300">
                            <div className="px-4 py-3">
                                <div className="text-xs text-base-content/60 mb-1">Risk Amount</div>
                                <div className={`text-lg font-bold ${predictiveMetrics.committedRisk > currentCapital * 0.01 ? 'text-error' : 'text-warning'}`}>
                                    {formatPrice(predictiveMetrics.committedRisk)}
                                </div>
                                <div className="text-xs text-base-content/50 mt-1">Total committed risk</div>
                            </div>
                            <div className="px-4 py-3">
                                <div className="text-xs text-base-content/60 mb-1">Heat</div>
                                <div className={`text-lg font-bold ${predictiveMetrics.committedHeat > 1 ? 'text-error' : 'text-warning'}`}>
                                    {formatPercentage(predictiveMetrics.committedHeat)}
                                </div>
                                <div className="text-xs text-base-content/50 mt-1">Committed risk vs capital</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="text-md text-base-content/80 mt-4 px-1">
                * All calculations based on stop price of {formatPrice(trailingStopLoss || tradeDetails.stopLossPrice)}
            </div>
        </div>
    );
};

export default OpenTradeAnalytics;