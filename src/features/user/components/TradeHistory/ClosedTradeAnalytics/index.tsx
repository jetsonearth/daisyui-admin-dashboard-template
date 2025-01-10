import React from 'react';
import { EfficiencyMetrics } from './EfficiencyMetrics';
import { MetricCard } from './MetricsCard';
import { PriceChart } from './PriceChart';
import { RiskProfitMetrics } from './RiskProfitMetrics';
import { ArrowTrendingDownIcon, ArrowTrendingUpIcon, ChartBarIcon, ArrowPathIcon } from '@heroicons/react/24/outline';

interface ClosedTradeAnalyticsProps {
    metrics: any; // Replace with proper type
    tradeDetails: any; // Replace with proper type
}

export const ClosedTradeAnalytics: React.FC<ClosedTradeAnalyticsProps> = ({ metrics, tradeDetails }) => {
    const metricsData = [
        {
            label: 'ETD',
            icon: <ArrowTrendingDownIcon className="h-6 w-6" />,
            r: metrics.etd.r,
            description: 'End Trade Drawdown',
        },
        {
            label: 'RDT',
            icon: <ArrowTrendingUpIcon className="h-6 w-6" />,
            r: metrics.rdt.r,
            description: 'Remaining Distance to Target',
        },
        {
            label: 'MFE',
            icon: <ChartBarIcon className="h-6 w-6" />,
            r: metrics.mfe.r,
            description: 'Maximum Favorable Excursion'
        },
        {
            label: 'MAE',
            icon: <ChartBarIcon className="h-6 w-6" />,
            r: metrics.mae.r,
            description: 'Maximum Adverse Excursion'
        },
        {
            label: 'RDS',
            icon: <ArrowPathIcon className="h-6 w-6" />,
            r: metrics.rds.r,
            description: 'Remaining Distance to Stoploss'
        }
    ];

    return (
        <div className="space-y-8">
            <EfficiencyMetrics metrics={metrics} />
            
            <div className="grid grid-cols-2 gap-4">
                {/* Left Column - Metrics */}
                <div className="grid grid-cols-1 gap-2">
                    {metricsData.map((metric) => (
                        <MetricCard key={metric.label} {...metric} />
                    ))}
                </div>

                {/* Right Column - Chart */}
                <PriceChart metrics={metrics} />
            </div>

            {/* Risk & Profit Metrics */}
            <RiskProfitMetrics metrics={metrics} tradeDetails={tradeDetails} />
        </div>
    );
};
