// TradeEntry.tsx
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import {
    Trade,
    TRADE_STATUS,
    ASSET_TYPES,
    DIRECTIONS,
    STRATEGIES,
    SETUPS
} from '../../types';
import { tradeService, TradeCreateData } from '../../services/tradeService';
import { supabase } from '../../config/supabaseClient';
import { tradeNotifications, showToast, authNotifications, errorNotifications } from '../../utils/toast';
import { capitalService } from '../../services/capitalService'; // Import capitalService
import TradingViewWidget from '../../components/TradingViewWidget';
import 'react-toastify/dist/ReactToastify.css';
import { marketDataService } from '../../features/marketData/marketDataService';
import { Combobox } from '@headlessui/react';
import { ChevronUpDownIcon, CheckIcon } from '@heroicons/react/20/solid';
import { TagsSection } from '../../features/user/components/TradeHistory/TagsAndNotes/TagsSection';
import { useTagsState } from '../../features/user/components/TradeHistory/TagsAndNotes/TagsState';

// SystemAccordion Component
const SystemAccordion = ({
    system,
    metrics,
    stopMethod,
    onPlaceTrade,
    exposureForecast,
    canPlaceTrade,
    addToWatchlist
}: {
    system: 'tiered' | 'single';
    metrics: TieredRiskPositionMetrics | SingleRiskPositionMetrics;
    stopMethod: string;
    onPlaceTrade: () => void;
    exposureForecast: {
        currentExposurePercent: number;
        forecastedExposurePercent: number;
        additionalExposurePercent: number;
    };
    canPlaceTrade: boolean;
    addToWatchlist: () => void;
}) => {
    const { t } = useTranslation();

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(amount);
    };

    const formatPercent = (value: number) => {
        return `${value.toFixed(2)}%`;
    };

    return (
        <div className="collapse collapse-arrow bg-base-200 mb-4">
            <input type="checkbox" defaultChecked />
            <div className="collapse-title flex items-center justify-between py-3">
                <div className="flex items-center gap-2">
                    <span className="text-xl">{system === 'tiered' ? '⚡' : '🎯'}</span>
                    <span className="text-lg font-medium">
                        {t(`tradeEntry.systemMetrics.${system}`)}
                    </span>
                </div>
                <div className="text-sm opacity-75">
                    <span>{metrics.positionSize} {t('tradeEntry.systemMetrics.shares')}</span>
                    <span className="ml-2">{formatPercent(metrics.portfolioWeight)} {t('tradeEntry.systemMetrics.ofCapital')}</span>
                </div>
            </div>

            <div className="collapse-content">
                <div className="grid grid-cols-2 gap-4 p-2">
                    {/* Left Column - Position & Risk */}
                    <div className="space-y-4">
                        {/* Position Details Group */}
                        <div className="space-y-3">
                            <div>
                                <div className="text-base-content mb-1">{t('tradeEntry.systemMetrics.positionSize')}</div>
                                <div className="text-2xl font-bold">{metrics.positionSize}</div>
                                <div className="text-base-content/60 text-sm">{t('tradeEntry.systemMetrics.shares')}</div>
                            </div>
                            <div>
                                <div className="text-base-content mb-1">{t('tradeEntry.systemMetrics.dollarExposure')}</div>
                                <div className="text-2xl font-bold">{formatCurrency(metrics.dollarExposure)}</div>
                            </div>
                            <div>
                                <div className="text-base-content mb-1">{t('tradeEntry.systemMetrics.portfolioWeight')}</div>
                                <div className="text-2xl font-bold">{formatPercent(metrics.portfolioWeight)}</div>
                                <div className="text-base-content/60 text-sm">{t('tradeEntry.systemMetrics.ofCapital')}</div>
                            </div>
                        </div>

                        {/* Risk Details Group */}
                        <div className="space-y-3 pt-2 border-t border-base-300">
                            <div>
                                <div className="text-base-content mb-1">{t('tradeEntry.systemMetrics.risk')}</div>
                                <div className="text-2xl font-bold text-rose-400">{formatPercent(metrics.openRisk)}</div>
                                <div className="text-base-content/60 text-sm">{t('tradeEntry.systemMetrics.fromEntryToStop')}</div>
                            </div>
                        </div>
                    </div>

                    {/* Right Column - Stop Levels & Targets */}
                    <div className="space-y-4">
                        {/* Stop Levels Group */}
                        <div className="space-y-3">
                            <div>
                                <div className="text-base-content mb-1">{t('tradeEntry.systemMetrics.stopLevels')}</div>
                                <div className="grid grid-cols-3 gap-5">
                                    {'stop33' in metrics ? (
                                        <>
                                            <div>
                                                <div className="text-base-content/60 text-sm">33%</div>
                                                <div className="font-bold text-xl text-rose-400">{formatCurrency(metrics.stop33)}</div>
                                            </div>
                                            <div>
                                                <div className="text-base-content/60 text-sm">66%</div>
                                                <div className="font-bold text-xl text-rose-400">{formatCurrency(metrics.stop66)}</div>
                                            </div>
                                        </>
                                    ) : null}
                                    <div>
                                        <div className="text-base-content/60 text-sm">Full</div>
                                        <div className="font-bold text-xl text-rose-400">{formatCurrency(metrics.fullStopPrice)}</div>
                                    </div>
                                </div>
                                <div className="text-base-content/60 text-sm mt-1">{t('tradeEntry.systemMetrics.using')} {stopMethod}</div>
                            </div>

                            {/* Targets */}
                            <div>
                                <div className="text-base-content mb-1">{t('tradeEntry.systemMetrics.targets')}</div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <div className="text-base-content/60 text-sm">5R</div>
                                        <div className="font-bold text-xl text-emerald-400">{formatCurrency(metrics.r_target_5)}</div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Portfolio Exposure Group */}
                        <div className="border-t border-base-300">
                            <div className="space-y-1">
                                <div className="flex justify-between text-sm">
                                    <span>{t('tradeEntry.currentExposurePercent')}</span>
                                    <span className="text-warning text-lg">
                                        {exposureForecast.currentExposurePercent === 0 
                                            ? t('tradeEntry.zeroCapital')
                                            : formatPercent(exposureForecast.currentExposurePercent)
                                        }
                                    </span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span>{t('tradeEntry.additionalExposurePercent')}</span>
                                    <span className="text-warning text-lg">
                                        {exposureForecast.additionalExposurePercent === 0 
                                            ? t('tradeEntry.zeroCapital')
                                            : `+${formatPercent(exposureForecast.additionalExposurePercent)}`
                                        }
                                    </span>
                                </div>
                                <div className="flex justify-between font-medium border-t border-base-300 pt-1 mt-1">
                                    <span>{t('tradeEntry.forecastedExposurePercent')}</span>
                                    <span className="text-warning text-xl">
                                        {exposureForecast.forecastedExposurePercent === 0 
                                            ? t('tradeEntry.zeroCapital')
                                            : formatPercent(exposureForecast.forecastedExposurePercent)
                                        }
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-2 mt-4">
                    <button
                        className="btn btn-primary flex-1"
                        onClick={onPlaceTrade}
                        disabled={!canPlaceTrade}
                    >
                        {t('tradeEntry.systemMetrics.placeTrade')}
                    </button>
                    <button
                        className="btn btn-outline btn-primary flex-1"
                        onClick={addToWatchlist}
                        disabled={!canPlaceTrade}
                    >
                        {t('tradeEntry.systemMetrics.addToWatchlist')}
                    </button>
                </div>
            </div>
        </div>
    );
};

