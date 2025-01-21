import React, { useState, useEffect, Fragment, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../config/supabaseClient'
import TitleCard from '../../components/Cards/TitleCard'
import { Trade, TRADE_STATUS, DIRECTIONS, ASSET_TYPES, STRATEGIES, SETUPS } from '../../types/index';
import { metricsService } from '../../features/metrics/metricsService';
import { marketDataService } from '../../features/marketData/marketDataService';
import { capitalService } from '../../services/capitalService';
import { toast } from 'react-toastify'
import TradeHistoryModal from '../../features/user/components/TradeHistory/TradeHistoryModal'; // Import the modal
import { Combobox, Transition } from '@headlessui/react';
import { ChevronUpDownIcon, CheckIcon } from '@heroicons/react/20/solid';
import { motion, AnimatePresence } from 'framer-motion';
import LoadingOverlay from '../../components/Loading/LoadingOverlay'
import Papa from 'papaparse';
import './TradeLog.css';
import { useTranslation } from 'react-i18next';

const TRADE_CACHE_KEY = 'edge_app_trade_cache';
const CACHE_EXPIRY_DAYS = 7;

// Loading bar animation component
// const LoadingBar = ({ tradeId }) => {
//     return (
//         <motion.div
//             className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm"
//             initial={{ opacity: 0 }}
//             animate={{ opacity: 1 }}
//             exit={{ opacity: 0 }}
//         >
//             <motion.div
//                 className="bg-base-100 rounded-lg shadow-xl p-6 w-96"
//                 initial={{ scale: 0.9, opacity: 0 }}
//                 animate={{ scale: 1, opacity: 1 }}
//             >
//                 <h3 className="text-lg font-semibold mb-4 text-center">Loading Trade</h3>
//                 <div className="w-full h-2 bg-base-200 rounded-full overflow-hidden">
//                     <motion.div
//                         className="h-full bg-primary"
//                         initial={{ width: "0%" }}
//                         animate={{ 
//                             width: "100%",
//                             transition: { duration: 1, ease: "easeInOut" }
//                         }}
//                     />
//                 </div>
//             </motion.div>
//         </motion.div>
//     );
// };

// Cache management
const getTradeCache = async (tradeId) => {
    // console.log('🔍 Checking cache for trade:', tradeId);
    const cacheKey = `trade_${tradeId}`;
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
        const { data, timestamp } = JSON.parse(cached);
        const age = Date.now() - timestamp;
        const maxAge = 24 * 60 * 60 * 1000; 
        if (age < maxAge) {
            console.log('✅ Found valid cache for trade:', data);
            return data;
        } else {
            console.log('❌ Cache expired for trade:', tradeId);
            localStorage.removeItem(cacheKey);
        }
    }
    // console.log('❌ No cache found for trade:', tradeId);
    return null;
};

const setTradeCache = async (tradeId, tradeData) => {
    console.log('💾 Caching trade data:', { tradeId, tradeData });
    const cacheKey = `trade_${tradeId}`;
    localStorage.setItem(cacheKey, JSON.stringify({
        data: tradeData,
        timestamp: Date.now()
    }));
};

