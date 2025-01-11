import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { supabase } from '../../config/supabaseClient'
import { toast } from 'react-toastify'
import TitleCard from '../../components/Cards/TitleCard'
import Chart from 'chart.js/auto'
import dayjs from 'dayjs'
import { MetricsService } from '../../features/metrics/metricsService';
import { closeTrade } from '../../features/trades/tradesSlice'
import TradeHistoryModal from '../../features/user/components/TradeHistory/TradeHistoryModal';
import DayTradesModal from '../../features/user/components/TradeHistory/DayTradesModal';
import { Trade, TRADE_STATUS, DIRECTIONS, ASSET_TYPES, STRATEGIES, SETUPS } from '../../types/index';
import { capitalService } from '../../services/capitalService'
import { marketDataService } from '../../features/marketData/marketDataService'
import { userSettingsService } from '../../services/userSettingsService'
import { DeltaGauge } from '../../components/charts/DeltaGauge';
import { DeltaSparkline } from '../../components/charts/DeltaSparkline';
import TradeCalendar from '../../components/calendar/TradeCalendar';
import EquityMetricsChart from '../../components/charts/EquityMetricsChart';
import ReactApexChart from 'react-apexcharts';
import debounce from 'lodash/debounce';
import { fetchTradeDetails, selectTradeDetails } from '../../features/trades/tradeDetailsSlice';
import { motion, AnimatePresence } from 'framer-motion';

const TRADE_CACHE_KEY = 'edge_app_trade_cache';
const MARKET_DATA_CACHE_KEY = 'edge_app_market_data_cache';
const CACHE_EXPIRY_DAYS = 7;
const MARKET_DATA_CACHE_EXPIRY = 15 * 60 * 1000; // 15 minutes in milliseconds

// Loading bar animation component
const LoadingBar = ({ tradeId }) => {
    return (
        <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
        >
            <motion.div
                className="bg-base-100 rounded-lg shadow-xl p-6 w-96"
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
            >
                <h3 className="text-lg font-semibold mb-4 text-center">Loading Trade</h3>
                <div className="w-full h-2 bg-base-200 rounded-full overflow-hidden">
                    <motion.div
                        className="h-full bg-primary"
                        initial={{ width: "0%" }}
                        animate={{
                            width: "100%",
                            transition: { duration: 1, ease: "easeInOut" }
                        }}
                    />
                </div>
            </motion.div>
        </motion.div>
    );
};

const getTradeCache = () => {
    try {
        const cache = localStorage.getItem(TRADE_CACHE_KEY);
        if (!cache) return {};

        const parsedCache = JSON.parse(cache);
        const now = new Date().getTime();

        // Clean expired entries
        const cleanedCache = Object.entries(parsedCache).reduce((acc, [key, value]) => {
            if (now - value.timestamp < CACHE_EXPIRY_DAYS * 24 * 60 * 60 * 1000) {
                acc[key] = value.data;
            }
            return acc;
        }, {});

        return cleanedCache;
    } catch (error) {
        console.error('Error reading trade cache:', error);
        return {};
    }
};

const setTradeCache = (tradeId, tradeData) => {
    try {
        const existingCache = JSON.parse(localStorage.getItem(TRADE_CACHE_KEY) || '{}');
        const updatedCache = {
            ...existingCache,
            [tradeId]: {
                data: tradeData,
                timestamp: new Date().getTime()
            }
        };
        localStorage.setItem(TRADE_CACHE_KEY, JSON.stringify(updatedCache));
    } catch (error) {
        console.error('Error saving to trade cache:', error);
    }
};

// Get market data from cache
const getMarketDataCache = () => {
    try {
        const cache = localStorage.getItem(MARKET_DATA_CACHE_KEY);
        if (!cache) return null;

        const parsedCache = JSON.parse(cache);
        const now = new Date().getTime();

        // Check if cache is expired (15 minutes)
        if (now - parsedCache.timestamp > MARKET_DATA_CACHE_EXPIRY) {
            localStorage.removeItem(MARKET_DATA_CACHE_KEY);
            return null;
        }

        return parsedCache.data;
    } catch (error) {
        console.error('Error reading market data cache:', error);
        return null;
    }
};

// Set market data to cache
const setMarketDataCache = (marketData) => {
    try {
        const cacheData = {
            data: marketData,
            timestamp: new Date().getTime()
        };
        localStorage.setItem(MARKET_DATA_CACHE_KEY, JSON.stringify(cacheData));
    } catch (error) {
        console.error('Error saving market data cache:', error);
    }
};

// Time filter buttons configuration
const timeFilters = [
    { label: "Today", days: 0 },
    { label: "Yesterday", days: 1 },
    { label: "Last Week", days: 7 },
    { label: "Last Month", days: 30 },
    { label: "All Time", days: null }
];

