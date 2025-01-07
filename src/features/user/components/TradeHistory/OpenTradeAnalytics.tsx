import React, { useMemo } from 'react';
import { TradeDetails, Action, OpenTradeAnalyticsProps } from '../../../../types';
import { ArrowTrendingUpIcon, ArrowTrendingDownIcon, ChartBarIcon } from '@heroicons/react/24/outline';
import { metricsService } from '../../../metrics/metricsService';

interface MetricItemProps {
    label: string;
    value: string | number;
}

interface MetricsCardProps {
    title: string;
    metrics: {
        label: string;
        value: string | number;
    }[];
}

const MetricItem: React.FC<MetricItemProps> = ({ label, value }) => (
    <div className="flex justify-between items-center">
        <span className="text-sm text-base-content/70">{label}</span>
        <span className="text-sm font-medium">{value}</span>
    </div>
);

// const MetricsCard: React.FC<MetricsCardProps> = ({ title, metrics }) => (
//     <div className="bg-base-200/50 backdrop-blur-sm p-4 rounded-lg">
//         <h3 className="text-sm font-medium mb-4">{title}</h3>
//         <div className="space-y-2">
//             {metrics.map((metric, index) => (
//                 <MetricItem key={index} {...metric} />
//             ))}
//         </div>
//     </div>
// );

const MetricsCard: React.FC<MetricsCardProps> = ({ title, metrics }) => (
    <div className="bg-base-200/50 backdrop-blur-sm p-4 rounded-lg">
        <h3 className="text-base font-medium mb-4 flex items-center gap-2">
            <ChartBarIcon className="w-5 h-5" />
            {title}
        </h3>
        <div className="grid grid-cols-2 gap-4">
            {metrics.map((metric, index) => (
                <MetricItem key={index} {...metric} />
            ))}
        </div>
    </div>
);

// Utility functions for formatting
const formatPrice = (price: number): string => `$${price.toFixed(2)}`;
const formatR = (r: number): string => `${r.toFixed(2)}R`;
const formatPercentage = (percentage: number): string => `${percentage.toFixed(2)}%`;

