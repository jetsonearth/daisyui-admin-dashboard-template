import React from 'react';
import {
    ArrowTrendingUpIcon,
    ArrowTrendingDownIcon,
    ChartBarIcon,
    ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { AnimatedEfficiency } from './AnimatedEfficiency';
import { MetricsList } from '../MetricsList/MetricsList';
import { PriceLevelsChart } from '../PriceLevelsChart/PriceLevelsChart';
import { TradeDetails, TradeMetrics } from '../../types';

interface TradeAnalyticsProps {
    metrics: TradeMetrics;
    tradeDetails: TradeDetails;
}

export const TradeAnalytics: React.FC<TradeAnalyticsProps> = ({ metrics, tradeDetails }) => {
    // If metrics or efficiencies are not available, show placeholder state
    if (!metrics?.price.entry) {
        return (
            <div className="space-y-8">
                <div className="flex items-center justify-center p-8 bg-base-200/50 rounded-lg">
                    <div className="text-center">
                        <ExclamationTriangleIcon className="w-12 h-12 text-base-content/30 mx-auto mb-4" />
                        <h3 className="text-lg font-medium text-base-content/70 mb-2">No Trade Data Available</h3>
                        <p className="text-base-content/50">Add entry and exit points to see trade analytics</p>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-8">
            {/* Efficiency Metrics */}
            <div className="grid grid-cols-3 gap-4">
                <AnimatedEfficiency
                    value={metrics.efficiency.entry * 100}
                    label="Entry Efficiency"
                    icon={<ArrowTrendingUpIcon className="w-5 h-5 text-primary" />}
                />
                <AnimatedEfficiency
                    value={metrics.efficiency.exit * 100}
                    label="Exit Efficiency"
                    icon={<ArrowTrendingDownIcon className="w-5 h-5 text-primary" />}
                />
                <AnimatedEfficiency
                    value={metrics.efficiency.total * 100}
                    label="Total Efficiency"
                    icon={<ChartBarIcon className="w-5 h-5 text-primary" />}
                />
            </div>

            <div className="grid grid-cols-2 gap-4">
                {/* Left Column - Metrics */}
                <MetricsList metrics={metrics} />
                {/* Right Column - Chart */}
                <div className="bg-base-200/50 backdrop-blur-sm p-4 rounded-lg h-[500px] flex flex-col transition-all duration-200 hover:bg-base-200">
                    <PriceLevelsChart metrics={metrics} />
                </div>
            </div>

            {/* Risk & Profit Metrics */}
            <div className="grid grid-cols-2 gap-4">
                {/* Risk Card */}
                <div className="bg-base-200/50 backdrop-blur-sm p-6 rounded-lg transition-all duration-200 hover:bg-base-200">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="text-primary/75">
                            <ExclamationTriangleIcon className="w-5 h-5" />
                        </div>
                        <div className="text-sm font-medium">Risk</div>
                    </div>
                    <div className="grid grid-cols-2 gap-6">
                        <div>
                            <div className="text-sm opacity-75">Per Share</div>
                            <div className="text-lg font-semibold mt-1">
                                ${metrics.price.entry ? Math.abs(metrics.price.entry - parseFloat(tradeDetails.stopLossPrice)).toFixed(2) : '-'}
                            </div>
                        </div>
                        <div>
                            <div className="text-sm opacity-75">Total</div>
                            <div className="text-lg font-semibold mt-1">
                                ${metrics.risk.total.toFixed(2)}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Profit Card */}
                <div className="bg-base-200/50 backdrop-blur-sm p-6 rounded-lg transition-all duration-200 hover:bg-base-200">
                    <div className="flex items-center gap-3 mb-4">
                        <div className={metrics.realized.gain >= 0 ? "text-emerald-400" : "text-rose-400"}>
                            <ArrowTrendingUpIcon className="w-5 h-5" />
                        </div>
                        <div className="text-sm font-medium">Realized Profit</div>
                    </div>
                    <div className="grid grid-cols-3 gap-6">
                        <div>
                            <div className="text-sm opacity-75">P&L</div>
                            <div className={`text-lg font-semibold mt-1 ${metrics.realized.gain >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                ${metrics.realized.gain.toFixed(2)}
                            </div>
                        </div>
                        <div>
                            <div className="text-sm opacity-75">%</div>
                            <div className={`text-lg font-semibold mt-1 ${metrics.realized.percentage >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                {metrics.realized.percentage.toFixed(2)}%
                            </div>
                        </div>
                        <div>
                            <div className="text-sm opacity-75">R</div>
                            <div className={`text-lg font-semibold mt-1 ${metrics.realized.rrr >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                {metrics.realized.rrr.toFixed(2)}R
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