function PortfolioOverview() {
    const dispatch = useDispatch()
    const allTrades = useSelector(state => state.trades.trades)
    const tradeDetails = useSelector(state => state.tradeDetails.trades);
    const [trades, setTrades] = useState([])
    const [activeTrades, setActiveTrades] = useState([])
    const [closedTrades, setClosedTrades] = useState([])
    const [currentDate] = useState(dayjs().format('MMMM D, YYYY'))
    const [selectedTimeFilter, setSelectedTimeFilter] = useState(timeFilters[0])
    const [selectedTrade, setSelectedTrade] = useState(null)
    const [selectedDayTrades, setSelectedDayTrades] = useState([])
    const [selectedDate, setSelectedDate] = useState(null)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [isDayModalOpen, setIsDayModalOpen] = useState(false)
    const [isAutoRefresh, setIsAutoRefresh] = useState(true)
    const [lastUpdate, setLastUpdate] = useState(null)
    const [startingCapital, setStartingCapital] = useState(0)
    const [currentCapital, setCurrentCapital] = useState(0)
    const [loading, setLoading] = useState(false)
    const [metricsLoading, setMetricsLoading] = useState(false)
    const [historicalMetrics, setHistoricalMetrics] = useState([])
    const [capitalHistory, setCapitalHistory] = useState([])
    const [allTradesForCalendar, setAllTradesForCalendar] = useState([]);
    const [capitalComposition, setCapitalComposition] = useState({
        startingCapital: 0,
        realizedPnL: 0,
        unrealizedPnL: 0
    });
    const capitalChartRef = useRef(null);
    const capitalChartInstance = useRef(null);
    const compositionChartRef = useRef(null);
    const compositionChartInstance = useRef(null);
    const winRateChartRef = useRef(null);
    const winRateChartInstance = useRef(null);

    const [tradeCache, setMemoryTradeCache] = useState(getTradeCache());
    const [loadingTradeId, setLoadingTradeId] = useState(null);
    const [marketDataCache, setMemoryMarketDataCache] = useState(getMarketDataCache());

    const metricsService = new MetricsService();

    const [compositionChartOptions] = useState({
        chart: {
            type: 'bar',
            height: 50,
            stacked: true,
            stackType: '100%',
            toolbar: {
                show: false
            },
            sparkline: {
                enabled: true
            }
        },
        plotOptions: {
            bar: {
                horizontal: true,
                barHeight: '100%',
            }
        },
        grid: {
            show: false,
        },
        colors: ['#374151',
            function ({ value, seriesIndex, dataPointIndex }) {
                return value >= 0 ? '#10b981' : '#ef4444'
            },
            function ({ value, seriesIndex, dataPointIndex }) {
                return value >= 0 ? '#10b981' : '#ef4444'
            }
        ],
        dataLabels: {
            enabled: false
        },
        tooltip: {
            enabled: true,
            y: {
                formatter: (value) => `$${Math.abs(value).toLocaleString()}`
            }
        },
        xaxis: {
            labels: {
                show: false
            },
            axisBorder: {
                show: false
            },
            axisTicks: {
                show: false
            }
        },
        yaxis: {
            labels: {
                show: false
            }
        },
        legend: {
            show: false
        },
        states: {
            hover: {
                filter: {
                    type: 'none'
                }
            }
        }
    });

    // Add cached user state
    const [cachedUser, setCachedUser] = useState(null);

    useEffect(() => {
        const fetchUserSettings = async () => {
            try {
                const settings = await userSettingsService.getUserSettings();
                setStartingCapital(settings.starting_cash ?? 25000); // Fallback to 25000 if not set
            } catch (error) {
                console.error('Error fetching user settings:', error);
                // Optionally handle the error, e.g., show a toast notification
            }
        };

        fetchUserSettings();
    }, []); // Empty dependency array to run only once on mount

    // Initialize metrics with default values
    const [metrics, setMetrics] = useState({
        exposureMetrics: null,
        maxDrawdown: 0,
        maxRunup: 0,
        profitFactor: 0,
        avgRRR: 0,
        winRate: 0,
        expectancy: 0,
        payoffRatio: 0,
        totalTrades: 0,
        profitableTradesCount: 0,
        lossTradesCount: 0,
        avgWin: 0,
        avgLoss: 0,
        avgGainPercentage: 0,
        avgLossPercentage: 0,
        totalProfits: 0,
        totalLosses: 0,
        portfolioAllocation: 0,
        dailyExposure: {
            risk: 0,
            profit: 0,
            delta: 0
        },
        newExposure: {
            risk: 0,
            profit: 0,
            delta: 0
        },
        openExposure: {
            risk: 0,
            profit: 0,
            delta: 0
        },
        avgWinR: 0,
        avgLossR: 0
    });

    const handleCalendarDateClick = (date) => {
        console.log('Clicked date:', dayjs(date).format('YYYY-MM-DD'));
        console.log('All trades for calendar:', allTradesForCalendar);

        // Ensure date is converted to a consistent format
        const formattedClickedDate = dayjs(date).format('YYYY-MM-DD');

        // Only show trades that were exited on this date
        const tradesForDate = allTradesForCalendar.filter(trade => {
            return dayjs(trade.exit_datetime).format('YYYY-MM-DD') === formattedClickedDate;
        });

        console.log('Trades for selected date:', tradesForDate);

        if (tradesForDate.length === 0) {
            console.log('No trades found for this date');
            return;
        }

        if (tradesForDate.length === 1) {
            // If only one trade, open TradeHistoryModal directly
            handleTradeClick(tradesForDate[0].id);
        } else {
            // If multiple trades, show the intermediate view
            setSelectedDate(date);
            setSelectedDayTrades(tradesForDate);
            setIsDayModalOpen(true);
        }
    };


    const fetchTradeDetails = async (tradeId) => {
        if (!tradeId) {
            console.error("No trade ID provided to fetchTradeDetails");
            setLoadingTradeId(null);
            return;
        }

        // Check cache first
        if (tradeCache[tradeId]) {
            console.log('Retrieved trade from cache:', tradeId);
            setSelectedTrade(tradeCache[tradeId]);
            setIsModalOpen(true);
            setLoadingTradeId(null);
            return;
        }

        try {
            console.log('Fetching trade details for ID:', tradeId);
            const { data: trade, error } = await supabase
                .from('trades')
                .select(`
                    *,
                    action_types,
                    action_datetimes,
                    action_prices,
                    action_shares,
                    mae_price,
                    mae_r,
                    mae_dollars,
                    mfe_price,
                    mfe_r,
                    mfe_dollars,
                    entry_efficiency,
                    exit_efficiency,
                    total_efficiency,
                    etd_dollars,
                    etd_r,
                    rdt_dollars,
                    rdt_r,
                    rds_dollars,
                    rds_r,
                    realized_pnl,
                    realized_pnl_percentage,
                    risk_reward_ratio,
                    r_target_5
                `)
                .eq('id', tradeId.toString())
                .single();

            if (error) {
                console.error('Error fetching trade details:', error);
                toast.error('Failed to fetch trade details');
                setLoadingTradeId(null);
                return;
            }

            if (!trade) {
                console.error('No trade found with ID:', tradeId);
                toast.error('Trade not found');
                setLoadingTradeId(null);
                return;
            }

            // Update both memory cache and localStorage
            setMemoryTradeCache(prev => ({
                ...prev,
                [tradeId]: trade
            }));
            setTradeCache(tradeId, trade);

            console.log('Fetched trade details:', trade);
            setSelectedTrade(trade);
            setIsModalOpen(true);
        } catch (error) {
            console.error('Error fetching trade details:', error);
            toast.error('Failed to fetch trade details');
        } finally {
            setLoadingTradeId(null);
        }
    };

    const handleTradeClick = (tradeId) => {
        if (!tradeId) {
            console.error("No trade ID provided");
            return;
        }
        console.log("Fetching trade with ID:", tradeId);
        setLoadingTradeId(tradeId);
        console.time("Fetching Trade Detail Time Log");
        fetchTradeDetails(tradeId.toString());
        console.timeEnd("Fetching Trade Detail Time Log");
    };

    // Initialize user data once
    useEffect(() => {
        const initUser = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            setCachedUser(user);
        };
        initUser();
    }, []);

    // Fetch trades
    const fetchTrades = useCallback(async () => {
        if (!cachedUser) return;

        setLoading(true)
        try {
            console.time();
            const { data, error } = await supabase
                .from('trades')
                .select(`
                    id,
                    ticker,
                    entry_price,
                    remaining_shares,
                    status,
                    direction,
                    stop_loss_price,
                    initial_risk_amount,
                    unrealized_pnl,
                    risk_reward_ratio,
                    realized_pnl,
                    entry_datetime,    
                    total_shares,
                    strategy,
                    trimmed_percentage,
                    action_prices
                `)
                .eq('user_id', cachedUser.id)
                .order('entry_datetime', { ascending: false });
            console.timeEnd();

            if (error) {
                console.error('Error fetching trades:', error)
                toast.error('Failed to fetch trades')
                return
            }

            console.log('Trades Fetched:', {
                trades: data
            });

            if (data.length === 0) {
                toast.info('No trades found')
            }

            const active = data.filter(trade => trade.status === 'Open')
            console.log('Active trades:', active.length, active.map(t => ({
                ticker: t.ticker,
                status: t.status,
                remaining_shares: t.remaining_shares
            })))

            setActiveTrades(active)
            setTrades(data || [])

            console.time('updateMarketData');

            // Update market data after setting trades
            if (active.length > 0) {
                console.log('Updating market data for active trades...')
                try {
                    // await updateMarketData();

                    // Double check if the cache was set
                    const cachedData = getMarketDataCache();

                    console.log("Here is our cached data", cachedData);
                    if (!cachedData) {
                        console.error('Cache not set after updateMarketData, updating market data again');
                        await updateMarketData();
                    } else {
                        console.log('Cache successfully set after update');
                    }
                } catch (error) {
                    console.error('Error updating market data:', error);
                }
            } else {
                console.log('No active trades to update')
            }
            console.timeEnd('updateMarketData');

        } catch (error) {
            console.error('Unexpected error fetching trades:', error)
            toast.error('Unexpected error occurred')
        } finally {
            setLoading(false)
        }
    }, [cachedUser])

    // useEffect(() => {
    //     fetchTrades()
    // }, [fetchTrades])

    // Generic safe toFixed function
    const safeToFixed = (value, decimals = 2) => {
        const num = Number(value || 0);
        return isNaN(num) ? '0.00' : num.toFixed(decimals);
    };

    const formatCurrency = (amount) => {
        if (amount === undefined || amount === null) return '$0.00';
        return `$${safeToFixed(amount)}`;
    };

    const TitleCard = ({ title, headerContent, children, topMargin }) => {
        return (
            <div className={`card w-full bg-base-100 shadow-lg ${topMargin}`}>
                <div className="card-body">
                    <div className="flex justify-between items-center border-b border-base-300 pb-2">
                        <h2 className="card-title">{title}</h2>
                        {headerContent}
                    </div>
                    {children}
                </div>
            </div>
        );
    };

    // this is for setting trades in calendar view
    useEffect(() => {
        const fetchAllTrades = async () => {
            try {
                const { data: { user }, error: userError } = await supabase.auth.getUser();

                const { data, error } = await supabase
                    .from('trades')
                    .select('*')
                    .eq('user_id', user.id)
                    .order('entry_datetime', { ascending: false });

                if (error) {
                    console.error('Error fetching trades:', error);
                    return;
                }

                setAllTradesForCalendar(data || []);
            } catch (error) {
                console.error('Error fetching trades for calendar:', error);
            }
        };

        fetchAllTrades();
    }, []);

    useEffect(() => {
        const fetchInitialData = async () => {
            try {
                setLoading(true);
                setMetricsLoading(true);

                // First get the user
                const { data: { user }, error: userError } = await supabase.auth.getUser();
                if (userError || !user) {
                    console.error('Authentication error:', userError);
                    return;
                }
                setCachedUser(user);

                // Now check cache with valid user ID
                console.log('🟡 Checking cache in fetch initial data...');
                const cachedData = localStorage.getItem('portfolioMetricsCache');
                if (cachedData) {
                    const { timestamp, data, userId } = JSON.parse(cachedData);
                    const cacheAge = Date.now() - timestamp;
                    const CACHE_DURATION = 10 * 60 * 1000; // 10 minutes

                    // console.log('📊 Cache details:', {
                    //     cacheAge: `${Math.round(cacheAge / 1000)} seconds`,
                    //     isValid: cacheAge < CACHE_DURATION && userId === user.id,
                    //     timestamp: new Date(timestamp).toLocaleString(),
                    //     currentCapital: data.currentCapital,
                    //     metricsNull: Object.values(data.metrics || {}).every(v => v === null),
                    //     userId,
                    //     currentUserId: user.id
                    // });

                    if (cacheAge < CACHE_DURATION && userId === user.id) {
                        console.log('🟢 Using cached portfolio metrics');
                        setCurrentCapital(data.currentCapital);
                        setActiveTrades(data.activeTrades || []);
                        setMetrics(data.metrics);
                        setLastUpdate(data.lastUpdate);
                        setLoading(false);
                        setMetricsLoading(false);
                        console.log("Cache Data from fetchInitialData function call", data);
                        return;
                    }
                } else {
                    console.log('❌ No cache found or invalid cache, will fetch fresh data');
                }

                console.log("🔄 Fetching fresh data...");

                // Parallel fetch of all initial data
                const [
                    { data: capitalData },
                    { data: openTrades },
                    latestMetrics
                ] = await Promise.all([
                    capitalService.getCurrentCapital(),
                    supabase
                        .from('trades')
                        .select(`
                            id,
                            ticker,
                            entry_price,
                            remaining_shares,
                            status,
                            direction,
                            stop_loss_price,
                            unrealized_pnl_percentage,
                            realized_pnl_percentage,
                            unrealized_pnl,
                            realized_pnl,
                            entry_datetime,    
                            risk_reward_ratio,     
                            last_price,                   
                            total_shares,
                            total_cost,
                            strategy,
                            current_var,
                            trimmed_percentage,
                            action_prices
                        `)
                        .eq('user_id', user.id)
                        .eq('status', 'Open')  // Match the enum value exactly
                        .order('entry_datetime', { ascending: false }),
                    metricsService.fetchLatestPortfolioMetrics(user.id, false)
                ]);
                const currentCapital = capitalData?.[0]?.capital_amount || await capitalService.getStartingCapital();

                setMetrics(latestMetrics);
                setCurrentCapital(currentCapital);
                setActiveTrades(openTrades || []);
                
                // Calculate fresh exposure metrics
                // const freshExposureMetrics = await metricsService.calculateExposureMetrics(openTrades || [], currentCapital);
                // Merge fresh exposure metrics into latestMetrics
                // const updatedLatestMetrics = {
                //     ...latestMetrics,
                //     // delta_de: freshExposureMetrics.deltaDE,
                //     delta_ne: freshExposureMetrics.deltaNE,
                //     delta_oe: freshExposureMetrics.deltaOE,
                //     // dep: freshExposureMetrics.dep,
                //     // der: freshExposureMetrics.der,
                //     nep: freshExposureMetrics.nep,
                //     ner: freshExposureMetrics.ner,
                //     oep: freshExposureMetrics.oep,
                //     oer: freshExposureMetrics.oer
                // };
                // Update all states
                // Set metrics with fresh exposure values
                // setMetrics({
                //     ...latestMetrics,
                //     oer: freshExposureMetrics.oer,
                //     oep: freshExposureMetrics.oep,
                //     deltaOE: freshExposureMetrics.deltaOE,
                //     ner: freshExposureMetrics.ner,
                //     nep: freshExposureMetrics.nep,
                //     deltaNE: freshExposureMetrics.deltaNE
                // });

                // If we have trades, filter for active ones and fetch their market data
                if (openTrades && openTrades.length > 0) {
                    const quotes = await marketDataService.getBatchQuotes(openTrades.map(trade => trade.ticker));

                    const updatedTrades = openTrades.map(trade => {
                        const quote = quotes[trade.ticker];
                        if (!quote) return trade;

                        const unrealizedPnL = (quote.price - trade.entry_price) * trade.remaining_shares;
                        const unrealizedPnLPercent = (unrealizedPnL / (trade.entry_price * trade.remaining_shares)) * 100;
                        const currentValue = quote.price * trade.remaining_shares;

                        return {
                            ...trade,
                            currentPrice: quote.price,
                            lastUpdate: quote.lastUpdate,
                            unrealized_pnl: unrealizedPnL,
                            unrealized_pnl_percent: unrealizedPnLPercent,
                            current_value: currentValue
                        };
                    });

                    // Calculate portfolio allocation BEFORE updating metrics
                    const totalAllocation = updatedTrades.reduce((sum, trade) => {
                        return sum + (trade.current_value || 0);
                    }, 0);

                    const portfolioAllocation = (totalAllocation / currentCapital) * 100;

                    // Now update metrics with the calculated allocation
                    setMetrics(prevMetrics => ({
                        ...prevMetrics,
                        portfolioAllocation
                    }));

                    setActiveTrades(updatedTrades);
                    setLastUpdate(new Date().toLocaleTimeString());

                    // Cache the current state
                    // const cacheData = {
                    //     timestamp: Date.now(),
                    //     data: {
                    //         currentCapital,
                    //         activeTrades: openTrades || [],
                    //         metrics: {
                    //             ...metrics,
                    //             profitFactor: updatedLatestMetrics.profit_factor,
                    //             avgWin: updatedLatestMetrics.avg_win,
                    //             avgLoss: updatedLatestMetrics.avg_loss,
                    //             avgRRR: updatedLatestMetrics.avg_rrr,
                    //             winRate: updatedLatestMetrics.win_rate,
                    //             expectancy: updatedLatestMetrics.expectancy,
                    //             payoffRatio: updatedLatestMetrics.payoff_ratio,
                    //             totalTrades: updatedLatestMetrics.total_trades,
                    //             profitableTradesCount: updatedLatestMetrics.profitable_trades_count,
                    //             lossTradesCount: updatedLatestMetrics.loss_trades_count,
                    //             breakEvenTradesCount: updatedLatestMetrics.break_even_trades_count,
                    //             largestWin: updatedLatestMetrics.largest_win,
                    //             largestLoss: updatedLatestMetrics.largest_loss,
                    //             currentStreak: updatedLatestMetrics.current_streak,
                    //             longestWinStreak: updatedLatestMetrics.longest_win_streak,
                    //             longestLossStreak: updatedLatestMetrics.longest_loss_streak,
                    //             maxDrawdown: updatedLatestMetrics.max_drawdown,
                    //             maxRunup: updatedLatestMetrics.max_runup,
                    //             totalProfits: updatedLatestMetrics.total_profits,
                    //             totalLosses: updatedLatestMetrics.total_losses,
                    //             avgWinR: updatedLatestMetrics.avg_r_win,
                    //             avgLossR: updatedLatestMetrics.avg_r_loss,
                    //             avgGainPercentage: updatedLatestMetrics.avg_gain_percentage,
                    //             avgLossPercentage: updatedLatestMetrics.avg_loss_percentage,
                    //             exposureMetrics: {
                    //                 // dailyExposure: {
                    //                 //     risk: freshExposureMetrics.der.toFixed(2),
                    //                 //     profit: freshExposureMetrics.dep.toFixed(2),
                    //                 //     delta: freshExposureMetrics.deltaDE.toFixed(2)
                    //                 // },
                    //                 newExposure: {
                    //                     risk: freshExposureMetrics.ner.toFixed(2),
                    //                     profit: freshExposureMetrics.nep.toFixed(2),
                    //                     delta: freshExposureMetrics.deltaNE.toFixed(2)
                    //                 },
                    //                 openExposure: {
                    //                     risk: freshExposureMetrics.oer.toFixed(2),
                    //                     profit: freshExposureMetrics.oep.toFixed(2),
                    //                     delta: freshExposureMetrics.deltaOE.toFixed(2)
                    //                 }
                    //             }
                    //         },
                    //         lastUpdate: new Date().toISOString(),
                    //         userId: user.id
                    //     }
                    // };


                    const cacheData = {
                        timestamp: Date.now(),
                        data: {
                            currentCapital,
                            activeTrades: openTrades || [],
                            metrics: latestMetrics,
                            lastUpdate: new Date().toISOString(),
                            userId: user.id
                        }
                    };

                    console.log('🔵 Caching fresh portfolio metrics:', cacheData);
                    localStorage.setItem('portfolioMetricsCache', JSON.stringify(cacheData));
                }
            } catch (error) {
                console.error('Error fetching initial data:', error);
                toast.error('Error loading portfolio data');
            } finally {
                setLoading(false);
                setMetricsLoading(false);
            }
        };

        fetchInitialData();
    }, []);

    // Add this useEffect for auto-refresh
    useEffect(() => {
        let intervalId;
        if (isAutoRefresh) {
            const fetchData = async () => {
                await updateMarketData();
            };
            fetchData(); // Initial fetch
            intervalId = setInterval(fetchData, 900000); // 15 minutes
        }
        return () => {
            if (intervalId) clearInterval(intervalId);
        };
    }, [isAutoRefresh]);

    // Function to update market data
    const updateMarketData = async () => {
        if (!activeTrades || activeTrades.length === 0) return;

        try {
            setLoading(true);
            setMetricsLoading(true);
            const { data: { user } } = await supabase.auth.getUser();

            // Get open trades with minimal columns for PnL and exposure
            const [{ data: openTrades }, { data: recentTrades }] = await Promise.all([
                supabase
                    .from('trades')
                    .select(`*`)
                    .eq('user_id', user.id)
                    .eq('status', 'Open')
                    .order('entry_datetime', { ascending: false }),

                supabase
                    .from('trades')
                    .select(`
                        id,
                        ticker,
                        entry_price,
                        remaining_shares,
                        status,
                        direction,
                        stop_loss_price,
                        unrealized_pnl,
                        realized_pnl,
                        entry_datetime,
                        total_shares,
                        strategy,
                        trimmed_percentage,
                        action_prices
                    `)
                    .eq('user_id', user.id)
                    .gte('entry_datetime', dayjs().subtract(7, 'days').toISOString())
                    .order('entry_datetime', { ascending: false })
            ]);

            // Get trade counts and totals for metrics
            const { data: tradeCounts } = await supabase
                .from('trades')
                .select(`
                    status,
                    realized_pnl
                `)
                .eq('user_id', user.id)
                .neq('status', 'Planned');

            if (!openTrades || openTrades.length === 0) {
                setMetricsLoading(false);
                setLoading(false);
                return;
            }

            // Get quotes for open trades
            const quotes = await marketDataService.getBatchQuotes(openTrades.map(trade => trade.ticker));

            const tradesWithMetrics = await metricsService.updateTradesWithDetailedMetrics(quotes, openTrades);

            // Update capital with unrealized PnL
            await capitalService.handleUnrealizedPnL(tradesWithMetrics, quotes);

            // Get updated capital
            const { data: capitalData } = await capitalService.getCurrentCapital();
            const currentCapital = capitalData?.[0]?.capital_amount || await capitalService.getStartingCapital();
            setCurrentCapital(currentCapital);

            // Calculate exposure metrics with both open and recent trades
            const exposureMetrics = await metricsService.calculateExposureMetrics([...openTrades, ...recentTrades], currentCapital);
            await metricsService.upsertExposureMetrics(user.id, exposureMetrics);

            // Update metrics state with new exposure metrics and trade counts
            const closedTrades = tradeCounts.filter(t => t.status === 'Closed');
            const totalProfits = closedTrades.reduce((sum, t) => sum + (t.realized_pnl > 0 ? t.realized_pnl : 0), 0);
            const totalLosses = closedTrades.reduce((sum, t) => sum + (t.realized_pnl < 0 ? t.realized_pnl : 0), 0);
            const winCount = closedTrades.filter(t => t.realized_pnl > 0).length;
            const winRate = closedTrades.length > 0 ? (winCount / closedTrades.length) * 100 : 0;

            console.log('Setting metrics with exposureMetrics:', exposureMetrics);

            setMetrics(prevMetrics => {
                const newMetrics = {
                    ...prevMetrics,
                    totalTrades: tradeCounts.length,
                    totalProfits,
                    totalLosses,
                    winRate,
                    newExposure: {
                        risk: Number(exposureMetrics.ner).toFixed(2),
                        profit: Number(exposureMetrics.nep).toFixed(2),
                        delta: Number(exposureMetrics.deltaNE).toFixed(2)
                    },
                    openExposure: {
                        risk: Number(exposureMetrics.oer).toFixed(2),
                        profit: Number(exposureMetrics.oep).toFixed(2),
                        delta: Number(exposureMetrics.deltaOE).toFixed(2)
                    }
                };
                console.log('New metrics state:', newMetrics);
                return newMetrics;
            });

            // Update active trades state
            const updatedTrades = tradesWithMetrics.map(trade => {
                const quote = quotes[trade.ticker];
                if (!quote) return trade;

                const unrealizedPnL = (quote.price - trade.entry_price) * trade.remaining_shares;
                const unrealizedPnLPercent = (unrealizedPnL / (trade.entry_price * trade.remaining_shares)) * 100;
                const currentValue = quote.price * trade.remaining_shares;

                return {
                    ...trade,
                    currentPrice: quote.price,
                    lastUpdate: quote.lastUpdate,
                    unrealized_pnl: unrealizedPnL,
                    unrealized_pnl_percent: unrealizedPnLPercent,
                    current_value: currentValue
                };
            });

            // Calculate portfolio allocation
            const totalValue = updatedTrades.reduce((sum, trade) => sum + (trade.current_value || 0), 0);
            const portfolioAllocation = (totalValue / currentCapital) * 100;

            setMetrics(prevMetrics => ({
                ...prevMetrics,
                portfolioAllocation
            }));

            setActiveTrades(updatedTrades);

            // Get historical metrics and capital data
            const historicalMetrics = await metricsService.fetchHistoricalExposureMetrics(user.id);
            const { data: capitalHistory } = await supabase
                .from('capital_changes')
                .select('date, capital_amount, realized_pnl, unrealized_pnl')
                .eq('user_id', user.id)
                .order('date', { ascending: true });

            // Use the latest capital from history
            console.log(capitalHistory);
            const latestCapital = capitalHistory[capitalHistory.length - 1].capital_amount;

            // Calculate capital composition
            const updateCapitalComposition = () => {
                // Get the latest capital change record
                const latestCapitalChange = capitalHistory[capitalHistory.length - 1];

                if (latestCapitalChange) {
                    setCapitalComposition({
                        startingCapital: currentCapital - (latestCapitalChange.realized_pnl || 0) - (latestCapitalChange.unrealized_pnl || 0),
                        realizedPnL: latestCapitalChange.realized_pnl || 0,
                        unrealizedPnL: latestCapitalChange.unrealized_pnl || 0
                    });
                }
            };

            updateCapitalComposition();

            // Cache the market data with expanded metrics
            const marketData = {
                currentCapital: latestCapital,
                historicalMetrics,
                capitalHistory,
                capitalComposition,
                activeTrades: activeTrades.map(trade => ({
                    ticker: trade.ticker,
                    direction: trade.direction,
                    entry_price: trade.entry_price,
                    last_price: trade.last_price,
                    portfolio_weight: trade.portfolio_weight,
                    trimmed_percentage: trade.trimmed_percentage,
                    unrealized_pnl_percentage: trade.unrealized_pnl_percentage,
                    realized_pnl_percentage: trade.realized_pnl_percentage,
                    risk_reward_ratio: trade.risk_reward_ratio,
                    current_var: trade.current_var,
                    portfolio_impact: trade.portfolio_impact,
                    trailing_stoploss: trade.trailing_stoploss,
                    stop_loss_price: trade.stop_loss_price,
                    total_cost: trade.total_cost,
                    remaining_shares: trade.remaining_shares,
                    action_prices: trade.action_prices
                })),
                exposureMetrics: {
                    totalExposure: activeTrades.reduce((sum, trade) => sum + (trade.portfolio_weight || 0), 0),
                    avgRiskRewardRatio: activeTrades.reduce((sum, trade) => sum + (trade.risk_reward_ratio || 0), 0) / activeTrades.length,
                    totalVar: activeTrades.reduce((sum, trade) => sum + (trade.current_var || 0), 0),
                    totalUnrealizedPnL: activeTrades.reduce((sum, trade) => sum + (trade.unrealized_pnl || 0), 0),
                    totalRealizedPnL: activeTrades.reduce((sum, trade) => sum + (trade.realized_pnl || 0), 0)
                },
                timestamp: new Date().getTime(),
                userId: user.id
            };

            console.log('Caching expanded market data:', marketData);
            setMarketDataCache(marketData);

            // Update UI state with latest data
            setCurrentCapital(latestCapital);
            setHistoricalMetrics(historicalMetrics);
            setCapitalHistory(capitalHistory);
            setLastUpdate(dayjs().format('HH:mm:ss'));
        } catch (error) {
            console.error('Error updating market data:', error);
            toast.error('Failed to update market data');
        }
    };

    // Auto-refresh useEffect
    useEffect(() => {
        let intervalId;
        if (isAutoRefresh && !isModalOpen) {
            const fetchData = async () => {
                const cachedData = getMarketDataCache();
                const now = new Date().getTime();

                // Check if cache is expired
                if (!cachedData || now - cachedData.timestamp > MARKET_DATA_CACHE_EXPIRY) {
                    await updateMarketData();
                } else {
                    // Use cached data
                    setCurrentCapital(cachedData.currentCapital);
                    setHistoricalMetrics(cachedData.historicalMetrics);
                    setCapitalHistory(cachedData.capitalHistory);
                    setCapitalComposition(cachedData.capitalComposition);
                    setLastUpdate(dayjs(cachedData.timestamp).format('HH:mm:ss'));
                }
            };
            intervalId = setInterval(fetchData, MARKET_DATA_CACHE_EXPIRY);
        }
        return () => clearInterval(intervalId);
    }, [isAutoRefresh, isModalOpen]);

    // Fetch capital history when lastUpdate changes
    useEffect(() => {
        if (lastUpdate) {
            const fetchCapitalHistory = async () => {
                try {
                    const { data: { user }, error: userError } = await supabase.auth.getUser();

                    const { data, error } = await supabase
                        .from('capital_changes')
                        .select('date, capital_amount, realized_pnl, unrealized_pnl')
                        .eq('user_id', user.id)
                        .order('date', { ascending: true });

                    if (error) throw error;
                    setCapitalHistory(data || []);
                } catch (error) {
                    console.error('Error fetching capital history:', error);
                    toast.error('Failed to load capital history');
                }
            };

            fetchCapitalHistory();
        }
    }, [lastUpdate]);

    // Memoize capital calculations to avoid unnecessary recalculations
    const calculateCapitalComposition = useCallback(async () => {
        try {
            const updateCapitalComposition = () => {
                // Get the latest capital change record
                const latestCapitalChange = capitalHistory[capitalHistory.length - 1];

                if (latestCapitalChange) {
                    setCapitalComposition({
                        startingCapital: currentCapital - (latestCapitalChange.realized_pnl || 0) - (latestCapitalChange.unrealized_pnl || 0),
                        realizedPnL: latestCapitalChange.realized_pnl || 0,
                        unrealizedPnL: latestCapitalChange.unrealized_pnl || 0
                    });
                }
            };

            updateCapitalComposition();
        } catch (error) {
            console.error('Error calculating capital composition:', error);
        }
    }, [currentCapital, capitalHistory]);

    // Update composition when trades change
    useEffect(() => {
        calculateCapitalComposition();
    }, [calculateCapitalComposition]);

    useEffect(() => {
        const fetchHistoricalData = async () => {
            try {
                const { data: { user }, error: userError } = await supabase.auth.getUser();
                if (user) {
                    const data = await metricsService.fetchHistoricalExposureMetrics(user.id);
                    setHistoricalMetrics(data);
                }
            } catch (error) {
                console.error('Error fetching historical metrics:', error);
            }
        };

        fetchHistoricalData();
    }, []);

    useEffect(() => {
        const fetchCapitalHistory = async () => {
            try {
                const { data: { user }, error: userError } = await supabase.auth.getUser();
                if (userError || !user) {
                    toast.error('Please log in to view capital history');
                    return;
                }

                const { data, error } = await supabase
                    .from('capital_changes')
                    .select('date, capital_amount, realized_pnl, unrealized_pnl')
                    .eq('user_id', user.id)
                    .order('date', { ascending: true });

                if (error) throw error;

                // If no data, create an initial entry with starting capital
                if (!data || data.length === 0) {
                    const { data: settings } = await supabase
                        .from('user_settings')
                        .select('starting_cash')
                        .eq('user_id', user.id)
                        .single();

                    const initialCapital = settings?.starting_cash || 25000;
                    const initialEntry = {
                        date: new Date().toISOString().split('T')[0],
                        capital_amount: initialCapital,
                        realized_pnl: 0,
                        unrealized_pnl: 0
                    };
                    setCapitalHistory([initialEntry]);
                } else {
                    setCapitalHistory(data);
                }
            } catch (error) {
                console.error('Error fetching capital history:', error);
                toast.error('Failed to load capital history');
            }
        };

        fetchCapitalHistory();
    }, []);

    useEffect(() => {
        if (!capitalHistory?.length || !capitalChartRef.current) return;

        if (capitalChartInstance.current) {
            capitalChartInstance.current.destroy();
        }

        const ctx = capitalChartRef.current.getContext('2d');

        // Calculate percentage changes
        const percentageChanges = capitalHistory.map((item, index) => {
            if (index === 0) return 0;
            const prevCapital = capitalHistory[index - 1].capital_amount;
            const currentCapital = item.capital_amount;
            return ((currentCapital - prevCapital) / prevCapital) * 100;
        });

        // Generate point colors based on change
        const pointColors = capitalHistory.map((item, index) => {
            if (index === 0) return '#94a3b8'; // Default color for first point
            return item.capital_amount >= capitalHistory[index - 1].capital_amount ? '#10b981' : '#f43f5e';
        });

        const gradient = ctx.createLinearGradient(0, 0, 0, 400);
        gradient.addColorStop(0, 'rgba(148, 163, 184, 0.05)');
        gradient.addColorStop(1, 'rgba(148, 163, 184, 0)');

        capitalChartInstance.current = new Chart(ctx, {
            type: 'line',
            data: {
                labels: capitalHistory.map(item => dayjs(item.date).format('MM/DD')),
                datasets: [{
                    label: 'Capital',
                    data: capitalHistory.map(item => item.capital_amount),
                    borderColor: '#94a3b8',
                    pointBackgroundColor: pointColors,
                    tension: 0.3,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    borderWidth: 2,
                    fill: true,
                    backgroundColor: gradient
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: {
                    duration: 750,
                    easing: 'easeInOutQuart'
                },
                interaction: {
                    intersect: false,
                    mode: 'index'
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        backgroundColor: 'rgba(30, 41, 59, 0.95)',
                        padding: 12,
                        titleColor: '#e2e8f0',
                        titleFont: {
                            size: 13,
                            weight: '500',
                            family: 'Inter, system-ui, sans-serif'
                        },
                        bodyColor: '#f8fafc',
                        bodyFont: {
                            size: 14,
                            weight: '600',
                            family: 'Inter, system-ui, sans-serif'
                        },
                        bodySpacing: 6,
                        displayColors: false,
                        callbacks: {
                            title: (tooltipItems) => {
                                const idx = tooltipItems[0].dataIndex;
                                const date = capitalHistory[idx].date;
                                return dayjs(date).format('MMM D, YYYY');
                            },
                            label: (context) => {
                                const value = `$${context.raw.toLocaleString(undefined, {
                                    minimumFractionDigits: 0,
                                    maximumFractionDigits: 0
                                })}`;

                                if (context.dataIndex > 0) {
                                    const change = percentageChanges[context.dataIndex];
                                    const changeSymbol = change >= 0 ? '▲' : '▼';
                                    const changeText = `${changeSymbol} ${Math.abs(change).toFixed(2)}%`;
                                    const changeColor = change >= 0 ? '#10b981' : '#f43f5e';
                                    return [
                                        value,
                                        `${changeText} from previous`
                                    ];
                                }

                                return [value];
                            },
                            labelTextColor: (context) => {
                                if (context.dataIndex > 0) {
                                    const change = percentageChanges[context.dataIndex];
                                    return change >= 0 ? '#10b981' : '#f43f5e';
                                }
                                return '#f8fafc';
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: {
                            display: false
                        },
                        ticks: {
                            maxTicksLimit: 8,
                            color: '#64748b',
                            font: {
                                size: 11,
                                family: 'Inter, system-ui, sans-serif'
                            }
                        },
                        border: {
                            display: false
                        }
                    },
                    y: {
                        position: 'right',
                        grid: {
                            color: 'rgba(148, 163, 184, 0.1)',
                            drawBorder: false,
                            lineWidth: 1
                        },
                        border: {
                            display: false
                        },
                        ticks: {
                            color: '#64748b',
                            font: {
                                size: 11,
                                family: 'Inter, system-ui, sans-serif'
                            },
                            padding: 8,
                            callback: value => new Intl.NumberFormat('en-US', {
                                style: 'currency',
                                currency: 'USD',
                                minimumFractionDigits: 0,
                                maximumFractionDigits: 0
                            }).format(value)
                        }
                    }
                }
            }
        });

        return () => {
            if (capitalChartInstance.current) {
                capitalChartInstance.current.destroy();
            }
        };
    }, [capitalHistory]);

    useEffect(() => {
        if (!winRateChartRef.current) return;

        if (winRateChartInstance.current) {
            winRateChartInstance.current.destroy();
        }

        const ctx = winRateChartRef.current.getContext('2d');
        const winRate = typeof metrics.win_rate === 'number' ? metrics.win_rate : 0;

        // Calculate gradient colors based on win rate
        const getColor = (rate) => {
            return '#10b981'; // emerald-500 for great

            // if (rate >= 60) return '#10b981'; // emerald-500 for great
            // if (rate >= 50) return '#22c55e'; // green-500 for good
            // if (rate >= 40) return '#eab308'; // yellow-500 for okay
            // return '#ef4444'; // red-500 for needs improvement
        };

        winRateChartInstance.current = new Chart(ctx, {
            type: 'doughnut',
            data: {
                datasets: [{
                    data: [metrics.win_rate, 100 - metrics.win_rate],
                    backgroundColor: [
                        getColor(metrics.win_rate),
                        '#1f2937' // gray-800 for background
                    ],
                    borderWidth: 0,
                    circumference: 180, // Half circle
                    rotation: 270 // Start from top
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                aspectRatio: 2, // Make it wider than tall
                cutout: '80%',
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        enabled: false
                    }
                }
            }
        });

        return () => {
            if (winRateChartInstance.current) {
                winRateChartInstance.current.destroy();
            }
        };
    }, [metrics.win_rate]);

    useEffect(() => {
        if (!compositionChartRef.current) return;

        // Destroy existing chart if it exists
        if (compositionChartInstance.current) {
            compositionChartInstance.current.destroy();
        }

        const ctx = compositionChartRef.current.getContext('2d');

        compositionChartInstance.current = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['Capital'],
                datasets: [
                    {
                        label: 'Starting',
                        data: [capitalComposition.startingCapital],
                        backgroundColor: '#374151', // gray-700
                        barPercentage: 1,
                        stack: 'stack0',
                        order: 1
                    },
                    {
                        label: 'Realized',
                        data: [capitalComposition.realizedPnL],
                        backgroundColor: capitalComposition.realizedPnL >= 0 ? '#10b981' : '#ef4444', // emerald-500 : red-500
                        barPercentage: 1,
                        stack: 'stack1',
                        order: 2
                    },
                    {
                        label: 'Unrealized',
                        data: [capitalComposition.unrealizedPnL],
                        backgroundColor: capitalComposition.unrealizedPnL >= 0 ? '#10b981' : '#ef4444', // emerald-500 : red-500
                        barPercentage: 1,
                        stack: 'stack2',
                        order: 3
                    }
                ]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        enabled: false
                    }
                },
                scales: {
                    x: {
                        stacked: false,
                        display: false,
                        grid: {
                            display: false
                        }
                    },
                    y: {
                        stacked: false,
                        display: false,
                        grid: {
                            display: false
                        }
                    }
                }
            }
        });

        return () => {
            if (compositionChartInstance.current) {
                compositionChartInstance.current.destroy();
            }
        };
    }, [capitalComposition]);

    // Add realtime subscription for trade updates
    useEffect(() => {
        if (!cachedUser) return;

        const tradesChannel = supabase
            .channel('trades_changes')
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'trades',
                    filter: `user_id=eq.${cachedUser.id}`
                },
                async (payload) => {
                    console.log('Trade change detected:', payload);
                    // Refresh trades and market data
                    await fetchTrades();
                    await updateMarketData();
                }
            )
            .subscribe();

        return () => {
            tradesChannel.unsubscribe();
        };
    }, [cachedUser]);

    return (
        <>
            <AnimatePresence>
                {loadingTradeId && <LoadingBar tradeId={loadingTradeId} />}
            </AnimatePresence>
            <div>
                {/* Top Header with Date and Time Filters */}
                <div className="flex justify-between items-center mb-6">
                    <div className="text-2xl font-bold">{currentDate}</div>
                    <div className="flex items-center gap-4">
                        <div className="flex gap-2">
                            {timeFilters.map((filter, index) => (
                                <button
                                    key={index}
                                    onClick={() => setSelectedTimeFilter(filter)}
                                    className={`btn btn-sm ${selectedTimeFilter === filter ? 'btn-primary' : 'btn-ghost'}`}
                                >
                                    {filter.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Metrics Row */}
                <div className="grid grid-cols-5 gap-5 mb-7">
                    {/* Each metric card with better overflow handling */}
                    <div className="stats bg-base-100 shadow-lg hover:shadow-lg hover:shadow-primary/10 h-36">
                        <div className="stat">
                            <div className="flex flex-col p-2"> {/* Added wrapper div with padding */}
                                <div className="stat-title text-base text-gray-400 mb-1">Current Capital</div>
                                <div className="stat-value text-3xl font-bold text-gray-300">
                                    ${(currentCapital || 0).toLocaleString(undefined, {
                                        minimumFractionDigits: 0,
                                        maximumFractionDigits: 0
                                    })}
                                </div>
                                <div className="stat-desc flex justify-between mt-3">
                                    <div className="flex items-center gap-1">
                                        <span className="text-gray-400">Realized PnL:</span>
                                        <span className={`font-medium ${(metrics.total_profits - metrics.total_losses) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                            ${(metrics.total_profits + metrics.total_losses)?.toLocaleString() || '0'}
                                        </span>
                                    </div>
                                    <span className="text-gray-400 font-medium">
                                        {metrics.total_trades || 0} trades
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Average RRR Card */}
                    <div className="stats bg-base-100 shadow-lg hover:shadow-lg hover:shadow-primary/10 h-36">
                        <div className="stat">
                            <div className="flex flex-col p-2"> {/* Added wrapper div with padding */}
                                <div className="stat-title text-base text-gray-400">Average RRR</div>
                                <div className="stat-value text-3xl font-bold text-gray-300 mb-2">
                                    {typeof metrics?.avg_rrr === 'number'
                                        ? metrics?.avg_rrr.toFixed(2)
                                        : 0
                                    }
                                </div>
                                <div className="stat-desc flex gap-14 items-center justify-center mt-2">
                                    <span className="text-emerald-500 text-sm font-medium">
                                        Win: {(metrics?.avg_r_win || 0).toFixed(2)}R
                                    </span>
                                    <span className="text-rose-500 text-sm font-medium">
                                        Loss: {(Math.abs(metrics?.avg_r_loss || 0).toFixed(2))}R
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Win Rate Card - Already has good spacing */}
                    <div className="stats bg-base-100 shadow-lg hover:shadow-lg hover:shadow-primary/10 h-36">
                        <div className="stat">
                            <div className="flex flex-col p-2"> {/* Made consistent with other cards */}
                                <div className="stat-title text-base text-gray-400">Win Rate</div>
                                <div className="flex justify-between">
                                    <div className="flex flex-col">
                                        <div className="stat-value text-3xl text-gray-300 font-semibold mb-2">
                                            {typeof metrics.win_rate === 'number' ? metrics.win_rate.toFixed(1) : '0.0'}%
                                        </div>
                                        <div className="flex gap-3">
                                            <div className="flex items-center gap-1 mt-1">
                                                <span className="text-sm text-emerald-500 font-medium">
                                                    {Math.round((metrics.total_trades || 0) * ((metrics.win_rate || 0) / 100))}
                                                </span>
                                                <span className="text-sm text-white">W</span>
                                            </div>
                                            <div className="flex items-center gap-1 mt-1">
                                                <span className="text-sm text-red-500 font-medium">
                                                    {(metrics.total_trades || 0) - Math.round((metrics.total_trades || 0) * ((metrics.win_rate || 0) / 100))}
                                                </span>
                                                <span className="text-sm text-white">L</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="w-20 h-10 flex items-center">
                                        <canvas ref={winRateChartRef} className={metricsLoading ? 'opacity' : ''} />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="stats bg-base-100 shadow-lg hover:shadow-lg hover:shadow-primary/10 col-span-2">
                        <div className="stat w-full h-32">
                            <div className="w-full h-24 mt-1">
                                <canvas ref={capitalChartRef} />
                            </div>
                        </div>
                    </div>
                </div>
                {/* Active Trades */}
                <div className="mt- max-h-[800px]">
                    <TitleCard
                        title={
                            <div className="w-full flex justify-between items-center">
                                <div className="flex items-center gap-4">
                                    <h2 className="text-2xl top-2 font-semibold mb-1">Active Trades</h2>
                                    <div className="badge badge-primary badge-lg">
                                        {(metrics?.portfolioAllocation || 0).toFixed(1)}% Allocated
                                    </div>
                                </div>
                                <div className="absolute top-6 right-5 flex items-center gap-4">
                                    <button
                                        onClick={() => setIsAutoRefresh(!isAutoRefresh)}
                                        className={`btn btn-sm ${isAutoRefresh ? 'btn-primary' : 'btn-success'}`}
                                    >
                                        {isAutoRefresh ? 'Stop Auto Update' : 'Start Auto Update'}
                                    </button>
                                    <button
                                        onClick={() => updateMarketData()}
                                        className="btn btn-sm btn-info"
                                    >
                                        Update Prices
                                    </button>
                                    {lastUpdate && <span className="text-sm text-gray-500">Last update: {lastUpdate}</span>}
                                </div>
                            </div>
                        }
                        topMargin="mt-2"
                    >
                        <div>
                            {/* Active Trades Table */}
                            {/* More pronounced version */}
                            <div className="bg-base-100 rounded-lg hover:shadow-lg hover:shadow-primary/10 shadow overflow-x-auto">
                                <table className="table w-full ">
                                    <thead>
                                        <tr>
                                            <th className="text-center whitespace-nowrap">Ticker</th>
                                            <th className="text-center whitespace-nowrap">Direction</th>
                                            <th className="text-center whitespace-nowrap">Entry Date</th>
                                            <th className="text-center whitespace-nowrap">Avg Cost</th>
                                            <th className="text-center whitespace-nowrap">Current Price</th>
                                            <th className="text-center whitespace-nowrap">Weight %</th>
                                            <th className="text-center whitespace-nowrap">Trimmed %</th>
                                            <th className="text-center whitespace-nowrap">Unrealized PnL%</th>
                                            <th className="text-center whitespace-nowrap">Realized PnL%</th>
                                            <th className="text-center whitespace-nowrap">RRR</th>
                                            {/* <th className="text-center whitespace-nowrap">SL Distance</th> */}
                                            <th className="text-center whitespace-nowrap">Position Risk</th>
                                            <th className="text-center whitespace-nowrap">Value at Risk</th>
                                            <th className="text-center whitespace-nowrap">Portfolio Impact</th>
                                            {/* <th className="text-center whitespace-nowrap">MAE</th>
                                        <th className="text-center whitespace-nowrap">MFE</th> */}
                                            <th className="text-center whitespace-nowrap">Strategy</th>
                                            {/* <th className="text-center whitespace-nowrap">33% SL</th>
                                        <th className="text-center whitespace-nowrap">66% SL</th> */}
                                            <th className="text-center whitespace-nowrap">Trailing SL</th>
                                            <th className="text-center whitespace-nowrap">Final SL</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? (
                                            <tr><td colSpan="14" className="text-center">Loading...</td></tr>
                                        ) : activeTrades.length === 0 ? (
                                            <tr><td colSpan="14" className="text-center">No active trades</td></tr>
                                        ) : (
                                            activeTrades.map((trade, index) => {
                                                const totalCost = trade.total_cost;
                                                const unrealizedPnL = trade.unrealized_pnl || 0;
                                                const realizedPnL = trade.realized_pnl || 0;
                                                const isProfitable = (totalCost + unrealizedPnL + realizedPnL) > totalCost;
                                                const portfolioImpact = (unrealizedPnL + realizedPnL) / currentCapital;
                                                // Calculate OER and OEP directly
                                                const calculatedOER = activeTrades.reduce((sum, trade) => {
                                                    const riskAmount = metricsService.calculateCurrentRiskAmount(trade, trade.entry_price);
                                                    return sum + (riskAmount / currentCapital * 100);
                                                }, 0);
                                                const calculatedOEP = activeTrades.reduce((sum, trade) => {
                                                    const totalPnL = (trade.unrealized_pnl || 0) + (trade.realized_pnl || 0);
                                                    return sum + (totalPnL / currentCapital * 100);
                                                }, 0);
                                                const getPortfolioWeightClass = (weight) => {
                                                    if (weight > 0.3) {
                                                        return 'text-rose-400';
                                                    }
                                                    return ''; // Default class for other weights
                                                };

                                                return (
                                                    <tr
                                                        key={index}
                                                        className={`hover:bg-base-200/50 cursor-pointer ${loadingTradeId === trade.id ? 'animate-pulse' : ''}`}
                                                        onClick={() => handleTradeClick(trade.id)}
                                                    >
                                                        <td className="text-center font-medium">
                                                            {trade.ticker || 'N/A'}
                                                            <span
                                                                className={`indicator ${isProfitable ? 'bg-emerald-400' : 'bg-rose-400'}`}
                                                                style={{
                                                                    width: '12px',
                                                                    height: '12px',
                                                                    borderRadius: '50%',
                                                                    display: 'inline-block',
                                                                    marginLeft: '8px'
                                                                }}
                                                            />
                                                        </td>
                                                        <td className="text-center">
                                                            <span className={`
                                                                badge badge-pill 
                                                                ${trade.direction === DIRECTIONS.LONG ? 'bg-emerald-600 text-white' : 'bg-rose-500 text-white'}
                                                            `}>
                                                                {trade.direction || 'N/A'}
                                                            </span>
                                                        </td>

                                                        {/* Dates and Numbers */}
                                                        <td className="text-center whitespace-nowrap">
                                                            {trade.entry_datetime ?
                                                                new Date(trade.entry_datetime).toISOString().split('T')[0] : ''}
                                                        </td><td>${trade.entry_price?.toFixed(2) || 'N/A'}</td>

                                                        <td className="text-center font-medium">
                                                            {formatCurrency(trade.last_price)}
                                                        </td>

                                                        <td className={`text-center ${getPortfolioWeightClass((trade.last_price * trade.remaining_shares) / currentCapital)}`}>
                                                            {safeToFixed((trade.last_price * trade.remaining_shares) / currentCapital * 100)}%
                                                        </td>

                                                        <td className="text-center">
                                                            {safeToFixed(trade.trimmed_percentage)}%
                                                        </td>

                                                        <td className={`
                                                    text-center font-semibold tabular-nums
                                                    ${trade.unrealized_pnl_percentage > 0 ? 'text-emerald-400' : 'text-rose-400'}
                                                `}>
                                                            {trade.status === TRADE_STATUS.OPEN ? (
                                                                <>
                                                                    {trade.unrealized_pnl_percentage > 0 ? '+' : ''}
                                                                    {safeToFixed(trade.unrealized_pnl_percentage)}%
                                                                </>
                                                            ) : (
                                                                <span className="text-white">-</span>
                                                            )}
                                                        </td>

                                                        <td className={`
                                                                    text-center font-semibold tabular-nums
                                                                    ${trade.realized_pnl_percentage ?
                                                                (trade.realized_pnl_percentage > 0 ? 'text-emerald-400' : 'text-rose-400')
                                                                : ''
                                                            }`
                                                        }>
                                                            {trade.realized_pnl_percentage ? (
                                                                <>
                                                                    {trade.realized_pnl_percentage > 0 ? '+' : ''}
                                                                    {safeToFixed(trade.realized_pnl_percentage)}%
                                                                </>
                                                            ) : (
                                                                <span className="text-white">-</span>
                                                            )}
                                                        </td>


                                                        <td className={`
                                                    text-center font-semibold tabular-nums
                                                    ${trade.risk_reward_ratio > 0 ? 'text-emerald-400' : 'text-rose-400'}
                                                `}>
                                                            {safeToFixed(trade.risk_reward_ratio, 1)}
                                                        </td>

                                                        {/* <td className="text-center font-semibold tabular-nums">
                                                            {trade.open_risk > 0 ? '-' : ''}{safeToFixed(trade.open_risk, 2)}%
                                                    </td> */}
                                                        <td className="text-center font-semibold tabular-nums text-rose-400">
                                                            {safeToFixed((metricsService.calculateCurrentRiskAmount(trade, trade.entry_price) / currentCapital) * 100, 2)}%
                                                        </td>

                                                        <td className={`text-center font-semibold tabular-nums ${trade.current_var > 0 ? 'text-rose-400' : ''}`}>
                                                            {trade.current_var > 0 ? `${safeToFixed(trade.current_var, 2)}%` : '-'}
                                                        </td>
                                                        {/* 
                                                    <td className="text-center font-semibold tabular-nums">
                                                        {trade.portfolio_impact > 0 ? '+' : ''}{safeToFixed(trade.portfolio_impact, 2)}%
                                                    </td> */}
                                                        <td className={`
                                                            text-center font-semibold tabular-nums
                                                            ${portfolioImpact > 0 ? 'text-emerald-400' : portfolioImpact < 0 ? 'text-rose-400' : 'text-gray-500'}
                                                        `}>
                                                            {portfolioImpact > 0 ? '+' : portfolioImpact < 0 ? '-' : ''}{safeToFixed(Math.abs(portfolioImpact * 100), 2)}%
                                                        </td>

                                                        {/* <td className="text-center font-semibold tabular-nums text-rose-400">
                                                        {safeToFixed(trade.mae, 1)}%
                                                    </td>
                                                    <td className="text-center font-semibold tabular-nums text-emerald-400">
                                                        {safeToFixed(trade.mfe, 1)}%
                                                    </td> */}

                                                        <td className="text-center px-2">
                                                            <div className="flex gap-1.5 justify-center items-center min-h-[2rem]">
                                                                {trade.strategy ? (
                                                                    <span className="px-2.5 py-1 rounded-full text-sm font-medium bg-base-content/10 text-base-content">
                                                                        {trade.strategy}
                                                                    </span>
                                                                ) : 'N/A'}
                                                            </div>
                                                        </td>

                                                        {/* <td className="text-center">
                                                            {formatCurrency(trade.stop_loss_33_percent)}
                                                    </td>
                                                    <td className="text-center">
                                                        {formatCurrency(trade.stop_loss_66_percent)}
                                                    </td> */}
                                                        <td className="text-center">
                                                            {formatCurrency(trade.trailing_stoploss)}
                                                        </td>
                                                        <td className="text-center">
                                                            {formatCurrency(trade.stop_loss_price)}
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <TradeHistoryModal
                            isOpen={isModalOpen}
                            onClose={() => {
                                setIsModalOpen(false);
                                // Only clear selectedTrade after modal is closed
                                setTimeout(() => setSelectedTrade(null), 100);
                            }}
                            onTradeAdded={() => {
                                setIsModalOpen(false);
                                setTimeout(() => {
                                    setSelectedTrade(null);
                                    // Clear the trade cache to force fresh data fetch
                                    setMemoryTradeCache({});
                                    fetchTrades();
                                    updateMarketData();
                                }, 100);
                            }}
                            existingTrade={selectedTrade}
                        />
                    </TitleCard>
                </div>

                {/* Main Content Grid */}
                <div className="grid grid-cols-12 mt-6 gap-6">
                    {/* Trade Calendar - Now below the equity curve */}
                    <div className="col-span-8 bg-base-100 p-6 rounded-lg hover:shadow-lg hover:shadow-primary/10 shadow">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-lg font-bold">Trade Calendar</h2>
                            <div className="text-sm text-gray-500 bg-base-200 px-3 py-1 rounded-full">
                                Starting Capital: <span className="font-semibold text-gray-400">${startingCapital.toLocaleString()}</span>
                            </div>
                        </div>
                        <TradeCalendar
                            trades={allTradesForCalendar}
                            startingCapital={startingCapital}
                            onDateClick={handleCalendarDateClick}
                        />
                    </div>

                    {/* Right Side Stats - Spans 7 columns */}
                    <div className="col-span-4 space-y-4">
                        {/* Win Rate, PnL and Streak Grid */}
                        <div className="grid grid-cols-2 gap-4">
                            {/* New Exposure */}
                            <div className="h-48 bg-base-100 p-4 rounded-lg hover:shadow-lg hover:shadow-primary/10 shadow flex flex-col">
                                <div className="text-primary text-sm font-semibold">New Exposure</div>
                                {/* Added justify-center to center the content vertically */}
                                <div className="flex-1 flex flex-col justify-center">
                                    <div className="flex flex-col items-center mb-1 mt-auto">
                                        <DeltaGauge
                                            profit={Number(metrics?.nep || 0)}
                                            risk={Number(metrics?.ner || 0)}
                                            size={100}
                                        />
                                    </div>
                                    <div className="space-y-1 mt-auto">
                                        <div className="flex justify-between items-center">
                                            <div className="text-xs">New Risk</div>
                                            <div className={`text-sm font-bold text-rose-400 ${metricsLoading ? 'opacity-50' : ''}`}>
                                                {Number(metrics?.ner || 0).toFixed(2)}%
                                            </div>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <div className="text-xs">New Profit</div>
                                            <div className={`text-sm font-bold text-emerald-400 ${metricsLoading ? 'opacity-50' : ''}`}>
                                                {Number(metrics?.nep || 0).toFixed(2)}%
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                {/* <div className="text-primary text-sm font-semibold">Daily Exposure</div>
                            <div className="flex-1 flex flex-col justify-center">
                                <div className="flex flex-col items-center mb-1 mt-auto">
                                    <DeltaGauge
                                        profit={Number(metrics.dailyExposure?.profit) || 0}
                                        risk={Number(metrics.dailyExposure?.risk) || 0}
                                        size={100}
                                    />
                                </div>
                                <div className="space-y-1 mt-auto">
                                    <div className="flex justify-between items-center">
                                        <div className="text-xs">Daily Risk</div>
                                        <div className={`text-sm font-bold text-rose-500 ${metricsLoading ? 'opacity-50' : ''}`}>
                                            {metrics.dailyExposure?.risk || '0.00'}%
                                        </div>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <div className="text-xs">Daily Profit</div>
                                        <div className={`text-sm font-bold text-emerald-500 ${metricsLoading ? 'opacity-50' : ''}`}>
                                            {metrics.dailyExposure?.profit || '0.00'}%
                                        </div>
                                    </div>
                                </div>
                            </div> */}
                            </div>

                            {/* PnL Box */}
                            {/* <div className="bg-base-100 p-4 rounded-lg hover:shadow-lg hover:shadow-primary/10 shadow">
                            <div className="mb-3">
                                <div className="text-gray-500 text-sm mb-1">Total Realized PnL</div>
                                <div className="text-lg font-bold">
                                    ${typeof metrics.totalGrossProfits === 'number'
                                        ? metrics.totalGrossProfits.toLocaleString()
                                        : '0'}
                                </div>
                            </div>
                            <div>
                                <div className="text-gray-500 text-sm mb-1">Total Unrealized PnL</div>
                                <div className="text-lg font-bold">
                                    ${typeof metrics.totalGrossLosses === 'number'
                                        ? metrics.totalGrossLosses.toLocaleString()
                                        : '0'}
                                </div>
                            </div>
                        </div> */}

                            <div className="h-48 bg-base-100 p-4 rounded-lg hover:shadow-lg hover:shadow-primary/10 shadow flex flex-col">
                                <div className="text-primary text-sm font-semibold">Open Exposure</div>
                                {/* Added justify-center to center the content vertically */}
                                <div className="flex-1 flex flex-col justify-center">
                                    <div className="flex flex-col items-center mb-1 mt-auto">
                                        <DeltaGauge
                                            profit={Number(metrics?.oep || 0)}
                                            risk={Number(metrics?.oer || 0)}
                                            size={100}
                                            type="open"
                                        />
                                    </div>
                                    <div className="space-y-1 mt-auto">
                                        <div className="flex justify-between items-center">
                                            <div className="text-xs">Open Risk</div>
                                            <div className={`text-sm font-bold text-rose-500 ${metricsLoading ? 'opacity-50' : ''}`}>
                                                {Number(metrics?.oer || 0).toFixed(2)}%
                                            </div>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <div className="text-xs">Open Profit</div>
                                            <div className={`text-sm font-bold text-emerald-500 ${metricsLoading ? 'opacity-50' : ''}`}>
                                                {Number(metrics?.oep || 0).toFixed(2)}%
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="h-48 bg-base-100 p-6 rounded-lg hover:shadow-lg hover:shadow-primary/10 shadow flex flex-col">
                                <div className="text-primary text-sm font-semibold mb-2">Trade Expectancy</div>
                                <div className="flex-1 flex flex-col">
                                    <div className="flex items-center justify-center flex-1">
                                        <div className="text-4xl font-bold bg-gradient-to-r from-emerald-500 to-primary bg-clip-text text-transparent">
                                            ${metrics.expectancy?.toLocaleString(undefined, {
                                                minimumFractionDigits: 0,
                                                maximumFractionDigits: 0
                                            }) || '0'}
                                        </div>
                                    </div>
                                    <div className="space-y-2 pt-4 border-base-200">
                                        <div className="text-xs text-base-content/70 text-center">
                                            Expected Value per Trade
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="h-48 bg-base-100 p-4 rounded-lg hover:shadow-lg hover:shadow-primary/10 shadow flex flex-col">
                                <div className="text-primary text-sm font-semibold mb-4">Streaks</div>
                                <div className="flex-1 flex flex-col justify-center items-center">
                                    <div className={`text-4xl font-bold mb-3 ${metrics.current_streak > 0 ? 'text-emerald-400' : metrics.current_streak < 0 ? 'text-rose-400' : 'text-gray-400'}`}>
                                        {Math.abs(metrics.current_streak)} {metrics.current_streak > 0 ? 'Wins' : metrics.current_streak < 0 ? 'Losses' : '-'}
                                    </div>
                                    <div className="text-gray-400 text-sm">Current Streak</div>
                                    <div className="mt-4 text-sm text-gray-500">
                                        Best: {metrics.longest_win_streak}Win / {metrics.longest_loss_streak}Loss
                                    </div>
                                </div>
                            </div>

                            <div className="h-48 bg-base-100 p-6 rounded-lg hover:shadow-lg hover:shadow-primary/10 shadow flex flex-col">
                                <div className="text-primary text-sm font-semibold mb-2">Profit Factor</div>
                                <div className="flex-1 flex flex-col">
                                    <div className="flex items-center justify-center flex-1">
                                        <div className="text-4xl font-bold bg-gradient-to-r from-emerald-500 to-primary bg-clip-text text-transparent">
                                            {(metrics?.profit_factor || 0).toFixed(2)}
                                        </div>
                                    </div>
                                    <div className="space-y-2 pt-4 border-base-200">
                                        <div className="flex justify-between items-center">
                                            <div className="text-xs">Total Profits</div>
                                            <div className="text-sm font-semibold text-emerald-500">
                                                ${metrics.total_profits?.toLocaleString() || '0'}
                                            </div>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <div className="text-xs">Total Losses</div>
                                            <div className="text-sm font-semibold text-rose-500">
                                                ${Math.abs(metrics.total_losses)?.toLocaleString() || '0'}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Average Trade Card - Updated to match */}
                            <div className="h-48 bg-base-100 p-6 rounded-lg hover:shadow-lg hover:shadow-primary/10 shadow flex flex-col">
                                <div className="text-primary text-sm font-semibold mb-2">Average Trade</div>
                                <div className="flex-1 flex flex-col justify-center"> {/* Added justify-center */}
                                    <div className="grid grid-cols-2 gap-x-12 gap-y-6"> {/* Increased gaps */}
                                        {/* Win Side */}
                                        <div className="flex flex-col items-center text-center"> {/* Centered content */}
                                            <span className="text-gray-400 text-sm mb-1">Win ($)</span>
                                            <span className="text-emerald-500 text-sm font-bold mb-4"> {/* Made value larger */}
                                                ${(metrics?.avg_win || 0).toLocaleString()}
                                            </span>
                                            <span className="text-gray-400 text-sm mb-1">Win %</span>
                                            <span className="text-emerald-500 text-sm font-bold"> {/* Made value larger */}
                                                {(metrics?.avg_gain_percentage || 0).toFixed(2)}%
                                            </span>
                                        </div>

                                        {/* Loss Side */}
                                        <div className="flex flex-col items-center text-center"> {/* Centered content */}
                                            <span className="text-gray-400 text-sm mb-1">Loss ($)</span>
                                            <span className="text-rose-500 text-sm font-bold mb-4"> {/* Made value larger */}
                                                ${Math.abs(metrics?.avg_loss || 0).toLocaleString()}
                                            </span>
                                            <span className="text-gray-400 text-sm mb-1">Loss %</span>
                                            <span className="text-rose-500 text-sm font-bold"> {/* Made value larger */}
                                                {(metrics?.avg_loss_percentage || 0).toFixed(2)}%
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="h-48 bg-base-100 p-6 rounded-lg hover:shadow-lg hover:shadow-primary/10 shadow col-span-2">
                                <div className="text-primary text-sm font-semibold mb-4">Capital Breakdown</div>
                                {/* Capital Composition */}
                                <div className="flex-1 flex flex-col">
                                    <div className="flex justify-between text-sm text-gray-400 mb-1">
                                        <span>Starting Capital</span>
                                        <span>Realized P&L</span>
                                        <span>Unrealized P&L</span>
                                    </div>
                                    <div className="flex justify-between mb-3">
                                        <span className="text-base font-medium">
                                            ${capitalComposition.startingCapital.toLocaleString()}
                                        </span>
                                        <span className={`text-base font-medium ${capitalComposition.realizedPnL >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                                            {capitalComposition.realizedPnL >= 0 ? '+' : '-'}${Math.abs(capitalComposition.realizedPnL).toLocaleString()}
                                        </span>
                                        <span className={`text-base font-medium ${capitalComposition.unrealizedPnL >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                                            {capitalComposition.unrealizedPnL >= 0 ? '+' : '-'}${Math.abs(capitalComposition.unrealizedPnL).toLocaleString()}
                                        </span>
                                    </div>
                                    <div className="h-16 mb-4">
                                        <ReactApexChart
                                            options={compositionChartOptions}
                                            series={[
                                                {
                                                    name: 'Starting Capital',
                                                    data: [Math.abs(capitalComposition.startingCapital)]
                                                },
                                                {
                                                    name: 'Realized P&L',
                                                    data: [Math.abs(capitalComposition.realizedPnL)]
                                                },
                                                {
                                                    name: 'Unrealized P&L',
                                                    data: [Math.abs(capitalComposition.unrealizedPnL)]
                                                }
                                            ]}
                                            type="bar"
                                            height={32}
                                        />
                                    </div>
                                    <div className="space-y-1 mt-auto">
                                        {/* Other trade stats will go here */}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                {/* Trade History Modal */}
                <TradeHistoryModal
                    isOpen={isModalOpen}
                    onClose={() => {
                        setIsModalOpen(false);
                        setSelectedTrade(null);
                    }}
                    onTradeAdded={() => {
                        setIsModalOpen(false);
                        setSelectedTrade(null);
                        // Clear the trade cache to force fresh data fetch
                        setMemoryTradeCache({});
                        fetchTrades();
                        updateMarketData();
                    }}
                    existingTrade={selectedTrade}
                />
                <DayTradesModal
                    isOpen={isDayModalOpen}
                    onClose={() => setIsDayModalOpen(false)}
                    trades={selectedDayTrades}
                    date={selectedDate}
                    onTradeClick={handleTradeClick}
                />
            </div>
        </>
    )
}

export default PortfolioOverview
