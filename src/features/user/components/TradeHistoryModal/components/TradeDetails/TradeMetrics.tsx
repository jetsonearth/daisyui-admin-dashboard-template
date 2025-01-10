import React from 'react';
import { TradeMetricsProps } from '../../types';
import { useTradeCalculations } from '../hooks/useTradeCalculations';

export const TradeMetrics: React.FC<TradeMetricsProps> = ({
    actions,
    currentPrice,
    direction
}) => {
    const {
        calculateEntryPrice,
        calculateTotalShares,
        calculateRemainingShares,
        calculateAverageCost,
        calculateRealizedPnL
    } = useTradeCalculations();

    const entryPrice = calculateEntryPrice(actions);
    const totalShares = calculateTotalShares(actions);
    const remainingShares = calculateRemainingShares(actions);
    const averageCost = calculateAverageCost(actions);
    const realizedPnL = calculateRealizedPnL(actions, entryPrice);

    const unrealizedPnL = currentPrice && remainingShares
        ? (currentPrice - averageCost) * remainingShares * (direction === 'SHORT' ? -1 : 1)
        : 0;

    const totalPnL = realizedPnL + unrealizedPnL;
    const percentageReturn = averageCost ? (totalPnL / (averageCost * totalShares)) * 100 : 0;

    const metrics = [
        { label: 'Entry Price', value: `$${entryPrice.toFixed(2)}` },
        { label: 'Average Cost', value: `$${averageCost.toFixed(2)}` },
        { label: 'Total Shares', value: totalShares },
        { label: 'Remaining Shares', value: remainingShares },
        { label: 'Realized P&L', value: `$${realizedPnL.toFixed(2)}`, isProfit: realizedPnL > 0 },
        { label: 'Unrealized P&L', value: `$${unrealizedPnL.toFixed(2)}`, isProfit: unrealizedPnL > 0 },
        { label: 'Total P&L', value: `$${totalPnL.toFixed(2)}`, isProfit: totalPnL > 0 },
        { label: 'Return', value: `${percentageReturn.toFixed(2)}%`, isProfit: percentageReturn > 0 }
    ];

    return (
        <div className="bg-white rounded-lg shadow">
            <div className="p-4">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Trade Metrics</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {metrics.map((metric, index) => (
                        <div key={index} className="bg-gray-50 rounded-md p-4">
                            <div className="text-sm font-medium text-gray-500">{metric.label}</div>
                            <div className={`mt-1 text-lg font-semibold ${
                                'isProfit' in metric
                                    ? metric.isProfit
                                        ? 'text-green-600'
                                        : 'text-red-600'
                                    : 'text-gray-900'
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
