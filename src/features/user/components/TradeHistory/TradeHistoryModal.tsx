import React, { useEffect, useState, useCallback, Fragment, useMemo } from 'react';
import "react-datepicker/dist/react-datepicker.css";
import { Trade, TRADE_STATUS, DIRECTIONS, ASSET_TYPES, STRATEGIES, SETUPS } from '../../../../types';
import OpenTradeAnalytics from './OpenTradeAnalytics';
import { TradeReplayChart } from '../../../../components/TradeReplayChart';
import { useDispatch, useSelector } from 'react-redux';
import { fetchOHLCVData, selectOHLCVData } from '../../../marketData/ohlcvSlice';
import { AppDispatch } from '../../../../app/store';
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from 'framer-motion';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { Tab } from '@headlessui/react';

import MetricsCalculationProgress from '../../../../components/TradeMetrics/MetricsCalculationProgress';
import { ManageActions } from '../TradeHistoryModal/components/ManageActions/ManageActions';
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
import { TradeDetails, Action, MetricsState, TradeHistoryModalProps, Tag } from '../../../../types';
import { useTradeNotes } from '../TradeHistoryModal/components/TradeNotes/useTradeNotes';
import { calculateTradeBaseValues } from '../TradeHistoryModal/utils/calculations';
import { toggleActionType, addAction, removeAction, handleActionChange } from '../TradeHistoryModal/utils/actionHandlers';
import { deleteTrade, submitTrade } from '../TradeHistoryModal/utils/tradeOperations';
import { TradeNotes } from '../TradeHistoryModal/components/TradeNotes/TradeNotes';
import { TradeHeader } from '../TradeHistoryModal/components/TradeHeader/TradeHeader';
import { TradeAnalytics } from '../TradeHistoryModal/components/TradeAnalytics/TradeAnalytics';
import { SetupsSelector } from '../TradeHistoryModal/components/SetupsSelector/SetupsSelector'; // Import the new SetupsSelector component
import { StrategySelector } from '../TradeHistoryModal/components/StrategySelector/StrategySelector'; // Import the new StrategySelector component
import StockDetails from '../TradeHistoryModal/components/StockDetails/StockDetails';
import { capitalService } from '../../../../services/capitalService';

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

// Initial States
const initialMetricsState: MetricsState = {
    mae: {
        price: 0,
        r: 0,
        dollars: 0,
        ticks: 0
    },
    mfe: {
        price: 0,
        r: 0,
        dollars: 0,
        ticks: 0
    },
    efficiency: {
        entry: 0,
        exit: 0,
        total: 0
    },
    atr: {
        dollars: 0,
        r: 0
    },
    etd: {
        dollars: 0,
        r: 0,
        ticks: 0
    },
    rdt: {
        dollars: 0,
        r: 0,
        ticks: 0
    },
    rds: {
        dollars: 0,
        r: 0,
        ticks: 0
    },
    risk: {
        perShare: 0,
        total: 0
    },
    realized: {
        target: 0,
        gain: 0,
        percentage: 0,
        rrr: 0
    },
    price: {
        entry: 0,
        exit: 0,
        avgCost: 0,
        stopLoss: 0
    }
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
    setups: []
};

// Helper Functions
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

// Component Implementation
interface TradeHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    onTradeAdded?: (trade: Trade) => void;
    onSave?: (trade: Trade) => void;
    existingTrade?: Trade;
}

