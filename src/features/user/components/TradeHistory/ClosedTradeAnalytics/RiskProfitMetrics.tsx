import React from 'react';
import { ExclamationTriangleIcon, ArrowTrendingUpIcon } from '@heroicons/react/24/outline';

interface RiskProfitMetricsProps {
    metrics: {
        price: {
            entry: number;
        };
        risk: {
            total: number;
        };
        realized: {
            gain: number;
            percentage: number;
            rrr: number;
        };
    };
    tradeDetails: {
        stopLossPrice: string;
    };
}

export const RiskProfitMetrics: React.FC<RiskProfitMetricsProps> = ({ metrics, tradeDetails }) => {
    return (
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
    );
};
