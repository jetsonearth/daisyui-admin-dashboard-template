import React, { useEffect, useState, useCallback, Fragment } from 'react';
import { UTCTimestamp } from 'lightweight-charts';
import DatePicker from 'react-datepicker';
import "react-datepicker/dist/react-datepicker.css";
import { supabase } from '../../../../config/supabaseClient';
import { toast } from 'react-toastify';
import { Trade, TRADE_STATUS, DIRECTIONS, ASSET_TYPES, STRATEGIES, SETUPS } from '../../../../types';
import { MetricsService, metricsService } from '../../../../features/metrics/metricsService';
import { capitalService } from '../../../../services/capitalService';
import dayjs from 'dayjs';
import { marketDataService } from '../../../marketData/marketDataService';
import { TradeReplayChart } from '../../../../components/TradeReplayChart';
import { useDispatch, useSelector } from 'react-redux';
import { fetchOHLCVData, selectOHLCVData } from '../../../marketData/ohlcvSlice';
import { AppDispatch } from '../../../../app/store';
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from 'framer-motion';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { Tab } from '@headlessui/react';
import { ChevronUpDownIcon, CheckIcon } from '@heroicons/react/20/solid';
import { Combobox } from '@headlessui/react';
import {
    ArrowTrendingUpIcon, ArrowTrendingDownIcon, ArrowsPointingOutIcon,
    ChartBarIcon, ExclamationTriangleIcon, ShieldCheckIcon
} from '@heroicons/react/24/outline';
import MetricsCalculationProgress from '../../../../components/TradeMetrics/MetricsCalculationProgress';
import { ArrowPathIcon } from '@heroicons/react/24/outline';
import { Line } from 'react-chartjs-2';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
} from 'chart.js';
import annotationPlugin from 'chartjs-plugin-annotation';
import { Transition } from '@headlessui/react';
import DateTimePicker from '../../../../components/DateTimePicker'; // Import the new DateTimePicker component

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    annotationPlugin,
);

// Interfaces
interface MetricsState {
    mae: {
        price: number;
        r: number;
        dollars: number;
        ticks: number;
    };
    mfe: {
        price: number;
        r: number;
        dollars: number;
        ticks: number;
    };
    efficiency: {
        entry: number;
        exit: number;
        total: number;
    };
    atr: {
        dollars: number;
        r: number;
    };
    etd: {
        dollars: number;
        r: number;
        ticks: number;
    };
    rdt: {
        dollars: number;
        r: number;
        ticks: number;
    };
    rds: {
        dollars: number;
        r: number;
        ticks: number;
    };
    risk: {
        perShare: number;
        total: number;
    };
    realized: {
        target: number;
        gain: number;
        percentage: number;
        rrr: number;
    };
    price: {
        entry: number;     // First action price
        exit: number;      // Last action price
        avgCost: number;   // Average cost (for P&L)
        stopLoss: number;
    };
}

interface TradeMarker {
    timestamp: number;
    price: number;
    type: 'entry' | 'exit';
}

interface Action {
    type: 'BUY' | 'SELL';
    date: Date;
    shares: string;
    price: string;
}

interface TradeHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    onTradeAdded: () => void;
    onSave?: () => void;
    existingTrade?: Trade;
}

interface TradeDetails {
    ticker: string;
    direction: string;
    assetType: string;
    stopLossPrice: string;
    trailingStopLoss: string;
    actions: Action[];
    strategy: string;
    setups: string[];
}

// Initial States
const initialMetricsState: MetricsState = {
    mae: { price: 0, r: 0, dollars: 0, ticks: 0 },
    mfe: { price: 0, r: 0, dollars: 0, ticks: 0 },
    efficiency: { entry: 0, exit: 0, total: 0 },
    atr: { dollars: 0, r: 0 },
    etd: { dollars: 0, r: 0, ticks: 0 },
    rdt: { dollars: 0, r: 0, ticks: 0 },
    rds: { dollars: 0, r: 0, ticks: 0 },
    risk: { perShare: 0, total: 0 },
    realized: { target: 0, gain: 0, percentage: 0, rrr: 0 },
    price: { entry: 0, exit: 0, avgCost: 0, stopLoss: 0 }
};

const defaultTradeDetails: TradeDetails = {
    ticker: '',
    direction: DIRECTIONS.LONG,
    assetType: ASSET_TYPES.STOCK,
    stopLossPrice: '',
    trailingStopLoss: '',
    actions: [{
        type: 'BUY',
        date: new Date(),
        shares: '',
        price: ''
    }],
    strategy: '',
    setups: [],
};

// Helper Functions
const calculateEntryPrice = (actions: Action[]): number => {
    const buyActions = actions.filter(a => a.type === 'BUY');
    if (buyActions.length === 0) return 0;

    const totalShares = buyActions.reduce((sum, action) => sum + parseFloat(action.shares), 0);
    const weightedSum = buyActions.reduce((sum, action) =>
        sum + parseFloat(action.shares) * parseFloat(action.price), 0);

    return weightedSum / totalShares;
};

const calculateTotalShares = (actions: Action[]): number => {
    return actions.reduce((sum, action) => {
        const shares = parseFloat(action.shares);
        return action.type === 'BUY' ? sum + shares : sum - shares;
    }, 0);
};

const initializeTradeDetails = (existingTrade: Trade): TradeDetails => {
    // Construct actions from the separate arrays in Trade
    const actions = existingTrade.action_types?.map((type, index) => ({
        type: type as 'BUY' | 'SELL',
        date: new Date(existingTrade.action_datetimes?.[index] || Date.now()),
        shares: existingTrade.action_shares?.[index]?.toString() || '',
        price: existingTrade.action_prices?.[index]?.toString() || ''
    })) || [{
        type: 'BUY',
        date: new Date(),
        shares: '',
        price: ''
    }];

    // Initialize trade details from existing trade
    return {
        ticker: existingTrade.ticker || '',
        direction: existingTrade.direction || DIRECTIONS.LONG,
        assetType: existingTrade.asset_type || ASSET_TYPES.STOCK,
        stopLossPrice: existingTrade.stop_loss_price?.toString() || '',
        trailingStopLoss: existingTrade.trailing_stoploss?.toString() || '',
        actions,
        strategy: existingTrade.strategy || '',
        setups: existingTrade.setups || [],
    };
};

const convertActionsToChartFormat = (actions: Action[]) => {
    return actions.map(action => ({
        type: action.type,
        price: parseFloat(action.price),
        time: action.date.getTime() / 1000 as UTCTimestamp,
        shares: parseFloat(action.shares)
    }));
};

const AnimatedEfficiency: React.FC<{ value: number; label: string; icon?: React.ReactNode }> = ({ value, label, icon }) => {
    const count = useMotionValue(0);
    const rounded = useTransform(count, latest => (latest * 100).toFixed(2));

    useEffect(() => {
        const animation = animate(count, value, {
            duration: 1,
            ease: "easeOut",
            onComplete: () => {
                count.set(value);
            }
        });

        return animation.stop;
    }, [value]);

    const isPositive = value >= 0;
    const textColorClass = isPositive ? 'text-green-400' : 'text-red-400';

    return (
        <div className="bg-gray-800 p-6 rounded-xl shadow-lg">
            <div className="flex items-center gap-3 mb-3">
                {icon}
                <div className="text-sm text-gray-400">{label}</div>
            </div>
            <div className={`text-3xl font-bold ${textColorClass}`}>
                <motion.span>{rounded}</motion.span>%
            </div>
        </div>
    );
};

