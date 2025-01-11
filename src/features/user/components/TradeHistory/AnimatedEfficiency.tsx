import React from 'react';
import { motion } from 'framer-motion';

interface AnimatedEfficiencyProps {
    value: number;
    label: string;
    icon: React.ReactNode;
}

const AnimatedEfficiency: React.FC<AnimatedEfficiencyProps> = ({ value, label, icon }) => {
    return (
        <div className="bg-base-200/50 backdrop-blur-sm p-4 rounded-lg transition-all duration-200 hover:bg-base-200">
            <div className="flex items-center gap-3 mb-2">
                {icon}
                <span className="text-sm font-medium">{label}</span>
            </div>
            <div className="relative pt-1">
                <div className="flex mb-2 items-center justify-between">
                    <div>
                        <motion.span
                            className="text-xl font-semibold inline-block"
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.5 }}
                        >
                            {value.toFixed(1)}%
                        </motion.span>
                    </div>
                </div>
                <div className="flex h-2 overflow-hidden bg-base-300 rounded">
                    <motion.div
                        className="bg-primary"
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, Math.max(0, value))}%` }}
                        transition={{ duration: 0.5 }}
                    />
                </div>
            </div>
        </div>
    );
};

export { AnimatedEfficiency };
