import React from 'react';
import { ArrowTrendingUpIcon, ArrowTrendingDownIcon, ChartBarIcon } from '@heroicons/react/24/outline';
import { AnimatedEfficiency } from '../AnimatedEfficiency';

interface EfficiencyMetricsProps {
    metrics: {
        efficiency: {
            entry: number;
            exit: number;
            total: number;
        };
    };
}

export const EfficiencyMetrics: React.FC<EfficiencyMetricsProps> = ({ metrics }) => {
    return (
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
    );
};