interface TradeInputs {
    ticker: string;
    entryPrice: string;
    atr: string;
    lowOfDay: string;
    positionRisk: string;
    commission: string;
    strategy: string;
    setups: string[];
    direction: string;
    assetType: string;
    entryNotes: string;
    currentCapital: string;
}

interface TieredRiskPositionMetrics {
    fullStopPrice: number;
    stop33: number;
    stop66: number;
    openRisk: number;
    initialRiskAmount: number;
    positionSize: number;
    r_target_5: number;
    portfolioWeight: number;
    dollarExposure: number;
}

interface SingleRiskPositionMetrics {
    fullStopPrice: number;
    openRisk: number;
    initialRiskAmount: number;
    positionSize: number;
    r_target_5: number;
    portfolioWeight: number;
    dollarExposure: number;
}

interface SystemMetrics {
    tiered: TieredRiskPositionMetrics;
    single: SingleRiskPositionMetrics;
    hsmFomoRatio: number;
}

interface PriceLadderProps {
    entryPrice: number;
    stopLevels: number[];
    targets: number[];
    distribution?: number[]; // Array of percentages that should sum to 100
}

interface ActiveTrade {
    ticker: string;
    exposure: number;
}

interface WatchlistTrade {
    id: string;
    ticker: string;
    setup: {
        entryPrice: number;
        stopPrice: number;
        targets: number[];
        positionSize: number;
        risk: number;
        portfolioWeight: number;
        direction: 'LONG' | 'SHORT';
        strategy?: string;
        setups?: string[];
        atr: number;
        lowOfDay: number;
        positionRisk: number;
    };
    entryNotes: string;
    addedAt: Date;
    status: 'watching' | 'ready' | 'executed' | 'abandoned';
}

