import React from 'react';
import { HeroIcon } from '@heroicons/react/24/outline';

interface MetricCardProps {
    label: string;
    icon: React.ReactNode;
    r: number;
    description: string;
    color?: string;
}

export const MetricCard: React.FC<MetricCardProps> = ({ label, icon, r, description, color }) => {
    return (
        <div className="bg-base-200/50 backdrop-blur-sm rounded-lg transition-all duration-200 hover:bg-base-200">
            <div className="flex items-center justify-between p-4">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3">
                        <div className={color}>
                            {icon}
                        </div>
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">{label}</span>
                            <span className="text-sm text-base-content/50">{description}</span>
                        </div>
                    </div>
                </div>
                <div className="text-right">
                    <div className="text-base font-semibold text-primary">
                        {r.toFixed(2)}R
                    </div>
                </div>
            </div>
        </div>
    );
};
