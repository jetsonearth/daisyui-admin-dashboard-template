import React from 'react';
import {
    ArrowTrendingDownIcon,
    ArrowTrendingUpIcon,
    ChartBarIcon,
    ArrowPathIcon,
} from '@heroicons/react/24/outline';

interface MetricsListProps {
    metrics: {
        etd: { r: number };
        rdt: { r: number };
        mfe: { r: number };
        mae: { r: number };
        rds: { r: number };
    };
}

export const MetricsList: React.FC<MetricsListProps> = ({ metrics }) => {
    const metricItems = [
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
        <div className="grid grid-cols-1 gap-2">
            {metricItems.map((metric) => (
                <div
                    key={metric.label}
                    className="bg-base-200/50 backdrop-blur-sm rounded-lg transition-all duration-200 hover:bg-base-200"
                >
                    <div className="flex items-center justify-between p-4">
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-3">
                                <div className={`${metric.color}`}>
                                    {metric.icon}
                                </div>
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium">{metric.label}</span>
                                    <span className="text-sm text-base-content/50">{metric.description}</span>
                                </div>
                                {/* <div className="text-xs text-base-content/70 mt-0.5">
                                    ${metric.dollars.toFixed(2)}
                                </div> */}
                            </div>
                        </div>
                        <div className="text-right">
                            <div className="text-base font-semibold text-primary">
                                {metric.r.toFixed(2)}R
                            </div>
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
};