// Calculation functions
const calculateCurrentPosition = (actions: Action[]) => {
    let shares = 0;
    let totalCost = 0;

    // Only process actions that have both shares and price
    actions.filter(action => action.shares && action.price).forEach(action => {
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
    const lastValidAction = actions.filter(a => a.shares && a.price).pop();
    const lastPrice = lastValidAction ? parseFloat(lastValidAction.price) : 0;
    const unrealizedPnL = shares * (lastPrice - avgCost);
    const firstValidAction = actions.filter(a => a.shares && a.price)[0];
    const initialRisk = firstValidAction ? Math.abs(avgCost - parseFloat(firstValidAction.price)) : 0;
    const unrealizedR = initialRisk ? unrealizedPnL / (initialRisk * shares) : 0;

    return {
        shares,
        avgCost,
        unrealizedPnL,
        unrealizedR
    };
};

const calculateActionImpact = (currentMetrics: ReturnType<typeof calculateCurrentPosition>, action: Action) => {
    const actionShares = parseFloat(action.shares);
    const actionPrice = parseFloat(action.price);
    const newShares = action.type === 'BUY' 
        ? currentMetrics.shares + actionShares 
        : currentMetrics.shares - actionShares;
    
    const totalCost = currentMetrics.avgCost * currentMetrics.shares;
    const actionCost = actionShares * actionPrice;
    const newAvgCost = action.type === 'BUY'
        ? (totalCost + actionCost) / newShares
        : (totalCost - actionCost) / (newShares || 1);

    const realizedPnL = action.type === 'SELL'
        ? actionShares * (actionPrice - currentMetrics.avgCost)
        : 0;

    const initialRisk = Math.abs(currentMetrics.avgCost - actionPrice);
    const realizedR = initialRisk ? realizedPnL / (initialRisk * actionShares) : 0;

    return {
        newAvgCost,
        newShares,
        realizedPnL,
        realizedR,
        remainingRisk: newShares * Math.abs(newAvgCost - actionPrice)
    };
};

const calculateTrailingStopOutcome = (
    currentMetrics: ReturnType<typeof calculateCurrentPosition>, 
    stopPrice: number
) => {
    const pnl = currentMetrics.shares * (stopPrice - currentMetrics.avgCost);
    const initialRisk = Math.abs(currentMetrics.avgCost - stopPrice);
    const rrr = initialRisk ? pnl / (initialRisk * currentMetrics.shares) : 0;
    const percentageGain = (pnl / (currentMetrics.avgCost * currentMetrics.shares)) * 100;

    return {
        pnl,
        rrr,
        percentageGain
    };
};

export const OpenTradeAnalytics: React.FC<OpenTradeAnalyticsProps> = (props) => {
    const {
        tradeDetails,
        currentAction,
        trailingStopLoss,
        existingTrade,
        currentCapital,
        currentPrice
    } = props;

    // Calculate current position metrics
    const currentMetrics = useMemo(() => {
        return calculateCurrentPosition(tradeDetails.actions);
    }, [tradeDetails.actions]);

    // Calculate potential impact of new action
    const actionImpact = useMemo(() => {
        if (!currentAction) return null;
        return calculateActionImpact(currentMetrics, currentAction);
    }, [currentMetrics, currentAction]);

    // Calculate trailing stop scenarios
    const trailingStopMetrics = useMemo(() => {
        if (!trailingStopLoss) return null;
        return calculateTrailingStopOutcome(currentMetrics, parseFloat(trailingStopLoss));
    }, [currentMetrics, trailingStopLoss]);

    const currentPositionMetrics = [
        { label: 'Total Shares', value: existingTrade.remaining_shares },
        { label: 'Average Cost', value: formatPrice(existingTrade.entry_price) },
        { label: 'Current RRR', value: formatR(existingTrade.risk_reward_ratio) },
        { label: 'Realized P&L', value: formatPrice(existingTrade.realized_pnl) },
        { label: 'Realized P&L %', value: formatPercentage((existingTrade.realized_pnl / (existingTrade.entry_price * existingTrade.total_shares)) * 100) },
        { label: '5R Target Distance', value: formatPercentage(((existingTrade.r_target_5 - currentPrice) / currentPrice) * 100) },
        { label: 'Portfolio Weight', value: formatPercentage((existingTrade.remaining_shares * existingTrade.entry_price / currentCapital) * 100) },
        { label: 'Current Heat', value: formatPercentage((metricsService.calculateCurrentRiskAmount(existingTrade, currentPrice) / currentCapital) * 100) }    ];

    return (
        <div className="space-y-8">
            {/* Current Position Status */}
            <div className="grid grid-cols-2 gap-4">
                <MetricsCard
                    title="Current Position"
                    metrics={[
                        { label: "Shares", value: currentMetrics.shares },
                        { label: "Avg Cost", value: formatPrice(currentMetrics.avgCost) },
                        { label: "Unrealized P&L", value: formatPrice(currentMetrics.unrealizedPnL) },
                        { label: "Unrealized R", value: formatR(currentMetrics.unrealizedR) }
                    ]}
                />
                
                {/* Action Impact Preview */}
                {actionImpact && (
                    <MetricsCard
                        title="Action Impact"
                        metrics={[
                            { label: "New Avg Cost", value: formatPrice(actionImpact.newAvgCost) },
                            { label: "New Position Size", value: actionImpact.newShares },
                            { label: "Realized P&L", value: formatPrice(actionImpact.realizedPnL) },
                            { label: "Realized R", value: formatR(actionImpact.realizedR) }
                        ]}
                    />
                )}
            </div>

            {/* Trailing Stop Analysis */}
            {trailingStopMetrics && (
                <div className="bg-base-200/50 backdrop-blur-sm p-4 rounded-lg">
                    <h3 className="text-sm font-medium mb-4">Trailing Stop Scenario</h3>
                    <div className="grid grid-cols-3 gap-4">
                        <MetricItem
                            label="Potential P&L"
                            value={formatPrice(trailingStopMetrics.pnl)}
                        />
                        <MetricItem
                            label="Risk-Reward"
                            value={formatR(trailingStopMetrics.rrr)}
                        />
                        <MetricItem
                            label="% Gain"
                            value={formatPercentage(trailingStopMetrics.percentageGain)}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

export default OpenTradeAnalytics;