function TradeLog() {
    const { t } = useTranslation();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedTrade, setSelectedTrade] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusQuery, setStatusQuery] = useState('')
    const [directionQuery, setDirectionQuery] = useState('')
    const [strategyQuery, setStrategyQuery] = useState('')
    const [setupQuery, setSetupQuery] = useState('')
    const [profitabilityQuery, setProfitabilityQuery] = useState('')
    const [selectedTicker, setSelectedTicker] = useState('');
    const navigate = useNavigate()
    const [trades, setTrades] = useState([])
    const [initialLoading, setInitialLoading] = useState(true);
    const [updatingMarketData, setUpdatingMarketData] = useState(false);
    const [isAutoRefresh, setIsAutoRefresh] = useState(true)
    const [lastUpdate, setLastUpdate] = useState(null)
    const [isManualRefreshing, setIsManualRefreshing] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const ITEMS_PER_PAGE = 25;
    const [sortConfig, setSortConfig] = useState({
        key: 'exit_datetime',
        direction: 'desc'
    });
    const [filters, setFilters] = useState({
        status: 'all',
        direction: 'all',
        strategy: 'all',
        setup: 'all',
        dateRange: {
            start: null,
            end: null
        },
        profitability: 'all' // 'all', 'profitable', 'losing'
    });
    const [tradeCache, setMemoryTradeCache] = useState(getTradeCache());
    const [loadingTradeId, setLoadingTradeId] = useState(null);

    // Filter trades based on search query and filters
    const filteredTrades = useMemo(() => {
        return trades.filter(trade => {
            const matchesSearch = searchQuery === '' || 
                trade.ticker.toLowerCase().includes(searchQuery.toLowerCase());
            
            const matchesStatus = filters.status === 'all' || trade.status === filters.status;
            const matchesDirection = filters.direction === 'all' || trade.direction === filters.direction;
            const matchesStrategy = filters.strategy === 'all' || trade.strategy === filters.strategy;
            const matchesSetup = filters.setup === 'all' || trade.setup === filters.setup;
            const matchesProfitability = filters.profitability === 'all' || 
                (filters.profitability === 'Profitable' && trade.pnl_percentage > 0) ||
                (filters.profitability === 'Losing' && trade.pnl_percentage < 0);

            return matchesSearch && matchesStatus && matchesDirection && 
                   matchesStrategy && matchesSetup && matchesProfitability;
        });
    }, [trades, searchQuery, filters]);

    // Calculate total pages based on filtered trades
    const totalPages = Math.ceil(filteredTrades.length / ITEMS_PER_PAGE);

    // Get current trades
    const getCurrentTrades = () => {
        const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
        const endIndex = startIndex + ITEMS_PER_PAGE;
        return filteredTrades.slice(startIndex, endIndex);
    };

    const currentTrades = useMemo(() => getCurrentTrades(), [filteredTrades, currentPage]);

    // Pagination controls
    const nextPage = () => {
        if (currentPage < totalPages) {
            setCurrentPage(prev => prev + 1);
        }
    };

    const prevPage = () => {
        if (currentPage > 1) {
            setCurrentPage(prev => prev - 1);
        }
    };

    // Reset page when filters change
    useEffect(() => {
        setCurrentPage(1);
    }, [filters, searchQuery]);

    // Filter options from actual data
    const filterOptions = {
        statuses: ['Open', 'Closed'],
        directions: ['Long', 'Short'],
        strategies: Array.from(new Set(trades.map(trade => trade.strategy).filter(Boolean))),
        setups: Array.from(new Set(trades.map(trade => trade.setup).filter(Boolean))),
        profitability: ['Profitable', 'Losing']
    };

    // Filtered options based on search queries
    const filteredStatuses = filterOptions.statuses.filter(status =>
        status.toLowerCase().includes(statusQuery.toLowerCase())
    );

    const filteredDirections = filterOptions.directions.filter(direction =>
        direction.toLowerCase().includes(directionQuery.toLowerCase())
    );

    const filteredStrategies = filterOptions.strategies.filter(strategy =>
        strategy.toLowerCase().includes(strategyQuery.toLowerCase())
    );

    const filteredSetups = filterOptions.setups.filter(setup =>
        setup.toLowerCase().includes(setupQuery.toLowerCase())
    );

    const filteredProfitability = filterOptions.profitability.filter(prof =>
        prof.toLowerCase().includes(profitabilityQuery.toLowerCase())
    );

    // Trade statistics
    const tradeStats = {
        total: trades.length,
        open: trades.filter(t => t.status === 'Planned' || t.status === 'Open').length,
        closed: trades.filter(t => t.status === 'Closed').length,
        profitable: trades.filter(t => t.realized_pnl > 0).length,
        losing: trades.filter(t => t.realized_pnl < 0).length
    };

    // Fetch additional trade info when selectedTrade changes
    useEffect(() => {
        if (selectedTrade) {
            console.log('In Tradelog, 😎, Fetching selected trade info for', selectedTrade);
        }
    }, [selectedTrade]);

    const fetchTradeDetails = async (tradeId) => {
        // Check cache first
        if (tradeCache[tradeId]) {
            console.log('Retrieved trade from cache:', tradeId);
            setSelectedTrade(tradeCache[tradeId]);
            setIsModalOpen(true);
            setLoadingTradeId(null);
            return;
        }

        try {
            const { data: trade, error } = await supabase
                .from('trades')
                .select(`
                    *
                `)
                .eq('id', tradeId)
                .single();

            if (error) {
                console.error('Error fetching trade details:', error);
                toast.error('Failed to fetch trade details');
                setLoadingTradeId(null);
                return;
            }

            // Update both memory cache and localStorage
            setMemoryTradeCache(prev => {
                const newCache = {
                    ...prev,
                    [tradeId]: trade
                };
                return newCache;
            });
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
        console.log("Fetching trade with ID:", tradeId);
        setLoadingTradeId(tradeId);
        console.time("Fetching Trade Detail Time Log");
        fetchTradeDetails(tradeId);
        console.timeEnd("Fetching Trade Detail Time Log");
    };

    // Function to open modal for new trade
    const openNewTradeModal = () => {
        setSelectedTrade(null);
        setIsModalOpen(true);
    };

    // Function to handle closing the modal
    const closeModal = () => {
        setIsModalOpen(false);
        setSelectedTrade(null);
    };

    const safeToFixed = (number, decimals = 2) => {
        if (number === undefined || number === null) return '0.00';
        return Number(number).toFixed(decimals);
    };

    const formatCurrency = (amount) => {
        if (amount === undefined || amount === null) return '$0.00';
        return `$${safeToFixed(amount)}`;
    };

    // Fetch trades from Supabase
    const fetchTrades = async () => {
        try {
            setInitialLoading(true);
            const { data: { user }, error: userError } = await supabase.auth.getUser();

            if (userError || !user) {
                toast.error('Please log in to view trades');
                setInitialLoading(false);
                return;
            }

            const { data, error } = await supabase
                .from('trades')
                .select('*')
                .eq('user_id', user.id)
                .order('entry_datetime', { ascending: false });

            if (error) throw error;

            console.log('Fetched trades:', data);

            // Preserve the original data from Supabase for closed trades
            const tradesWithPreservedValues = data.map(trade => {
                if (trade.status === TRADE_STATUS.CLOSED) {
                    // For closed trades, keep all original values including realized PnL
                    return {
                        ...trade,
                        unrealized_pnl: 0,
                        unrealized_pnl_percentage: 0
                    };
                }
                return trade;
            });

            setTrades(tradesWithPreservedValues);
            setInitialLoading(false);

            // Call updateMarketData after setting trades
            await updateMarketData();
        } catch (err) {
            console.error('Error fetching trades:', err);
            toast.error('Failed to load trades');
            setInitialLoading(false);
        }
    };

    const updateMarketData = async () => {
        const activeTrades = trades.filter(trade => trade.status === TRADE_STATUS.OPEN);
        const closedTrades = trades.filter(trade => trade.status === TRADE_STATUS.CLOSED);
        console.log("Update Market Data in Tradelog ---------------- Open Trades: ", activeTrades);

        if (!activeTrades || activeTrades.length === 0) {
            return trades;
        }

        try {
            setUpdatingMarketData(true);

            // Clear cache for closed trades to prevent them from showing up in logs
            await marketDataService.clearCacheForClosedTrades(trades);

            const quotes = await marketDataService.getBatchQuotes(activeTrades.map(trade => trade.ticker));

            // Update active trades with current market data
            const updatedActiveTrades = activeTrades.map(trade => {
                const quote = quotes[trade.ticker];
                if (!quote) {
                    console.warn(`No market data available for ${trade.ticker}`);
                    return trade;
                }

                return {
                    ...trade,
                    currentPrice: quote.price,
                    lastUpdate: quote.lastUpdate
                };
            });

            // Update only active trades with detailed metrics
            const tradesWithMetrics = await metricsService.updateTradesWithDetailedMetrics(quotes, updatedActiveTrades);

            // Update capital with unrealized PnL
            await capitalService.handleUnrealizedPnL(tradesWithMetrics, quotes);

            // Combine updated active trades with unchanged closed trades
            const allUpdatedTrades = trades.map(trade => {
                // If it's a closed trade, preserve its original values
                if (trade.status === 'Closed') {
                    return trade;
                }
                // Otherwise use the updated metrics
                const updatedTrade = tradesWithMetrics.find(t => t.id === trade.id);
                return updatedTrade || trade;
            });

            setTrades(allUpdatedTrades);
            setLastUpdate(new Date().toLocaleTimeString());
            return allUpdatedTrades;

        } catch (error) {
            console.error('Error updating market data:', error);
            toast.error(error.message || 'Failed to update market data');
            return trades;
        } finally {
            setUpdatingMarketData(false);
        }
    };

    const sortData = (data, key, direction) => {
        return [...data].sort((a, b) => {
            // Handle numeric values
            if (typeof a[key] === 'number' && typeof b[key] === 'number') {
                return direction === 'asc' ? a[key] - b[key] : b[key] - a[key];
            }

            // Handle dates
            if (key === 'exit_datetime' || key === 'entry_datetime') {
                return direction === 'asc'
                    ? new Date(a[key]) - new Date(b[key])
                    : new Date(b[key]) - new Date(a[key]);
            }

            // Handle strings
            if (typeof a[key] === 'string' && typeof b[key] === 'string') {
                return direction === 'asc'
                    ? a[key].localeCompare(b[key])
                    : b[key].localeCompare(a[key]);
            }

            return 0;
        });
    };

    const handleSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
        setTrades(sortData(trades, key, direction));
    };

    const getSortIcon = (key) => {
        if (sortConfig.key !== key) return '↕️';
        return sortConfig.direction === 'asc' ? '↑' : '↓';
    };

    const renderSortableHeader = (key, label) => (
        <th
            onClick={() => handleSort(key)}
            className="px-4 py-2 bg-gray-800 text-gray-200 cursor-pointer hover:bg-gray-700 transition-colors duration-150"
            style={{ whiteSpace: 'nowrap' }}
        >
            <div className="flex items-center justify-center gap-2">
                {label}
                <span className="text-gray-400">{getSortIcon(key)}</span>
            </div>
        </th>
    );

    // Quick filter buttons
    const quickFilters = [
        { label: 'Last Week', days: 7 },
        { label: 'Last Month', days: 30 },
        { label: 'Profitable', type: 'profitability', value: 'profitable' },
        { label: 'Losing', type: 'profitability', value: 'losing' },
    ];

    const applyQuickFilter = (filter) => {
        if (filter.days) {
            const end = new Date();
            const start = new Date();
            start.setDate(start.getDate() - filter.days);
            setFilters(prev => ({
                ...prev,
                dateRange: { start, end }
            }));
        } else if (filter.type === 'profitability') {
            setFilters(prev => ({
                ...prev,
                profitability: filter.value
            }));
        }
    };

    // Auto-refresh logic
    useEffect(() => {
        let intervalId;
        if (isAutoRefresh) {
            const fetchData = async () => {
                await fetchTrades(); // Fetch all trades first
            };

            fetchData(); // Initial fetch
            intervalId = setInterval(fetchData, 900000); // 15 minutes
        }
        return () => {
            if (intervalId) clearInterval(intervalId);
        };
    }, [isAutoRefresh]); // Keep only isAutoRefresh in dependencies

    // Add useEffect for initial data fetch
    useEffect(() => {
        fetchTrades();
    }, [])

    // Keyboard shortcuts
    useEffect(() => {
        const handleKeyPress = (e) => {
            if (e.key === 'ArrowLeft') prevPage();
            if (e.key === 'ArrowRight') nextPage();
            if (e.key === 'f' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                document.querySelector('input[type="search"]').focus();
            }
        };

        window.addEventListener('keydown', handleKeyPress);
        return () => window.removeEventListener('keydown', handleKeyPress);
    }, []);

    // Export trades
    const exportTrades = () => {
        const exportData = filteredTrades.map(trade => ({
            Ticker: trade.ticker,
            Direction: trade.direction,
            Status: trade.status,
            'Entry Date': trade.entry_datetime,
            'Exit Date': trade.exit_datetime,
            'Entry Price': trade.entry_price,
            'Exit Price': trade.exit_price,
            'Total Shares': trade.total_shares,
            'Realized P&L': trade.realized_pnl,
            'Realized P&L %': trade.realized_pnl_percentage,
            Strategy: trade.strategy,
            Setups: trade.setups?.join(', '),
            Notes: trade.notes
        }));

        const csv = Papa.unparse(exportData);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `trades_export_${new Date().toISOString()}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // Trade summary for current view
    const tradeSummary = useMemo(() => {
        const summary = {
            totalPnL: 0,
            avgPnL: 0,
            winRate: 0,
            avgWinAmount: 0,
            avgLossAmount: 0,
            largestWin: 0,
            largestLoss: 0
        };

        const closedTrades = filteredTrades.filter(t => t.status === 'Closed');
        if (closedTrades.length === 0) return summary;

        summary.totalPnL = closedTrades.reduce((sum, t) => sum + (t.realized_pnl || 0), 0);
        summary.avgPnL = summary.totalPnL / closedTrades.length;

        const wins = closedTrades.filter(t => t.realized_pnl > 0);
        const losses = closedTrades.filter(t => t.realized_pnl < 0);

        summary.winRate = (wins.length / closedTrades.length) * 100;
        summary.avgWinAmount = wins.length > 0 ? wins.reduce((sum, t) => sum + t.realized_pnl, 0) / wins.length : 0;
        summary.avgLossAmount = losses.length > 0 ? losses.reduce((sum, t) => sum + t.realized_pnl, 0) / losses.length : 0;
        summary.largestWin = Math.max(...closedTrades.map(t => t.realized_pnl || 0));
        summary.largestLoss = Math.min(...closedTrades.map(t => t.realized_pnl || 0));

        return summary;
    }, [filteredTrades]);

    // Function to handle trade updates
    const handleTradeUpdated = async (skipMetrics = false) => {
        console.log('Trade updated, refreshing list...', skipMetrics ? '(skipping metrics)' : '');
        
        // Clear both memory and localStorage cache for the selected trade
        if (selectedTrade) {
            console.log('Clearing cache for trade:', selectedTrade.id);
            setMemoryTradeCache(prev => {
                const newCache = { ...prev };
                delete newCache[selectedTrade.id];
                return newCache;
            });
            localStorage.removeItem(`trade_${selectedTrade.id}`);
        }

        try {
            const { data: { user }, error: userError } = await supabase.auth.getUser();
            if (userError || !user) {
                toast.error('Please log in to view trades');
                return;
            }

            const { data, error } = await supabase
                .from('trades')
                .select('*')
                .eq('user_id', user.id)
                .order('entry_datetime', { ascending: false });

            if (error) throw error;

            console.log('Fetched trades:', data);

            // Preserve the original data from Supabase for closed trades
            const tradesWithPreservedValues = data.map(trade => {
                if (trade.status === TRADE_STATUS.CLOSED) {
                    return {
                        ...trade,
                        unrealized_pnl: 0,
                        unrealized_pnl_percentage: 0
                    };
                }
                return trade;
            });

            // Set trades first
            setTrades(tradesWithPreservedValues);

            // Only update market data for open trades
            const activeTrades = tradesWithPreservedValues.filter(trade => trade.status === TRADE_STATUS.OPEN);
            if (activeTrades.length > 0) {
                const quotes = await marketDataService.getBatchQuotes(activeTrades.map(trade => trade.ticker));
                const updatedActiveTrades = activeTrades.map(trade => {
                    const quote = quotes[trade.ticker];
                    if (!quote) return trade;
                    return {
                        ...trade,
                        currentPrice: quote.price,
                        lastUpdate: quote.lastUpdate
                    };
                });

                // Update only active trades with detailed metrics
                const tradesWithMetrics = await metricsService.updateTradesWithDetailedMetrics(quotes, updatedActiveTrades);
                const allUpdatedTrades = tradesWithPreservedValues.map(trade => {
                    if (trade.status === TRADE_STATUS.CLOSED) return trade;
                    const updatedTrade = tradesWithMetrics.find(t => t.id === trade.id);
                    return updatedTrade || trade;
                });

                setTrades(allUpdatedTrades);
            }
        } catch (err) {
            console.error('Error updating trades:', err);
            toast.error('Failed to update trades');
        }
    };

    const toggleAutoRefresh = () => {
        setIsAutoRefresh(!isAutoRefresh);
    };

    const handleRefreshNow = async () => {
        try {
            // Set manual refresh state to true
            setIsManualRefreshing(true);

            // Call update market data and get the updated trades
            const updatedTrades = await updateMarketData(); // Fetch market data and return updated trades

            // Update state with the newly computed trades
            setTrades(updatedTrades);

        } catch (error) {
            console.error('Manual refresh error:', error);
            toast.error('Failed to refresh market data');
        } finally {
            // Always reset manual refresh state
            setIsManualRefreshing(false);
        }
    };



    // Get unique tickers from trades
    const uniqueTickers = [...new Set(trades.map(trade => trade.ticker))].sort();

    // Filter trades based on selected ticker
    const filteredTradesByTicker = trades.filter(trade => 
        !selectedTicker || trade.ticker === selectedTicker
    );

    // Filter tickers for combobox based on search query
    const filteredTickers = searchQuery === ''
        ? uniqueTickers
        : uniqueTickers.filter((ticker) =>
            ticker.toLowerCase().includes(searchQuery.toLowerCase())
        );

    const fetchSelectedTradeInfo = async (tradeId) => {
        console.log('🎯 Fetching selected trade info for tradeId:', tradeId);
        
        try {
            // First check our trades array
            const existingTrade = trades.find(t => t.id === tradeId);
            console.log('📊 Found trade in local state:', existingTrade);

            if (existingTrade) {
                console.log('🔄 Trade status:', existingTrade.status);
                console.log('📈 Trade actions:', {
                    types: existingTrade.action_types,
                    dates: existingTrade.action_datetimes,
                    prices: existingTrade.action_prices,
                    shares: existingTrade.action_shares
                });

                // For closed trades, use the data we already have
                if (existingTrade.status === TRADE_STATUS.CLOSED) {
                    console.log('✅ Using existing closed trade data');
                    setSelectedTrade(existingTrade);
                    setIsModalOpen(true);
                    return;
                }
            }

            // If not closed or not found, fetch fresh data
            console.log('🔄 Fetching fresh trade data');
            const { data: trade, error } = await supabase
                .from('trades')
                .select('*')
                .eq('id', tradeId)
                .single();

            if (error) {
                console.error('❌ Error fetching trade:', error);
                throw error;
            }

            console.log('✨ Fresh trade data:', trade);
            
            // Merge with existing data if we have it
            const mergedTrade = existingTrade ? {
                ...existingTrade,
                ...trade,
                // Preserve arrays from existing trade if they're longer
                action_types: existingTrade.action_types?.length > trade.action_types?.length ? 
                    existingTrade.action_types : trade.action_types,
                action_datetimes: existingTrade.action_datetimes?.length > trade.action_datetimes?.length ?
                    existingTrade.action_datetimes : trade.action_datetimes,
                action_prices: existingTrade.action_prices?.length > trade.action_prices?.length ?
                    existingTrade.action_prices : trade.action_prices,
                action_shares: existingTrade.action_shares?.length > trade.action_shares?.length ?
                    existingTrade.action_shares : trade.action_shares,
            } : trade;

            console.log('🔄 Final trade data to use:', mergedTrade);
            setSelectedTrade(mergedTrade);
            setIsModalOpen(true);
        } catch (err) {
            console.error('Error fetching trade info:', err);
            toast.error('Failed to load trade details');
        }
    };

    return (
        <div className="p-4">
            <AnimatePresence>
                {loadingTradeId && <LoadingOverlay loading={true} message="Loading trade details..." />}
            </AnimatePresence>
            <TitleCard title={t('tradeLog.title')} topMargin="mt-2">
                <div className="flex flex-col">
                    {/* Top Stats Bar */}
                    <div className="flex justify-between items-center mb-4">
                        {/* Trade Stats */}
                        <div className="flex items-center space-x-8">
                            <div className="flex items-center space-x-2">
                                <span className="text-gray-400">{t('tradeLog.stats.total')}</span>
                                <span className="text-white font-medium">{tradeStats.total}</span>
                            </div>
                            <div className="flex items-center space-x-2">
                                <span className="text-gray-400">{t('tradeLog.stats.open')}</span>
                                <span className="text-white font-medium">{tradeStats.open}</span>
                            </div>
                            <div className="flex items-center space-x-2">
                                <span className="text-gray-400">{t('tradeLog.stats.closed')}</span>
                                <span className="text-white font-medium">{tradeStats.closed}</span>
                            </div>
                            <div className="flex items-center space-x-2">
                                <span className="text-gray-400">{t('tradeLog.stats.win')}</span>
                                <span className="text-emerald-400 font-medium">{tradeStats.profitable}</span>
                            </div>
                            <div className="flex items-center space-x-2">
                                <span className="text-gray-400">{t('tradeLog.stats.loss')}</span>
                                <span className="text-rose-400 font-medium">{tradeStats.losing}</span>
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center space-x-5">
                            <button
                                onClick={() => handleRefreshNow(true)}
                                className="btn btn-secondary btn-sm"
                            >
                                {t('tradeLog.actions.syncMarketData')}
                            </button>

                            <button
                                onClick={() => setIsModalOpen(true)}
                                className="btn btn-primary btn-sm"
                            >
                                {t('tradeLog.actions.logTrade')}
                            </button>

                            <button
                                onClick={toggleAutoRefresh}
                                className={`btn btn-sm ${isAutoRefresh ? 'btn-error' : 'btn-success'}`}
                            >
                                {isAutoRefresh ? t('tradeLog.actions.stopAutoSync') : t('tradeLog.actions.syncNow')}
                            </button>

                            <button
                                onClick={exportTrades}
                                className="btn btn-sm btn-outline"
                            >
                                {t('tradeLog.actions.export')}
                            </button>
                        </div>
                    </div>

                    {/* Filters Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4 bg-base-200 p-2 rounded-box">
                        {/* Left side - Filters */}
                        <div className="flex flex-wrap items-center gap-2">
                            {/* Reset All Button */}
                            <button 
                                onClick={() => {
                                    setFilters({
                                        status: 'all',
                                        direction: 'all',
                                        strategy: 'all',
                                        setup: 'all',
                                        profitability: 'all'
                                    });
                                    setSearchQuery('');
                                }}
                                className="btn btn-sm btn-ghost"
                            >
                                {t('tradeLog.filters.resetAll')}
                            </button>

                            {/* Quick Filters */}
                            <div className="join">
                                {quickFilters.map(filter => (
                                    <button 
                                        key={filter.label}
                                        onClick={() => applyQuickFilter(filter)}
                                        className="btn btn-sm join-item btn-ghost"
                                    >
                                        {filter.label}
                                    </button>
                                ))}
                            </div>

                            {/* Dropdown Filters */}
                            <div className="flex flex-wrap gap-2">
                                {/* Status Filter */}
                                <div className="relative">
                                    <Combobox value={filters.status} onChange={(value) => setFilters(prev => ({ ...prev, status: value }))}>
                                        <div className="relative">
                                            <Combobox.Input
                                                className="input input-sm input-bordered w-32"
                                                displayValue={(status) => status === 'all' ? t('tradeLog.filters.all') : t(`tradeLog.filters.${status.toLowerCase()}`)}
                                                onChange={(event) => setStatusQuery(event.target.value)}
                                                placeholder={t('tradeLog.filters.status')}
                                                autoComplete="off"
                                            />
                                            <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                                                <ChevronUpDownIcon
                                                    className="h-4 w-4 text-gray-400"
                                                    aria-hidden="true"
                                                />
                                            </Combobox.Button>
                                        </div>
                                        <Transition
                                            as={Fragment}
                                            leave="transition ease-in duration-100"
                                            leaveFrom="opacity-100"
                                            leaveTo="opacity-0"
                                            afterLeave={() => setStatusQuery('')}
                                        >
                                            <Combobox.Options className="absolute mt-1 max-h-60 w-full overflow-auto rounded-lg bg-base-200 py-1 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none z-10">
                                                {filteredStatuses.length === 0 && statusQuery !== '' ? (
                                                    <div className="relative cursor-default select-none py-2 px-4 text-base-content">
                                                        {t('tradeLog.filters.nothingFound')}
                                                    </div>
                                                ) : (
                                                    <>
                                                        <Combobox.Option
                                                            value="all"
                                                            className={({ active }) =>
                                                                `relative cursor-pointer select-none py-2 pl-10 pr-4 ${
                                                                    active ? 'bg-primary text-primary-content' : 'text-base-content'
                                                                }`
                                                            }
                                                        >
                                                            {({ selected, active }) => (
                                                                <>
                                                                    <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                        {t('tradeLog.filters.all')}
                                                                    </span>
                                                                    {selected && (
                                                                        <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${
                                                                            active ? 'text-primary-content' : 'text-primary'
                                                                        }`}>
                                                                            <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                                        </span>
                                                                    )}
                                                                </>
                                                            )}
                                                        </Combobox.Option>
                                                        {filteredStatuses.map((status) => (
                                                            <Combobox.Option
                                                                key={status}
                                                                value={status}
                                                                className={({ active }) =>
                                                                    `relative cursor-pointer select-none py-2 pl-10 pr-4 ${
                                                                        active ? 'bg-primary text-primary-content' : 'text-base-content'
                                                                    }`
                                                                }
                                                            >
                                                                {({ selected, active }) => (
                                                                    <>
                                                                        <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                            {t(`tradeLog.filters.${status.toLowerCase()}`)}
                                                                        </span>
                                                                        {selected && (
                                                                            <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${
                                                                                active ? 'text-primary-content' : 'text-primary'
                                                                            }`}>
                                                                                <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                                            </span>
                                                                        )}
                                                                    </>
                                                                )}
                                                            </Combobox.Option>
                                                        ))}
                                                    </>
                                                )}
                                            </Combobox.Options>
                                        </Transition>
                                    </Combobox>
                                </div>

                                {/* Direction Filter */}
                                <div className="relative">
                                    <Combobox value={filters.direction} onChange={(value) => setFilters(prev => ({ ...prev, direction: value }))}>
                                        <div className="relative">
                                            <Combobox.Input
                                                className="input input-sm input-bordered w-32"
                                                displayValue={(direction) => direction === 'all' ? t('tradeLog.filters.allDirections') : t(`tradeLog.filters.${direction.toLowerCase()}`)}
                                                onChange={(event) => setDirectionQuery(event.target.value)}
                                                placeholder={t('tradeLog.filters.direction')}
                                                autoComplete="off"
                                            />
                                            <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                                                <ChevronUpDownIcon
                                                    className="h-4 w-4 text-gray-400"
                                                    aria-hidden="true"
                                                />
                                            </Combobox.Button>
                                        </div>
                                        <Transition
                                            as={Fragment}
                                            leave="transition ease-in duration-100"
                                            leaveFrom="opacity-100"
                                            leaveTo="opacity-0"
                                            afterLeave={() => setDirectionQuery('')}
                                        >
                                            <Combobox.Options className="absolute mt-1 max-h-60 w-full overflow-auto rounded-lg bg-base-200 py-1 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none z-10">
                                                {filteredDirections.length === 0 && directionQuery !== '' ? (
                                                    <div className="relative cursor-default select-none py-2 px-4 text-base-content">
                                                        {t('tradeLog.filters.nothingFound')}
                                                    </div>
                                                ) : (
                                                    <>
                                                        <Combobox.Option
                                                            value="all"
                                                            className={({ active }) =>
                                                                `relative cursor-pointer select-none py-2 pl-10 pr-4 ${
                                                                    active ? 'bg-primary text-primary-content' : 'text-base-content'
                                                                }`
                                                            }
                                                        >
                                                            {({ selected, active }) => (
                                                                <>
                                                                    <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                        {t('tradeLog.filters.allDirections')}
                                                                    </span>
                                                                    {selected && (
                                                                        <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${
                                                                            active ? 'text-primary-content' : 'text-primary'
                                                                        }`}>
                                                                            <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                                        </span>
                                                                    )}
                                                                </>
                                                            )}
                                                        </Combobox.Option>
                                                        {filteredDirections.map((direction) => (
                                                            <Combobox.Option
                                                                key={direction}
                                                                value={direction}
                                                                className={({ active }) =>
                                                                    `relative cursor-pointer select-none py-2 pl-10 pr-4 ${
                                                                        active ? 'bg-primary text-primary-content' : 'text-base-content'
                                                                    }`
                                                                }
                                                            >
                                                                {({ selected, active }) => (
                                                                    <>
                                                                        <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                            {t(`tradeLog.filters.${direction.toLowerCase()}`)}
                                                                        </span>
                                                                        {selected && (
                                                                            <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${
                                                                                active ? 'text-primary-content' : 'text-primary'
                                                                            }`}>
                                                                                <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                                            </span>
                                                                        )}
                                                                    </>
                                                                )}
                                                            </Combobox.Option>
                                                        ))}
                                                    </>
                                                )}
                                            </Combobox.Options>
                                        </Transition>
                                    </Combobox>
                                </div>

                                {/* Strategy Filter */}
                                <div className="relative">
                                    <Combobox value={filters.strategy} onChange={(value) => setFilters(prev => ({ ...prev, strategy: value }))}>
                                        <div className="relative">
                                            <Combobox.Input
                                                className="input input-sm input-bordered w-32"
                                                displayValue={(strategy) => strategy === 'all' ? t('tradeLog.filters.allStrategies') : t(`tradeLog.filters.${strategy.toLowerCase()}`)}
                                                onChange={(event) => setStrategyQuery(event.target.value)}
                                                placeholder={t('tradeLog.filters.strategy')}
                                                autoComplete="off"
                                            />
                                            <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                                                <ChevronUpDownIcon
                                                    className="h-4 w-4 text-gray-400"
                                                    aria-hidden="true"
                                                />
                                            </Combobox.Button>
                                        </div>
                                        <Transition
                                            as={Fragment}
                                            leave="transition ease-in duration-100"
                                            leaveFrom="opacity-100"
                                            leaveTo="opacity-0"
                                            afterLeave={() => setStrategyQuery('')}
                                        >
                                            <Combobox.Options className="absolute mt-1 max-h-60 w-full overflow-auto rounded-lg bg-base-200 py-1 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none z-10">
                                                {filteredStrategies.length === 0 && strategyQuery !== '' ? (
                                                    <div className="relative cursor-default select-none py-2 px-4 text-base-content">
                                                        {t('tradeLog.filters.nothingFound')}
                                                    </div>
                                                ) : (
                                                    <>
                                                        <Combobox.Option
                                                            value="all"
                                                            className={({ active }) =>
                                                                `relative cursor-pointer select-none py-2 pl-10 pr-4 ${
                                                                    active ? 'bg-primary text-primary-content' : 'text-base-content'
                                                                }`
                                                            }
                                                        >
                                                            {({ selected, active }) => (
                                                                <>
                                                                    <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                        {t('tradeLog.filters.allStrategies')}
                                                                    </span>
                                                                    {selected && (
                                                                        <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${
                                                                            active ? 'text-primary-content' : 'text-primary'
                                                                        }`}>
                                                                            <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                                        </span>
                                                                    )}
                                                                </>
                                                            )}
                                                        </Combobox.Option>
                                                        {filteredStrategies.map((strategy) => (
                                                            <Combobox.Option
                                                                key={strategy}
                                                                value={strategy}
                                                                className={({ active }) =>
                                                                    `relative cursor-pointer select-none py-2 pl-10 pr-4 ${
                                                                        active ? 'bg-primary text-primary-content' : 'text-base-content'
                                                                    }`
                                                                }
                                                            >
                                                                {({ selected, active }) => (
                                                                    <>
                                                                        <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                            {t(`tradeLog.filters.${strategy.toLowerCase()}`)}
                                                                        </span>
                                                                        {selected && (
                                                                            <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${
                                                                                active ? 'text-primary-content' : 'text-primary'
                                                                            }`}>
                                                                                <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                                            </span>
                                                                        )}
                                                                    </>
                                                                )}
                                                            </Combobox.Option>
                                                        ))}
                                                    </>
                                                )}
                                            </Combobox.Options>
                                        </Transition>
                                    </Combobox>
                                </div>

                                {/* Setup Filter */}
                                <div className="relative">
                                    <Combobox value={filters.setup} onChange={(value) => setFilters(prev => ({ ...prev, setup: value }))}>
                                        <div className="relative">
                                            <Combobox.Input
                                                className="input input-sm input-bordered w-32"
                                                displayValue={(setup) => setup === 'all' ? t('tradeLog.filters.allSetups') : t(`tradeLog.filters.${setup.toLowerCase()}`)}
                                                onChange={(event) => setSetupQuery(event.target.value)}
                                                placeholder={t('tradeLog.filters.setup')}
                                                autoComplete="off"
                                            />
                                            <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                                                <ChevronUpDownIcon
                                                    className="h-4 w-4 text-gray-400"
                                                    aria-hidden="true"
                                                />
                                            </Combobox.Button>
                                        </div>
                                        <Transition
                                            as={Fragment}
                                            leave="transition ease-in duration-100"
                                            leaveFrom="opacity-100"
                                            leaveTo="opacity-0"
                                            afterLeave={() => setSetupQuery('')}
                                        >
                                            <Combobox.Options className="absolute mt-1 max-h-60 w-full overflow-auto rounded-lg bg-base-200 py-1 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none z-10">
                                                {filteredSetups.length === 0 && setupQuery !== '' ? (
                                                    <div className="relative cursor-default select-none py-2 px-4 text-base-content">
                                                        {t('tradeLog.filters.nothingFound')}
                                                    </div>
                                                ) : (
                                                    <>
                                                        <Combobox.Option
                                                            value="all"
                                                            className={({ active }) =>
                                                                `relative cursor-pointer select-none py-2 pl-10 pr-4 ${
                                                                    active ? 'bg-primary text-primary-content' : 'text-base-content'
                                                                }`
                                                            }
                                                        >
                                                            {({ selected, active }) => (
                                                                <>
                                                                    <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                        {t('tradeLog.filters.allSetups')}
                                                                    </span>
                                                                    {selected && (
                                                                        <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${
                                                                            active ? 'text-primary-content' : 'text-primary'
                                                                        }`}>
                                                                            <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                                        </span>
                                                                    )}
                                                                </>
                                                            )}
                                                        </Combobox.Option>
                                                        {filteredSetups.map((setup) => (
                                                            <Combobox.Option
                                                                key={setup}
                                                                value={setup}
                                                                className={({ active }) =>
                                                                    `relative cursor-pointer select-none py-2 pl-10 pr-4 ${
                                                                        active ? 'bg-primary text-primary-content' : 'text-base-content'
                                                                    }`
                                                                }
                                                            >
                                                                {({ selected, active }) => (
                                                                    <>
                                                                        <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                            {t(`tradeLog.filters.${setup.toLowerCase()}`)}
                                                                        </span>
                                                                        {selected && (
                                                                            <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${
                                                                                active ? 'text-primary-content' : 'text-primary'
                                                                            }`}>
                                                                                <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                                            </span>
                                                                        )}
                                                                    </>
                                                                )}
                                                            </Combobox.Option>
                                                        ))}
                                                    </>
                                                )}
                                            </Combobox.Options>
                                        </Transition>
                                    </Combobox>
                                </div>
                            </div>
                        </div>

                        {/* Right side - Search and Pagination */}
                        <div className="flex items-center gap-2 ml-auto">
                            {/* Search Box */}
                            <div className="form-control">
                                <input 
                                    type="text"
                                    placeholder={t('tradeLog.filters.search')}
                                    className="input input-sm input-bordered w-48"
                                    value={searchQuery}
                                    onChange={(e) => {
                                        setSearchQuery(e.target.value);
                                        setCurrentPage(1); // Reset to first page when searching
                                    }}
                                />
                            </div>

                            {/* Pagination */}
                            <div className="join">
                                <button 
                                    className="btn btn-sm join-item"
                                    onClick={() => prevPage()}
                                    disabled={currentPage === 1}
                                >
                                    «
                                </button>
                                <button className="btn btn-sm join-item no-animation">
                                    {t('tradeLog.pagination.page')} {currentPage} {t('tradeLog.pagination.of')} {totalPages}
                                </button>
                                <button 
                                    className="btn btn-sm join-item"
                                    onClick={() => nextPage()}
                                    disabled={currentPage === totalPages}
                                >
                                    
                                </button>
                            </div>
                        </div>
                    </div>

                    {initialLoading ? (
                        <div className="w-full h-48 flex items-center justify-center">
                            <span className="loading loading-ring loading-lg"></span>
                            <span className="ml-4">{t('loading.loadingTrades')}</span>
                        </div>
                    ) : filteredTrades.length === 0 ? (
                        <div className="text-center py-10 text-gray-500">
                            <div className="mb-4">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 mx-auto text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                            </div>
                            <h3 className="text-xl font-semibold mb-2">{t('tradeLog.stats.noTrades')}</h3>
                            <p className="text-gray-400 mb-6">{t('tradeLog.stats.startTracking')}</p>
                            <button
                                onClick={() => setIsModalOpen(true)}
                                className="btn btn-primary"
                            >
                                {t('tradeLog.actions.addFirstTrade')}
                            </button>
                        </div>
                    ) : (
                        <div className="overflow-x-auto w-full">
                            <table className="table table-s table-zebra table-pin-rows">
                                <thead>
                                    <tr>
                                        {renderSortableHeader('ticker', t('tradeLog.table.ticker'))}
                                        {renderSortableHeader('type', t('tradeLog.table.type'))}
                                        {renderSortableHeader('direction', t('tradeLog.table.direction'))}
                                        {renderSortableHeader('status', t('tradeLog.table.status'))}
                                        {renderSortableHeader('entry_datetime', t('tradeLog.table.entryDate'))}
                                        {renderSortableHeader('avg_cost', t('tradeLog.table.avgCost'))}
                                        {/* <th className="text-center whitespace-nowrap">Exit Price</th> */}
                                        {renderSortableHeader('unrealized_pnl_percentage', t('tradeLog.table.unrealizedPnLPercent'))}
                                        {renderSortableHeader('unrealized_pnl', t('tradeLog.table.unrealizedPnL'))}
                                        {renderSortableHeader('realized_pnl_percentage', t('tradeLog.table.realizedPnLPercent'))}
                                        {renderSortableHeader('realized_pnl', t('tradeLog.table.realizedPnL'))}
                                        {renderSortableHeader('risk_reward_ratio', t('tradeLog.table.rrr'))}
                                        {/* {renderSortableHeader('currentPrice', 'Current Price')} */}
                                        {renderSortableHeader('strategy', t('tradeLog.table.strategy'))}
                                        {renderSortableHeader('setups', t('tradeLog.table.setup'))}
                                        {/* {renderSortableHeader('stop_loss_33_percent', '33% SL')}
                                        {renderSortableHeader('stop_loss_66_percent', '66% SL')} */}
                                        {renderSortableHeader('stop_loss_price', t('tradeLog.table.stopLossPrice'))}
                                        {renderSortableHeader('total_shares', t('tradeLog.table.totalShares'))}
                                        {renderSortableHeader('remaining_shares', t('tradeLog.table.remainingShares'))}
                                        {renderSortableHeader('total_cost', t('tradeLog.table.totalCost'))}
                                        {/* {renderSortableHeader('market_value', 'Market Value')} */}
                                        {/* {renderSortableHeader('portfolio_weight', 'Weight %')} */}
                                        {/* {renderSortableHeader('trimmed_percentage', 'Trimmed %')} */}
                                        {/* {renderSortableHeader('open_risk', 'SL Distance')} */}
                                        {/* {renderSortableHeader('position_risk', 'Position Risk')}
                                        {renderSortableHeader('portfolio_impact', 'Portfolio Impact')} */}
                                        {/* {renderSortableHeader('mae', 'MAE')}
                                        {renderSortableHeader('mfe', 'MFE')}
                                        {renderSortableHeader('mae_dollars', 'MAE $')}
                                        {renderSortableHeader('mfe_dollars', 'MFE $')} */}
                                        {/* {renderSortableHeader('mae_r', 'MAE-R')}
                                        {renderSortableHeader('mfe_r', 'MFE-R')} */}
                                        {renderSortableHeader('exit_datetime', t('tradeLog.table.exitDate'))}
                                        {/* <th className="text-center whitespace-nowrap">Commission</th> */}
                                        {renderSortableHeader('holding_period', t('tradeLog.table.holdingPeriod'))}
                                        {/* <th className="text-center whitespace-nowrap">Mistakes</th>
                                        <th className="text-center whitespace-nowrap">Notes</th> */}
                                    </tr>
                                </thead>
                                <tbody>
                                    {currentTrades.map((trade) => {
                                        // Calculate profitability outside JSX
                                        const totalCost = trade.total_cost;
                                        const unrealizedPnL = trade.unrealized_pnl || 0;
                                        const realizedPnL = trade.realized_pnl || 0;
                                        const isProfitable = (totalCost + unrealizedPnL + realizedPnL) > totalCost;

                                        return (
                                            <tr
                                                key={trade.id}
                                                className="hover cursor-pointer"
                                                onClick={() => handleTradeClick(trade.id)}
                                            >
                                                <td className="text-center font-medium">
                                                    {trade.ticker || 'N/A'}
                                                    <span
                                                        className={`indicator ${isProfitable ? 'bg-green-500' : 'bg-red-500'}`}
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
                                                    {trade.asset_type || 'N/A'}
                                                </td>

                                                <td className="text-center">
                                                    <span className={`
                                                        badge badge-pill 
                                                        ${trade.direction === DIRECTIONS.LONG ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'}
                                                    `}>
                                                        {trade.direction || 'N/A'}
                                                    </span>
                                                </td>

                                                {/* Status */}
                                                <td className="text-center">
                                                    <span className={`
                                                            badge badge-pill 
                                                            ${trade.status === TRADE_STATUS.OPEN
                                                            ? 'bg-emerald-500 text-white'
                                                            : trade.status === TRADE_STATUS.CLOSED
                                                                ? 'bg-amber-400 text-black'
                                                                : 'bg-indigo-500 text-white'  // Planned trades get a unique color
                                                        }
                                                    `}>
                                                        {trade.status || 'N/A'}
                                                    </span>
                                                </td>

                                                {/* Dates and Numbers */}
                                                <td className="text-center whitespace-nowrap">
                                                    {trade.entry_datetime ?
                                                        new Date(trade.entry_datetime).toISOString().split('T')[0] : ''}
                                                </td>
                                                <td className="text-center">
                                                    {formatCurrency(trade.entry_price)}
                                                </td>

                                                {/* PnL and Metrics */}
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
                                                    ${trade.unrealized_pnl > 0 ? 'text-emerald-400' : 'text-rose-400'}
                                                `}>
                                                    {trade.status === TRADE_STATUS.OPEN ? (
                                                        <>
                                                            {trade.unrealized_pnl > 0 ? '+' : ''}
                                                            {formatCurrency(trade.unrealized_pnl)}
                                                        </>
                                                    ) : (
                                                        <span className="text-white">-</span>
                                                    )}
                                                </td>

                                                <td className={`
                                                    text-center font-semibold tabular-nums
                                                    ${trade.realized_pnl_percentage > 0 ? 'text-emerald-400' : 'text-rose-400'}
                                                `}>
                                                    {trade.status === TRADE_STATUS.CLOSED ? (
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
                                                    ${trade.realized_pnl > 0 ? 'text-emerald-400' : 'text-rose-400'}
                                                `}>
                                                    {trade.status === TRADE_STATUS.CLOSED ? (
                                                        <>
                                                            {trade.realized_pnl > 0 ? '+' : ''}
                                                            {formatCurrency(trade.realized_pnl)}
                                                        </>
                                                    ) : (
                                                        <span className="text-white">-</span>
                                                    )}
                                                </td>

                                                {/* Risk Metrics */}
                                                <td className={`
                                                    text-center font-semibold tabular-nums
                                                    ${trade.risk_reward_ratio > 0 ? 'text-emerald-400' : 'text-rose-400'}
                                                `}>
                                                    {safeToFixed(trade.risk_reward_ratio, 1)}
                                                </td>
{/* 
                                                <td className="text-center font-medium">
                                                    {formatCurrency(trade.last_price)}
                                                </td> */}

                                                {/* Strategy and Setups */}
                                                <td className="text-center px-2">
                                                    <div className="flex gap-1.5 justify-center items-center min-h-[2rem]">
                                                        {trade.strategy ? (
                                                            <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-base-content/10 text-base-content">
                                                                {trade.strategy}
                                                            </span>
                                                        ) : 'N/A'}
                                                    </div>
                                                </td>
                                                <td className="text-center px-2">
                                                    <div className="flex gap-1.5 justify-center items-center min-h-[2rem]">
                                                        {trade.setups && trade.setups.length > 0 ? (
                                                            trade.setups.map((setup, index) => (
                                                                <span 
                                                                    key={index} 
                                                                    className="px-2 py-0.5 rounded-full text-xs font-medium bg-base-content/5 text-base-content"
                                                                >
                                                                    {setup}
                                                                </span>
                                                            ))
                                                        ) : 'N/A'}
                                                    </div>
                                                </td>

                                                {/* Stop Losses */}
                                                {/* <td className="text-center">
                                                    {formatCurrency(trade.stop_loss_33_percent)}
                                                </td>
                                                <td className="text-center">
                                                    {formatCurrency(trade.stop_loss_66_percent)}
                                                </td> */}
                                                <td className="text-center">
                                                    {formatCurrency(trade.stop_loss_price)}
                                                </td>
                                                <td className="text-center">
                                                    {safeToFixed(trade.total_shares)}
                                                </td>
                                                <td className="text-center">
                                                    {safeToFixed(trade.remaining_shares)}
                                                </td>
                                                <td className="text-center">
                                                    {formatCurrency(trade.total_cost)}
                                                </td>
                                                {/* <td className="text-center">
                                                    {formatCurrency(trade.market_value)}
                                                </td> */}
                                                {/* <td className="text-center">
                                                    {safeToFixed(trade.portfolio_weight)}%
                                                </td>
                                                <td className="text-center">
                                                    {safeToFixed(trade.trimmed_percentage)}%
                                                </td> */}
{/* 
                                                <td className={`
                                                    text-center font-semibold tabular-nums
                                                    ${trade.open_risk > 0 ? 'text-rose-400' : 'text-emerald-400'}
                                                `}>
                                                    {trade.open_risk > 0 ? '-' : ''}{safeToFixed(trade.open_risk, 2)}%
                                                </td> */}

                                                {/* <td className={`
                                                    text-center font-semibold tabular-nums
                                                    ${trade.position_risk > 0 ? 'text-rose-400' : 'text-emerald-400'}
                                                `}>
                                                    {trade.position_risk === 0 ? (
                                                        <span className="text-white">-</span>
                                                    ) : (
                                                        <>
                                                            {trade.position_risk > 0 ? '-' : ''}
                                                            {safeToFixed(trade.position_risk)}%
                                                        </>
                                                    )}
                                                </td> */}

                                                {/* <td className={`
                                                    text-center font-semibold tabular-nums
                                                    ${trade.portfolio_impact > 0 ? 'text-emerald-400' : 'text-rose-400'}
                                                `}>
                                                    {trade.portfolio_impact === 0 ? (
                                                        <span className="text-white">-</span>
                                                    ) : (
                                                        <>
                                                            {trade.portfolio_impact > 0 ? '+' : ''}
                                                            {safeToFixed(trade.portfolio_impact)}%
                                                        </>
                                                    )}
                                                </td> */}

                                                {/* Percentage MAE/MFE */}
                                                {/* <td className="text-center font-semibold tabular-nums text-rose-400">
                                                    {trade.mae === 0 ? (
                                                        <span className="text-white">-</span>
                                                    ) : (
                                                        `${safeToFixed(trade.mae, 1)}%`
                                                    )}
                                                </td>

                                                <td className="text-center font-semibold tabular-nums text-emerald-400">
                                                    {trade.mfe === 0 ? (
                                                        <span className="text-white">-</span>
                                                    ) : (
                                                        `${safeToFixed(trade.mfe, 1)}%`
                                                    )}
                                                </td> */}

                                                {/* Dollar MAE/MFE */}
                                                {/* <td className="text-center font-semibold tabular-nums text-rose-400">
                                                    {trade.mae_dollars === 0 ? (
                                                        <span className="text-white">-</span>
                                                    ) : (
                                                        formatCurrency(trade.mae_dollars, 0)
                                                    )}
                                                </td>
                                                <td className="text-center font-semibold tabular-nums text-emerald-400">
                                                    {trade.mfe_dollars === 0 ? (
                                                        <span className="text-white">-</span>
                                                    ) : (
                                                        formatCurrency(trade.mfe_dollars, 0)
                                                    )}
                                                </td> */}

                                                {/* R-Multiple MAE/MFE */}
                                                {/* <td className="text-center font-semibold tabular-nums text-rose-400">
                                                    {trade.mae_r === 0 ? (
                                                        <span className="text-white">-</span>
                                                    ) : (
                                                        `${safeToFixed(trade.mae_r, 2)}R`
                                                    )}
                                                </td>

                                                <td className="text-center font-semibold tabular-nums text-emerald-400">
                                                    {trade.mfe_r === 0 ? (
                                                        <span className="text-white">-</span>
                                                    ) : (
                                                        `${safeToFixed(trade.mfe_r, 2)}R`
                                                    )}
                                                </td> */}

                                                {/* Trade Details */}
                                                <td className="text-center whitespace-nowrap">
                                                    {trade.exit_datetime ?
                                                        new Date(trade.exit_datetime).toISOString().split('T')[0] : ''}
                                                </td>

                                                {/* <td className="text-center">
                                                    {formatCurrency(trade.exit_price)}
                                                </td> */}

                                                {/* <td className={`
                                                    text-center font-semibold tabular-nums
                                                    ${trade.percent_from_entry > 0 ? 'text-emerald-400' : 'text-rose-400'}
                                                `}>
                                                    {trade.unrealized_pnl === 0 ? (
                                                        <span className="text-white">-</span>
                                                    ) : (
                                                        <>
                                                            {trade.percent_from_entry > 0 ? '+' : ''}
                                                            {safeToFixed(trade.percent_from_entry)}%
                                                        </>
                                                    )}
                                                </td> */}
                                                {/* Holding Period */}
                                                <td className="text-center">
                                                    {trade.holding_period ? `${trade.holding_period} days` : 'N/A'}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                <TradeHistoryModal
                    isOpen={isModalOpen}
                    onClose={closeModal}
                    onTradeAdded={handleTradeUpdated}
                    existingTrade={selectedTrade}
                />
                
            </TitleCard>
        </div>
    );
};

export default TradeLog;