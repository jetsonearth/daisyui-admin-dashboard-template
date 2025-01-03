import { motion } from 'framer-motion';

interface MetricsCalculationProgressProps {
    isVisible: boolean;
    stage: 'fetching' | 'calculating' | 'complete';
    metrics?: any;
    onClose?: () => void;
}

const MetricsCalculationProgress = ({ 
    isVisible, 
    stage, 
    metrics, 
    onClose 
}: MetricsCalculationProgressProps) => {
    if (!isVisible || !stage) return null;

    const stages = {
        fetching: {
            title: 'Fetching Historical Prices',
            description: 'Getting high and low prices for MAE/MFE calculation...',
            progress: 33
        },
        calculating: {
            title: 'Calculating Metrics',
            description: 'Computing trade performance metrics...',
            progress: 66
        },
        complete: {
            title: 'Calculation Complete',
            description: 'Trade metrics have been calculated.',
            progress: 100
        }
    };

    const currentStage = stages[stage];

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/30 backdrop-blur-sm z-50 flex items-center justify-center"
        >
            <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="bg-base-100 rounded-xl shadow-xl p-8 max-w-2xl w-full mx-4"
            >
                <h3 className="text-xl font-semibold mb-4">{currentStage.title}</h3>
                
                {/* Progress Bar */}
                <div className="w-full bg-base-200 rounded-full h-4 mb-4">
                    <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${currentStage.progress}%` }}
                        transition={{ duration: 0.5 }}
                        className="bg-primary h-full rounded-full"
                    />
                </div>
                
                <p className="text-base-content/80 mb-6">{currentStage.description}</p>

                {stage === 'complete' && metrics && (
                    <div className="space-y-4">
                        <h4 className="font-semibold text-lg">Trade Metrics Summary</h4>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                            <MetricCard 
                                title="MAE" 
                                value={metrics?.mae?.dollars ? `$${metrics.mae.dollars.toFixed(2)}` : '-'}
                                subValue={metrics?.mae?.r ? `${metrics.mae.r.toFixed(2)}R` : '-'}
                            />
                            <MetricCard 
                                title="MFE" 
                                value={metrics?.mfe?.dollars ? `$${metrics.mfe.dollars.toFixed(2)}` : '-'}
                                subValue={metrics?.mfe?.r ? `${metrics.mfe.r.toFixed(2)}R` : '-'}
                            />
                            <MetricCard 
                                title="P&L" 
                                value={metrics?.realized?.gain ? `$${metrics.realized.gain.toFixed(2)}` : '-'}
                                subValue={metrics?.realized?.percentage ? `${metrics.realized.percentage.toFixed(2)}%` : '-'}
                                isProfit={metrics?.realized?.gain > 0}
                            />
                            <MetricCard 
                                title="Risk/Reward" 
                                value={metrics?.realized?.rrr ? metrics.realized.rrr.toFixed(2) : '-'}
                            />
                            <MetricCard 
                                title="Efficiency" 
                                value={metrics?.efficiency?.total ? `${(metrics.efficiency.total * 100).toFixed(1)}%` : '-'}
                            />
                        </div>
                        
                        <div className="flex justify-end mt-6">
                            <button
                                onClick={onClose}
                                className="btn btn-primary"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                )}
            </motion.div>
        </motion.div>
    );
};

const MetricCard = ({ 
    title, 
    value, 
    subValue, 
    isProfit 
}: { 
    title: string; 
    value: string; 
    subValue?: string;
    isProfit?: boolean;
}) => (
    <div className="bg-base-200 p-4 rounded-lg">
        <div className="text-sm text-base-content/70 mb-1">{title}</div>
        <div className={`text-lg font-semibold ${
            isProfit !== undefined 
                ? isProfit 
                    ? 'text-success' 
                    : 'text-error' 
                : ''
        }`}>
            {value}
        </div>
        {subValue && (
            <div className="text-sm text-base-content/60">{subValue}</div>
        )}
    </div>
);

export default MetricsCalculationProgress;
