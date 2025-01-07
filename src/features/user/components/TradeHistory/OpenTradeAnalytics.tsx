import React, { useMemo } from 'react';
import { TradeDetails, Action, OpenTradeAnalyticsProps } from '../../../../types';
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
  LineChart
} from 'lucide-react';

interface MetricItemProps {
    label: string;
    value: string | number;
    description: string;
    icon: JSX.Element;
    type?: string;
}

// Helper to determine if a value is negative
const isNegative = (value: string | number): boolean => {
    if (typeof value === 'string') {
        return value.startsWith('-');
    }
    return value < 0;
};

const MetricsCard: React.FC<{ metrics: MetricItemProps[], title?: string }> = ({ metrics, title }) => {
    return (
        <div className="space-y-2">
            {title && <h3 className="text-sm font-medium text-base-content/70">{title}</h3>}
            <div className="stats shadow bg-base-200 w-full">
                {metrics.map((metric, index) => (
                    <div key={index} className="stat">
                        <div className="stat-title">{metric.label}</div>
                        <div className={`stat-value text-lg ${
                            metric.type === 'success' ? 'text-success' : metric.type === 'error' ? 'text-error' : ''
                        }`}>
                            {metric.value}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};


// Utility functions for formatting
const formatPrice = (value: number | undefined | null): string => {
    if (value === undefined || value === null) return '$0.00';
    return `$${value.toFixed(2)}`;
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

const calculateActionImpact = (currentPosition: any, action: Action, tradeDetails: TradeDetails) => {
    console.log('Calculating action impact:', { currentPosition, action });
    
    const shares = parseFloat(action.shares);
    const price = parseFloat(action.price);
    
    if (isNaN(shares) || isNaN(price)) {
        console.log('Invalid shares or price:', { shares, price });
        return {
            newShares: currentPosition.shares,
            newAvgCost: currentPosition.avgCost,
            realizedPnL: 0,
            realizedR: 0,
            remainingRisk: 0
        };
    }

    // For LONG positions:
    // - BUY increases position
    // - SELL decreases position and realizes P&L
    // For SHORT positions:
    // - SELL increases position
    // - BUY decreases position and realizes P&L
    const isClosingAction = (tradeDetails.direction === 'LONG' && action.type === 'SELL') ||
                          (tradeDetails.direction === 'SHORT' && action.type === 'BUY');

    console.log('Action type:', { isClosingAction, direction: tradeDetails.direction, actionType: action.type });

    if (isClosingAction) {
        // Closing some or all of position
        const newShares = Math.max(0, currentPosition.shares - shares);
        const realizedPnL = shares * (price - currentPosition.avgCost);
        
        console.log('Closing calculation:', {
            newShares,
            realizedPnL,
            calculation: `${shares} * (${price} - ${currentPosition.avgCost})`
        });

        return {
            newShares,
            newAvgCost: newShares > 0 ? currentPosition.avgCost : 0,
            realizedPnL,
            realizedR: 0,
            remainingRisk: 0
        };
    } else {
        // Adding to position
        const totalShares = currentPosition.shares + shares;
        const newAvgCost = ((currentPosition.shares * currentPosition.avgCost) + 
                           (shares * price)) / totalShares;
        
        console.log('Adding calculation:', {
            totalShares,
            newAvgCost,
            calculation: `((${currentPosition.shares} * ${currentPosition.avgCost}) + (${shares} * ${price})) / ${totalShares}`
        });

        return {
            newShares: totalShares,
            newAvgCost,
            realizedPnL: 0,
            realizedR: 0,
            remainingRisk: 0
        };
    }
};

const calculateTrailingStopOutcome = (
    currentPosition: any,
    stopPrice: number
) => {
    const pnl = currentPosition.shares * (stopPrice - currentPosition.avgCost);
    const initialRisk = Math.abs(currentPosition.avgCost - stopPrice);
    const rrr = initialRisk ? pnl / (initialRisk * currentPosition.shares) : 0;
    const percentageGain = (pnl / (currentPosition.avgCost * currentPosition.shares)) * 100;

    return {
        pnl,
        rrr,
        percentageGain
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
    // Calculate current position using tradeDetails for live updates
    const currentPosition = useMemo(() => 
        calculateCurrentPosition(tradeDetails.actions)
    , [tradeDetails.actions]);

    // Calculate dynamic RRR based on current position state
    const calculateDynamicRRR = useMemo(() => {
        console.log('--- Dynamic RRR Calculation ---');
        
        if (!currentPrice || !currentPosition?.shares || !riskPerShare) {
            console.log('Missing required values, returning defaults');
            return { rrr: 0, remainingRisk: 0, totalReward: 0, unrealizedPnL: 0, realizedPnL: 0 };
        }

        // Calculate current profit/loss
        const unrealizedPnL = currentPosition.shares * (currentPrice - currentPosition.avgCost);
        console.log('Unrealized P&L:', `${currentPosition.shares} * (${currentPrice} - ${currentPosition.avgCost}) = ${unrealizedPnL}`);
        
        // Include realized P&L in the calculation
        const realizedPnL = tradeDetails.realized_pnl || 0;
        console.log('Realized P&L:', realizedPnL);
        
        // Total reward is current unrealized profit plus realized profit
        const totalReward = unrealizedPnL + realizedPnL;
        console.log('Total Reward:', `${unrealizedPnL} + ${realizedPnL} = ${totalReward}`);

        // Risk is based on fixed risk per share
        const remainingRisk = currentPosition.shares * riskPerShare;
        console.log('Risk Calculation:', `${currentPosition.shares} * ${riskPerShare} = ${remainingRisk}`);

        // Calculate dynamic RRR
        const rrr = remainingRisk > 0 ? totalReward / remainingRisk : 0;
        console.log('Dynamic RRR:', `${totalReward} / ${remainingRisk} = ${rrr}`);

        return {
            rrr,
            remainingRisk,
            totalReward,
            unrealizedPnL,
            realizedPnL
        };
    }, [currentPosition, currentPrice, riskPerShare, tradeDetails?.realized_pnl]);

    // Position metrics with dynamic RRR
    const positionMetrics = [
        { 
            label: "Shares",
            value: currentPosition.shares,
            description: "Total number of shares currently held in the position",
            icon: <Scale className="h-5 w-5" />
        },
        { 
            label: "Avg Cost",
            value: formatPrice(currentPosition.avgCost),
            description: "Average cost per share of your current position",
            icon: <DollarSign className="h-5 w-5" />
        },
        { 
            label: "Dynamic RRR",
            value: formatR(calculateDynamicRRR.rrr),
            description: "Current Risk-Reward Ratio based on realized profits and current price",
            icon: <Target className="h-5 w-5" />
        },
        { 
            label: "Current Risk",
            value: formatPrice(calculateDynamicRRR.remainingRisk),
            description: "Maximum possible loss from avg cost to stop",
            icon: <ArrowTrendingDownIcon className="h-5 w-5" />
        },
        { 
            label: "Total Reward",
            value: formatPrice(calculateDynamicRRR.totalReward),
            description: "Total profit including realized and unrealized P&L",
            icon: <ArrowTrendingUpIcon className="h-5 w-5" />,
            type: calculateDynamicRRR.totalReward >= 0 ? "success" : "error"
        },
        { 
            label: "Weight",
            value: formatPercentage((currentPosition.shares * currentPosition.avgCost / currentCapital) * 100),
            description: "Position size as a percentage of total account capital",
            icon: <Percent className="h-5 w-5" />
        }
    ];

    // P&L metrics with live calculations
    const pnlMetrics = useMemo(() => {
        const unrealizedPnL = currentPosition.shares * (
            currentPrice !== undefined ? (currentPrice - currentPosition.avgCost) : 0
        );

        return [
            { 
                label: "Realized P&L",
                value: formatPrice(tradeDetails.realized_pnl),
                description: "Profit/Loss from closed portions of the trade",
                icon: <BarChart3 className="h-5 w-5" />,
                type: tradeDetails.realized_pnl >= 0 ? "success" : "error"
            },
            { 
                label: "Unrealized P&L",
                value: formatPrice(unrealizedPnL),
                description: "Current floating Profit/Loss based on market price",
                icon: <TrendingUp className="h-5 w-5" />,
                type: unrealizedPnL >= 0 ? "success" : "error"
            }
        ];
    }, [currentPosition.shares, currentPosition.avgCost, currentPrice, tradeDetails.realized_pnl]);

    // Risk metrics with trailing stop analysis
    const riskMetrics = useMemo(() => {
        const stopPrice = trailingStopLoss || tradeDetails.stopLossPrice;
        const positionValue = currentPosition.shares * currentPrice;
        const stopOutValue = currentPosition.shares * parseFloat(stopPrice);
        const maxLoss = Math.abs(positionValue - stopOutValue);

        const trailingStopOutcome = calculateTrailingStopOutcome(currentPosition, parseFloat(stopPrice));

        return [
            {
                label: "Position Drawdown",
                value: formatPercentage((maxLoss / positionValue) * 100),
                description: "If were to hit stoploss or trailing stoploss (if set), what would be the max % drawdown for this position",
                icon: <ArrowTrendingDownIcon className="h-5 w-5" />
            },
            {
                label: "Account Drawdown",
                value: formatPercentage((maxLoss / currentCapital) * 100),
                description: "If were to hit stoploss or trailing stoploss (if set), what would be the max % drawdown for the account",
                icon: <LineChart className="h-5 w-5" />
            }
        ];
    }, [currentPosition, currentPrice, trailingStopLoss, tradeDetails.stopLossPrice, currentCapital]);

    // Calculate action impact with updated RRR
    const actionMetrics = useMemo(() => {
        if (!currentAction || !currentPrice || !riskPerShare) {
            console.log('Missing required values for action impact');
            return null;
        }
        
        // Only show impact when user has input both shares and price
        if (!currentAction.shares || !currentAction.price || currentAction.shares === '' || currentAction.price === '') {
            console.log('Waiting for user input');
            return null;
        }
        
        console.log('--- Action Impact Calculation ---');
        console.log('Current Action:', currentAction);
        console.log('Trade Direction:', tradeDetails.direction);
        
        // Parse shares and price from the action
        const shares = parseFloat(currentAction.shares);
        const price = parseFloat(currentAction.price);
        
        // Use the values if they're valid numbers, otherwise return null
        if (isNaN(shares) || isNaN(price) || shares <= 0 || price <= 0) {
            console.log('Invalid shares or price:', { shares, price });
            return null;
        }
        
        const impact = calculateActionImpact(currentPosition, currentAction, tradeDetails);
        console.log('Action Impact:', impact);
        
        if (!impact) {
            console.log('No impact calculated');
            return null;
        }
        
        // Calculate new unrealized P&L after action
        const newUnrealizedPnL = impact.newShares * (currentPrice - impact.newAvgCost);
        console.log('New Unrealized P&L:', `${impact.newShares} * (${currentPrice} - ${impact.newAvgCost}) = ${newUnrealizedPnL}`);
        
        // New total reward includes:
        // 1. Currently realized P&L
        // 2. P&L to be realized from this action
        // 3. New unrealized P&L from remaining position
        const newTotalReward = (tradeDetails.realized_pnl || 0) + impact.realizedPnL + newUnrealizedPnL;
        console.log('New Total Reward:', `${tradeDetails.realized_pnl || 0} + ${impact.realizedPnL} + ${newUnrealizedPnL} = ${newTotalReward}`);

        // New risk based on remaining position and fixed risk per share
        const newRemainingRisk = impact.newShares * riskPerShare;
        console.log('New Risk:', `${impact.newShares} * ${riskPerShare} = ${newRemainingRisk}`);

        // New RRR
        const newRRR = newRemainingRisk > 0 ? newTotalReward / newRemainingRisk : 0;
        console.log('New RRR:', `${newTotalReward} / ${newRemainingRisk} = ${newRRR}`);
        
        return [
            { 
                label: "New Position",
                value: impact.newShares,
                description: "Number of shares after this action",
                icon: <Scale className="h-5 w-5" />
            },
            { 
                label: "To Be Realized",
                value: formatPrice(impact.realizedPnL),
                description: "P&L to be realized from this action",
                icon: <BarChart3 className="h-5 w-5" />,
                type: impact.realizedPnL >= 0 ? "success" : "error"
            },
            { 
                label: "New RRR",
                value: formatR(newRRR),
                description: "New Risk-Reward Ratio after this action",
                icon: <Target className="h-5 w-5" />
            },
            { 
                label: "New Risk",
                value: formatPrice(newRemainingRisk),
                description: "Maximum possible loss after action",
                icon: <ArrowTrendingDownIcon className="h-5 w-5" />
            },
            { 
                label: "New Total P&L",
                value: formatPrice(newTotalReward),
                description: "Total P&L after this action (realized + unrealized)",
                icon: <BarChart3 className="h-5 w-5" />,
                type: newTotalReward >= 0 ? "success" : "error"
            }
        ];
    }, [currentAction, currentPosition, currentPrice, riskPerShare, tradeDetails]);

    return (
        <div className="space-y-6">
            {/* Position Section */}
            <div className="space-y-4">
                <h3 className="text-lg font-semibold">Position Details</h3>
                <div className="grid gap-4">
                    {positionMetrics.map((metric, index) => (
                        <div key={index} className="bg-base-200/50 backdrop-blur-sm rounded-lg p-4 hover:bg-base-200 transition-all duration-200">
                            <div className="flex items-start justify-between">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="text-primary">{metric.icon}</span>
                                        <span className="font-medium">{metric.label}</span>
                                    </div>
                                    <p className="text-sm text-base-content/70">{metric.description}</p>
                                </div>
                                <div className={`text-right font-semibold ${metric.type === 'success' ? 'text-success' : 'text-error'}`}>
                                    {metric.value}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* P&L Section */}
            <div className="space-y-4">
                <h3 className="text-lg font-semibold">Profit & Loss</h3>
                <div className="grid gap-4">
                    {pnlMetrics.map((metric, index) => (
                        <div key={index} className="bg-base-200/50 backdrop-blur-sm rounded-lg p-4 hover:bg-base-200 transition-all duration-200">
                            <div className="flex items-start justify-between">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="text-primary">{metric.icon}</span>
                                        <span className="font-medium">{metric.label}</span>
                                    </div>
                                    <p className="text-sm text-base-content/70">{metric.description}</p>
                                </div>
                                <div className={`text-right font-semibold ${metric.type === 'success' ? 'text-success' : 'text-error'}`}>
                                    {metric.value}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Risk Analysis Section */}
            <div className="space-y-4">
                <h3 className="text-lg font-semibold">Risk Analysis</h3>
                <div className="grid gap-4">
                    {riskMetrics.map((metric, index) => (
                        <div key={index} className="bg-base-200/50 backdrop-blur-sm rounded-lg p-4 hover:bg-base-200 transition-all duration-200">
                            <div className="flex items-start justify-between">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="text-primary">{metric.icon}</span>
                                        <span className="font-medium">{metric.label}</span>
                                    </div>
                                    <p className="text-sm text-base-content/70">{metric.description}</p>
                                </div>
                                <div className="text-right font-semibold">{metric.value}</div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Action Impact Section */}
            {actionMetrics && (
                <div className="space-y-4">
                    <h3 className="text-lg font-semibold">Action Impact</h3>
                    <div className="grid gap-4">
                        {actionMetrics.map((metric, index) => (
                            <div key={index} className="bg-base-200/50 backdrop-blur-sm rounded-lg p-4 hover:bg-base-200 transition-all duration-200">
                                <div className="flex items-start justify-between">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <span className="text-primary">{metric.icon}</span>
                                            <span className="font-medium">{metric.label}</span>
                                        </div>
                                        <p className="text-sm text-base-content/70">{metric.description}</p>
                                    </div>
                                    <div className={`text-right font-semibold ${metric.type === 'success' ? 'text-success' : 'text-error'}`}>
                                        {metric.value}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default OpenTradeAnalytics;