// Component Implementation
const TradeHistoryModal: React.FC<TradeHistoryModalProps> = ({ isOpen, onClose, onTradeAdded, onSave, existingTrade }) => {
    // Core state
    const [tradeDetails, setTradeDetails] = useState<TradeDetails>(
        existingTrade ? initializeTradeDetails(existingTrade) : defaultTradeDetails
    );

    // Get actual prices once
    const actualEntryPrice = existingTrade?.action_prices?.[0] || 0;
    const actualExitPrice = existingTrade?.action_prices?.[existingTrade.action_prices.length - 1] || 0;
    const stopLossPrice = existingTrade?.stop_loss_price || 0;
    const totalShares = existingTrade?.total_shares || 0;

    // console.log('Initializing metrics with existing trade:', {
    //     existingTrade,
    //     mae: existingTrade?.mae_price,
    //     mfe: existingTrade?.mfe_price,
    //     efficiency: {
    //         entry: existingTrade?.entry_efficiency,
    //         exit: existingTrade?.exit_efficiency,
    //         total: existingTrade?.total_efficiency
    //     }
    // });

    // Calculate risk per share based on entry and stop loss only
    const riskPerShare = actualEntryPrice && stopLossPrice ?
        Math.abs(actualEntryPrice - stopLossPrice) : 0;

    const [metrics, setMetrics] = useState<MetricsState>(
        existingTrade ? {
            ...initialMetricsState,
            efficiency: {
                entry: existingTrade.entry_efficiency || 0,
                exit: existingTrade.exit_efficiency || 0,
                total: existingTrade.total_efficiency || 0
            },
            mae: {
                price: existingTrade.mae_price || 0,
                r: existingTrade.mae_r || 0,
                dollars: existingTrade.mae_dollars || 0,
                ticks: existingTrade.mae_ticks || 0,
            },
            mfe: {
                price: existingTrade.mfe_price || 0,
                r: existingTrade.mfe_r || 0,
                dollars: existingTrade.mfe_dollars || 0,
                ticks: existingTrade.mfe_ticks || 0,
            },
            etd: {
                dollars: existingTrade.etd_dollars || 0,
                r: existingTrade.etd_r || 0,
                ticks: existingTrade.etd_ticks || 0,
            },
            rdt: {
                dollars: existingTrade.rdt_dollars || 0,
                r: existingTrade.rdt_r || 0,
                ticks: existingTrade.rdt_ticks || 0,
            },
            rds: {
                dollars: existingTrade.rds_dollars || 0,
                r: existingTrade.rds_r || 0,
                ticks: existingTrade.rds_ticks || 0,
            },
            realized: {
                target: existingTrade.r_target_5 || 0,
                gain: existingTrade.realized_pnl || 0,
                percentage: existingTrade.realized_pnl_percentage || 0,
                rrr: existingTrade.risk_reward_ratio || 0
            },
            price: {
                entry: actualEntryPrice,
                exit: actualExitPrice,
                avgCost: existingTrade.entry_price || 0,
                stopLoss: stopLossPrice
            },
            risk: {
                perShare: riskPerShare,
                total: riskPerShare * totalShares
            },
            atr: {
                // Available Trade Range = distance between MFE and MAE
                dollars: Math.abs(existingTrade.mfe_price - existingTrade.mae_price) * totalShares || 0,
                // Total R = MFE R + MAE R (absolute values)
                r: Math.abs(existingTrade.mfe_r || 0) + Math.abs(existingTrade.mae_r || 0)
            }
        } : initialMetricsState
    );
    const [referenceDateTime, setReferenceDateTime] = useState<Date | null>(null);
    const [showDollars, setShowDollars] = useState(true);
    const [calculationStage, setCalculationStage] = useState<'fetching' | 'calculating' | 'complete' | null>(null);
    const [showMetrics, setShowMetrics] = useState(false);
    const [calculatedMetrics, setCalculatedMetrics] = useState<MetricsState | null>(null);

    // State for metrics modal
    const [metricsModalProps, setMetricsModalProps] = useState<{
        ticker?: string;
        entryDate?: Date;
        exitDate?: Date;
        onPricesSubmit?: (minPrice: number, maxPrice: number) => void;
    }>({});

    useEffect(() => {
        if (existingTrade) {
            console.log('Setting metrics from existing trade:', existingTrade);
            setMetrics({
                ...initialMetricsState,
                efficiency: {
                    entry: existingTrade.entry_efficiency || 0,
                    exit: existingTrade.exit_efficiency || 0,
                    total: existingTrade.total_efficiency || 0
                },
                mae: {
                    price: existingTrade.mae_price || 0,
                    r: existingTrade.mae_r || 0,
                    dollars: existingTrade.mae_dollars || 0,
                    ticks: existingTrade.mae_ticks || 0,
                },
                mfe: {
                    price: existingTrade.mfe_price || 0,
                    r: existingTrade.mfe_r || 0,
                    dollars: existingTrade.mfe_dollars || 0,
                    ticks: existingTrade.mfe_ticks || 0,
                },
                etd: {
                    dollars: existingTrade.etd_dollars || 0,
                    r: existingTrade.etd_r || 0,
                    ticks: existingTrade.etd_ticks || 0,
                },
                rdt: {
                    dollars: existingTrade.rdt_dollars || 0,
                    r: existingTrade.rdt_r || 0,
                    ticks: existingTrade.rdt_ticks || 0,
                },
                rds: {
                    dollars: existingTrade.rds_dollars || 0,
                    r: existingTrade.rds_r || 0,
                    ticks: existingTrade.rds_ticks || 0,
                },
                realized: {
                    target: existingTrade.r_target_5 || 0,
                    gain: existingTrade.realized_pnl || 0,
                    percentage: existingTrade.realized_pnl_percentage || 0,
                    rrr: existingTrade.risk_reward_ratio || 0
                },
                price: {
                    entry: actualEntryPrice,
                    exit: actualExitPrice,
                    avgCost: existingTrade.entry_price || 0,
                    stopLoss: stopLossPrice
                },
                risk: {
                    perShare: Math.abs((existingTrade.entry_price || 0) - (existingTrade.stop_loss_price || 0)),
                    total: Math.abs((existingTrade.entry_price || 0) - (existingTrade.stop_loss_price || 0)) * (existingTrade.total_shares || 0)
                },
                atr: {
                    dollars: Math.abs((existingTrade.mfe_price || 0) - (existingTrade.mae_price || 0)) * (existingTrade.total_shares || 0),
                    r: Math.abs((existingTrade.mfe_r || 0)) + Math.abs((existingTrade.mae_r || 0))
                }
            });
        }
    }, [existingTrade]);

    // useEffect(() => {
    //     console.log('Initial Metrics State:', metrics);
    //     console.log('Existing Trade:', existingTrade);
    // }, []);

    // UI state
    const [notes, setNotes] = useState(existingTrade?.notes || '');
    const [mistakes, setMistakes] = useState(existingTrade?.mistakes || '');
    const [loading, setLoading] = useState(false);
    const [isLoadingChart, setIsLoadingChart] = useState(false);
    const [chartData, setChartData] = useState<any[]>([]);
    const [strategyQuery, setStrategyQuery] = useState('');
    const [setupsQuery, setSetupsQuery] = useState('');

    // Redux with proper typing
    const dispatch: AppDispatch = useDispatch();
    const ohlcvState = useSelector((state: any) =>
        selectOHLCVData(state, existingTrade?.id || '')
    );

    // Computed values
    const filteredStrategies = strategyQuery === ''
        ? Object.values(STRATEGIES)
        : Object.values(STRATEGIES).filter((strategy) =>
            strategy.toLowerCase().includes(strategyQuery.toLowerCase())
        );

    const filteredSetups = setupsQuery === ''
        ? Object.values(SETUPS)
        : Object.values(SETUPS).filter((setup) =>
            setup.toLowerCase().includes(setupsQuery.toLowerCase())
        );

    // Effects
    useEffect(() => {
        if (existingTrade && isOpen) {
            setTradeDetails(initializeTradeDetails(existingTrade));
        }
    }, [existingTrade?.id, isOpen]);

    useEffect(() => {
        if (!isOpen || !existingTrade?.id || !existingTrade.ticker || !existingTrade.entry_datetime) {
            return;
        }

        if (ohlcvState?.data && ohlcvState.lastUpdated &&
            Date.now() - ohlcvState.lastUpdated < 5 * 60 * 1000) {
            setChartData(ohlcvState.data);
            return;
        }

        const entryDate = new Date(existingTrade.entry_datetime);
        const exitDate = existingTrade.exit_datetime
            ? new Date(existingTrade.exit_datetime)
            : new Date();

        void dispatch(fetchOHLCVData({
            ticker: existingTrade.ticker,
            startTime: entryDate,
            endTime: exitDate,
            tradeId: existingTrade.id
        }));
    }, [existingTrade?.id, isOpen, dispatch]);

    useEffect(() => {
        setIsLoadingChart(ohlcvState?.loading || false);
        if (ohlcvState?.data && isOpen) {
            setChartData(ohlcvState.data);
        }
    }, [ohlcvState?.data, ohlcvState?.loading, isOpen]);

    // Handlers
    const handleDeleteTrade = async () => {
        if (!existingTrade) return;

        try {
            // First reverse the capital impact
            await metricsService.handleTradeDelete(existingTrade);

            // Then delete the trade from database
            const { error } = await supabase
                .from('trades')
                .delete()
                .eq('id', existingTrade.id);

            if (error) throw error;

            toast.success('Trade deleted successfully');
            onClose();
            onTradeAdded();
        } catch (error) {
            console.error('Error deleting trade:', error);
            toast.error('Failed to delete trade');
        }
    };

    const addAction = () => {
        const newAction: Action = {
            type: 'BUY',
            date: referenceDateTime || new Date(),
            shares: '',
            price: ''
        };

        const updatedActions = [...tradeDetails.actions, newAction];
        setTradeDetails({ ...tradeDetails, actions: updatedActions });

        if (updatedActions.length === 1) {
            setReferenceDateTime(newAction.date);
        }
    };

    const handleActionChange = (index: number, field: keyof Action, value: any) => {
        const updatedActions = [...tradeDetails.actions];
        const action = { ...updatedActions[index] };

        if (field === 'date') {
            action[field] = new Date(value);
            setReferenceDateTime(action.date);  // Always update reference time when any date changes
        } else {
            action[field] = value;
        }

        updatedActions[index] = action;
        setTradeDetails({ ...tradeDetails, actions: updatedActions });
    };

    const toggleActionType = (index: number) => {
        setTradeDetails(prev => ({
            ...prev,
            actions: prev.actions.map((action, i) =>
                i === index
                    ? { ...action, type: action.type === 'BUY' ? 'SELL' : 'BUY' }
                    : action
            )
        }));
    };

    const removeAction = (index: number) => {
        setTradeDetails(prev => ({
            ...prev,
            actions: prev.actions.filter((_, i) => i !== index)
        }));
    };

    const calculateMetrics = async (
        tradeDetails: TradeDetails,
        entryPrice: number, // This is now the opening price
        avgCost: number, // This is the average cost
        exitPrice: number | null,
        totalShares: number,
        remainingShares: number
    ): Promise<MetricsState> => {
        const newMetrics = { ...initialMetricsState };
        const isLongTrade = tradeDetails.direction === DIRECTIONS.LONG;

        try {
            if (!exitPrice) return newMetrics;

            setCalculationStage('fetching');
            const entryDate = new Date(tradeDetails.actions[0].date);
            const exitDate = exitPrice
                ? new Date(tradeDetails.actions[tradeDetails.actions.length - 1].date)  // Use actual exit date if closed
                : new Date();  // Use current date if still open    

            // Show TradingView chart and wait for user input
            setShowMetrics(true);

            // Create a promise that will resolve when the user submits prices
            return new Promise((resolve) => {
                setMetricsModalProps({
                    ticker: tradeDetails.ticker,
                    entryDate,
                    exitDate,
                    onPricesSubmit: async (minPrice: number, maxPrice: number) => {
                        if (minPrice === 0 && maxPrice === 0) {
                            setCalculationStage(null);
                            resolve(newMetrics);
                            return;
                        }

                        setCalculationStage('calculating');
                        const riskPerShare = Math.abs(entryPrice - parseFloat(tradeDetails.stopLossPrice));

                        // Set prices
                        newMetrics.price = {
                            entry: entryPrice,
                            exit: exitPrice,
                            avgCost: avgCost, // Average cost from trades
                            stopLoss: parseFloat(tradeDetails.stopLossPrice)
                        };

                        // Calculate risk
                        newMetrics.risk = {
                            perShare: riskPerShare,
                            total: riskPerShare * totalShares
                        };

                        if (isLongTrade) {
                            // Long trade calculations
                            calculateLongTradeMetrics(newMetrics, {
                                entryPrice,
                                exitPrice,
                                minPrice,
                                maxPrice,
                                totalShares,
                                riskPerShare
                            });

                            // Calculate ATR using effective prices for longs
                            const availableRange = Math.abs(newMetrics.mfe.price - newMetrics.mae.price);
                            newMetrics.atr = {
                                dollars: availableRange * totalShares,
                                r: availableRange / riskPerShare
                            };
                        } else {
                            // Short trade calculations
                            calculateShortTradeMetrics(newMetrics, {
                                entryPrice,
                                exitPrice,
                                minPrice,
                                maxPrice,
                                totalShares,
                                riskPerShare
                            });

                            // Calculate ATR using effective prices for shorts
                            const availableRange = Math.abs(newMetrics.mfe.price - newMetrics.mae.price);
                            newMetrics.atr = {
                                dollars: availableRange * totalShares,
                                r: availableRange / riskPerShare
                            };
                        }

                        setShowMetrics(false); // Close the modal immediately
                        setCalculationStage(null);
                        resolve(newMetrics);
                    }
                });
            });

        } catch (error) {
            console.error('Error calculating metrics:', error);
            setCalculationStage(null);
            return newMetrics;
        }
    };

    const calculateLongTradeMetrics = (
        metrics: MetricsState,
        params: {
            entryPrice: number;
            exitPrice: number;
            minPrice: number;
            maxPrice: number;
            totalShares: number;
            riskPerShare: number;
        }
    ) => {
        const { entryPrice, exitPrice, minPrice, maxPrice, totalShares, riskPerShare } = params;

        // MAE calculations - use stop loss if price went below it
        const stopLossPrice = parseFloat(tradeDetails.stopLossPrice);
        const effectiveMinPrice = stopLossPrice && minPrice < stopLossPrice
            ? stopLossPrice  // If price went below stop loss, use stop loss as MAE
            : minPrice;     // Otherwise use actual lowest price

        const maeDiff = Math.max(0, entryPrice - effectiveMinPrice);
        metrics.mae = {
            price: effectiveMinPrice,
            r: maeDiff / riskPerShare,
            dollars: maeDiff * totalShares,
        };

        // MFE calculations - no capping for profit potential
        const mfeDiff = Math.max(0, maxPrice - entryPrice);
        metrics.mfe = {
            price: maxPrice,
            r: mfeDiff / riskPerShare,
            dollars: mfeDiff * totalShares,
        };

        // ETD calculations - no capping, want to see full potential missed
        const etdDiff = Math.max(0, maxPrice - exitPrice);
        metrics.etd = {
            dollars: etdDiff * totalShares,
            r: etdDiff / riskPerShare,
        };

        // RDT calculations - no capping for target potential
        const target = entryPrice + (5 * riskPerShare);
        const rdtDiff = target - maxPrice;
        metrics.rdt = {
            dollars: rdtDiff * totalShares,
            r: rdtDiff / riskPerShare,
        };

        // RDS calculations - use effective min price since it's risk-related
        const rdsDiff = Math.max(0, effectiveMinPrice - stopLossPrice);
        metrics.rds = {
            dollars: rdsDiff * totalShares,
            r: rdsDiff / riskPerShare,
        };

        // Efficiency calculations
        metrics.efficiency = {
            entry: (maxPrice - entryPrice) / (maxPrice - effectiveMinPrice),
            exit: 1 - (maxPrice - exitPrice) / (maxPrice - effectiveMinPrice),
            total: (exitPrice - entryPrice) / (maxPrice - effectiveMinPrice)
        };

        // Realized gain calculations
        const realizedDiff = exitPrice - entryPrice;
        metrics.realized = {
            target: target,
            gain: realizedDiff * totalShares,
            percentage: (realizedDiff / entryPrice) * 100,
            rrr: realizedDiff / riskPerShare
        };
    };

    const calculateShortTradeMetrics = (
        metrics: MetricsState,
        params: {
            entryPrice: number;
            exitPrice: number;
            minPrice: number;
            maxPrice: number;
            totalShares: number;
            riskPerShare: number;
        }
    ) => {
        const { entryPrice, exitPrice, minPrice, maxPrice, totalShares, riskPerShare } = params;

        // For short trades, stop loss is our ceiling
        const stopLossPrice = parseFloat(tradeDetails.stopLossPrice);
        const effectiveMaxPrice = stopLossPrice && maxPrice > stopLossPrice
            ? stopLossPrice  // If price went above stop loss, use stop loss as MAE
            : maxPrice;     // Otherwise use actual highest price

        // MAE calculations - use stop loss if price went above it
        const maeDiff = Math.max(0, effectiveMaxPrice - entryPrice);
        metrics.mae = {
            price: effectiveMaxPrice,
            r: maeDiff / riskPerShare,
            dollars: maeDiff * totalShares,
        };

        // MFE calculations
        const mfeDiff = Math.max(0, entryPrice - minPrice);
        metrics.mfe = {
            price: minPrice,
            r: mfeDiff / riskPerShare,
            dollars: mfeDiff * totalShares,
        };

        // ETD calculations for shorts
        const etdDiff = Math.max(0, exitPrice - minPrice);
        metrics.etd = {
            dollars: etdDiff * totalShares,
            r: etdDiff / riskPerShare,
        };

        // RDT calculations for shorts (5R target)
        const target = entryPrice - (5 * riskPerShare);
        const rdtDiff = minPrice - target;
        metrics.rdt = {
            dollars: rdtDiff * totalShares,
            r: rdtDiff / riskPerShare,
        };

        // RDS calculations for shorts
        const rdsDiff = Math.max(0, parseFloat(tradeDetails.stopLossPrice) - effectiveMaxPrice);
        metrics.rds = {
            dollars: rdsDiff * totalShares,
            r: rdsDiff / riskPerShare,
        };

        // Efficiency calculations for short trades
        metrics.efficiency = {
            entry: 1 - (entryPrice - minPrice) / (effectiveMaxPrice - minPrice),  // How much of the move we captured from entry
            exit: (exitPrice - minPrice) / (effectiveMaxPrice - minPrice),  // How much we captured to exit
            total: (entryPrice - exitPrice) / (effectiveMaxPrice - minPrice)  // Total efficiency of the trade
        };

        // Realized gain calculations for shorts
        const realizedDiff = entryPrice - exitPrice;
        metrics.realized = {
            target: target,
            gain: realizedDiff * totalShares,
            percentage: (realizedDiff / entryPrice) * 100,
            rrr: realizedDiff / riskPerShare
        };
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setCalculationStage('calculating');

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                toast.error('Please log in to add trades');
                return;
            }

            // Calculate base trade values
            const { totalShares, remainingShares, entryPrice, exitPrice, avgCost, totalCost, trimmedPercentage } = calculateTradeBaseValues(tradeDetails.actions);

            // Calculate metrics
            const metrics = await calculateMetrics(
                tradeDetails,
                entryPrice,
                avgCost,
                exitPrice,
                totalShares,
                remainingShares
            );

            // Update metrics state before saving to database
            const updatedMetrics = {
                efficiency: {
                    entry: metrics.efficiency?.entry || 0,
                    exit: metrics.efficiency?.exit || 0,
                    total: metrics.efficiency?.total || 0
                },
                mae: metrics.mae || { price: 0, r: 0, dollars: 0, ticks: 0 },
                mfe: metrics.mfe || { price: 0, r: 0, dollars: 0, ticks: 0 },
                etd: metrics.etd || { dollars: 0, r: 0, ticks: 0 },
                rdt: metrics.rdt || { dollars: 0, r: 0, ticks: 0 },
                rds: metrics.rds || { dollars: 0, r: 0, ticks: 0 },
                realized: metrics.realized || { target: 0, gain: 0, percentage: 0, rrr: 0 },
                price: metrics.price || { entry: 0, exit: 0, avgCost: 0, stopLoss: 0 },
                risk: metrics.risk || { perShare: 0, total: 0 },
                atr: metrics.atr || { dollars: 0, r: 0 }
            };

            setMetrics(updatedMetrics);

            const updatedTrade = {
                ticker: tradeDetails.ticker,
                direction: tradeDetails.direction,
                asset_type: tradeDetails.assetType,
                stop_loss_price: tradeDetails.stopLossPrice,
                trailing_stoploss: tradeDetails.trailingStopLoss || null,
                strategy: tradeDetails.strategy || null,
                setups: tradeDetails.setups.length > 0 ? tradeDetails.setups : null,
                user_id: (await supabase.auth.getUser()).data.user?.id,
                created_at: new Date().toISOString(),
                entry_datetime: tradeDetails.actions[0].date.toISOString(),
                exit_datetime: tradeDetails.actions[tradeDetails.actions.length - 1].date.toISOString(),
                entry_price: avgCost,
                total_shares: totalShares,
                total_cost: avgCost * totalShares,
                remaining_shares: remainingShares,
                trimmed_percentage: trimmedPercentage,
                status: remainingShares > 0 ? TRADE_STATUS.OPEN : TRADE_STATUS.CLOSED,
                risk_per_share: Math.abs(entryPrice - parseFloat(tradeDetails.stopLossPrice)),

                // Calculate holding period in days
                holding_period: exitPrice ?
                    Math.ceil((tradeDetails.actions[tradeDetails.actions.length - 1].date.getTime() -
                        tradeDetails.actions[0].date.getTime()) / (1000 * 60 * 60 * 24)) : 0,

                // Metrics from calculation
                mae_price: updatedMetrics.mae.price,
                mae_ticks: updatedMetrics.mae.ticks,
                mae_r: updatedMetrics.mae.r,
                mae_dollars: updatedMetrics.mae.dollars,

                mfe_price: updatedMetrics.mfe.price,
                mfe_ticks: updatedMetrics.mfe.ticks,
                mfe_r: updatedMetrics.mfe.r,
                mfe_dollars: updatedMetrics.mfe.dollars,

                // atr_dollars: metrics.atr.dollars,
                // atr_ticks: metrics.atr.ticks,
                // atr_r: metrics.atr.r,

                entry_efficiency: updatedMetrics.efficiency.entry,
                exit_efficiency: updatedMetrics.efficiency.exit,
                total_efficiency: updatedMetrics.efficiency.total,

                rdt_dollars: updatedMetrics.rdt.dollars,
                rdt_ticks: updatedMetrics.rdt.ticks,
                rdt_r: updatedMetrics.rdt.r,

                rds_dollars: updatedMetrics.rds.dollars,
                rds_ticks: updatedMetrics.rds.ticks,
                rds_r: updatedMetrics.rds.r,

                etd_dollars: updatedMetrics.etd.dollars,
                etd_ticks: updatedMetrics.etd.ticks,
                etd_r: updatedMetrics.etd.r,

                r_target_5: updatedMetrics.realized.target,
                realized_pnl: updatedMetrics.realized.gain,
                realized_pnl_percentage: updatedMetrics.realized.percentage,
                risk_reward_ratio: updatedMetrics.realized.rrr,

                notes,
                mistakes,

                action_types: tradeDetails.actions.map(a => a.type),
                action_datetimes: tradeDetails.actions.map(a => a.date.toISOString()),
                action_prices: tradeDetails.actions.map(a => parseFloat(a.price)),
                action_shares: tradeDetails.actions.map(a => parseFloat(a.shares))
            };

            let result: any;
            // Save to database
            if (existingTrade) {
                // console.log('Existing Trade ID:', existingTrade.id);
                // console.log('Full Existing Trade:', JSON.stringify(existingTrade, null, 2));

                console.log("Trade to be upserted: ", updatedTrade);
                const { data, error } = await supabase
                    .from('trades')
                    .update(updatedTrade)
                    .eq('id', existingTrade.id)
                    .eq('user_id', (await supabase.auth.getUser()).data.user?.id)
                    .select();

                if (error) {
                    console.error('Update Error:', error);
                    console.error('Error Details:', error.details);
                    console.error('Error Hint:', error.hint);
                    console.error('Error Message:', error.message);
                    console.log('Attempted Update Record:', JSON.stringify(updatedTrade, null, 2));
                    throw error;
                }
                result = data;

                // Recalculate metrics after modifying an existing trade
                await metricsService.handleTradeModification((await supabase.auth.getUser()).data.user?.id, result[0]);

                toast.success('Trade updated successfully!');
            } else {
                console.log('Creating new trade record...');
                console.log('Trade Record to Insert:', JSON.stringify(updatedTrade, null, 2));
                const { data, error } = await supabase
                    .from('trades')
                    .insert(updatedTrade)
                    .select();

                if (error) {
                    console.error('Insert Error:', error);
                    console.error('Error Details:', error.details);
                    console.error('Error Hint:', error.hint);
                    console.error('Error Message:', error.message);
                    console.log('Attempted Insert Record:', JSON.stringify(updatedTrade, null, 2));
                    throw error;
                }
                result = data;
                toast.success('Trade added successfully!');
            }

            // Handle capital changes for historical trades
            if (result[0].status === TRADE_STATUS.CLOSED) {
                console.log('Handling capital changes for closed trade:', result[0]);
                await capitalService.handleRealizedPnL(result[0]);
            }

            // And for the metrics update when trade is closed:
            if (remainingShares === 0) {
                console.log('----------- Computing metrics after trade closure! -----------');

                const { data: { user }, error: userError } = await supabase.auth.getUser();
                if (userError || !user) {
                    throw new Error('User not authenticated');
                }

                const allTrades = await metricsService.fetchTrades();
                const closedTrades = allTrades.filter(t => t.status === TRADE_STATUS.CLOSED);

                if (closedTrades.length > 0) {
                    // Calculate and update metrics
                    const performanceMetrics = await metricsService.calculateTradePerformanceMetrics(closedTrades);
                    console.log('Performance Metrics:', performanceMetrics);

                    const combinedMetrics = {
                        ...performanceMetrics,
                        currentStreak: performanceMetrics.currentStreak,
                        longestWinStreak: performanceMetrics.longestWinStreak,
                        longestLossStreak: performanceMetrics.longestLossStreak
                    };

                    await metricsService.upsertPerformanceMetrics(user.id, combinedMetrics);
                }

                // Update trade list but don't close modal
                onTradeAdded?.();
                return;
            }

            // For non-closed trades, update list and close modal
            onTradeAdded?.();
            onClose();
        } catch (error) {
            console.error('Error submitting trade:', error);
            toast.error(existingTrade ? 'Failed to update trade' : 'Failed to add trade');
            setCalculationStage(null);
            setShowMetrics(false);
        } finally {
            setLoading(false);
        }
    };

    const calculateTradeBaseValues = (actions: Action[]) => {
        let totalShares = 0;
        let remainingShares = 0;
        let totalCost = 0;
        let entryPrice = 0; // New variable for the opening price
        let avgCost = 0; // Renamed from entryPrice to avgCost
        let trimmedPercentage = 0;
        let exitPrice = null;
    
        for (const action of actions) {
            const shares = parseFloat(action.shares);
            const price = parseFloat(action.price);
    
            if (action.type === 'BUY') {
                totalShares += shares;
                remainingShares += shares;
                totalCost += shares * price;
                if (totalShares > 0) {
                    avgCost = totalCost / totalShares; // Calculate average cost
                    if (entryPrice === 0) {
                        entryPrice = price; // Set opening price only once
                    }
                }
            } else {
                remainingShares -= shares;
                trimmedPercentage = (remainingShares / totalShares) * 100;
                if (remainingShares === 0) {
                    exitPrice = price;
                }
            }
        }
    
        return {
            totalShares,
            remainingShares,
            entryPrice, // Return the opening price
            exitPrice,
            avgCost, // Return the average cost
            totalCost,
            trimmedPercentage
        };
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4"
                >
                    <motion.div
                        initial={{ scale: 0.95 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0.95 }}
                        className="relative w-[1800px] h-[1200px] bg-base-100 rounded-lg shadow-xl"
                    >
                        <Tab.Group>
                            {/* Modal Header */}
                            <div className="bg-base-100 border-b border-base-200 px-6 py-4">
                                <div className="flex justify-between items-center">
                                    <h2 className="text-xl font-bold text-base-content">Trade History</h2>
                                    <button onClick={onClose} className="btn btn-ghost btn-sm">
                                        <XMarkIcon className="h-5 w-5" />
                                    </button>
                                </div>

                                {/* Tabs */}
                                <Tab.List className="flex space-x-4 mt-4">
                                    <Tab
                                        className={({ selected }) =>
                                            `px-4 py-2 rounded-lg transition-colors duration-200 ${selected ? 'bg-primary text-primary-content' : 'hover:bg-base-200'
                                            }`
                                        }
                                    >
                                        Details
                                    </Tab>
                                    <Tab
                                        className={({ selected }) =>
                                            `px-4 py-2 rounded-lg transition-colors duration-200 ${selected ? 'bg-primary text-primary-content' : 'hover:bg-base-200'
                                            }`
                                        }
                                    >
                                        Notes & Mistakes
                                    </Tab>
                                </Tab.List>
                            </div>

                            {/* Modal Content */}
                            <div className="p-6">
                                <Tab.Panels>
                                    <Tab.Panel>
                                        <div className="grid grid-cols-2 gap-8">
                                            {/* Left Column - Trade Details */}
                                            <div className="space-y-6">
                                                <div className="grid grid-cols-2 gap-4">
                                                    {/* Trade Details Fields */}
                                                    <div>
                                                        <label className="label">Ticker</label>
                                                        <input
                                                            type="text"
                                                            className="input input-bordered w-full bg-base-200"
                                                            value={tradeDetails.ticker}
                                                            onChange={e => setTradeDetails(prev => ({ ...prev, ticker: e.target.value.toUpperCase() }))}
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="label">Asset Type</label>
                                                        <select
                                                            className="select select-bordered w-full bg-base-200"
                                                            value={tradeDetails.assetType}
                                                            onChange={e => setTradeDetails(prev => ({ ...prev, assetType: e.target.value }))}
                                                        >
                                                            <option value={ASSET_TYPES.STOCK}>Stock</option>
                                                            <option value={ASSET_TYPES.OPTION}>Option</option>
                                                            <option value={ASSET_TYPES.CRYPTO}>Crypto</option>
                                                            <option value={ASSET_TYPES.FOREX}>Forex</option>
                                                        </select>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-3 gap-4">
                                                    <div>
                                                        <label className="label">Initial SL</label>
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            className="input input-bordered w-full bg-base-200"
                                                            value={tradeDetails.stopLossPrice}
                                                            onChange={e => setTradeDetails(prev => ({ ...prev, stopLossPrice: e.target.value }))}
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="label">Trailing SL</label>
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            className="input input-bordered w-full bg-base-200"
                                                            value={tradeDetails.trailingStopLoss}
                                                            onChange={e => setTradeDetails(prev => ({ ...prev, trailingStopLoss: e.target.value }))}
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="label">Direction</label>
                                                        <button
                                                            className={`btn w-full ${tradeDetails.direction === DIRECTIONS.LONG ? 'btn-info' : 'btn-error'}`}
                                                            onClick={() => setTradeDetails(prev => ({
                                                                ...prev,
                                                                direction: prev.direction === DIRECTIONS.LONG ? DIRECTIONS.SHORT : DIRECTIONS.LONG
                                                            }))}
                                                        >
                                                            {tradeDetails.direction}
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-2 gap-4">
                                                    <div>
                                                        <label className="label">Strategy</label>
                                                        <Combobox
                                                            value={tradeDetails.strategy}
                                                            onChange={(value) => setTradeDetails(prev => ({ ...prev, strategy: value }))}
                                                        >
                                                            <div className="relative">
                                                                <div className="relative w-full cursor-default overflow-hidden rounded-lg bg-base-200/50 backdrop-blur-sm transition-all duration-200 hover:bg-base-200">
                                                                    <div className="flex items-center">
                                                                        <Combobox.Input
                                                                            className="w-full border-none py-3 pl-4 pr-10 text-sm bg-transparent focus:ring-0 font-medium"
                                                                            onChange={(event) => setStrategyQuery(event.target.value)}
                                                                            displayValue={(strategy: string) => strategy}
                                                                            placeholder="Select strategy..."
                                                                        />
                                                                        <div className="absolute inset-y-0 right-0 flex items-center gap-2 pr-3">
                                                                            {tradeDetails.strategy && (
                                                                                <button
                                                                                    onClick={(e) => {
                                                                                        e.preventDefault();
                                                                                        e.stopPropagation();
                                                                                        setTradeDetails(prev => ({ ...prev, strategy: '' }));
                                                                                    }}
                                                                                    className="p-1 hover:bg-base-300 rounded-md transition-colors"
                                                                                >
                                                                                    <XMarkIcon className="h-4 w-4 text-base-content/70" />
                                                                                </button>
                                                                            )}
                                                                            <ChevronUpDownIcon
                                                                                className="h-5 w-5 text-base-content/50"
                                                                                aria-hidden="true"
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                <Transition
                                                                    as={Fragment}
                                                                    leave="transition ease-in duration-100"
                                                                    leaveFrom="opacity-100"
                                                                    leaveTo="opacity-0"
                                                                    afterLeave={() => setStrategyQuery('')}
                                                                >
                                                                    <Combobox.Options className="absolute mt-1 max-h-60 w-full overflow-auto rounded-lg bg-base-200/50 backdrop-blur-sm py-1 text-base shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none sm:text-sm z-50">
                                                                        {filteredStrategies.length === 0 && strategyQuery !== '' ? (
                                                                            <div className="relative cursor-default select-none px-4 py-2 text-base-content/70">
                                                                                Nothing found.
                                                                            </div>
                                                                        ) : (
                                                                            filteredStrategies.map((strategy) => (
                                                                                <Combobox.Option
                                                                                    key={strategy}
                                                                                    value={strategy}
                                                                                    className={({ active }) =>
                                                                                        `relative cursor-default select-none py-2 pl-10 pr-4 ${
                                                                                            active ? 'bg-primary text-primary-content' : 'text-base-content'
                                                                                        }`
                                                                                    }
                                                                                >
                                                                                    {({ selected, active }) => (
                                                                                        <>
                                                                                            <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                                                {strategy}
                                                                                            </span>
                                                                                            {selected ? (
                                                                                                <span
                                                                                                    className={`absolute inset-y-0 left-0 flex items-center pl-3 ${
                                                                                                        active ? 'text-primary-content' : 'text-primary'
                                                                                                    }`}
                                                                                                >
                                                                                                    <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                                                                </span>
                                                                                            ) : null}
                                                                                        </>
                                                                                    )}
                                                                                </Combobox.Option>
                                                                            ))
                                                                        )}
                                                                    </Combobox.Options>
                                                                </Transition>
                                                            </div>
                                                        </Combobox>
                                                    </div>
                                                    <div>
                                                        <label className="label">Setups</label>
                                                        <Combobox
                                                            value=""
                                                            onChange={(value) => {
                                                                if (!tradeDetails.setups.includes(value)) {
                                                                    setTradeDetails(prev => ({
                                                                        ...prev,
                                                                        setups: [...prev.setups, value]
                                                                    }));
                                                                }
                                                                setSetupsQuery('');
                                                            }}
                                                        >
                                                            <div className="relative">
                                                                <div className="relative w-full cursor-default overflow-hidden rounded-lg bg-base-200/50 backdrop-blur-sm transition-all duration-200 hover:bg-base-200">
                                                                    <div className="flex items-center">
                                                                        <Combobox.Input
                                                                            className="w-full border-none py-3 pl-4 pr-10 text-sm bg-transparent focus:ring-0 font-medium"
                                                                            onChange={(event) => setSetupsQuery(event.target.value)}
                                                                            displayValue={() => setupsQuery}
                                                                            placeholder="Search setups..."
                                                                        />
                                                                        <div className="absolute inset-y-0 right-0 flex items-center pr-3">
                                                                            <ChevronUpDownIcon
                                                                                className="h-5 w-5 text-base-content/50"
                                                                                aria-hidden="true"
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                <Transition
                                                                    as={Fragment}
                                                                    leave="transition ease-in duration-100"
                                                                    leaveFrom="opacity-100"
                                                                    leaveTo="opacity-0"
                                                                    afterLeave={() => setSetupsQuery('')}
                                                                >
                                                                    <Combobox.Options className="absolute mt-1 max-h-60 w-full overflow-auto rounded-lg bg-base-200/50 backdrop-blur-sm py-1 text-base shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none sm:text-sm z-50">
                                                                        {filteredSetups
                                                                            .filter(setup => !tradeDetails.setups.includes(setup))
                                                                            .map((setup) => (
                                                                                <Combobox.Option
                                                                                    key={setup}
                                                                                    value={setup}
                                                                                    className={({ active }) =>
                                                                                        `relative cursor-default select-none py-2 pl-10 pr-4 ${
                                                                                            active ? 'bg-primary text-primary-content' : 'text-base-content'
                                                                                        }`
                                                                                    }
                                                                                >
                                                                                    {({ selected, active }) => (
                                                                                        <>
                                                                                            <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                                                {setup}
                                                                                            </span>
                                                                                            {selected ? (
                                                                                                <span
                                                                                                    className={`absolute inset-y-0 left-0 flex items-center pl-3 ${
                                                                                                        active ? 'text-primary-content' : 'text-primary'
                                                                                                    }`}
                                                                                                >
                                                                                                    <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                                                                </span>
                                                                                            ) : null}
                                                                                        </>
                                                                                    )}
                                                                                </Combobox.Option>
                                                                            ))}
                                                                    </Combobox.Options>
                                                                </Transition>
                                                            </div>
                                                        </Combobox>
                                                        {tradeDetails.setups.length > 0 && (
                                                            <div className="mt-2 flex flex-wrap gap-2">
                                                                {tradeDetails.setups.map((setup) => (
                                                                    <div 
                                                                        key={setup} 
                                                                        className="badge badge-primary gap-1"
                                                                    >
                                                                        {setup}
                                                                        <button
                                                                            onClick={() => {
                                                                                setTradeDetails(prev => ({
                                                                                    ...prev,
                                                                                    setups: prev.setups.filter(s => s !== setup)
                                                                                }));
                                                                            }}
                                                                            className="btn btn-ghost btn-xs btn-circle"
                                                                        >
                                                                            <XMarkIcon className="h-3 w-3" />
                                                                        </button>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Trade Actions Table */}
                                                <div className="mt-6">
                                                    <div className="flex justify-between items-center mb-4">
                                                        <h3 className="text-lg font-medium text-base-content">Trade Actions</h3>
                                                    </div>
                                                    <div className="overflow-x-auto">
                                                        <table className="table w-full">
                                                            <thead>
                                                                <tr>
                                                                    <th>Type</th>
                                                                    <th>Date/Time</th>
                                                                    <th>Shares</th>
                                                                    <th>Price</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {tradeDetails.actions.map((action, index) => (
                                                                    <tr key={index}>
                                                                        <td className="relative">
                                                                            <button
                                                                                className={`btn btn-sm ${action.type === 'BUY' ? 'btn-success' : 'btn-error'}`}
                                                                                onClick={() => toggleActionType(index)}
                                                                            >
                                                                                {action.type}
                                                                            </button>
                                                                        </td>
                                                                        <td className="relative" style={{ minWidth: '280px' }}>
                                                                            <DateTimePicker
                                                                                value={action.date}
                                                                                onChange={(date) => handleActionChange(index, 'date', date)}
                                                                            />
                                                                        </td>
                                                                        <td>
                                                                            <input
                                                                                type="number"
                                                                                value={action.shares}
                                                                                onChange={(e) => handleActionChange(index, 'shares', parseFloat(e.target.value))}
                                                                                className="input input-bordered input-sm w-full max-w-xs bg-base-200"
                                                                            />
                                                                        </td>
                                                                        <td>
                                                                            <input
                                                                                type="number"
                                                                                value={action.price}
                                                                                onChange={(e) => handleActionChange(index, 'price', parseFloat(e.target.value))}
                                                                                className="input input-bordered input-sm w-full max-w-xs bg-base-200"
                                                                            />
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                        <div className="flex justify-center items-center gap-4 mt-4">
                                                            <button
                                                                className="btn btn-sm btn-primary"
                                                                onClick={addAction}
                                                            >
                                                                +
                                                            </button>
                                                            {tradeDetails.actions.length > 0 && (
                                                                <button
                                                                    className="btn btn-sm btn-error"
                                                                    onClick={() => removeAction(tradeDetails.actions.length - 1)}
                                                                >
                                                                    -
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Right Column - Trade Analytics */}
                                            <div className="space-y-8">
                                                {/* Header Info */}
                                                <div className="bg-base-200/50 backdrop-blur-sm p-6 rounded-lg mb-6">
                                                    <div className="grid grid-cols-4 gap-6">
                                                        <div>
                                                            <div className="text-sm opacity-75">Ticker</div>
                                                            <div className="text-lg font-semibold mt-1">
                                                                {tradeDetails.ticker}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-sm opacity-75">Status</div>
                                                            <div className="text-lg font-semibold mt-1">
                                                                {metrics.realized.gain >= 0 ? (
                                                                    <span className="text-emerald-400">Win</span>
                                                                ) : (
                                                                    <span className="text-rose-400">Loss</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-sm opacity-75">Direction</div>
                                                            <div className="text-lg font-semibold mt-1">
                                                                {tradeDetails.direction}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-sm opacity-75">Holding Period</div>
                                                            <div className="text-lg font-semibold mt-1">
                                                                {Math.ceil((new Date(tradeDetails.actions[tradeDetails.actions.length - 1].date).getTime() -
                                                                    new Date(tradeDetails.actions[0].date).getTime()) / (1000 * 60 * 60 * 24))}d
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Efficiency Metrics */}
                                                <div className="grid grid-cols-3 gap-4">
                                                    <AnimatedEfficiency
                                                        value={metrics.efficiency.entry}
                                                        label="Entry Efficiency"
                                                        icon={<ArrowTrendingUpIcon className="w-5 h-5 text-primary" />}
                                                    />
                                                    <AnimatedEfficiency
                                                        value={metrics.efficiency.exit}
                                                        label="Exit Efficiency"
                                                        icon={<ArrowTrendingDownIcon className="w-5 h-5 text-primary" />}
                                                    />
                                                    <AnimatedEfficiency
                                                        value={metrics.efficiency.total}
                                                        label="Total Efficiency"
                                                        icon={<ChartBarIcon className="w-5 h-5 text-primary" />}
                                                    />
                                                </div>

                                                <div className="grid grid-cols-2 gap-4">
                                                    {/* Left Column - Metrics */}
                                                    <div className="grid grid-cols-1 gap-2">
                                                        {[
                                                            {
                                                                label: 'ETD',
                                                                icon: <ArrowTrendingDownIcon className="h-6 w-6" />,
                                                                r: metrics.etd.r,
                                                                // dollars: metrics.etd.dollars,
                                                                description: 'End Trade Drawdown',
                                                            },
                                                            {
                                                                label: 'RDT',
                                                                icon: <ArrowTrendingUpIcon className="h-6 w-6" />,
                                                                r: metrics.rdt.r,
                                                                // dollars: metrics.rdt.dollars,
                                                                description: 'Remaining Distance to Target',
                                                            },
                                                            {
                                                                label: 'MFE',
                                                                icon: <ChartBarIcon className="h-6 w-6" />,
                                                                r: metrics.mfe.r,
                                                                // dollars: metrics.mfe.dollars,
                                                                description: 'Maximum Favorable Excursion'
                                                            },
                                                            {
                                                                label: 'MAE',
                                                                icon: <ChartBarIcon className="h-6 w-6" />,
                                                                r: metrics.mae.r,
                                                                // dollars: metrics.mae.dollars,
                                                                description: 'Maximum Adverse Excursion'
                                                            },
                                                            {
                                                                label: 'RDS',
                                                                icon: <ArrowPathIcon className="h-6 w-6" />,
                                                                r: metrics.rds.r,
                                                                // dollars: metrics.rds.dollars,
                                                                description: 'Remaining Distance to Stoploss'
                                                            }
                                                        ].map((metric) => (
                                                            <div 
                                                                key={metric.label} 
                                                                className="bg-base-200/50 backdrop-blur-sm rounded-lg transition-all duration-200 hover:bg-base-200 group"
                                                            >
                                                                <div className="flex items-center justify-between p-4">
                                                                    <div className="flex-1 min-w-0">
                                                                    <div className="flex items-center gap-3">
                                                                            <div className={`${metric.color}`}>
                                                                                {metric.icon}
                                                                            </div>
                                                                        </div>
                                                                        <div>
                                                                            <div className="flex items-center gap-2">
                                                                                <span className="text-sm font-medium">{metric.label}</span>
                                                                                <span className="text-sm text-base-content/50">{metric.description}</span>
                                                                            </div>
                                                                            {/* <div className="text-xs text-base-content/70 mt-0.5">
                                                                                ${metric.dollars.toFixed(2)}
                                                                            </div> */}
                                                                        </div>
                                                                    </div>
                                                                    <div className="text-right">
                                                                        <div className="text-base font-semibold text-primary">
                                                                            {metric.r.toFixed(2)}R
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>

                                                    {/* Right Column - Chart */}
                                                    <div className="bg-base-200/50 backdrop-blur-sm p-4 rounded-lg h-[500px] flex flex-col transition-all duration-200 hover:bg-base-200">
                                                        <div className="flex justify-between items-center mb-4">
                                                            <span className="text-sm font-medium">Price Levels (R)</span>
                                                        </div>
                                                        <div className="flex-1 w-full">
                                                            <Line
                                                                data={{
                                                                    labels: [''],
                                                                    datasets: [{
                                                                        data: [0],
                                                                        borderWidth: 0,
                                                                        pointStyle: false
                                                                    }]
                                                                }}
                                                                options={{
                                                                    responsive: true,
                                                                    maintainAspectRatio: false,
                                                                    interaction: {
                                                                        intersect: false,
                                                                        mode: 'index'
                                                                    },
                                                                    scales: {
                                                                        x: {
                                                                            display: true,
                                                                            grid: {
                                                                                display: false
                                                                            }
                                                                        },
                                                                        y: {
                                                                            grid: {
                                                                                color: 'rgba(255, 255, 255, 0.1)',
                                                                            },
                                                                            min: Math.floor(-Math.max(1.2, metrics.mae.r)),
                                                                            max: Math.ceil(Math.max(metrics.mfe.r, metrics.realized.rrr)),
                                                                            ticks: {
                                                                                color: '#666',
                                                                                callback: function (value) {
                                                                                    return value.toFixed(2) + 'R';
                                                                                }
                                                                            }
                                                                        },
                                                                        x: {
                                                                            display: false,
                                                                            grid: {
                                                                                display: false
                                                                            }
                                                                        }
                                                                    },
                                                                    plugins: {
                                                                        legend: {
                                                                            display: false
                                                                        },
                                                                        tooltip: {
                                                                            enabled: false
                                                                        },
                                                                        annotation: {
                                                                            clip: false,
                                                                            common: {
                                                                                drawTime: 'afterDraw'
                                                                            },
                                                                            annotations: {
                                                                                // MFE centered with level value
                                                                                mfe: {
                                                                                    type: 'line',
                                                                                    scaleID: 'y',
                                                                                    value: metrics.mfe.r,
                                                                                    borderColor: '#10B981',
                                                                                    borderWidth: 2,
                                                                                    borderDash: [5, 5],
                                                                                    label: {
                                                                                        backgroundColor: 'transparent',
                                                                                        content: `MFE ${metrics.mfe.r.toFixed(2)}R`,
                                                                                        display: true,
                                                                                        position: 'center',
                                                                                        xAdjust: 0,
                                                                                        yAdjust: -8,
                                                                                        color: '#10B981',
                                                                                        font: {
                                                                                            size: 12,
                                                                                            weight: 'bold'
                                                                                        }
                                                                                    }
                                                                                },
                                                                                // Exit on the left side
                                                                                exit: {
                                                                                    type: 'line',
                                                                                    scaleID: 'y',
                                                                                    value: metrics.realized.rrr,
                                                                                    borderColor: metrics.realized.rrr >= 0 ? '#10B981' : '#EF4444',
                                                                                    borderWidth: 2,
                                                                                    label: {
                                                                                        backgroundColor: 'transparent',
                                                                                        content: `Exit ${metrics.realized.rrr.toFixed(2)}R`,
                                                                                        display: true,
                                                                                        position: 'start',
                                                                                        xAdjust: 10,
                                                                                        yAdjust: -8,
                                                                                        color: metrics.realized.rrr >= 0 ? '#10B981' : '#EF4444',
                                                                                        font: {
                                                                                            size: 12,
                                                                                            weight: 'bold'
                                                                                        }
                                                                                    }
                                                                                },
                                                                                // Entry line in white, no label
                                                                                entry: {
                                                                                    type: 'line',
                                                                                    scaleID: 'y',
                                                                                    value: 0,
                                                                                    borderColor: '#FFFFFF',
                                                                                    borderWidth: 2,
                                                                                    label: {
                                                                                        backgroundColor: 'transparent',
                                                                                        content: `Entry 0R`,
                                                                                        display: true,
                                                                                        position: 'center',
                                                                                        xAdjust: 0,
                                                                                        yAdjust: -8,
                                                                                        color: 'white',
                                                                                        font: {
                                                                                            size: 12,
                                                                                            weight: 'bold'
                                                                                        }
                                                                                    }
                                                                                },
                                                                                // MAE centered with level value
                                                                                mae: {
                                                                                    type: 'line',
                                                                                    scaleID: 'y',
                                                                                    value: -metrics.mae.r,
                                                                                    borderColor: '#EF4444',
                                                                                    borderWidth: 2,
                                                                                    borderDash: [5, 5],
                                                                                    label: {
                                                                                        backgroundColor: 'transparent',
                                                                                        content: `MAE ${(-metrics.mae.r).toFixed(2)}R`,
                                                                                        display: true,
                                                                                        position: 'center',
                                                                                        xAdjust: 0,
                                                                                        yAdjust: -8,
                                                                                        color: '#EF4444',
                                                                                        font: {
                                                                                            size: 12,
                                                                                            weight: 'bold'
                                                                                        }
                                                                                    }
                                                                                },
                                                                                // Stop on the right side
                                                                                stop: {
                                                                                    type: 'line',
                                                                                    scaleID: 'y',
                                                                                    value: -1,
                                                                                    borderColor: '#EF4444',
                                                                                    borderWidth: 2,
                                                                                    label: {
                                                                                        backgroundColor: 'transparent',
                                                                                        content: 'Stop -1.00R',
                                                                                        display: true,
                                                                                        position: 'end',
                                                                                        xAdjust: -10,
                                                                                        yAdjust: -8,
                                                                                        color: '#EF4444',
                                                                                        font: {
                                                                                            size: 12,
                                                                                            weight: 'bold'
                                                                                        }
                                                                                    }
                                                                                }
                                                                            }
                                                                        }
                                                                    }
                                                                }}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Risk & Profit Metrics */}
                                                <div className="grid grid-cols-2 gap-4">
                                                    {/* Risk Card */}
                                                    <div className="bg-base-200/50 backdrop-blur-sm p-6 rounded-lg transition-all duration-200 hover:bg-base-200">
                                                        <div className="flex items-center gap-3 mb-4">
                                                            <div className="text-primary/75">
                                                                <ExclamationTriangleIcon className="w-5 h-5" />
                                                            </div>
                                                            <div className="text-sm font-medium">Risk</div>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-6">
                                                            <div>
                                                                <div className="text-sm opacity-75">Per Share</div>
                                                                <div className="text-lg font-semibold mt-1">
                                                                    ${metrics.entry?.price ? Math.abs(metrics.entry.price - parseFloat(tradeDetails.stopLossPrice)).toFixed(2) : '-'}
                                                                </div>
                                                            </div>
                                                            <div>
                                                                <div className="text-sm opacity-75">Total</div>
                                                                <div className="text-lg font-semibold mt-1">
                                                                    ${metrics.risk.total.toFixed(2)}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Profit Card */}
                                                    <div className="bg-base-200/50 backdrop-blur-sm p-6 rounded-lg transition-all duration-200 hover:bg-base-200">
                                                        <div className="flex items-center gap-3 mb-4">
                                                            <div className={metrics.realized.gain >= 0 ? "text-emerald-400" : "text-rose-400"}>
                                                                <ArrowTrendingUpIcon className="w-5 h-5" />
                                                            </div>
                                                            <div className="text-sm font-medium">Realized Profit</div>
                                                        </div>
                                                        <div className="grid grid-cols-3 gap-6">
                                                            <div>
                                                                <div className="text-sm opacity-75">P&L</div>
                                                                <div className={`text-lg font-semibold mt-1 ${metrics.realized.gain >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                                                    ${metrics.realized.gain.toFixed(2)}
                                                                </div>
                                                            </div>
                                                            <div>
                                                                <div className="text-sm opacity-75">%</div>
                                                                <div className={`text-lg font-semibold mt-1 ${metrics.realized.percentage >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                                                    {metrics.realized.percentage.toFixed(2)}%
                                                                </div>
                                                            </div>
                                                            <div>
                                                                <div className="text-sm opacity-75">R</div>
                                                                <div className={`text-lg font-semibold mt-1 ${metrics.realized.rrr >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                                                    {metrics.realized.rrr.toFixed(2)}R
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </Tab.Panel>

                                    <Tab.Panel>
                                        {/* Header with trade info */}
                                        <div className="bg-base-200/50 backdrop-blur-sm p-6 rounded-lg mb-6">
                                            <div className="grid grid-cols-5 gap-6">
                                                <div>
                                                    <div className="text-sm opacity-75">Ticker</div>
                                                    <div className="text-lg font-semibold mt-1">
                                                        {tradeDetails.ticker}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-sm opacity-75">Status</div>
                                                    <div className="text-lg font-semibold mt-1">
                                                        {metrics.realized.gain >= 0 ? (
                                                            <span className="text-emerald-400">Win</span>
                                                        ) : (
                                                            <span className="text-rose-400">Loss</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-sm opacity-75">Direction</div>
                                                    <div className="text-lg font-semibold mt-1">
                                                        {tradeDetails.direction}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-sm opacity-75">Hold Time</div>
                                                    <div className="text-lg font-semibold mt-1">
                                                        {Math.ceil((new Date(tradeDetails.actions[tradeDetails.actions.length - 1].date).getTime() - 
                                                                  new Date(tradeDetails.actions[0].date).getTime()) / (1000 * 60 * 60))}h
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-sm opacity-75">R Multiple</div>
                                                    <div className={`text-lg font-semibold mt-1 ${metrics.realized.rrr >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                                        {metrics.realized.rrr.toFixed(2)}R
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                            {/* Left Column - Notes & Mistakes */}
                                            <div className="space-y-6">
                                                {/* Trade Notes */}
                                                <div className="bg-base-200/50 backdrop-blur-sm p-6 rounded-lg">
                                                    <h3 className="text-lg font-medium text-base-content mb-4">Trade Notes</h3>
                                                    <textarea
                                                        className="textarea textarea-bordered w-full h-[200px] bg-base-300/50"
                                                        placeholder="Write your trade notes here..."
                                                        value={notes}
                                                        onChange={(e) => setNotes(e.target.value)}
                                                    />
                                                </div>

                                                {/* Mistakes & Lessons */}
                                                <div className="bg-base-200/50 backdrop-blur-sm p-6 rounded-lg">
                                                    <h3 className="text-lg font-medium text-base-content mb-4">Mistakes & Lessons</h3>
                                                    <textarea
                                                        className="textarea textarea-bordered w-full h-[200px] bg-base-300/50"
                                                        placeholder="Document any mistakes or lessons learned..."
                                                        value={mistakes}
                                                        onChange={(e) => setMistakes(e.target.value)}
                                                    />
                                                </div>

                                                {/* Trade Details Summary */}
                                                <div className="bg-base-200/50 backdrop-blur-sm p-6 rounded-lg">
                                                    <h3 className="text-lg font-medium text-base-content mb-4">Trade Details</h3>
                                                    <div className="grid grid-cols-2 gap-x-8 gap-y-4">
                                                        <div>
                                                            <div className="text-sm opacity-75">Entry Time</div>
                                                            <div className="text-base font-medium mt-1">
                                                                {new Date(tradeDetails.actions[0].date).toLocaleString()}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-sm opacity-75">Exit Time</div>
                                                            <div className="text-base font-medium mt-1">
                                                                {new Date(tradeDetails.actions[tradeDetails.actions.length - 1].date).toLocaleString()}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-sm opacity-75">Strategy</div>
                                                            <div className="text-base font-medium mt-1">
                                                                {tradeDetails.strategy || '-'}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-sm opacity-75">Setups</div>
                                                            <div className="text-base font-medium mt-1">
                                                                {tradeDetails.setups?.length > 0 ? tradeDetails.setups.join(', ') : '-'}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-sm opacity-75">Initial Stop Loss</div>
                                                            <div className="text-base font-medium mt-1">
                                                                ${tradeDetails.stopLossPrice}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-sm opacity-75">Risk per Share</div>
                                                            <div className="text-base font-medium mt-1">
                                                                ${metrics.entry?.price ? Math.abs(metrics.entry.price - parseFloat(tradeDetails.stopLossPrice)).toFixed(2) : '-'}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-sm opacity-75">MAE</div>
                                                            <div className="text-base font-medium mt-1 text-rose-400">
                                                                {metrics.mae?.rrr ? `${metrics.mae.rrr.toFixed(2)}R` : '-'}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-sm opacity-75">MFE</div>
                                                            <div className="text-base font-medium mt-1 text-emerald-400">
                                                                {metrics.mfe?.rrr ? `${metrics.mfe.rrr.toFixed(2)}R` : '-'}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Right Column - Chart */}
                                            <div>
                                                <div className="bg-base-200/50 backdrop-blur-sm p-6 rounded-lg h-[700px]">
                                                    {isLoadingChart ? (
                                                        <div className="flex items-center justify-center h-full">
                                                            <span className="loading loading-spinner loading-lg"></span>
                                                        </div>
                                                    ) : (
                                                        <TradeReplayChart
                                                            data={chartData}
                                                            actions={tradeDetails.actions}
                                                            stopLossPrice={parseFloat(tradeDetails.stopLossPrice)}
                                                            maePrice={metrics.mae?.price}
                                                            mfePrice={metrics.mfe?.price}
                                                        />
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </Tab.Panel>
                                </Tab.Panels>
                            </div>

                            {/* Modal Footer */}
                            <div className="bg-base-100 border-t border-base-200 px-6 py-4">
                                <div className="flex justify-end gap-2">
                                    <button className="btn" onClick={onClose}>Close</button>
                                    <button className="btn btn-error" onClick={handleDeleteTrade}>Delete Trade</button>
                                    <button className="btn btn-primary" onClick={handleSubmit}>Save</button>
                                </div>
                            </div>
                        </Tab.Group>

                        {/* Add MetricsCalculationProgress */}
                        <MetricsCalculationProgress 
                            isVisible={showMetrics}
                            stage={calculationStage}
                            metrics={calculatedMetrics}
                            ticker={tradeDetails.ticker}
                            entryDate={tradeDetails.actions[0]?.date}
                            exitDate={tradeDetails.actions[tradeDetails.actions.length - 1]?.date}
                            entryPrice={calculateEntryPrice(tradeDetails.actions)}
                            exitPrice={tradeDetails.actions[tradeDetails.actions.length - 1]?.price ? parseFloat(tradeDetails.actions[tradeDetails.actions.length - 1].price) : null}
                            isLongTrade={tradeDetails.direction === DIRECTIONS.LONG}
                            onClose={() => setShowMetrics(false)}
                            {...metricsModalProps}
                        />
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default TradeHistoryModal;