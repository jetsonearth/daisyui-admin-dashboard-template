import { useState, useEffect, useRef, useMemo } from 'react';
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
    firstEntryPrice?: number;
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
    firstEntryPrice,
    exitPrice,
    isLongTrade,
    onPricesSubmit
}: MetricsCalculationProgressProps) => {
    const [minPrice, setMinPrice] = useState('');
    const [maxPrice, setMaxPrice] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);
    const [scriptLoaded, setScriptLoaded] = useState(false);
    const [chartReady, setChartReady] = useState(false);
    const [isCalculating, setIsCalculating] = useState(false);
    const [chartError, setChartError] = useState(false);

    // Auto-fill MAE for losing trades
    // useEffect(() => {
    //     if (entryPrice && exitPrice && isLongTrade !== undefined) {
    //         const isLosingTrade = isLongTrade 
    //             ? exitPrice < entryPrice  // Long trade losing
    //             : exitPrice > entryPrice; // Short trade losing

    //         if (isLosingTrade) {
    //             setMinPrice(exitPrice.toString());
    //         }
    //     }
    // }, [entryPrice, exitPrice, isLongTrade]);

    useEffect(() => {
        // Load TradingView script if not already loaded
        if (!window.TradingView) {
            const script = document.createElement('script');
            script.type = 'text/javascript';
            script.src = 'https://s3.tradingview.com/tv.js';
            script.async = true;
            script.defer = true;
            script.onload = () => setScriptLoaded(true);
            
            // Add preconnect for faster loading
            const preconnect = document.createElement('link');
            preconnect.rel = 'preconnect';
            preconnect.href = 'https://s3.tradingview.com';
            document.head.appendChild(preconnect);
            
            document.head.appendChild(script);
            
            return () => {
                document.head.removeChild(script);
                document.head.removeChild(preconnect);
            };
        } else {
            setScriptLoaded(true);
        }
    }, []);

    // Memoize the widget config to prevent unnecessary re-renders
    const widgetConfig = useMemo(() => ({
        container_id: 'tradingview_chart',
        symbol: ticker,
        interval: '60',
        timezone: "Asia/Singapore",
        theme: "dark",
        style: "1",
        locale: "en",
        toolbar_bg: "#f1f3f6",
        enable_publishing: false,
        hide_side_toolbar: true,
        hide_top_toolbar: false,  // Show top toolbar for symbol info
        hide_legend: false,       // Show legend for OHLC
        allow_symbol_change: false,
        save_image: false,
        height: "400",
        width: "100%",
        studies: [],
        // Only enable essential features
        enabled_features: [
            "header_symbol_search",
            "header_widget",
            "legend_widget"
        ],
        // Disable everything else for performance
        disabled_features: [
            "use_localstorage_for_settings",
            "volume_force_overlay",
            "left_toolbar",
            "context_menus",
            "control_bar",
            "timeframes_toolbar",
            "header_compare",
            "header_indicators",
            "header_fullscreen_button",
            "header_settings",
            "header_undo_redo",
            "header_screenshot",
            "header_saveload",
            "create_volume_indicator_by_default",
            "display_market_status",
            "countdown"
        ],
        overrides: {
            // Optimize chart rendering
            "mainSeriesProperties.candleStyle.upColor": "#26a69a",
            "mainSeriesProperties.candleStyle.downColor": "#ef5350",
            "mainSeriesProperties.candleStyle.drawWick": true,
            "mainSeriesProperties.candleStyle.drawBorder": true,
            "mainSeriesProperties.candleStyle.borderColor": "#378658",
            "mainSeriesProperties.candleStyle.borderUpColor": "#26a69a",
            "mainSeriesProperties.candleStyle.borderDownColor": "#ef5350",
            "mainSeriesProperties.candleStyle.wickUpColor": "#26a69a",
            "mainSeriesProperties.candleStyle.wickDownColor": "#ef5350",
            "mainSeriesProperties.candleStyle.barColorsOnPrevClose": false,
            "paneProperties.backgroundType": "solid",
            "paneProperties.background": "#131722",
            "paneProperties.vertGridProperties.color": "#363c4e",
            "paneProperties.horzGridProperties.color": "#363c4e",
            "scalesProperties.textColor": "#AAA",
            // Optimize performance
            "navigationButtons.visibility": false,
            "paneProperties.legendProperties.showStudyArguments": false,
            "paneProperties.legendProperties.showStudyTitles": false,
            "paneProperties.legendProperties.showStudyValues": false,
            "paneProperties.crossHairProperties.color": "#758696",
            // Reduce chart animation
            "moving_average.length": 5
        },
        loading_screen: { backgroundColor: "#131722" },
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
    }), [ticker, entryDate, exitDate]);

    // Cache for TradingView instances
    const chartCache = useRef(new Map());

    useEffect(() => {
        if (!isVisible || !containerRef.current || !ticker || stage !== 'fetching' || !scriptLoaded || !window.TradingView) return;

        // Check if we have a cached instance for this ticker
        let widget;
        try {
            if (chartCache.current.has(ticker)) {
                widget = chartCache.current.get(ticker);
                // Only reload if the container still exists
                if (document.getElementById('tradingview_chart')) {
                    // Update the container
                    widget.options.container_id = 'tradingview_chart';
                    widget.reload();
                } else {
                    // Container is gone, remove from cache
                    chartCache.current.delete(ticker);
                    // Create new instance
                    widget = new window.TradingView.widget(widgetConfig);
                    chartCache.current.set(ticker, widget);
                }
            } else {
                // Create new instance and cache it
                widget = new window.TradingView.widget(widgetConfig);
                chartCache.current.set(ticker, widget);
            }
        } catch (error) {
            console.log('Error handling TradingView widget:', error);
            setChartError(true);
            // Clean up cache if there was an error
            chartCache.current.delete(ticker);
        }

        return () => {
            setChartReady(false);
            // Clear cache if it gets too big
            if (chartCache.current.size > 10) {
                chartCache.current.clear();
            }
        };
    }, [isVisible, ticker, stage, scriptLoaded, widgetConfig]);

    const handleSubmit = async () => {
        setIsCalculating(true);
        onPricesSubmit?.(Number(minPrice), Number(maxPrice));
        // Don't set isCalculating to false here, let the parent component control it
    };

    if (!isVisible || !stage) return null;

    const stages = {
        fetching: {
            title: 'Analyze Trade Performance',
            description: 'Please review the trade details and provide the maximum adverse excursion (MAE) and maximum favorable excursion (MFE) for this trade.'
        },
        calculating: {
            title: 'Calculating Metrics',
            description: 'Please wait while we calculate advanced metrics for your trade...'
        }
    };

    const currentStage = stages[stage];

    if (!isVisible || !stage || !currentStage) return null;

    return (
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm z-50 flex items-center justify-center">
            <div className="bg-base-100 rounded-xl shadow-xl p-8 max-w-5xl w-full mx-4">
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
                                    ${typeof firstEntryPrice === 'number' ? firstEntryPrice.toFixed(2) : '-'}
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
                                </span>
                            </div>
                        )}

                        {/* Chart Container */}
                        {!chartError ? (
                            <div 
                                id="tradingview_chart" 
                                ref={containerRef}
                                className="w-full h-[400px] mb-8 rounded-lg overflow-hidden border border-base-300"
                            />
                        ) : (
                            <div className="w-full h-[400px] mb-8 rounded-lg border border-base-300 bg-base-200 flex flex-col items-center justify-center">
                                <div className="text-2xl mb-4">📊</div>
                                <div className="text-lg font-semibold text-base-content/70 mb-2">Chart Unavailable</div>
                                <div className="text-sm text-base-content/50 text-center max-w-md">
                                    We couldn't load the chart data at this time. Please try again later or proceed with manual input.
                                </div>
                            </div>
                        )}
                        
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
                                onClick={() => {
                                    console.log(' Skip Analysis clicked - forwarding prices (0,0)');
                                    onPricesSubmit?.(0, 0);
                                }}
                                className="btn btn-error btn-lg px-8 hover:bg-base-200"
                                disabled={isCalculating}
                            >
                                Skip Analysis
                            </button>

                            <button
                                onClick={() => {
                                    console.log(` Continue Analysis clicked - forwarding prices (${minPrice},${maxPrice})`);
                                    handleSubmit();
                                }}
                                className="btn btn-success btn-lg px-8"
                                disabled={!minPrice || !maxPrice || isCalculating}
                            >
                                {isCalculating ? (
                                    <div className="flex items-center gap-2">
                                        <span className="loading loading-spinner loading-md"></span>
                                        <span>Calculating Advanced Metrics...</span>
                                    </div>
                                ) : (
                                    'Continue with Analysis'
                                )}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default MetricsCalculationProgress;
