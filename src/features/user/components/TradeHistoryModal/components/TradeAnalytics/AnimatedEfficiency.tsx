import React from 'react';
import { motion } from 'framer-motion';

interface AnimatedEfficiencyProps {
    value: number;
    label: string;
    icon: React.ReactNode;
}

export const AnimatedEfficiency: React.FC<AnimatedEfficiencyProps> = ({ value, label, icon }) => {
    return (
        <div className="flex flex-col items-center justify-center p-4 bg-base-200 rounded-lg">
            <div className="flex items-center space-x-2 mb-2">
                {icon}
                <span className="text-sm font-medium">{label}</span>
            </div>
            <motion.div 
                className="text-2xl font-bold text-primary"
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5 }}
            >
                {value.toFixed(2)}%
            </motion.div>
        </div>
    );
};
