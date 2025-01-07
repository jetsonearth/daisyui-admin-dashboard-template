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
  Thermometer
} from 'lucide-react';

interface MetricItemProps {
    label: string;
    value: string | number;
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
                            metric.label.includes('P&L') || metric.label.includes('DD')
                                ? isNegative(metric.value)
                                    ? 'text-error'
                                    : 'text-success'
                                : ''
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
const formatPrice = (price: number): string => `$${price.toFixed(2)}`;
const formatR = (r: number): string => `${r.toFixed(2)}R`;
const formatPercentage = (percentage: number): string => `${percentage.toFixed(2)}%`;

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

export const OpenTradeAnalytics: React.FC<OpenTradeAnalyticsProps> = ({
    existingTrade,
    currentCapital,
    currentPrice,
    tradeDetails,
    currentAction,
    trailingStopLoss
}) => {
    // Calculate current position using tradeDetails for live updates
    const currentPosition = useMemo(() => 
        calculateCurrentPosition(tradeDetails.actions)
    , [tradeDetails.actions]);

    // Position metrics
    const positionMetrics = [
        { label: "Shares", value: currentPosition.shares },
        { label: "Avg Cost", value: formatPrice(currentPosition.avgCost) },
        { label: "RRR", value: formatR(existingTrade.risk_reward_ratio) },
        { label: "Weight", value: formatPercentage((currentPosition.shares * currentPosition.avgCost / currentCapital) * 100) }
    ];

    console.log("Current price:", currentPrice);
    // P&L metrics with live calculations
    const pnlMetrics = useMemo(() => {
        const unrealizedPnL = currentPosition.shares * (
            currentPrice !== undefined ? (currentPrice - currentPosition.avgCost) : 0
        );

        return [
            { label: "Realized P&L", value: formatPrice(existingTrade.realized_pnl) },
            { label: "Unrealized P&L", value: formatPrice(unrealizedPnL) }
        ];
    }, [currentPosition.shares, currentPosition.avgCost, currentPrice, existingTrade.realized_pnl]);

    // Risk metrics with trailing stop analysis
    const riskMetrics = useMemo(() => {
        const stopPrice = trailingStopLoss || tradeDetails.stopLossPrice;
        const positionValue = currentPosition.shares * currentPrice;
        const stopOutValue = currentPosition.shares * parseFloat(stopPrice);
        const maxLoss = Math.abs(positionValue - stopOutValue);

        const trailingStopOutcome = calculateTrailingStopOutcome(currentPosition, parseFloat(stopPrice));

        return [
            { label: "Heat", value: formatPercentage((maxLoss / currentCapital) * 100) },
            { label: "Position DD", value: formatPercentage((maxLoss / positionValue) * 100) },
            { label: "Account DD", value: formatPercentage((maxLoss / currentCapital) * 100) }
        ];
    }, [currentPosition, currentPrice, trailingStopLoss, tradeDetails.stopLossPrice, currentCapital]);

    // Action impact calculation using the utility function
    const actionMetrics = useMemo(() => {
        if (!currentAction?.shares || !currentAction?.price) return null;

        const isClosingAction = (existingTrade.direction === 'LONG' && currentAction.type === 'SELL') ||
                              (existingTrade.direction === 'SHORT' && currentAction.type === 'BUY');

        if (!isClosingAction) return null;

        const impact = calculateActionImpact(currentPosition, currentAction);
        
        return [
            { label: "New Shares", value: impact.newShares },
            { label: "Impact P&L", value: formatPrice(impact.realizedPnL) },
            { label: "New Weight", value: formatPercentage((impact.newShares * impact.newAvgCost / currentCapital) * 100) }
        ];
    }, [currentAction, currentPosition, existingTrade.direction, currentCapital]);

    return (
        <div className="space-y-4">
            <MetricsCard title="Position" metrics={positionMetrics} />
            <MetricsCard title="P&L" metrics={pnlMetrics} />
            <MetricsCard title="Risk Analysis" metrics={riskMetrics} />
            {actionMetrics && <MetricsCard title="Action Impact" metrics={actionMetrics} />}
        </div>
    );
};

export default OpenTradeAnalytics;