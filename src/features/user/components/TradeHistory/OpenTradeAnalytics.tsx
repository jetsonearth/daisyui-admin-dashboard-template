import React, { useMemo, useState } from 'react';
import { TradeDetails, Action } from '../../../../types';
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
        <div className="card bg-base-200 shadow-xl">
            <div className="card-body p-4">
                {title && (
                    <h3 className="card-title text-base-content/70 text-lg mb-2">
                        <span className="flex items-center gap-2">
                            {title}
                        </span>
                    </h3>
                )}
                <div className="stats bg-base-300 text-base-content">
                    {metrics.map((metric, index) => (
                        <div key={index} className="stat">
                            <div className="stat-title">{metric.label}</div>
                            <div className={`stat-value text-lg ${
                                metric.type === 'success' ? 'text-success' :
                                metric.type === 'error' ? 'text-error' :
                                metric.type === 'warning' ? 'text-warning' :
                                'text-base-content'
                            }`}>
                                {metric.value}
                            </div>
                        </div>
                    ))}
                </div>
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
    currentAction: Action | null;
    trailingStopLoss: number | null;
    riskPerShare: number;
    currentCapital: number;
    existingTrade: any;
    currentPrice: number;
}

export const OpenTradeAnalytics: React.FC<OpenTradeAnalyticsProps> = ({
    tradeDetails,
    currentAction,
    trailingStopLoss,
    riskPerShare,
    currentCapital,
    existingTrade,
    currentPrice
}) => {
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

    const isActionValid = useMemo(() => {
        if (!currentAction) return false;
        return currentAction.shares && 
               !isNaN(parseFloat(currentAction.shares)) && 
               currentAction.price && 
               !isNaN(parseFloat(currentAction.price));
    }, [currentAction]);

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
        const committedRisk = committedShares * riskPerShare;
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
    }, [initialPosition, currentAction, isActionValid, trailingStopLoss, tradeDetails, existingTrade, currentPrice, currentCapital, riskPerShare]);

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

            {/* {currentAction && (
                <div className="alert bg-primary/30 border-300/30">
                    <div>
                        <div className="font-medium">Analyzing Trading Action</div>
                        <div className="text-sm text-base-content/70">
                            {currentAction.type === 'BUY' ? 'Buying' : 'Selling'} {currentAction.shares} shares @ {formatPrice(Number(currentAction.price))}
                        </div>
                    </div>
                </div>
            )} */}

            <div className="grid grid-cols-2 gap-6">
                <div className="card bg-base-200 shadow-xl">
                    <div className="card-body p-4">
                        <h3 className="card-title text-base-content/70 text-lg mb-2">
                            <span className="flex items-center gap-2">
                                Position Outcome
                            </span>
                        </h3>
                        <div className="stats bg-base-300 text-base-content">
                            <div className="stat">
                                <div className="stat-title">Projected P&L</div>
                                <div className={`stat-value text-lg ${predictiveMetrics.projectedPnL > 0 ? 'text-success' : 'text-error'}`}>
                                    {formatPrice(predictiveMetrics.projectedPnL)}
                                </div>
                            </div>
                            
                            <div className="stat">
                                <div className="stat-title">RRR</div>
                                <div className={`stat-value text-lg ${predictiveMetrics.realizedRRR >= 1 ? 'text-success' : 'text-warning'}`}>
                                    {predictiveMetrics.realizedRRR.toFixed(2)}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="card bg-base-200 shadow-xl">
                    <div className="card-body p-4">
                        <h3 className="card-title text-base-content/70 text-lg mb-2">
                            <span className="flex items-center gap-2">
                                Committed Risk
                            </span>
                        </h3>
                        <div className="stats bg-base-300 text-base-content">
                            <div className="stat">
                                <div className="stat-title">Risk Amount</div>
                                <div className={`stat-value text-lg ${predictiveMetrics.committedRisk > currentCapital * 0.01 ? 'text-error' : 'text-warning'}`}>
                                    {formatPrice(predictiveMetrics.committedRisk)}
                                </div>
                            </div>
                            
                            <div className="stat">
                                <div className="stat-title">Heat</div>
                                <div className={`stat-value text-lg ${predictiveMetrics.committedHeat > 1 ? 'text-error' : 'text-warning'}`}>
                                    {formatPercentage(predictiveMetrics.committedHeat)}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="card bg-base-200 shadow-xl mt-6">
                <div className="card-body p-4">
                    <h3 className="card-title text-base-content/70 text-lg mb-2">
                        <span className="flex items-center gap-2">
                            Potential Drawdown Analysis
                        </span>
                    </h3>
                    
                    {currentPosition.shares > 0 && (
                        <div className="stats bg-base-300 text-base-content">
                            <div className="stat">
                                <div className="stat-title">Position Drawdown</div>
                                <div className={`stat-value text-lg ${
                                    (Math.abs(currentPrice - (trailingStopLoss || tradeDetails.stopLossPrice)) * currentPosition.shares / currentCapital) > 0.02 
                                    ? 'text-error' 
                                    : 'text-warning'
                                }`}>
                                    {formatPercentage((Math.abs(currentPrice - (trailingStopLoss || tradeDetails.stopLossPrice)) * currentPosition.shares / currentCapital))}
                                </div>
                                <div className="stat-desc">Current position risk</div>
                            </div>

                            <div className="stat">
                                <div className="stat-title">Account Risk</div>
                                <div className={`stat-value text-lg ${
                                    (Math.abs(currentPrice - (trailingStopLoss || tradeDetails.stopLossPrice)) * currentPosition.shares / currentCapital) > 0.05
                                    ? 'text-error' 
                                    : (Math.abs(currentPrice - (trailingStopLoss || tradeDetails.stopLossPrice)) * currentPosition.shares / currentCapital) > 0.02
                                    ? 'text-warning'
                                    : 'text-success'
                                }`}>
                                    {formatPrice(Math.abs(currentPrice - (trailingStopLoss || tradeDetails.stopLossPrice)) * currentPosition.shares)}
                                </div>
                                <div className="stat-desc">Absolute risk amount</div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="text-md text-base-content/80 mt-4 px-1">
                * All calculations based on stop price of {formatPrice(trailingStopLoss || tradeDetails.stopLossPrice)}
            </div>
        </div>
    );
};

export default OpenTradeAnalytics;