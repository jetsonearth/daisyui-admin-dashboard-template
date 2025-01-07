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
        <div className="card bg-base-200 shadow-lg">
            {title && (
                <div className="px-4 py-3 border-b border-base-300">
                    <h3 className="text-sm font-medium text-base-content/70">{title}</h3>
                </div>
            )}
            <div className="grid grid-cols-3 divide-x divide-base-300">
                {metrics.map((metric, index) => (
                    <div key={index} className="px-4 py-3">
                        <div className="text-xs text-base-content/60 mb-1">{metric.label}</div>
                        <div className={`text-lg font-bold ${metric.type === 'success' ? 'text-success' :
                            metric.type === 'error' ? 'text-error' :
                                metric.type === 'warning' ? 'text-warning' :
                                    'text-base-content'
                            }`}>
                            {metric.value}
                        </div>
                        {metric.description && (
                            <div className="text-xs text-base-content/50 mt-1">{metric.description}</div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
};


// Improved formatting functions with better type checking
const formatPrice = (value: number | string | undefined | null): string => {
    if (value === undefined || value === null) return '$0.00';
    // Convert to number if it's a string
    const numValue = typeof value === 'string' ? parseFloat(value) : value;
    // Check if it's a valid number after conversion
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


// Calculation functions
const calculateCurrentPosition = (actions: Action[]) => {
    let shares = 0;
    let totalCost = 0;

    // Filter out actions with invalid shares or price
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
    newHeat: number;
    newRiskAmount: number;
    newMDD: number;
    projectedPnL: number;
    projectedRRR: number;
}

const calculatePredictiveMetrics = (
    currentPosition: any,
    currentPrice: number,
    tradeDetails: TradeDetails,
    riskPerShare: number,
    currentCapital: number,
    currentAction: Action | null
): PredictiveMetrics => {
    const { shares: currentShares, avgCost } = currentPosition;

    // Determine total shares after action
    const actionShares = currentAction?.shares ? parseFloat(currentAction.shares) : 0;
    const totalShares = (currentAction?.type === 'BUY')
        ? currentShares + actionShares
        : Math.max(0, currentShares - actionShares);

    console.log('Predictive Metrics Input:', {
        currentShares,
        actionShares,
        totalShares,
        avgCost,
        currentPrice,
        stopLoss: tradeDetails.trailingStopLoss || tradeDetails.stopLossPrice,
        riskPerShare,
        currentCapital,
        actionType: currentAction?.type
    });

    const stopLoss = tradeDetails.trailingStopLoss || tradeDetails.stopLossPrice;

    // Calculate new metrics based on total shares
    const newHeat = (totalShares * riskPerShare) / currentCapital * 100;
    const newRiskAmount = totalShares * riskPerShare;
    const potentialLoss = totalShares * Math.abs(currentPrice - stopLoss);
    const newMDD = (potentialLoss / currentCapital) * 100;
    const projectedPnL = totalShares * (currentPrice - avgCost);
    const projectedRRR = Math.abs((currentPrice - avgCost) / riskPerShare);
    console.log('Predictive Metrics Output:', {
        newHeat,
        newRiskAmount,
        potentialLoss,
        newMDD,
        projectedPnL,
        projectedRRR
    });

    return {
        newHeat,
        newRiskAmount,
        newMDD,
        projectedPnL,
        projectedRRR
    };
};

interface OpenTradeAnalyticsProps {
    tradeDetails: TradeDetails;
    currentPrice: number;
    currentCapital: number;
    currentAction: Action | null;
    trailingStopLoss: number | null;
    riskPerShare: number;
}

export const OpenTradeAnalytics: React.FC<OpenTradeAnalyticsProps> = ({
    tradeDetails,
    currentPrice,
    currentCapital,
    currentAction,
    trailingStopLoss,
    riskPerShare
}) => {

    const [manualPrice, setManualPrice] = useState<string>(currentPrice.toString());

    // Calculate current position using tradeDetails for live updates
    const currentPosition = useMemo(() =>
        calculateCurrentPosition(tradeDetails.actions),
        [tradeDetails.actions]
    );

    console.log("Component rendering with currentPosition:", currentPosition);
    console.log("Current action:", currentAction);

    // Calculate initial position using only the original trade actions
    const initialPosition = useMemo(() => {
        // Filter out the current action from tradeDetails.actions
        const originalActions = tradeDetails.actions.filter(action =>
            action !== currentAction  // Exclude current action
        );

        // Calculate position from original actions only
        const position = calculateCurrentPosition(originalActions);

        console.log("Creating initialPosition with original actions:", position);
        return {
            shares: position.shares,
            avgCost: position.avgCost,
            totalCost: position.totalCost
        };
    }, [tradeDetails.actions, currentAction]); // Add currentAction to deps

    const predictiveMetrics = useMemo(() => {

        const effectivePrice = !isNaN(parseFloat(manualPrice))
            ? parseFloat(manualPrice)
            : currentPrice;

        const { shares: currentShares, avgCost } = initialPosition;
        const actionShares = currentAction?.shares ? parseFloat(currentAction.shares) : 0;
        const actionPrice = currentAction?.price ? parseFloat(currentAction.price) : currentPrice; // Use action price if available
        const stopLoss = tradeDetails.trailingStopLoss || tradeDetails.stopLossPrice;

        // Determine total shares after action
        const totalShares = (currentAction?.type === 'BUY')
            ? currentShares + actionShares
            : Math.max(0, currentShares - actionShares);

        let projectedPnL = 0;
        let projectedRRR = 0;

        if (tradeDetails.direction === 'LONG') {
            if (currentAction?.type === 'SELL') {
                // Use action price for sell calculations
                projectedPnL = actionShares * (actionPrice - avgCost);

                const realizedGain = actionShares * (actionPrice - avgCost);
                const initialRisk = actionShares * riskPerShare;
                projectedRRR = initialRisk > 0 ? Math.abs(realizedGain / initialRisk) : 0;
            } else {
                // For remaining position or buys, use current market price
                projectedPnL = totalShares * (currentPrice - avgCost);
                const potentialGain = totalShares * (currentPrice - avgCost);
                const maxRisk = totalShares * riskPerShare;
                projectedRRR = maxRisk > 0 ? Math.abs(potentialGain / maxRisk) : 0;
            }
        } else { // SHORT position
            if (currentAction?.type === 'BUY') {
                // Use action price for buy calculations
                projectedPnL = actionShares * (avgCost - actionPrice);

                const realizedGain = actionShares * (avgCost - actionPrice);
                const initialRisk = actionShares * riskPerShare;
                projectedRRR = initialRisk > 0 ? Math.abs(realizedGain / initialRisk) : 0;
            } else {
                projectedPnL = totalShares * (avgCost - currentPrice);
                const potentialGain = totalShares * (avgCost - currentPrice);
                const maxRisk = totalShares * riskPerShare;
                projectedRRR = maxRisk > 0 ? Math.abs(potentialGain / maxRisk) : 0;
            }
        }

        const newHeat = (totalShares * riskPerShare) / currentCapital * 100;
        const newRiskAmount = totalShares * riskPerShare;
        const potentialLoss = totalShares * Math.abs(currentPrice - stopLoss);
        const newMDD = (potentialLoss / currentCapital) * 100;

        return {
            newHeat,
            newRiskAmount,
            newMDD,
            projectedPnL,
            projectedRRR
        };
    }, [initialPosition, manualPrice, currentPrice, tradeDetails, riskPerShare, currentCapital, currentAction]);

    // Current risk metrics use initialPosition to stay constant
    const currentRiskMetrics = useMemo(() => {
        const currentShares = initialPosition.shares;
        const stopLoss = tradeDetails.trailingStopLoss || tradeDetails.stopLossPrice;

        const currentHeat = (currentShares * riskPerShare) / currentCapital * 100;
        const currentRiskAmount = currentShares * riskPerShare;
        const currentPotentialLoss = currentShares * Math.abs(currentPrice - stopLoss);
        const currentMDD = (currentPotentialLoss / currentCapital) * 100;

        return [
            {
                label: 'Heat',
                value: formatPercentage(currentHeat),
                description: 'Current position heat',
                type: currentHeat > 1 ? 'error' : 'warning'
            },
            {
                label: '$ at Risk',
                value: formatPrice(currentRiskAmount),
                description: 'Current dollar risk',
                type: currentRiskAmount > currentCapital * 0.01 ? 'error' : 'warning'
            },
            {
                label: 'MDD',
                value: formatPercentage(currentMDD),
                description: 'Maximum drawdown',
                type: currentMDD > 7 ? 'error' : 'warning'
            }
        ];
    }, [initialPosition.shares, riskPerShare, currentCapital, tradeDetails.trailingStopLoss, tradeDetails.stopLossPrice, currentPrice]);

    const predictiveRiskMetrics = useMemo(() => [
        {
            label: 'Heat',
            value: formatPercentage(predictiveMetrics.newHeat),
            description: 'New position heat',
            type: predictiveMetrics.newHeat > 1 ? 'error' : 'warning'
        },
        {
            label: '$ at Risk',
            value: formatPrice(predictiveMetrics.newRiskAmount),
            description: 'New dollar risk',
            type: predictiveMetrics.newRiskAmount > currentCapital * 0.01 ? 'error' : 'warning'
        },
        {
            label: 'MDD',
            value: formatPercentage(predictiveMetrics.newMDD),
            description: 'New maximum drawdown',
            type: predictiveMetrics.newMDD > 7 ? 'error' : 'warning'
        }
    ], [predictiveMetrics, currentCapital]);

    const outcomeMetrics = useMemo(() => [
        {
            label: 'Projected P&L',
            value: formatPrice(predictiveMetrics.projectedPnL),
            description: "Based on stock's current price",
            type: predictiveMetrics.projectedPnL > 0 ? 'success' : 'error'
        },
        {
            label: 'Final RRR',
            value: predictiveMetrics.projectedRRR.toFixed(2),
            description: 'Risk-reward ratio',
            type: predictiveMetrics.projectedRRR >= 2 ? 'success' : 'warning'
        }
    ], [predictiveMetrics]);


    return (
        <div className="space-y-4">
            {/* Header Section */}
            <div className="prose max-w-none">
                <h2 className="text-2xl font-semibold mb-2">Predictive Analytics</h2>
                <p className="text-md text-base-content/70 mb-6">
                    Visualize the impact of your trading decisions before execution. See how your risk exposure,
                    position metrics, and potential outcomes change based on your planned actions.
                </p>
            </div>

            {/* Market Price Section */}
            <div className="bg-warning/90 rounded-xl p-4">
                <div className="flex items-center justify-between">
                    <div className="space-y-1">
                        <h3 className="text-lg font-medium text-warning-content/90">Reset Market Price</h3>
                        <p className="text-sm text-warning-content/70 italic">
                            * Data may be delayed up to 15 minutes
                        </p>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="text-warning-content/90">
                            <span className="text-sm font-medium">Current:</span>
                            <span className="text-lg font-bold ml-2">{formatPrice(currentPrice)}</span>
                        </div>

                        <div className="join">
                            <input
                                type="number"
                                value={manualPrice}
                                onChange={(e) => setManualPrice(e.target.value)}
                                className="join-item input input-bordered w-32 bg-black/20 text-warning-content placeholder-warning-content/50"
                                placeholder="Enter price"
                            />
                            <button
                                className="join-item btn btn-primary"
                                onClick={() => setManualPrice(currentPrice.toString())}
                            >
                                Reset
                            </button>
                        </div>
                    </div>
                </div>
            </div>
            {/* Action Summary */}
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

            {/* Metrics Cards */}
            <div className="grid gap-4">
                <MetricsCard
                    title="Current Risk"
                    metrics={currentRiskMetrics}
                />

                <MetricsCard
                    title="New Position Risk"
                    metrics={predictiveRiskMetrics}
                />

                <MetricsCard
                    title="Total Position Outcome"
                    metrics={outcomeMetrics}
                />
            </div>

            {/* Stop Price Info */}
            <div className="text-md text-base-content/80 mt-2 px-1">
                * All calculations based on stop price of {formatPrice(tradeDetails.trailingStopLoss || tradeDetails.stopLossPrice)}
            </div>
        </div>
    );
};

export default OpenTradeAnalytics;