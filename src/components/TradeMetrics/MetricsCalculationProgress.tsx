import { motion } from 'framer-motion';
import { useState, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';

// Declare TradingView type
declare const TradingView: any;

interface MetricsCalculationProgressProps {
    isVisible: boolean;
    stage: 'fetching' | 'calculating' | 'complete';
    metrics?: any;
    onClose?: () => void;
    ticker?: string;
    entryDate?: Date;
    exitDate?: Date;
    entryPrice?: number;
    exitPrice?: number;
    isLongTrade?: boolean;
    onPricesSubmit?: (minPrice: number, maxPrice: number) => void;
}

const MetricsCalculationProgress = ({ 
    isVisible, 
    stage, 
    metrics, 
    onClose,
    ticker,
    entryDate,
    exitDate,
    entryPrice,
    exitPrice,
    isLongTrade,
    onPricesSubmit
}: MetricsCalculationProgressProps) => {
    const [minPrice, setMinPrice] = useState('');
    const [maxPrice, setMaxPrice] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);
    const [scriptLoaded, setScriptLoaded] = useState(false);
    const [chartReady, setChartReady] = useState(false);

    // Auto-fill MAE for losing trades
    useEffect(() => {
        if (entryPrice && exitPrice && isLongTrade !== undefined) {
            const isLosingTrade = isLongTrade 
                ? exitPrice < entryPrice  // Long trade losing
                : exitPrice > entryPrice; // Short trade losing

            if (isLosingTrade) {
                setMinPrice(exitPrice.toString());
            }
        }
    }, [entryPrice, exitPrice, isLongTrade]);

    useEffect(() => {
        // Load TradingView script if not already loaded
        if (!window.TradingView) {
            const script = document.createElement('script');
            script.type = 'text/javascript';
            script.src = 'https://s3.tradingview.com/tv.js';
            script.async = true;
            script.onload = () => setScriptLoaded(true);
            document.head.appendChild(script);
        } else {
            setScriptLoaded(true);
        }
    }, []);

    useEffect(() => {
        if (!isVisible || !containerRef.current || !ticker || stage !== 'fetching' || !scriptLoaded || !window.TradingView) return;

        // Initialize TradingView widget
        const widget = new window.TradingView.widget({
            container_id: 'tradingview_chart',
            symbol: ticker,
            interval: '60', // 1 hour
            timezone: "Asia/Singapore",
            theme: "dark",
            style: "1",
            locale: "en",
            toolbar_bg: "#f1f3f6",
            enable_publishing: false,
            hide_side_toolbar: false,
            allow_symbol_change: false,
            save_image: false,
            height: "600",
            width: "100%",
            // Set the time range when chart is ready
            onChartReady: () => {
                if (entryDate && exitDate) {
                    const chart = widget.chart();
                    chart.setVisibleRange({
                        from: entryDate.getTime() / 1000,
                        to: exitDate.getTime() / 1000
                    });
                }
                setChartReady(true);
            }
        });

        return () => {
            setChartReady(false);
        };
    }, [isVisible, ticker, entryDate, exitDate, stage, scriptLoaded]);

    const handleSubmit = () => {
        if (!minPrice || !maxPrice) {
            toast.error('Please enter both MAE and MFE values');
            return;
        }
        onPricesSubmit?.(Number(minPrice), Number(maxPrice));
    };

    if (!isVisible || !stage) return null;

    const stages = {
        fetching: {
            title: 'Analyze Price Action',
            description: 'Please enter the lowest and highest prices during your trade.',
            progress: 33
        },
        calculating: {
            title: 'Calculating Metrics',
            description: 'Computing trade performance metrics...',
            progress: 66
        }
    };

    const currentStage = stages[stage];

    if (!isVisible || !stage || !currentStage) return null;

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
                className="bg-base-100 rounded-xl shadow-xl p-8 max-w-6xl w-full mx-4"
            >
                <h3 className="text-2xl font-bold mb-2">{currentStage.title}</h3>
                <p className="text-base-content/70 mb-8">{currentStage.description}</p>

                {/* TradingView Chart */}
                {stage === 'fetching' && ticker && scriptLoaded && (
                    <>
                        {/* Trade Details */}
                        <div className="grid grid-cols-4 gap-6 mb-8">
                            <div className="bg-base-200 p-4 rounded-lg">
                                <span className="text-sm font-medium text-base-content/70">Entry Date</span>
                                <div className="text-lg font-semibold mt-1">{entryDate?.toLocaleString()}</div>
                            </div>
                            <div className="bg-base-200 p-4 rounded-lg">
                                <span className="text-sm font-medium text-base-content/70">Exit Date</span>
                                <div className="text-lg font-semibold mt-1">{exitDate?.toLocaleString()}</div>
                            </div>
                            <div className="bg-base-200 p-4 rounded-lg">
                                <span className="text-sm font-medium text-base-content/70">Entry Price</span>
                                <div className="text-lg font-semibold mt-1 text-primary">
                                    ${typeof entryPrice === 'number' ? entryPrice.toFixed(2) : '-'}
                                </div>
                            </div>
                            <div className="bg-base-200 p-4 rounded-lg">
                                <span className="text-sm font-medium text-base-content/70">Exit Price</span>
                                <div className="text-lg font-semibold mt-1 text-primary">
                                    ${typeof exitPrice === 'number' ? exitPrice.toFixed(2) : '-'}
                                </div>
                            </div>
                        </div>

                        {/* Trade Result */}
                        {entryPrice && exitPrice && (
                            <div className={`mb-8 p-4 rounded-lg text-center ${
                                isLongTrade 
                                    ? (exitPrice > entryPrice ? 'bg-success/10 border border-success/20' : 'bg-error/10 border border-error/20')
                                    : (exitPrice < entryPrice ? 'bg-success/10 border border-success/20' : 'bg-error/10 border border-error/20')
                            }`}>
                                <span className={`text-lg font-semibold ${
                                    isLongTrade
                                        ? (exitPrice > entryPrice ? 'text-success' : 'text-error')
                                        : (exitPrice < entryPrice ? 'text-success' : 'text-error')
                                }`}>
                                    {isLongTrade
                                        ? (exitPrice > entryPrice ? '📈 Winning Long Trade' : '📉 Losing Long Trade')
                                        : (exitPrice < entryPrice ? '📈 Winning Short Trade' : '📉 Losing Short Trade')
                                    }
                                    {' '}(${Math.abs(exitPrice - entryPrice).toFixed(2)})
                                </span>
                            </div>
                        )}

                        <div 
                            id="tradingview_chart" 
                            ref={containerRef}
                            className="w-full h-[600px] mb-8 rounded-lg overflow-hidden border border-base-300"
                        />
                        
                        {/* Input Fields */}
                        <div className="grid grid-cols-2 gap-8 mb-8">
                            <div className="bg-base-200 p-6 rounded-lg">
                                <label className="block mb-2">
                                    <span className="text-lg font-semibold block mb-1">Maximum Adverse Excursion (MAE)</span>
                                    <span className="text-sm text-base-content/70">Lowest price during trade</span>
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    placeholder="Enter MAE price"
                                    className="input input-bordered w-full text-lg h-14 bg-base-100"
                                    value={minPrice}
                                    onChange={(e) => setMinPrice(e.target.value)}
                                />
                            </div>
                            <div className="bg-base-200 p-6 rounded-lg">
                                <label className="block mb-2">
                                    <span className="text-lg font-semibold block mb-1">Maximum Favorable Excursion (MFE)</span>
                                    <span className="text-sm text-base-content/70">Highest price during trade</span>
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    placeholder="Enter MFE price"
                                    className="input input-bordered w-full text-lg h-14 bg-base-100"
                                    value={maxPrice}
                                    onChange={(e) => setMaxPrice(e.target.value)}
                                />
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex justify-end gap-4">
                            <button
                                onClick={() => onPricesSubmit?.(0, 0)}
                                className="btn btn-error btn-lg px-8 hover:bg-base-200"
                            >
                                Skip Analysis
                            </button>
                            <button
                                onClick={handleSubmit}
                                className="btn btn-primary btn-lg px-8"
                                disabled={!minPrice || !maxPrice}
                            >
                                Continue with Analysis
                            </button>
                        </div>
                    </>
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