const TradeHistoryModal: React.FC<TradeHistoryModalProps> = ({ isOpen, onClose, onTradeAdded, onSave, existingTrade }) => {
    // Core state
    const [tradeDetails, setTradeDetails] = useState<TradeDetails>(
        existingTrade ? initializeTradeDetails(existingTrade) : defaultTradeDetails
    );

    const [currentCapital, setCurrentCapital] = useState<number>(0);
    const [currentPrice, setCurrentPrice] = useState<number | undefined>(undefined);
    const [metrics, setMetrics] = useState<MetricsState>(initialMetricsState);

    // Initialize trade data and metrics
    useEffect(() => {
        if (existingTrade) {
            console.log('🎯 Raw trade data:', {
                entry_efficiency: existingTrade.entry_efficiency,
                exit_efficiency: existingTrade.exit_efficiency,
                total_efficiency: existingTrade.total_efficiency,
                mae_r: existingTrade.mae_r,
                mfe_r: existingTrade.mfe_r,
                etd_r: existingTrade.etd_r,
                rdt_r: existingTrade.rdt_r,
                rds_r: existingTrade.rds_r
            });

            console.log('🎯 TradeHistoryModal: Initializing with trade:', existingTrade);
            console.log('📊 Raw efficiency values from trade:', {
                entry: existingTrade.entry_efficiency,
                exit: existingTrade.exit_efficiency,
                total: existingTrade.total_efficiency
            });

            // Calculate remaining shares from actions
            const remainingShares = existingTrade.action_types?.reduce((total, type, index) => {
                const shares = parseFloat(existingTrade.action_shares[index]);
                return type === 'BUY' ? total + shares : total - shares;
            }, 0) || 0;

            // For closed trades, use the values directly from the database
            if (existingTrade.status === TRADE_STATUS.CLOSED || remainingShares === 0) {
                console.log('✅ Setting closed trade metrics from database');

                // Ensure all metrics are properly parsed as numbers
                const newMetrics: MetricsState = {
                    mae: {
                        price: Number(existingTrade.mae_price) || 0,
                        r: Number(existingTrade.mae_r) || 0,
                        dollars: Number(existingTrade.mae_dollars) || 0,
                        ticks: Number(existingTrade.mae_ticks) || 0
                    },
                    mfe: {
                        price: Number(existingTrade.mfe_price) || 0,
                        r: Number(existingTrade.mfe_r) || 0,
                        dollars: Number(existingTrade.mfe_dollars) || 0,
                        ticks: Number(existingTrade.mfe_ticks) || 0
                    },
                    efficiency: {
                        entry: Number(existingTrade.entry_efficiency) || 0,
                        exit: Number(existingTrade.exit_efficiency) || 0,
                        total: Number(existingTrade.total_efficiency) || 0
                    },
                    atr: {
                        dollars: Number(existingTrade.atr) || 0,
                        r: Number(existingTrade.atr) / (Number(existingTrade.risk_per_share) || 1)
                    },
                    etd: {
                        dollars: Number(existingTrade.etd_dollars) || 0,
                        r: Number(existingTrade.etd_r) || 0,
                        ticks: Number(existingTrade.etd_ticks) || 0
                    },
                    rdt: {
                        dollars: Number(existingTrade.rdt_dollars) || 0,
                        r: Number(existingTrade.rdt_r) || 0,
                        ticks: Number(existingTrade.rdt_ticks) || 0
                    },
                    rds: {
                        dollars: Number(existingTrade.rds_dollars) || 0,
                        r: Number(existingTrade.rds_r) || 0,
                        ticks: Number(existingTrade.rds_ticks) || 0
                    },
                    risk: {
                        perShare: Number(existingTrade.risk_per_share) || 0,
                        total: Number(existingTrade.current_risk_amount) || 0
                    },
                    realized: {
                        target: Number(existingTrade.r_target_5) || 0,
                        gain: Number(existingTrade.realized_pnl) || 0,
                        percentage: Number(existingTrade.realized_pnl_percentage) || 0,
                        rrr: Number(existingTrade.risk_reward_ratio) || 0
                    },
                    price: {
                        entry: Number(existingTrade.entry_price) || 0,
                        exit: Number(existingTrade.exit_price) || 0,
                        avgCost: Number(existingTrade.entry_price) || 0,
                        stopLoss: Number(existingTrade.stop_loss_price) || 0
                    }
                };

                console.log('📊 Setting metrics with explicit number conversion:', newMetrics);
                setMetrics(newMetrics);
            } else {
                console.log('🔄 Calculating metrics for open trade');
                // For open trades, calculate metrics
                const realizedPnl = existingTrade.action_types?.reduce((total, type, index) => {
                    const shares = parseFloat(existingTrade.action_shares[index]);
                    const price = parseFloat(existingTrade.action_prices[index]);
                    const entryPrice = parseFloat(existingTrade.entry_price);

                    if (type === 'SELL') {
                        const pnl = shares * (price - entryPrice);
                        console.log('💰 Calculated PNL for SELL action:', { shares, price, entryPrice, pnl });
                        return total + pnl;
                    }
                    return total;
                }, 0) || 0;

                console.log('💰 Total realized PNL:', realizedPnl);

                setMetrics({
                    mae: {
                        price: existingTrade.mae_price || 0,
                        r: existingTrade.mae_r || 0,
                        dollars: existingTrade.mae_dollars || 0,
                        ticks: existingTrade.mae_ticks || 0
                    },
                    mfe: {
                        price: existingTrade.mfe_price || 0,
                        r: existingTrade.mfe_r || 0,
                        dollars: existingTrade.mfe_dollars || 0,
                        ticks: existingTrade.mfe_ticks || 0
                    },
                    etd: {
                        dollars: existingTrade.etd_dollars || 0,
                        r: existingTrade.etd_r || 0,
                        ticks: existingTrade.etd_ticks || 0
                    },
                    rdt: {
                        dollars: existingTrade.rdt_dollars || 0,
                        r: existingTrade.rdt_r || 0,
                        ticks: existingTrade.rdt_ticks || 0
                    },
                    rds: {
                        dollars: existingTrade.rds_dollars || 0,
                        r: existingTrade.rds_r || 0,
                        ticks: existingTrade.rds_ticks || 0
                    },
                    realized: {
                        target: existingTrade.r_target_5 || 0,
                        gain: realizedPnl,
                        percentage: existingTrade.realized_pnl_percentage || 0,
                        rrr: existingTrade.risk_reward_ratio || 0
                    }
                });
            }

            // Initialize trade details
            const tradeDetails = initializeTradeDetails(existingTrade);
            console.log('📊 Initialized trade details:', tradeDetails);
            setTradeDetails(tradeDetails);
        }
    }, [existingTrade]);

    // Memoize trade details initialization
    const initialTradeDetails = useMemo(() => {
        if (!existingTrade) {
            return {
                ticker: '',
                direction: DIRECTIONS.LONG,
                assetType: ASSET_TYPES.STOCK,
                stopLossPrice: '',
                trailingStopLoss: '',
                actions: [],
                strategy: '',
                setups: []
            };
        }
        return initializeTradeDetails(existingTrade);
    }, [existingTrade]);

    // Set current price when existingTrade changes
    useEffect(() => {
        if (existingTrade?.last_price) {
            setCurrentPrice(existingTrade.last_price);
        }
    }, [existingTrade?.last_price]);

    const actualEntryPrice = existingTrade?.entry_price || 0;
    const actualExitPrice = existingTrade?.exit_price || 0;
    const stopLossPrice = existingTrade?.stop_loss_price || 0;
    const totalShares = existingTrade?.total_shares || 0;
    const [currentAction, setCurrentAction] = useState<Action | null>(null);

    // Calculate risk per share based on entry and stop loss only
    const riskPerShare = actualEntryPrice && stopLossPrice ?
        Math.abs(actualEntryPrice - stopLossPrice) : 0;

    const [referenceDateTime, setReferenceDateTime] = useState<Date | null>(null);
    const [showDollars, setShowDollars] = useState(true);
    const [calculationStage, setCalculationStage] = useState<'fetching' | 'calculating' | 'complete' | null>(null);
    const [showMetrics, setShowMetrics] = useState(false);
    // const [calculatedMetrics, setCalculatedMetrics] = useState<MetricsState | null>(null);

    const [actionShares, setActionShares] = useState('');
    const [actionPrice, setActionPrice] = useState('');

    // State for metrics modal
    const [metricsModalProps, setMetricsModalProps] = useState<{
        ticker?: string;
        entryDate?: Date;
        exitDate?: Date;
        onPricesSubmit?: (minPrice: number, maxPrice: number) => void;
    }>({});

    // Use the useTradeNotes hook
    const {
        tags,
        setTags,
        notes,
        setNotes,
        toggleTag,
        addCustomTag,
        updateNote,
        removeTag,
        setNewTag
    } = useTradeNotes(existingTrade);

    // UI state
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
            setTradeDetails(initialTradeDetails);
        }
    }, [existingTrade?.id, isOpen, initialTradeDetails]);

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

    // Fetch current capital on mount
    useEffect(() => {
        const fetchCapital = async () => {
            try {
                const capital = await capitalService.getCurrentCapital();
                setCurrentCapital(capital || 0);
            } catch (error) {
                console.error('Error fetching current capital:', error);
                setCurrentCapital(0);
            }
        };
        fetchCapital();
    }, []);

    // Handlers
    const handleDeleteTrade = async () => {
        if (!existingTrade) return;
        await deleteTrade(existingTrade, onClose, onTradeAdded);
    };

    const handleActionTypeToggle = (index: number) => {
        toggleActionType(index, tradeDetails, setTradeDetails, currentAction, setCurrentAction);
    };

    const handleAddAction = (type: 'BUY' | 'SELL') => {
        addAction(type, tradeDetails, setTradeDetails, setCurrentAction);
    };

    const handleRemoveAction = (index: number) => {
        removeAction(index, tradeDetails, setTradeDetails, setCurrentAction);
    };

    const handleActionFieldChange = (index: number, field: keyof Action, value: any) => {
        handleActionChange(index, field, value, tradeDetails, setTradeDetails, setCurrentAction, setReferenceDateTime);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setCalculationStage('calculating');

        try {
            await submitTrade(
                tradeDetails,
                existingTrade,
                metrics,
                setMetrics,
                setCalculationStage,
                setShowMetrics,
                onClose,
                onTradeAdded,
                onSave
            );
        } finally {
            setLoading(false);
        }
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
                        className="relative max-w-[90vw] max-h-[90vh] w-full h-full bg-base-100 rounded-lg shadow-xl overflow-auto"                    >
                        <Tab.Group>
                            {/* Modal Header */}
                            <div className="bg-base-100 border-b border-base-200 px-6 py-4">
                                <div className="flex justify-between items-center">
                                    <h2 className="text-xl font-bold text-base-content">Trade Manager</h2>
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
                                                <StockDetails 
                                                    tradeDetails={tradeDetails}
                                                    setTradeDetails={setTradeDetails}
                                                />
                                                {/* Trade Actions Table */}
                                                <div className="mt-6">

                                                    {/* Strategy and Setups Selection */}
                                                    <div className="grid grid-cols-2 gap-4 mb-4">
                                                        <div>
                                                            <StrategySelector 
                                                                strategies={STRATEGIES}
                                                                selectedStrategy={tradeDetails.strategy}
                                                                strategyQuery={strategyQuery}
                                                                setStrategyQuery={setStrategyQuery}
                                                                onStrategyChange={(value) => setTradeDetails(prev => ({ ...prev, strategy: value }))}
                                                            />
                                                        </div>
                                                        <div>
                                                            <SetupsSelector 
                                                                setups={SETUPS}
                                                                selectedSetups={tradeDetails.setups}
                                                                setupsQuery={setupsQuery}
                                                                setSetupsQuery={setSetupsQuery}
                                                                onSetupAdd={(setup) => setTradeDetails(prev => ({
                                                                    ...prev,
                                                                    setups: [...prev.setups, setup]
                                                                }))}
                                                                onSetupRemove={(setup) => setTradeDetails(prev => ({
                                                                    ...prev,
                                                                    setups: prev.setups.filter(s => s !== setup)
                                                                }))}
                                                            />
                                                        </div>
                                                    </div>

                                                    {/* Added wrapper div for grouping */}
                                                    {/* Trade Actions */}
                                                    <ManageActions
                                                        actions={tradeDetails.actions}
                                                        onActionTypeToggle={handleActionTypeToggle}
                                                        onActionFieldChange={handleActionFieldChange}
                                                        onAddAction={handleAddAction}
                                                        onRemoveAction={handleRemoveAction}
                                                    />
                                                </div>
                                            </div>

                                            {/* Right Column - Trade Analytics */}
                                            <div className="w-full pl-4">
                                                {existingTrade?.status === TRADE_STATUS.OPEN ? (
                                                    <>
                                                        {/* {console.log("Passing currentPrice to OpenTradeAnalytics:", currentPrice)} */}
                                                        <OpenTradeAnalytics
                                                            tradeDetails={tradeDetails}
                                                            currentAction={currentAction}
                                                            trailingStopLoss={parseFloat(tradeDetails.trailingStopLoss)}
                                                            riskPerShare={Math.abs(parseFloat(tradeDetails.stopLossPrice) - actualEntryPrice)}
                                                            currentCapital={currentCapital}
                                                            existingTrade={existingTrade}
                                                            currentPrice={currentPrice}
                                                        />
                                                    </>
                                                ) : (

                                                    <div className="space-y-8">
                                                        <TradeAnalytics metrics={metrics} tradeDetails={tradeDetails} />
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </Tab.Panel>

                                    <Tab.Panel>
                                        <div className="space-y-6">
                                            {/* Trade Header - Now spans full width */}
                                            <TradeHeader tradeDetails={tradeDetails} metrics={metrics} />
                                            {/* Two Column Layout */}
                                            <div className="grid grid-cols-2 gap-6">
                                                {/* Left Column - Notes and Inputs */}
                                                <div className="space-y-6">
                                                    <TradeNotes
                                                        notes={notes}
                                                        tags={tags}
                                                        updateNote={updateNote}
                                                        setTags={setTags}
                                                        setNewTag={setNewTag}
                                                        removeTag={removeTag}
                                                        toggleTag={toggleTag}
                                                    />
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
                            metrics={metrics}
                            ticker={tradeDetails.ticker}
                            entryDate={tradeDetails.actions[0]?.date}
                            exitDate={tradeDetails.actions[tradeDetails.actions.length - 1]?.date}
                            entryPrice={calculateTradeBaseValues(tradeDetails.actions).entryPrice}
                            exitPrice={tradeDetails.actions[tradeDetails.actions.length - 1]?.price ? parseFloat(tradeDetails.actions[tradeDetails.actions.length - 1].price) : null}
                            isLongTrade={tradeDetails.direction === DIRECTIONS.LONG}
                            onClose={() => setShowMetrics(false)}
                            {...metricsModalProps}
                        />
                    </motion.div>
                </motion.div>
            )
            }
        </AnimatePresence >
    );
};

export default TradeHistoryModal;