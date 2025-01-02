import React, { useEffect, useState, useCallback } from 'react';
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
import { TrashIcon } from '@heroicons/react/24/outline';
import { Combobox } from '@headlessui/react';
import { ArrowTrendingUpIcon, ArrowTrendingDownIcon, ArrowsPointingOutIcon, 
         ChartBarIcon, ExclamationTriangleIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';

// Interfaces
interface MetricsState {
    mae: {
        price: number;
        r: number;
        dollars: number;
    };
    mfe: {
        price: number;
        r: number;
        dollars: number;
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
    };
    rdt: {
        dollars: number;
        r: number;
    };
    rds: {
        dollars: number;
        r: number;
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
    mae: { price: 0, r: 0, dollars: 0 },
    mfe: { price: 0, r: 0, dollars: 0 },
    efficiency: { entry: 0, exit: 0, total: 0 },
    atr: { dollars: 0, r: 0 },
    etd: { dollars: 0, r: 0 },
    rdt: { dollars: 0, r: 0 },
    rds: { dollars: 0, r: 0 },
    risk: { perShare: 0, total: 0 },
    realized: { target: 0, gain: 0, percentage: 0, rrr: 0 },
    price: { entry: 0, exit: 0, avgCost: 0, stopLoss: 0}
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

const getTickSize = (symbol: string): number => {
    if (symbol?.includes('ES')) return 0.25;
    if (symbol?.includes('NQ')) return 0.25;
    if (symbol?.includes('CL')) return 0.01;
    return 0.01;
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

    console.log('Initializing metrics with existing trade:', {
        existingTrade,
        mae: existingTrade?.mae_price,
        mfe: existingTrade?.mfe_price,
        efficiency: {
            entry: existingTrade?.entry_efficiency,
            exit: existingTrade?.exit_efficiency,
            total: existingTrade?.total_efficiency
        }
    });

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
                dollars: existingTrade.mae_dollars || 0
            },
            mfe: {
                price: existingTrade.mfe_price || 0,
                r: existingTrade.mfe_r || 0,
                dollars: existingTrade.mfe_dollars || 0
            },
            etd: {
                dollars: existingTrade.etd_dollars || 0,
                r: existingTrade.etd_r || 0
            },
            rdt: {
                dollars: existingTrade.rdt_dollars || 0,
                r: existingTrade.rdt_r || 0
            },
            rds: {
                dollars: existingTrade.rds_dollars || 0,
                r: existingTrade.rds_r || 0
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
                    dollars: existingTrade.mae_dollars || 0
                },
                mfe: {
                    price: existingTrade.mfe_price || 0,
                    r: existingTrade.mfe_r || 0,
                    dollars: existingTrade.mfe_dollars || 0
                },
                etd: {
                    dollars: existingTrade.etd_dollars || 0,
                    r: existingTrade.etd_r || 0
                },
                rdt: {
                    dollars: existingTrade.rdt_dollars || 0,
                    r: existingTrade.rdt_r || 0
                },
                rds: {
                    dollars: existingTrade.rds_dollars || 0,
                    r: existingTrade.rds_r || 0
                },
                realized: {
                    target: existingTrade.r_target_5 || 0,
                    gain: existingTrade.realized_pnl || 0,
                    percentage: existingTrade.realized_pnl_percentage || 0,
                    rrr: existingTrade.risk_reward_ratio || 0
                },
                price: {
                    entry: existingTrade.entry_price || 0,
                    exit: existingTrade.exit_price || 0,
                    avgCost: existingTrade.total_cost / existingTrade.total_shares || 0,
                    stopLoss: existingTrade.stop_loss_price || 0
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

    useEffect(() => {
        console.log('Initial Metrics State:', metrics);
        console.log('Existing Trade:', existingTrade);
    }, []);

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
        entryPrice: number,
        exitPrice: number | null,
        totalShares: number,
        remainingShares: number
    ): Promise<MetricsState> => {
        console.log('Calculate Metrics Input:', { tradeDetails, entryPrice, exitPrice, totalShares, remainingShares });
        
        const newMetrics = { ...initialMetricsState };
        const tickSize = getTickSize(tradeDetails.ticker);
        const isLongTrade = tradeDetails.direction === DIRECTIONS.LONG;

        try {
            if (!exitPrice) return newMetrics;

            const entryDate = new Date(tradeDetails.actions[0].date);
            const exitDate = exitPrice 
                ? new Date(tradeDetails.actions[tradeDetails.actions.length - 1].date)  // Use actual exit date if closed
                : new Date();  // Use current date if still open

            const prices = await marketDataService.getHighLowPrices(tradeDetails.ticker, entryDate, exitDate);
            console.log('Market Data Prices:', prices);

            if (!prices || prices.status !== 'success') return newMetrics;

            const { minPrice = entryPrice, maxPrice = entryPrice } = prices;
            const riskPerShare = Math.abs(entryPrice - parseFloat(tradeDetails.stopLossPrice));

            // Set prices
            newMetrics.price = {
                entry: entryPrice,
                exit: exitPrice,
                avgCost: entryPrice, // For new trades, entry is avg cost initially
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
                    tickSize,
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
                    tickSize,
                    riskPerShare
                });

                // Calculate ATR using effective prices for shorts
                const availableRange = Math.abs(newMetrics.mfe.price - newMetrics.mae.price);
                newMetrics.atr = {
                    dollars: availableRange * totalShares,
                    r: availableRange / riskPerShare
                };
            }

            return newMetrics;
        } catch (error) {
            console.error('Error calculating metrics:', error);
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
            tickSize: number;
            riskPerShare: number;
        }
    ) => {
        const { entryPrice, exitPrice, minPrice, maxPrice, totalShares, tickSize, riskPerShare } = params;

        // MAE calculations - use stop loss if price went below it
        const stopLossPrice = parseFloat(tradeDetails.stopLossPrice);
        const effectiveMinPrice = stopLossPrice && minPrice < stopLossPrice 
            ? stopLossPrice  // If price went below stop loss, use stop loss as MAE
            : minPrice;     // Otherwise use actual lowest price
        
        const maeDiff = Math.max(0, entryPrice - effectiveMinPrice);
        metrics.mae = {
            price: effectiveMinPrice,
            r: maeDiff / riskPerShare,
            dollars: maeDiff * totalShares
        };

        // MFE calculations - no capping for profit potential
        const mfeDiff = Math.max(0, maxPrice - entryPrice);
        metrics.mfe = {
            price: maxPrice,
            // ticks: Math.round(mfeDiff / tickSize),
            r: mfeDiff / riskPerShare,
            dollars: mfeDiff * totalShares
        };

        // ETD calculations - no capping, want to see full potential missed
        const etdDiff = Math.max(0, maxPrice - exitPrice);
        metrics.etd = {
            dollars: etdDiff * totalShares,
            r: etdDiff / riskPerShare
        };

        // RDT calculations - no capping for target potential
        const target = entryPrice + (5 * riskPerShare);
        const rdtDiff = target - maxPrice;
        metrics.rdt = {
            dollars: rdtDiff * totalShares,
            r: rdtDiff / riskPerShare
        };

        // RDS calculations - use effective min price since it's risk-related
        const rdsDiff = Math.max(0, effectiveMinPrice - stopLossPrice);
        metrics.rds = {
            dollars: rdsDiff * totalShares,
            r: rdsDiff / riskPerShare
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
            tickSize: number;
            riskPerShare: number;
        }
    ) => {
        const { entryPrice, exitPrice, minPrice, maxPrice, totalShares, tickSize, riskPerShare } = params;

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
            dollars: maeDiff * totalShares
        };

        // MFE calculations
        const mfeDiff = Math.max(0, entryPrice - minPrice);
        metrics.mfe = {
            price: minPrice,
            // ticks: Math.round(mfeDiff / tickSize),
            r: mfeDiff / riskPerShare,
            dollars: mfeDiff * totalShares
        };

        // ETD calculations for shorts
        const etdDiff = Math.max(0, exitPrice - minPrice);
        metrics.etd = {
            dollars: etdDiff * totalShares,
            // ticks: Math.round(etdDiff / tickSize),
            r: etdDiff / riskPerShare
        };

        // RDT calculations for shorts (5R target)
        const target = entryPrice - (5 * riskPerShare);
        const rdtDiff = minPrice - target;
        metrics.rdt = {
            dollars: rdtDiff * totalShares,
            // ticks: Math.round(rdtDiff / tickSize),
            r: rdtDiff / riskPerShare
        };

        // RDS calculations for shorts
        const rdsDiff = Math.max(0, parseFloat(tradeDetails.stopLossPrice) - effectiveMaxPrice);
        metrics.rds = {
            dollars: rdsDiff * totalShares,
            // ticks: Math.round(rdsDiff / tickSize),
            r: rdsDiff / riskPerShare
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

    const handleSubmit = async () => {
        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                toast.error('Please log in to add trades');
                return;
            }

            // Calculate base trade values
            const { totalShares, remainingShares, entryPrice, exitPrice } = calculateTradeBaseValues(tradeDetails.actions);

            // Calculate metrics
            const metrics = await calculateMetrics(
                tradeDetails,
                entryPrice,
                exitPrice,
                totalShares,
                remainingShares
            );

            console.log('Calculated Metrics:', {
                baseValues: {
                    entryPrice,
                    exitPrice,
                    totalShares,
                    remainingShares
                },
                metrics
            });

            // Prepare trade record
            const updatedTrade = {
                ticker: tradeDetails.ticker,
                direction: tradeDetails.direction,
                asset_type: tradeDetails.assetType,
                stop_loss_price: tradeDetails.stopLossPrice,
                trailing_stoploss: tradeDetails.trailingStopLoss || null,
                strategy: tradeDetails.strategy || null,
                setups: tradeDetails.setups.length > 0 ? tradeDetails.setups : null,
                user_id: user.id,
                created_at: new Date().toISOString(),
                entry_datetime: tradeDetails.actions[0].date.toISOString(),
                exit_datetime: exitPrice ? tradeDetails.actions[tradeDetails.actions.length - 1].date.toISOString() : null,
                entry_price: entryPrice,
                total_shares: totalShares,
                total_cost: entryPrice * totalShares,
                remaining_shares: remainingShares,
                status: remainingShares > 0 ? TRADE_STATUS.OPEN : TRADE_STATUS.CLOSED,

                // Calculate holding period in days
                holding_period: exitPrice ? 
                    Math.ceil((tradeDetails.actions[tradeDetails.actions.length - 1].date.getTime() - 
                    tradeDetails.actions[0].date.getTime()) / (1000 * 60 * 60 * 24)) : 0,

                // Metrics from calculation
                mae_price: metrics.mae.price,
                // mae_ticks: metrics.mae.ticks,
                mae_r: metrics.mae.r,
                mae_dollars: metrics.mae.dollars,

                mfe_price: metrics.mfe.price,
                // mfe_ticks: metrics.mfe.ticks,
                mfe_r: metrics.mfe.r,
                mfe_dollars: metrics.mfe.dollars,

                // atr_dollars: metrics.atr.dollars,
                // atr_ticks: metrics.atr.ticks,
                // atr_r: metrics.atr.r,

                entry_efficiency: metrics.efficiency.entry,
                exit_efficiency: metrics.efficiency.exit,
                total_efficiency: metrics.efficiency.total,

                rdt_dollars: metrics.rdt.dollars,
                // rdt_ticks: metrics.rdt.ticks,
                rdt_r: metrics.rdt.r,

                rds_dollars: metrics.rds.dollars,
                // rds_ticks: metrics.rds.ticks,
                rds_r: metrics.rds.r,

                etd_dollars: metrics.etd.dollars,
                // etd_ticks: metrics.etd.ticks,
                etd_r: metrics.etd.r,

                r_target_5: metrics.realized.target,
                realized_pnl: metrics.realized.gain,
                realized_pnl_percentage: metrics.realized.percentage,
                risk_reward_ratio: metrics.realized.rrr,

                notes,
                mistakes,

                action_types: tradeDetails.actions.map(a => a.type),
                action_datetimes: tradeDetails.actions.map(a => a.date.toISOString()),
                action_prices: tradeDetails.actions.map(a => parseFloat(a.price)),
                action_shares: tradeDetails.actions.map(a => parseFloat(a.shares))
            };

            console.log('Trade Record Before Save:', {
                id: existingTrade?.id,
                ticker: updatedTrade.ticker,
                direction: updatedTrade.direction,
                entryPrice: updatedTrade.entry_price,
                exitPrice: updatedTrade.exit_datetime ? 
                    updatedTrade.action_prices[updatedTrade.action_prices.length - 1] : 'N/A',
                totalShares: updatedTrade.total_shares,
                holdingPeriod: updatedTrade.holding_period,
                remainingShares: updatedTrade.remaining_shares,
                metrics: {
                    MAE: {
                        price: updatedTrade.mae_price,
                        R: updatedTrade.mae_r,
                        dollars: updatedTrade.mae_dollars,
                    },
                    MFE: {
                        price: updatedTrade.mfe_price,
                        R: updatedTrade.mfe_r,
                        dollars: updatedTrade.mfe_dollars,
                    },
                    RDT: {
                        dollars: updatedTrade.rdt_dollars,
                        R: updatedTrade.rdt_r,
                    },
                    RDS: {
                        dollars: updatedTrade.rds_dollars,
                        R: updatedTrade.rds_r,
                    },
                    ETD: {
                        dollars: updatedTrade.etd_dollars,
                        R: updatedTrade.etd_r,
                    },

                    efficiency: {
                        entry: updatedTrade.entry_efficiency,
                        exit: updatedTrade.exit_efficiency,
                        total: updatedTrade.total_efficiency,
                    },
                    realized: {
                        target: updatedTrade.r_target_5,
                        gain: updatedTrade.realized_pnl,
                        percentage: updatedTrade.realized_pnl_percentage,
                        rrr: updatedTrade.risk_reward_ratio,
                    }
                },
                notes: updatedTrade.notes,
                createdAt: updatedTrade.created_at,
            });

            let result: any; 
            // Save to database
            if (existingTrade) {
                console.log('Existing Trade ID:', existingTrade.id);
                console.log('Full Existing Trade:', JSON.stringify(existingTrade, null, 2));
                const { data, error } = await supabase
                    .from('trades')
                    .update(updatedTrade)
                    .eq('id', existingTrade.id)
                    .eq('user_id', user.id)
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
                await metricsService.handleTradeModification(user.id);

                toast.success('Trade updated successfully!');
            } else {
                console.log('Creating new trade record...');
                console.log('Trade Record to Insert:', JSON.stringify(updatedTrade, null, 2));
                const { data, error } = await supabase
                    .from('trades')
                    .insert([updatedTrade])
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

                    const streakMetrics = metricsService.calculateStreakMetrics(closedTrades);
                    console.log('🚗🚗🚗🚗🚗🚗🚗🚗🚗🚗🚗 Streak Metrics:', streakMetrics);

                    const combinedMetrics = {
                        ...performanceMetrics,
                        currentStreak: streakMetrics.currentStreak,
                        longestWinStreak: streakMetrics.longestWinStreak,
                        longestLossStreak: streakMetrics.longestLossStreak
                    };

                    await metricsService.upsertPerformanceMetrics(user.id, combinedMetrics);
                }
            }

            onTradeAdded();
            onClose();

        } catch (error) {
            console.error('Error submitting trade:', error);
            toast.error(existingTrade ? 'Failed to update trade' : 'Failed to add trade');
        } finally {
            setLoading(false);
        }
    };

    const calculateTradeBaseValues = (actions: Action[]) => {
        let totalShares = 0;
        let remainingShares = 0;
        let totalCost = 0;
        let entryPrice = 0;
        let exitPrice = null;

        for (const action of actions) {
            const shares = parseFloat(action.shares);
            const price = parseFloat(action.price);

            if (action.type === 'BUY') {
                totalShares += shares;
                remainingShares += shares;
                totalCost += shares * price;
                if (totalShares > 0) {
                    entryPrice = totalCost / totalShares;
                }
            } else {
                remainingShares -= shares;
                if (remainingShares === 0) {
                    exitPrice = price;
                }
            }
        }

        return {
            totalShares,
            remainingShares,
            entryPrice,
            exitPrice,
            totalCost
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
                                                                <div className="relative w-full cursor-default overflow-hidden rounded-lg bg-base-200 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-opacity-75 focus-visible:ring-offset-2 focus-visible:ring-offset-teal-300 sm:text-sm">
                                                                    <Combobox.Input
                                                                        className="w-full border-none py-2 pl-3 pr-10 text-sm leading-5 bg-base-200 focus:ring-0"
                                                                        onChange={(event) => setStrategyQuery(event.target.value)}
                                                                        displayValue={(strategy: string) => strategy}
                                                                    />
                                                                    <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                                                                        <ChevronUpDownIcon
                                                                            className="h-5 w-5 text-gray-400"
                                                                            aria-hidden="true"
                                                                        />
                                                                    </Combobox.Button>
                                                                </div>
                                                                <Combobox.Options className="absolute mt-1 max-h-60 w-full overflow-auto rounded-md bg-base-200 py-1 text-base shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none sm:text-sm z-50">
                                                                    {filteredStrategies.map((strategy) => (
                                                                        <Combobox.Option
                                                                            key={strategy}
                                                                            value={strategy}
                                                                            className={({ active }) =>
                                                                                `relative cursor-default select-none py-2 pl-10 pr-4 ${active ? 'bg-primary text-primary-content' : 'text-base-content'
                                                                                }`
                                                                            }
                                                                        >
                                                                            {({ selected, active }) => (
                                                                                <>
                                                                                    <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                                        {strategy}
                                                                                    </span>
                                                                                    {selected ? (
                                                                                        <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${active ? 'text-primary-content' : 'text-primary'}`}>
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
                                                    <div>
                                                        <label className="label">Setups</label>
                                                        <Combobox
                                                            value={tradeDetails.setups}
                                                            onChange={(value) => setTradeDetails(prev => ({ ...prev, setups: Array.isArray(value) ? value : [value] }))}
                                                            multiple
                                                        >
                                                            <div className="relative">
                                                                <div className="relative w-full cursor-default overflow-hidden rounded-lg bg-base-200 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-opacity-75 focus-visible:ring-offset-2 focus-visible:ring-offset-teal-300 sm:text-sm">
                                                                    <Combobox.Input
                                                                        className="w-full border-none py-2 pl-3 pr-10 text-sm leading-5 bg-base-200 focus:ring-0"
                                                                        onChange={(event) => setSetupsQuery(event.target.value)}
                                                                        displayValue={(setups: string[]) => setups.join(', ')}
                                                                    />
                                                                    <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                                                                        <ChevronUpDownIcon
                                                                            className="h-5 w-5 text-gray-400"
                                                                            aria-hidden="true"
                                                                        />
                                                                    </Combobox.Button>
                                                                </div>
                                                                <Combobox.Options className="absolute mt-1 max-h-60 w-full overflow-auto rounded-md bg-base-200 py-1 text-base shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none sm:text-sm z-50">
                                                                    {filteredSetups.map((setup) => (
                                                                        <Combobox.Option
                                                                            key={setup}
                                                                            value={setup}
                                                                            className={({ active }) =>
                                                                                `relative cursor-default select-none py-2 pl-10 pr-4 ${active ? 'bg-primary text-primary-content' : 'text-base-content'
                                                                                }`
                                                                            }
                                                                        >
                                                                            {({ selected, active }) => (
                                                                                <>
                                                                                    <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                                        {setup}
                                                                                    </span>
                                                                                    {selected ? (
                                                                                        <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${active ? 'text-primary-content' : 'text-primary'}`}>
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
                                                </div>

                                                {/* Trade Actions Table */}
                                                <div className="mt-6">
                                                    <div className="flex justify-between items-center mb-4">
                                                        <h3 className="text-lg font-medium text-base-content">Trade Actions</h3>
                                                        <button
                                                            className="btn btn-primary btn-sm"
                                                            onClick={addAction}
                                                        >
                                                            Add Action
                                                        </button>
                                                    </div>
                                                    <div className="overflow-x-auto">
                                                        <table className="table w-full">
                                                            <thead>
                                                                <tr>
                                                                    <th>Type</th>
                                                                    <th>Date/Time</th>
                                                                    <th>Shares</th>
                                                                    <th>Price</th>
                                                                    <th>Actions</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {tradeDetails.actions.map((action, index) => (
                                                                    <tr key={index}>
                                                                        <td>
                                                                            <button
                                                                                className={`badge ${action.type === 'BUY' ? 'badge-success' : 'badge-error'} p-4 cursor-pointer`}
                                                                                onClick={() => toggleActionType(index)}
                                                                            >
                                                                                {action.type}
                                                                            </button>
                                                                        </td>
                                                                        <td>
                                                                            <DatePicker
                                                                                selected={action.date}
                                                                                onChange={(date) => handleActionChange(index, 'date', date)}
                                                                                showTimeSelect
                                                                                dateFormat="yyyy-MM-dd HH:mm"
                                                                                className="input input-bordered input-sm w-full max-w-xs bg-base-200"
                                                                            />
                                                                        </td>
                                                                        <td>
                                                                            <input
                                                                                type="number"
                                                                                value={action.shares}
                                                                                onChange={(e) => handleActionChange(index, 'shares', e.target.value)}
                                                                                className="input input-bordered input-sm w-full max-w-xs bg-base-200"
                                                                            />
                                                                        </td>
                                                                        <td>
                                                                            <input
                                                                                type="number"
                                                                                step="0.01"
                                                                                value={action.price}
                                                                                onChange={(e) => handleActionChange(index, 'price', e.target.value)}
                                                                                className="input input-bordered input-sm w-full max-w-xs bg-base-200"
                                                                            />
                                                                        </td>
                                                                        <td>
                                                                            <button
                                                                                onClick={() => removeAction(index)}
                                                                                className="btn btn-ghost btn-sm"
                                                                            >
                                                                                <TrashIcon className="h-5 w-5 text-error" />
                                                                            </button>
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Right Column - Trade Analytics */}
                                            <div className="space-y-8">
                                                {/* Efficiency Metrics */}
                                                <div className="grid grid-cols-3 gap-6">
                                                    <AnimatedEfficiency 
                                                        value={metrics.efficiency.entry} 
                                                        label="Entry Efficiency"
                                                        icon={<ArrowTrendingUpIcon className="w-5 h-5 text-blue-400" />}
                                                    />
                                                    <AnimatedEfficiency 
                                                        value={metrics.efficiency.exit} 
                                                        label="Exit Efficiency"
                                                        icon={<ArrowTrendingDownIcon className="w-5 h-5 text-purple-400" />}
                                                    />
                                                    <AnimatedEfficiency 
                                                        value={metrics.efficiency.total} 
                                                        label="Total Efficiency"
                                                        icon={<ChartBarIcon className="w-5 h-5 text-yellow-400" />}
                                                    />
                                                </div>

                                                {/* Risk & Profit Metrics */}
                                                <div className="grid grid-cols-2 gap-6">
                                                    {/* Risk Card */}
                                                    <div className="bg-gray-800 p-6 rounded-xl shadow-lg">
                                                        <div className="flex items-center gap-3 mb-3">
                                                            <ExclamationTriangleIcon className="w-5 h-5 text-red-400" />
                                                            <div className="text-sm text-gray-400">Risk</div>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-4">
                                                            <div>
                                                                <div className="text-sm text-gray-400">Per Share</div>
                                                                <div className="text-xl font-bold text-white">
                                                                    ${metrics.risk.perShare.toFixed(2)}
                                                                </div>
                                                            </div>
                                                            <div>
                                                                <div className="text-sm text-gray-400">Total</div>
                                                                <div className="text-xl font-bold text-white">
                                                                    ${metrics.risk.total.toFixed(2)}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Profit Card */}
                                                    <div className="bg-gray-800 p-6 rounded-xl shadow-lg">
                                                        <div className="flex items-center gap-3 mb-3">
                                                            <ArrowTrendingUpIcon className="w-5 h-5 text-green-400" />
                                                            <div className="text-sm text-gray-400">Realized Profit</div>
                                                        </div>
                                                        <div className="grid grid-cols-3 gap-4">
                                                            <div>
                                                                <div className="text-sm text-gray-400">P&L</div>
                                                                <div className="text-xl font-bold text-white">
                                                                    ${metrics.realized.gain.toFixed(2)}
                                                                </div>
                                                            </div>
                                                            <div>
                                                                <div className="text-sm text-gray-400">%</div>
                                                                <div className="text-xl font-bold text-white">
                                                                    {metrics.realized.percentage.toFixed(2)}%
                                                                </div>
                                                            </div>
                                                            <div>
                                                                <div className="text-sm text-gray-400">R</div>
                                                                <div className="text-xl font-bold text-white">
                                                                    {metrics.realized.rrr.toFixed(2)}R
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Price Levels */}
                                                <div className="bg-gray-800 p-6 rounded-xl shadow-lg">
                                                    <div className="flex items-center justify-between mb-4">
                                                        <div className="text-sm text-gray-400">Key Price Levels</div>
                                                        <div className="flex gap-2">
                                                            <div className="flex items-center gap-2">
                                                                <div className="w-3 h-3 rounded-full bg-green-400"></div>
                                                                <span className="text-xs text-gray-400">Entry</span>
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                <div className="w-3 h-3 rounded-full bg-red-400"></div>
                                                                <span className="text-xs text-gray-400">Stop</span>
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                <div className="w-3 h-3 rounded-full bg-purple-400"></div>
                                                                <span className="text-xs text-gray-400">Target</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="space-y-3">
                                                        {/* Entry Price */}
                                                        <div className="flex justify-between items-center p-2 hover:bg-gray-700 rounded transition-colors">
                                                            <span className="text-gray-400">Entry Price</span>
                                                            <span className="text-green-400 font-medium">
                                                                ${metrics?.price?.entry ? metrics.price.entry.toFixed(2) : 'N/A'}
                                                            </span>
                                                        </div>
                                                        {/* Stop Loss */}
                                                        <div className="flex justify-between items-center p-2 hover:bg-gray-700 rounded transition-colors">
                                                            <span className="text-gray-400">Stop Loss</span>
                                                            <span className="text-red-400 font-medium">
                                                                ${tradeDetails.stopLossPrice || 'N/A'}
                                                            </span>
                                                        </div>
                                                        {/* Target (5R) */}
                                                        <div className="flex justify-between items-center p-2 hover:bg-gray-700 rounded transition-colors">
                                                            <span className="text-gray-400">Target (5R)</span>
                                                            <span className="text-purple-400 font-medium">
                                                                ${metrics?.realized?.target ? metrics.realized.target.toFixed(2) : 'N/A'}
                                                            </span>
                                                        </div>
                                                        {/* MFE */}
                                                        <div className="flex justify-between items-center p-2 hover:bg-gray-700 rounded transition-colors">
                                                            <span className="text-gray-400">Max Favorable Price</span>
                                                            <span className="text-blue-400 font-medium">
                                                                ${metrics?.mfe?.price ? metrics.mfe.price.toFixed(2) : 'N/A'}
                                                            </span>
                                                        </div>
                                                        {/* MAE */}
                                                        <div className="flex justify-between items-center p-2 hover:bg-gray-700 rounded transition-colors">
                                                            <span className="text-gray-400">Max Adverse Price</span>
                                                            <span className="text-yellow-400 font-medium">
                                                                ${metrics?.mae?.price ? metrics.mae.price.toFixed(2) : 'N/A'}
                                                            </span>
                                                        </div>
                                                        {metrics?.price?.exit && (
                                                            <div className="flex justify-between items-center p-2 hover:bg-gray-700 rounded transition-colors">
                                                                <span className="text-gray-400">Exit Price</span>
                                                                <span className="text-white font-medium">
                                                                    ${metrics.price.exit.toFixed(2)}
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </Tab.Panel>

                                    <Tab.Panel>
                                        {/* Notes Tab Content */}
                                        <div className="space-y-6">
                                            {/* Chart Replay Section */}
                                            <div>
                                                <h3 className="text-lg font-medium text-base-content mb-4">Chart Replay</h3>
                                                <div className="h-[500px] bg-base-200 rounded-lg">
                                                    {isLoadingChart ? (
                                                        <div className="flex items-center justify-center h-full">
                                                            <span className="loading loading-spinner loading-lg"></span>
                                                        </div>
                                                    ) : (
                                                        <TradeReplayChart
                                                            data={chartData}
                                                            actions={convertActionsToChartFormat(tradeDetails.actions)}
                                                            stopLossPrice={parseFloat(tradeDetails.stopLossPrice)}
                                                            maePrice={metrics.mae.price}
                                                            mfePrice={metrics.mfe.price}
                                                        />
                                                    )}
                                                </div>
                                            </div>

                                            {/* Notes and Mistakes Grid */}
                                            <div className="grid grid-cols-2 gap-8">
                                                {/* Notes Section */}
                                                <div>
                                                    <h3 className="text-lg font-medium text-base-content mb-4">Trade Notes</h3>
                                                    <textarea
                                                        className="textarea textarea-bordered w-full h-40 bg-base-200"
                                                        placeholder="Write your trade notes here..."
                                                        value={notes}
                                                        onChange={(e) => setNotes(e.target.value)}
                                                    />
                                                </div>

                                                {/* Mistakes Section */}
                                                <div>
                                                    <h3 className="text-lg font-medium text-base-content mb-4">Mistakes & Lessons</h3>
                                                    <textarea
                                                        className="textarea textarea-bordered w-full h-40 bg-base-200"
                                                        placeholder="Document any mistakes or lessons learned..."
                                                        value={mistakes}
                                                        onChange={(e) => setMistakes(e.target.value)}
                                                    />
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
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default TradeHistoryModal;