const TradePlanner: React.FC = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();
    const dispatch = useDispatch();

    // Tags and Notes state
    const {
        entryTags,
        selectedEntryTags,
        newEntryTag,
        setNewEntryTag,
        toggleTag,
        isTagSelected
    } = useTagsState();

    const [entryNotes, setEntryNotes] = useState('');

    // State for account size and stop loss system
    const [accountSize, setAccountSize] = useState<number>(0);
    const [slSystem, setSlSystem] = useState<'three-tiered' | 'single'>('three-tiered');

    // Add state for active trades
    const [activeTrades, setActiveTrades] = useState<Trade[]>([]);
    const [isLoadingTrades, setIsLoadingTrades] = useState(true);

    // Add watchlist state
    const [watchlistTrades, setWatchlistTrades] = useState<WatchlistTrade[]>([]);
    const [showWatchlist, setShowWatchlist] = useState(false);

    // Input states
    const [inputs, setInputs] = useState<TradeInputs>({
        ticker: '',
        entryPrice: '',
        atr: '',
        lowOfDay: '',
        positionRisk: '0.5',
        commission: '0',
        strategy: '',
        setups: [],
        direction: DIRECTIONS.LONG,
        assetType: ASSET_TYPES.STOCK,
        entryNotes: '',
        currentCapital: accountSize.toFixed(2),
    });

    // Ref for tracking latest input values
    const latestInputs = useRef<TradeInputs>({
        ticker: '',
        entryPrice: '',
        atr: '',
        lowOfDay: '',
        positionRisk: '',
        commission: '',
        strategy: '',
        setups: [],
        direction: '',
        assetType: '',
        entryNotes: '',
        currentCapital: ''
    });

    // Initialize inputs from location state if available
    useEffect(() => {
        const initializeTradeData = async () => {
            try {
                // First fetch the current capital
                const capitalData = await capitalService.getCurrentCapital();
                const currentCapital = capitalData.data?.[0]?.capital_amount || await capitalService.getStartingCapital();
                const parsedCapital = Number(currentCapital);

                if (isNaN(parsedCapital) || parsedCapital <= 0) {
                    console.warn('Invalid capital value received, using default');
                    setAccountSize(25000);
                    setInputs(prev => ({
                        ...prev,
                        currentCapital: '25000'
                    }));
                    showToast.warning('Invalid account size. Using default.');
                } else {
                    console.log('Setting account size to:', parsedCapital);
                    setAccountSize(parsedCapital);
                    setInputs(prev => ({
                        ...prev,
                        currentCapital: parsedCapital.toFixed(2)
                    }));
                }

                // Then set the trade data if available
                if (location.state) {
                    const {
                        ticker,
                        entryPrice,
                        atr,
                        lowOfDay,
                        positionRisk,
                        strategy,
                        setups,
                        direction,
                        entryNotes
                    } = location.state;

                    const newInputs = {
                        ...inputs,
                        ticker: ticker || '',
                        entryPrice: entryPrice || '',
                        atr: atr || '',
                        lowOfDay: lowOfDay || '',
                        positionRisk: positionRisk || '0.5',
                        strategy: strategy || '',
                        setups: setups || [],
                        direction: direction || DIRECTIONS.LONG,
                        entryNotes: entryNotes || '',
                        currentCapital: parsedCapital.toFixed(2)
                    };

                    setInputs(newInputs);
                    latestInputs.current = newInputs;

                    // Trigger metrics calculation with the new values
                    calculateMetricsWithValue(newInputs);
                }
            } catch (error) {
                console.error('Error initializing trade data:', error);
                errorNotifications.fetchError('trade data');
            }
        };

        initializeTradeData();
    }, [location.state]);

    // Fetch active trades
    const fetchActiveTrades = async () => {
        try {
            setIsLoadingTrades(true);
            const { data: { user }, error: userError } = await supabase.auth.getUser();

            if (userError || !user) {
                console.error('Authentication error:', userError);
                authNotifications.loginRequired();
                return;
            }

            const { data, error } = await supabase
                .from('trades')
                .select('*')
                .eq('user_id', user.id)
                .eq('status', 'Open')
                .order('entry_datetime', { ascending: false });

            if (error) {
                console.error('Error fetching active trades:', error);
                errorNotifications.fetchError('active trades');
                return;
            }

            setActiveTrades(data || []);
        } catch (error) {
            console.error('Error fetching active trades:', error);
            errorNotifications.fetchError('active trades');
        } finally {
            setIsLoadingTrades(false);
        }
    };

    // Fetch active trades when component mounts
    useEffect(() => {
        fetchActiveTrades();
    }, []);

    // Calculate total current exposure
    const calculateCurrentExposure = async () => {
        try {
            if (!activeTrades.length) return 0;

            const quotes = await marketDataService.getBatchQuotes(activeTrades.map(trade => trade.ticker));

            return activeTrades.reduce((total, trade) => {
                const quote = quotes[trade.ticker];
                if (!quote) return total + (trade.remaining_shares * trade.entry_price); // Fallback to entry price

                return total + (trade.remaining_shares * quote.price);
            }, 0);
        } catch (error) {
            console.error('Error getting current prices:', error);
            // Fallback to entry prices if market data fetch fails
            return activeTrades.reduce((total, trade) =>
                total + (trade.remaining_shares * trade.entry_price), 0
            );
        }
    };

    const getStopMethod = (entry: number, atr: number, lod: number): string => {
        const atrStop = entry - atr;
        const percentStop = entry * 0.90; // 7% stop
        const lodStop = lod;

        const stopPrice = Math.max(atrStop, percentStop, lodStop);

        if (stopPrice === atrStop) return 'ATR stop';
        if (stopPrice === percentStop) return '10% stop';
        return 'LoD stop';
    };

    const calculateHSMFomoRatio = (entryPrice: number, lowOfDay: number, atr: number): number => {
        if (!entryPrice || !lowOfDay || !atr || atr === 0) return 0;
        const difference = entryPrice - lowOfDay;
        return Math.round((difference / atr) * 100);
    };

    // Calculate forecasted exposure
    const calculateForecastedExposure = async (newTradeExposure: number) => {
        const currentExposure = await calculateCurrentExposure();
        const totalExposure = currentExposure + newTradeExposure;
        return {
            currentExposurePercent: (currentExposure / accountSize) * 100,
            forecastedExposurePercent: (totalExposure / accountSize) * 100,
            additionalExposurePercent: (newTradeExposure / accountSize) * 100
        };
    };

    // Position sizing and risk calculations state
    const [positionMetrics, setPositionMetrics] = useState<SystemMetrics>({
        tiered: {
            fullStopPrice: 0,
            stop33: 0,
            stop66: 0,
            openRisk: 0,
            initialRiskAmount: 0,
            positionSize: 0,
            r_target_5: 0,
            portfolioWeight: 0,
            dollarExposure: 0,
        },
        single: {
            fullStopPrice: 0,
            openRisk: 0,
            initialRiskAmount: 0,
            positionSize: 0,
            r_target_5: 0,
            portfolioWeight: 0,
            dollarExposure: 0,
        },
        hsmFomoRatio: 0
    });

    // Add state for exposure forecasts
    const [tieredExposureForecast, setTieredExposureForecast] = useState({
        currentExposurePercent: 0,
        forecastedExposurePercent: 0,
        additionalExposurePercent: 0
    });
    const [singleExposureForecast, setSingleExposureForecast] = useState({
        currentExposurePercent: 0,
        forecastedExposurePercent: 0,
        additionalExposurePercent: 0
    });

    const [debounceTimer, setDebounceTimer] = useState<NodeJS.Timeout | null>(null);

    // Fetch current capital when component mounts
    useEffect(() => {
        const fetchAccountSize = async (): Promise<void> => {
            try {
                console.log('Attempting to fetch current capital...');
                const capitalData = await capitalService.getCurrentCapital();
                const currentCapital = capitalData.data?.[0]?.capital_amount || await capitalService.getStartingCapital();
                console.log('Raw currentCapital:', currentCapital);

                // Ensure currentCapital is a valid number
                const parsedCapital = Number(currentCapital);

                if (isNaN(parsedCapital) || parsedCapital <= 0) {
                    console.warn('Invalid capital value received, using default');
                    setAccountSize(25000);
                    setInputs(prev => ({
                        ...prev,
                        currentCapital: '25000'
                    }));
                    showToast.warning('Invalid account size. Using default.');
                } else {
                    console.log('Setting account size to:', parsedCapital);
                    setAccountSize(parsedCapital);
                    setInputs(prev => ({
                        ...prev,
                        currentCapital: parsedCapital.toFixed(2)
                    }));
                }
            } catch (error) {
                console.error('Detailed error fetching account size:', error);
                errorNotifications.fetchError('account size');
            }
        };

        fetchAccountSize();
    }, []);

    // Update exposure forecasts whenever active trades or position metrics change
    useEffect(() => {
        const updateExposures = async () => {
            if (positionMetrics.tiered) {
                const tieredForecast = await calculateForecastedExposure(positionMetrics.tiered.dollarExposure);
                setTieredExposureForecast(tieredForecast);
            }
            if (positionMetrics.single) {
                const singleForecast = await calculateForecastedExposure(positionMetrics.single.dollarExposure);
                setSingleExposureForecast(singleForecast);
            }
        };
        updateExposures();
    }, [activeTrades, positionMetrics]);

    // Handle input changes
    const handleInputChange = (field: keyof TradeInputs, value: string | string[]): void => {
        console.log(`Input Change - Field: ${field}, Value:`, value);

        // For numeric fields, validate and format the input
        const numericFields = ['entryPrice', 'atr', 'lowOfDay', 'positionRisk', 'currentCapital'];
        if (typeof value === 'string' && numericFields.includes(field)) {
            // Allow empty string, single decimal point, or valid number
            if (value === '' || value === '.' || /^\d*\.?\d*$/.test(value)) {
                setInputs(prev => {
                    const newInputs = { ...prev, [field]: value };
                    latestInputs.current = newInputs; // Keep ref in sync
                    return newInputs;
                });

                // Clear previous timer
                if (debounceTimer) {
                    clearTimeout(debounceTimer);
                }

                // Only calculate if we have a valid number
                const timer = setTimeout(() => {
                    calculateMetricsWithValue(latestInputs.current);
                }, 300);
                setDebounceTimer(timer);
            }
        } else {
            // For non-numeric fields, update normally
            setInputs(prev => {
                const newInputs = { ...prev, [field]: value };
                latestInputs.current = newInputs; // Keep ref in sync
                return newInputs;
            });
            calculateMetricsWithValue(latestInputs.current);
        }
    };

    // New calculation function that takes inputs directly
    const calculateMetricsWithValue = (currentInputs: TradeInputs) => {
        console.log('Current Inputs:', currentInputs);

        const entryPrice = parseFloat(currentInputs.entryPrice);
        const atr = parseFloat(currentInputs.atr);
        const lowOfDay = parseFloat(currentInputs.lowOfDay);
        const positionRisk = parseFloat(currentInputs.positionRisk) / 100;
        const currentCapital = parseFloat(currentInputs.currentCapital) || accountSize;

        console.log('Parsed Values:', {
            entryPrice,
            atr,
            lowOfDay,
            positionRisk,
            currentCapital
        });

        if (isNaN(entryPrice) || isNaN(atr) || isNaN(lowOfDay) || isNaN(positionRisk) || isNaN(currentCapital)) {
            console.warn('Invalid input values detected');
            return;
        }

        // Calculate stop prices
        const atrStop = entryPrice - atr;
        const percentStop = entryPrice * 0.90; // 7% stop
        const lodStop = lowOfDay;

        // Use the highest (least risky) of the three stops
        const fullStopPrice = Math.max(atrStop, percentStop, lodStop);
        const stopDistance = entryPrice - fullStopPrice;

        // Calculate tiered stops
        const stop33 = entryPrice - (stopDistance * 0.33);
        const stop66 = entryPrice - (stopDistance * 0.66);

        // Calculate risk percentages
        const fullStopLoss = ((entryPrice - fullStopPrice) / entryPrice) * 100;
        const stopLoss33Percent = ((entryPrice - stop33) / entryPrice) * 100;
        const stopLoss66Percent = ((entryPrice - stop66) / entryPrice) * 100;

        // Calculate open risk for both systems
        const tieredOpenRisk = (fullStopLoss * 0.5) + (stopLoss33Percent * 0.33) + (stopLoss66Percent * 0.17);
        const singleOpenRisk = fullStopLoss;

        // Calculate initial risk amount
        const initialRiskAmount = currentCapital * positionRisk;

        // Tiered system calculations
        const tieredRiskPerShare = entryPrice * (tieredOpenRisk / 100);
        const tieredPositionSize = Math.max(1, Math.floor(initialRiskAmount / tieredRiskPerShare));
        const tieredDollarExposure = tieredPositionSize * entryPrice;
        const tieredPortfolioWeight = tieredDollarExposure / currentCapital * 100;
        const tieredTarget5R = entryPrice + (5 * (entryPrice - fullStopPrice));

        // Single system calculations
        const singleRiskPerShare = entryPrice * (singleOpenRisk / 100);
        const singlePositionSize = Math.max(1, Math.floor(initialRiskAmount / singleRiskPerShare));
        const singleDollarExposure = singlePositionSize * entryPrice;
        const singlePortfolioWeight = singleDollarExposure / currentCapital * 100;
        const singleTarget5R = entryPrice + (5 * (entryPrice - fullStopPrice));

        const hsmFomoRatio = calculateHSMFomoRatio(entryPrice, lowOfDay, atr);

        setPositionMetrics({
            tiered: {
                fullStopPrice,
                stop33,
                stop66,
                openRisk: tieredOpenRisk,
                initialRiskAmount,
                positionSize: tieredPositionSize,
                r_target_5: tieredTarget5R,
                portfolioWeight: tieredPortfolioWeight,
                dollarExposure: tieredDollarExposure
            },
            single: {
                fullStopPrice,
                openRisk: singleOpenRisk,
                initialRiskAmount,
                positionSize: singlePositionSize,
                r_target_5: singleTarget5R,
                portfolioWeight: singlePortfolioWeight,
                dollarExposure: singleDollarExposure
            },
            hsmFomoRatio
        });
    };

    const handleTickerSubmit = (ticker: string): void => {
        setInputs(prev => ({ ...prev, ticker }));
        calculateMetricsWithValue(latestInputs.current);
    };

    const [isSubmitting, setIsSubmitting] = useState(false);

    // Handle trade submission
    const handleSubmitTrade = async (system: 'tiered' | 'single', status: TRADE_STATUS = TRADE_STATUS.OPEN) => {
        if (!canPlaceTrade()) {
            errorNotifications.validationError('Please fill in all required fields');
            return;
        }

        setIsSubmitting(true);

        const metrics = system === 'tiered' ? positionMetrics.tiered : positionMetrics.single;

        // Validation Checks
        const errors = [];

        console.log("🔍 Starting Trade Submission Validation");
        console.log("Current Inputs:", inputs);
        console.log("Current Results:", metrics);

        // Required Fields Validation
        if (!inputs.ticker || inputs.ticker.trim() === '') {
            console.warn("❌ Validation Error: Ticker is required");
            errors.push('Ticker is required')
        }

        if (!inputs.entryPrice || isNaN(parseFloat(inputs.entryPrice))) {
            console.warn("❌ Validation Error: Valid current price is required");
            errors.push('Valid current price is required')
        }

        if (!inputs.direction) {
            console.warn("❌ Validation Error: Trade direction is required");
            errors.push('Trade direction is required')
        }

        // Position Size Validation
        if (metrics.positionSize <= 0) {
            console.warn("❌ Validation Error: Position size must be greater than zero");
            errors.push('Position size must be greater than zero')
        }

        // If there are validation errors, show toast and stop submission
        if (errors.length > 0) {
            console.error("🚫 Validation Failed. Stopping trade submission.");
            errors.forEach(error => errorNotifications.validationError(error));
            setIsSubmitting(false);
            return
        }

        try {
            // Get authenticated user
            const { data: { user }, error: authError } = await supabase.auth.getUser();
            if (authError) {
                console.error("🚨 Auth error:", authError);
                authNotifications.loginRequired();
                navigate('/login');
                setIsSubmitting(false);
                return;
            }

            if (!user) {
                console.error("🚨 No authenticated user found");
                authNotifications.loginRequired();
                navigate('/login');
                setIsSubmitting(false);
                return;
            }

            console.log("📝 Preparing Trade Object");

            // Base trade data common to both systems
            const tradeData: TradeCreateData = {
                ticker: inputs.ticker,
                direction: inputs.direction as DIRECTIONS,
                asset_type: ASSET_TYPES.STOCK,
                entry_price: Number(inputs.entryPrice),
                total_shares: metrics.positionSize,
                total_cost: metrics.dollarExposure,
                stop_loss_price: metrics.fullStopPrice,
                strategy: inputs.strategy || 'None',
                setups: inputs.setups || [],
                atr: inputs.atr ? Number(inputs.atr) : undefined,
                lod: inputs.lowOfDay ? Number(inputs.lowOfDay) : undefined,
                hsm_fomo_ratio: positionMetrics.hsmFomoRatio,
                entry_notes: [entryNotes],
                applied_entry_tags: selectedEntryTags
            };

            await tradeService.createPlannedTrade({
                ...tradeData,
                status,
                user_id: user.id,
                portfolio_weight: metrics.portfolioWeight,
                remaining_shares: metrics.positionSize,
                open_risk: metrics.openRisk,
                last_price: Number(inputs.entryPrice),
                portfolio_impact: 0,
                trimmed_percentage: 0,
                initial_position_risk: Number(inputs.positionRisk),
                market_value: metrics.positionSize * Number(inputs.entryPrice),
                entry_datetime: new Date().toISOString(),
                unrealized_pnl: 0,
                unrealized_pnl_percentage: 0,
                risk_per_share: Math.abs(Number(inputs.entryPrice) - Number(metrics.fullStopPrice)),
                r_target_5: metrics.r_target_5,
                risk_reward_ratio: 0,
                initial_risk_amount: metrics.initialRiskAmount,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                realized_pnl: 0,
                realized_pnl_percentage: 0,
                action_types: status === TRADE_STATUS.OPEN ? ['BUY'] : ['PLAN'],
                action_datetimes: [new Date().toISOString()],
                action_shares: [metrics.positionSize],
                action_prices: [Number(inputs.entryPrice)],
                hsm_fomo_ratio: positionMetrics.hsmFomoRatio,
                ...(system === 'tiered' ? {
                    stop_loss_33_percent: (metrics as TieredRiskPositionMetrics).stop33,
                    stop_loss_66_percent: (metrics as TieredRiskPositionMetrics).stop66,
                } : {})
            });

            const price = Number(inputs.entryPrice);
            status === TRADE_STATUS.OPEN
                ? tradeNotifications.tradePlaced(inputs.ticker, price)
                : tradeNotifications.tradePlanned(inputs.ticker, price);
            clearForm();
            await loadPlannedTrades();
        } catch (error) {
            console.error('Error submitting trade:', error);
            errorNotifications.submitError('trade');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleAddToWatchlist = async (system: 'tiered' | 'single') => {
        if (!canPlaceTrade()) {
            errorNotifications.validationError('Please fill in all required fields');
            return;
        }

        try {
            // Your existing watchlist logic here

            tradeNotifications.addedToWatchlist(inputs.ticker, Number(inputs.entryPrice));
        } catch (error) {
            errorNotifications.submitError('watchlist item');
        }
    };

    const clearForm = () => {
        setInputs({
            ticker: '',
            entryPrice: '',
            atr: '',
            lowOfDay: '',
            positionRisk: '',
            direction: '',
            strategy: '',
            setups: [],
            assetType: '',
            entryNotes: '',
            currentCapital: '',
            commission: '0'
        });
    };

    const handlePlanTrade = () => {
        const currentSystem = slSystem === 'three-tiered' ? 'tiered' : 'single';
        handleSubmitTrade(currentSystem, TRADE_STATUS.PLANNED);
    };

    const handleExecutePlannedTrade = async (trade: Trade) => {
        try {
            await tradeService.updateTrade(trade.id!, {
                status: TRADE_STATUS.OPEN,
                entry_datetime: new Date().toISOString(),
                action_types: [...(trade.action_types || []), 'BUY'],
                action_datetimes: [...(trade.action_datetimes || []), new Date().toISOString()],
                action_shares: [...(trade.action_shares || []), trade.total_shares],
                action_prices: [...(trade.action_prices || []), trade.entry_price]
            });
            tradeNotifications.tradeExecuted(trade.ticker);
            await loadPlannedTrades();
        } catch (error) {
            console.error('Error executing planned trade:', error);
            errorNotifications.submitError('trade execution');
        }
    };

    const [plannedTrades, setPlannedTrades] = useState<Trade[]>([]);

    const loadPlannedTrades = async () => {
        try {
            const trades = await tradeService.getPlannedTrades();
            setPlannedTrades(trades);
        } catch (error) {
            console.error('Error loading planned trades:', error);
            errorNotifications.fetchError('planned trades');
        }
    };

    // Fetch planned trades on mount and when drawer opens
    useEffect(() => {
        loadPlannedTrades();
    }, []);

    useEffect(() => {
        if (showWatchlist) {
            loadPlannedTrades();
        }
    }, [showWatchlist]);

    // const handleLoadTrade = (trade: WatchlistTrade) => {
    //     navigate('/planner', {
    //         state: {
    //             ticker: trade.ticker,
    //             direction: trade.direction,
    //             entryPrice: trade.entry_price.toString(),
    //             atr: trade.atr.toString(),
    //             lowOfDay: trade.low_of_day.toString(),
    //             positionRisk: trade.position_risk.toString(),
    //             strategy: trade.strategy || '',
    //             setups: trade.setups || [],
    //             notes: trade.notes || ''
    //         }
    //     });
    //     setShowWatchlist(false); // Close the drawer after loading
    // };

    // const handleDeleteTrade = async (tradeId: string) => {
    //     try {
    //         await tradeService.deleteTrade(tradeId);
    //         tradeNotifications.tradeDeleted(tradeId);
    //         await loadPlannedTrades();
    //     } catch (error) {
    //         console.error('Error deleting trade:', error);
    //         errorNotifications.submitError('trade deletion');
    //     }
    // };

    // const formatDate = (dateString: string) => {
    //     return new Date(dateString).toLocaleDateString('en-US', {
    //         month: 'short',
    //         day: 'numeric'
    //     });
    // };

    // Add validation function
    const canPlaceTrade = (): boolean => {
        return (
            Boolean(inputs.ticker) &&
            Boolean(inputs.entryPrice) &&
            Boolean(inputs.direction) &&
            (Boolean(inputs.lowOfDay) || Boolean(inputs.atr)) &&
            parseFloat(inputs.positionRisk) > 0 &&
            parseFloat(inputs.currentCapital) > 0
        );
    };

    const [query, setQuery] = useState('');

    const filteredSetups = query === '' ? SETUPS : SETUPS.filter(setup =>
        setup.toLowerCase().includes(query.toLowerCase())
    );

    return (
        <div className="grid grid-cols-11 gap-6">
            {/* Header with improved Trade Plans button */}

            <div className="col-span-6">
                <div className="card bg-base-100 shadow-xl ounded-lg hover:shadow-lg hover:shadow-primary/10">
                    <div className="card-body p-4">
                        {/* Header */}
                        <div className="flex justify-between items-center border-b border-base-200 pb-4">
                            <div className="flex items-center gap-3">
                                <h2 className="text-2xl font-bold text-white-300">
                                    {t('tradeEntry.newTrade')}
                                </h2>
                                {/* <div className="badge badge-primary badge-lg bg-opacity-20 text-primary font-semibold">
                                    {t('tradeEntry.fields.fomoRatio')} {positionMetrics.hsmFomoRatio}
                                </div> */}
                            </div>
                            <div className="text-sm text-base-content/70 italic flex items-center gap-2">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                {t('tradeEntry.allFieldsRequired')}
                            </div>
                        </div>

                        {/* Form Content */}
                        <div className="mt-2">
                            {/* Quick Entry Fields */}
                            <div className="grid grid-cols-4 gap-3 mb-2">
                                <div className="form-control">
                                    <label className="label">
                                        <span className="label-text font-medium flex items-center gap-2">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                                            </svg>
                                            {t('tradeEntry.ticker')}
                                        </span>
                                    </label>
                                    <input
                                        type="text"
                                        className="input input-bordered input-md focus:input-primary uppercase
                                                    transition-all duration-200 ease-in-out
                                                    hover:shadow-md hover:border-primary/50
                                                    focus:shadow-lg focus:shadow-primary/20"
                                        value={inputs.ticker}
                                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleInputChange('ticker', e.target.value.toUpperCase())}
                                        onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                                            if (e.key === 'Enter') {
                                                handleTickerSubmit((e.target as HTMLInputElement).value.toUpperCase());
                                            }
                                        }}
                                        placeholder={t('tradeEntry.tickerPlaceholder')}
                                    />
                                </div>

                                <div className="form-control">
                                    <label className="label">
                                        <span className="label-text font-medium flex items-center gap-2">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                                            </svg>
                                            {t('tradeEntry.entryPrice')}
                                        </span>
                                    </label>
                                    <input
                                        type="number"
                                        className="input input-bordered input-md focus:input-primary
                                                    transition-all duration-200 ease-in-out
                                                    hover:shadow-md hover:border-primary/50
                                                    focus:shadow-lg focus:shadow-primary/20"
                                        value={inputs.entryPrice}
                                        onChange={e => handleInputChange('entryPrice', e.target.value)}
                                        placeholder={t('tradeEntry.enterPrice')}
                                    />
                                </div>

                                <div className="form-control">
                                    <label className="label">
                                        <span className="label-text font-medium flex items-center gap-2">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                            </svg>
                                            {t('tradeEntry.atr')}
                                        </span>
                                    </label>
                                    <input
                                        type="number"
                                        className="input input-bordered input-md focus:input-primary
                                                    transition-all duration-200 ease-in-out
                                                    hover:shadow-md hover:border-primary/50
                                                    focus:shadow-lg focus:shadow-primary/20"
                                        value={inputs.atr}
                                        onChange={e => handleInputChange('atr', e.target.value)}
                                        placeholder={t('tradeEntry.enterAtr')}
                                    />
                                </div>

                                <div className="form-control">
                                    <label className="label">
                                        <span className="label-text font-medium flex items-center gap-2">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 17h8m0 0v-8m0 8l-8-8-4 4-6 6" />
                                            </svg>
                                            {t('tradeEntry.lowOfDay')}
                                        </span>
                                    </label>
                                    <input
                                        type="number"
                                        className="input input-bordered input-md focus:input-primary
                                                    transition-all duration-200 ease-in-out
                                                    hover:shadow-md hover:border-primary/50
                                                    focus:shadow-lg focus:shadow-primary/20"
                                        value={inputs.lowOfDay}
                                        onChange={e => handleInputChange('lowOfDay', e.target.value)}
                                        placeholder={t('tradeEntry.enterLod')}
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-4 gap-3 mb-2">


                                <div className="form-control">
                                    <label className="label">
                                        <span className="label-text font-medium flex items-center gap-2">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                            </svg>
                                            {t('tradeEntry.positionRisk')}
                                        </span>
                                    </label>
                                    <input
                                        type="number"
                                        className="input input-bordered input-md focus:input-primary
                                                    transition-all duration-200 ease-in-out
                                                    hover:shadow-md hover:border-primary/50
                                                    focus:shadow-lg focus:shadow-primary/20"
                                        value={inputs.positionRisk}
                                        onChange={e => handleInputChange('positionRisk', e.target.value)}
                                        placeholder={t('tradeEntry.enterPositionRisk')}
                                        step="0.1"
                                    />
                                </div>

                                <div className="form-control">
                                    <label className="label">
                                        <span className="label-text font-medium flex items-center gap-2">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2m0 0V9a2 2 0 012-2h2a2 2 0 012 2" />
                                            </svg>
                                            {t('tradeEntry.dollarAtRisk')}
                                        </span>
                                    </label>
                                    <div className="input input-bordered text-rose-400 input-md bg-base-200 flex items-center justify-end font-mono text-right">
                                        ${(Number(inputs.positionRisk) / 100 * Number(inputs.currentCapital)).toFixed(2)}
                                    </div>
                                </div>

                                <div className="form-control">
                                    <label className="label">
                                        <span className="label-text font-medium flex items-center gap-2">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0v8m0-8l-8 8-4-4-6 6" />
                                            </svg>
                                            {t('tradeEntry.direction')}
                                        </span>
                                    </label>
                                    <div className="dropdown w-full">
                                        <div tabIndex={0} role="button" className="btn btn-md w-full bg-base-100 border border-base-300 hover:bg-base-200 hover:border-primary/50 text-left justify-start font-normal">
                                            {inputs.direction || t('tradeEntry..selectDirection')}
                                        </div>
                                        <ul tabIndex={0} className="dropdown-content menu bg-base-100 rounded-box z-[1] w-full p-2 shadow-lg border border-base-300">
                                            <li className="hover:bg-primary/10 rounded-lg transition-colors duration-200">
                                                <a onClick={() => handleInputChange('direction', DIRECTIONS.LONG)}>{t('tradeEntry.long')}</a>
                                            </li>
                                            <li className="hover:bg-primary/10 rounded-lg transition-colors duration-200">
                                                <a onClick={() => handleInputChange('direction', DIRECTIONS.SHORT)}>{t('tradeEntry.short')}</a>
                                            </li>
                                        </ul>
                                    </div>
                                </div>

                                <div className="form-control">
                                    <label className="label">
                                        <span className="label-text font-medium flex items-center gap-2">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                                            </svg>
                                            {t('tradeEntry.fomoRatio')}
                                        </span>
                                    </label>
                                    <div className={`input input-bordered input-md bg-base-200 flex items-center justify-end font-mono text-right ${positionMetrics.hsmFomoRatio > 50 ? 'text-rose-400' : ''}`}>
                                        {positionMetrics.hsmFomoRatio.toFixed(2)}%
                                    </div>
                                </div>
                            </div>

                            {/* Strategy, Setups, and Current Capital Row */}
                            <div className="grid grid-cols-4 gap-4">
                                {/* Account Balance */}
                                <div className="form-control col-span-1">
                                    <label className="label">
                                        <span className="label-text font-medium flex items-center gap-2">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                            </svg>
                                            {t('tradeEntry.accountBalance')}
                                        </span>
                                    </label>
                                    <input
                                        type="number"
                                        className="input input-bordered input-md focus:input-primary
                                                    transition-all duration-200 ease-in-out
                                                    hover:shadow-md hover:border-primary/50
                                                    focus:shadow-lg focus:shadow-primary/20
                                                    text-right font-mono"
                                        value={inputs.currentCapital}
                                        onChange={e => handleInputChange('currentCapital', e.target.value)}
                                        placeholder={t('tradeEntry.accountBalancePlaceholder')}
                                        step="0.01"
                                    />
                                </div>

                                {/* Strategy */}
                                {/* Strategy Combobox */}
                                <div className="form-control w-full">
                                    <label className="label">
                                        <span className="label-text font-medium flex items-center gap-2">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                                            </svg>
                                            {t('tradeEntry.strategy')}
                                        </span>
                                    </label>
                                    <Combobox value={inputs.strategy} onChange={(value) => handleInputChange('strategy', value)}>
                                        <div className="relative mt-1">
                                            <div className="relative w-full cursor-default overflow-hidden rounded-lg bg-base-100 text-left border border-base-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-opacity-75 focus-visible:ring-offset-2 focus-visible:ring-offset-primary sm:text-sm">
                                                <Combobox.Input
                                                    className="w-full border-none py-2 pl-3 pr-10 text-sm leading-5 bg-transparent focus:ring-0"
                                                    displayValue={(strategy: string) => strategy}
                                                    onChange={(event) => handleInputChange('strategy', event.target.value)}
                                                    placeholder={t('tradeEntry.selectStrategy')}
                                                />
                                                <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                                                    <ChevronUpDownIcon
                                                        className="h-5 w-5 text-gray-400"
                                                        aria-hidden="true"
                                                    />
                                                </Combobox.Button>
                                            </div>
                                            <Combobox.Options className="absolute mt-1 max-h-60 w-full overflow-auto rounded-md bg-base-100 py-1 text-base shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none sm:text-sm z-50">
                                                {Object.values(STRATEGIES).map((strategy) => (
                                                    <Combobox.Option
                                                        key={strategy}
                                                        value={strategy}
                                                        className={({ active }) =>
                                                            `relative cursor-default select-none py-2 pl-10 pr-4 ${active ? 'bg-primary/10 text-base-content' : 'text-base-content'
                                                            }`
                                                        }
                                                    >
                                                        {({ selected, active }) => (
                                                            <>
                                                                <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                    {strategy}
                                                                </span>
                                                                {selected ? (
                                                                    <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${active ? 'text-primary' : 'text-primary'}`}>
                                                                        <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                                    </span>
                                                                ) : null}
                                                            </>
                                                        )}
                                                    </Combobox.Option>
                                                ))}
                                            </Combobox.Options>
                                        </div>
                                    </Combobox>
                                </div>

                                {/* Setups */}
                                {/* Setups Multi-select Combobox */}
                                <div className="form-control w-full">
                                    <label className="label">
                                        <span className="label-text font-medium flex items-center gap-2">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                                            </svg>
                                            {t('tradeEntry.setups')}
                                        </span>
                                    </label>
                                    <Combobox
                                        value={inputs.setups}
                                        onChange={(values) => {
                                            handleInputChange('setups', values);
                                            setQuery(''); // Clear the query after selection
                                        }}
                                        multiple
                                    >
                                        {({ open, setOpen }) => (
                                            <div className="relative mt-1">
                                                <div className="relative w-full cursor-default overflow-hidden rounded-lg bg-base-100 text-left border border-base-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-opacity-75 focus-visible:ring-offset-2 focus-visible:ring-offset-primary sm:text-sm">
                                                    <Combobox.Input
                                                        className="w-full border-none py-2 pl-3 pr-10 text-sm leading-5 bg-transparent focus:ring-0"
                                                        onChange={(event) => {
                                                            setQuery(event.target.value);
                                                        }}
                                                        value={query}
                                                        placeholder={t('tradeEntry.searchSetups')}
                                                    />
                                                    <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                                                        <ChevronUpDownIcon
                                                            className="h-5 w-5 text-gray-400"
                                                            aria-hidden="true"
                                                        />
                                                    </Combobox.Button>
                                                </div>
                                                <Combobox.Options className="absolute mt-1 max-h-60 w-full overflow-auto rounded-md bg-base-100 py-1 text-base shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none sm:text-sm z-50">
                                                    {filteredSetups.map((setup) => (
                                                        <Combobox.Option
                                                            key={setup}
                                                            value={setup}
                                                            className={({ active }) =>
                                                                `relative cursor-default select-none py-2 pl-10 pr-4 ${active ? 'bg-primary/10 text-base-content' : 'text-base-content'
                                                                }`
                                                            }
                                                            onClick={() => {
                                                                setQuery('');
                                                                setOpen(false);
                                                            }}
                                                        >
                                                            {({ selected, active }) => (
                                                                <>
                                                                    <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                        {setup}
                                                                    </span>
                                                                    {selected ? (
                                                                        <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${active ? 'text-primary' : 'text-primary'}`}>
                                                                            <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                                        </span>
                                                                    ) : null}
                                                                </>
                                                            )}
                                                        </Combobox.Option>
                                                    ))}
                                                </Combobox.Options>
                                            </div>
                                        )}
                                    </Combobox>
                                    {/* Selected Setup Badges */}
                                    <div className="flex flex-wrap gap-2 mt-2">
                                        {inputs.setups.map((setup) => (
                                            <div key={setup} className="badge badge-primary gap-1">
                                                {setup}
                                                <button
                                                    onClick={() => {
                                                        const newSetups = inputs.setups.filter(s => s !== setup);
                                                        handleInputChange('setups', newSetups);
                                                    }}
                                                    className="btn btn-xs btn-ghost btn-circle"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            {/* Entry Notes and Tags Section */}
                            <div className="col-span-2 mt-8">
                                <div className="collapse collapse-arrow bg-base-200/50 hover:bg-base-200 transition-colors duration-200 rounded-xl shadow-sm">
                                    <input type="checkbox" className="peer" />
                                    <div className="collapse-title text-lg font-medium flex items-center gap-3 peer-checked:pb-2">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                                        </svg>
                                        <span className="flex-1">{t('tradeEntry.entryTagsAndNotes')}</span>
                                        <span className="text-sm font-normal text-base-content/70">{selectedEntryTags.length} {t('tradeEntry.tagsSelected')}</span>
                                    </div>
                                    <div className="collapse-content">
                                        <div className="space-y-6 pt-2">
                                            {/* Entry Tags */}
                                            <div className="card bg-base-100 shadow-sm">
                                                <div className="card-body p-4">
                                                    <TagsSection
                                                        category="entry"
                                                        title={t('tradeEntry.entryTags')}
                                                        tags={entryTags}
                                                        selectedTags={selectedEntryTags}
                                                        newTag={newEntryTag}
                                                        setNewTag={setNewEntryTag}
                                                        onToggleTag={(tag: string) => toggleTag(tag, 'entry')}
                                                        onAddCustomTag={(tag: string) => toggleTag(tag, 'entry')}
                                                        onDeleteTag={undefined}
                                                        isTagSelected={(category, tag) => isTagSelected(tag, category)}
                                                    />
                                                </div>
                                            </div>

                                            {/* Entry Notes */}
                                            <div className="card bg-base-100 shadow-sm">
                                                <div className="card-body p-4">
                                                    <div className="flex items-center justify-between mb-2">
                                                        <div className="font-medium text-base">{t('tradeEntry.entryNotes')}</div>
                                                        <div className="text-sm text-base-content/70">{entryNotes.length} {t('tradeEntry.characters')}</div>
                                                    </div>
                                                    <textarea
                                                        value={entryNotes}
                                                        onChange={(e) => setEntryNotes(e.target.value)}
                                                        placeholder={t('tradeEntry.addEntryNotes')}
                                                        className="textarea textarea-bordered w-full h-32 bg-base-100 focus:textarea-primary"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="card bg-base-100 shadow-xl ounded-lg hover:shadow-lg hover:shadow-primary/10">
                                <div className="card-body p-0 rounded-xl mt-5 overflow-hidden" style={{ height: '500px' }}>
                                    {inputs.ticker ? (
                                        <TradingViewWidget
                                            symbol={`${inputs.ticker}`}
                                            studies={[
                                                "STD;Average_True_Range",
                                                "STD;EMA"
                                            ]}
                                        />
                                    ) : (
                                        <div className="flex items-center justify-center h-full text-base-content/50">
                                            <p className="text-lg font-semibold text-center">{t('tradeEntry.chart.enterTicker')}</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="col-span-5">
                <div className="card bg-base-100 shadow-xl ounded-lg hover:shadow-lg hover:shadow-primary/10">
                    <div className="card-body p-4">
                        <SystemAccordion
                            system="tiered"
                            metrics={positionMetrics.tiered}
                            stopMethod={getStopMethod(parseFloat(inputs.entryPrice), parseFloat(inputs.atr), parseFloat(inputs.lowOfDay))}
                            onPlaceTrade={() => handleSubmitTrade('tiered')}
                            exposureForecast={tieredExposureForecast}
                            canPlaceTrade={canPlaceTrade()}
                            addToWatchlist={handlePlanTrade}
                        />
                        <SystemAccordion
                            system="single"
                            metrics={positionMetrics.single}
                            stopMethod={getStopMethod(parseFloat(inputs.entryPrice), parseFloat(inputs.atr), parseFloat(inputs.lowOfDay))}
                            onPlaceTrade={() => handleSubmitTrade('single')}
                            exposureForecast={singleExposureForecast}
                            canPlaceTrade={canPlaceTrade()}
                            addToWatchlist={handlePlanTrade}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default TradePlanner;
