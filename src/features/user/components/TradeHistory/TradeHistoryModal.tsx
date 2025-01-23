import React, { useEffect, useState, useCallback, Fragment, useMemo } from 'react';
import "react-datepicker/dist/react-datepicker.css";
import { supabase } from '../../../../config/supabaseClient';
import { toast } from 'react-toastify';
import { Trade, TRADE_STATUS, TradeDetails, MetricsState, DIRECTIONS, ASSET_TYPES, STRATEGIES, SETUPS } from '../../../../types';
import { Transition } from '@headlessui/react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { tradeSubmissionService } from '../../services/tradeSubmissionService';
import { ClosedTradeAnalytics } from './ClosedTradeAnalytics';
import { OpenTradeAnalytics } from './OpenTradeAnalytics';
import { metricsService } from '../../../../features/metrics/metricsService';
import { capitalService } from '../../../../services/capitalService';
import dayjs from 'dayjs';
import { TradeReplayChart } from '../../../../components/TradeReplayChart';
import { useDispatch, useSelector } from 'react-redux';
import { fetchOHLCVData, selectOHLCVData } from '../../../marketData/ohlcvSlice';
import { AppDispatch } from '../../../../app/store';
import { Tab } from '@headlessui/react';
import { ChevronUpDownIcon, CheckIcon } from '@heroicons/react/20/solid';
import { Combobox } from '@headlessui/react';
import MetricsCalculationProgress from '../../../../components/TradeMetrics/MetricsCalculationProgress';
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
import DateTimePicker from '../../../../components/DateTimePicker'; // Import the new DateTimePicker component
import { useTagsState, useNotesState, TagsSection, NotesSection } from './TagsAndNotes';
import { TagsAndNotesSection } from './TagsAndNotes/TagsAndNotesSection';
import LoadingOverlay from '../../../../components/Loading/LoadingOverlay';
import { ConfirmationModal } from '../../../../components/ConfirmationModal';
import { useTranslation } from 'react-i18next';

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
const calculateEntryPrice = (actions: Action[]): number => {
    const buyActions = actions.filter(a => a.type === 'BUY');
    if (buyActions.length === 0) return 0;

    const totalShares = buyActions.reduce((sum, action) => sum + parseFloat(action.shares), 0);
    const weightedSum = buyActions.reduce((sum, action) =>
        sum + parseFloat(action.shares) * parseFloat(action.price), 0);

    return weightedSum / totalShares;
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

// Component Implementation
const TradeHistoryModal: React.FC<TradeHistoryModalProps> = ({ isOpen, onClose, existingTrade, onTradeAdded, onSave }) => {
    const { t } = useTranslation();

    // Core state
    const [tradeDetails, setTradeDetails] = useState<TradeDetails>(
        existingTrade ? initializeTradeDetails(existingTrade) : defaultTradeDetails
    );

    // Initialize currentCapital with getCurrentCapital
    const [currentCapital, setCurrentCapital] = useState<any>({ data: [{ capital_amount: 0 }] });
    const [currentPrice, setCurrentPrice] = useState<number | undefined>(undefined);
    const [metrics, setMetrics] = useState<MetricsState>(initialMetricsState);

    // Performance monitoring
    useEffect(() => {
        if (isOpen) {
            console.time('TradeHistoryModal-render');
            return () => console.timeEnd('TradeHistoryModal-render');
        }
    }, [isOpen]);

    // Fetch current capital immediately when component mounts
    useEffect(() => {
        const fetchCapital = async () => {
            if (!isOpen) return;
            
            console.time('TradeHistoryModal-fetchCapital');
            try {
                const capital = await capitalService.getCurrentCapital();
                setCurrentCapital(capital);
            } catch (error) {
                console.error('Error fetching capital:', error);
            }
            console.timeEnd('TradeHistoryModal-fetchCapital');
        };

        fetchCapital();
    }, [isOpen]); // Run when modal opens

    const {
        entryTags,
        marketContextTags,
        managementTags,
        mistakeTags,
        strengthTags,
        selectedEntryTags,
        selectedMarketTags,
        selectedManagementTags,
        selectedMistakeTags,
        selectedStrengthTags,
        newEntryTag,
        newMarketTag,
        newManagementTag,
        newMistakeTag,
        newStrengthTag,
        setNewEntryTag,
        setNewMarketTag,
        setNewManagementTag,
        setNewMistakeTag,
        setNewStrengthTag,
        toggleTag,
        isTagSelected,
        addCustomTag,
        deleteTag
    } = useTagsState(existingTrade);

    const {
        entryNotes,
        setEntryNotes,
        managementNotes,
        setManagementNotes,
        contextNotes,
        setContextNotes,
        mistakeNotes,
        setMistakeNotes,
        strengthNotes,
        setStrengthNotes,
    } = useNotesState(existingTrade);

    // Reset metrics when modal is closed
    useEffect(() => {
        if (!isOpen) {
            setMetrics(initialMetricsState);
        }
    }, [isOpen]);

    // Initialize metrics when existingTrade changes
    useEffect(() => {
        if (existingTrade) {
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
            setMetrics(newMetrics);
        } else {
            setMetrics(initialMetricsState);
        }
    }, [existingTrade]);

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

                // For open trades, use the realized PnL from the trade object
                // This is already calculated correctly by tradeMetricsService
                const realizedPnl = existingTrade.realized_pnl || 0;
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
                direction: TRADE_STATUS.LONG,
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

    // Find first entry price from actions
    const firstEntryAction = existingTrade?.action_types?.findIndex(type => type === 'BUY');
    const actualEntryPrice = firstEntryAction !== -1 && firstEntryAction !== undefined
        ? parseFloat(existingTrade?.action_prices[firstEntryAction] || '0')
        : existingTrade?.entry_price || 0;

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

    const [chartError, setChartError] = useState<boolean>(false);

    const handleRetryChart = useCallback(() => {
        if (!tradeDetails?.ticker) return;
        setChartError(false);
        setIsLoadingChart(true);
        
        // Dispatch the fetch action
        dispatch(fetchOHLCVData({
            ticker: tradeDetails.ticker,
            startTime: new Date(tradeDetails.actions[0].date).toISOString(),
            endTime: new Date(tradeDetails.actions[tradeDetails.actions.length - 1].date || new Date()).toISOString()
        }))
        .unwrap()
        .catch(() => {
            setChartError(true);
            toast.error('Failed to load chart data. Please try again.');
        })
        .finally(() => {
            setIsLoadingChart(false);
        });
    }, [dispatch, tradeDetails]);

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

    const handleDeleteClick = (e: React.MouseEvent) => {
        e.preventDefault();
        setIsDeleteModalOpen(true);
    };

    const handleConfirmDelete = async () => {
        try {
            await handleDeleteTrade();
            setIsDeleteModalOpen(false);
            onClose();
            toast.success('Trade deleted successfully');
        } catch (error) {
            console.error('Error deleting trade:', error);
            toast.error('Failed to delete trade');
        }
    };

    const handleCancelDelete = () => {
        setIsDeleteModalOpen(false);
    };

    const toggleActionType = (index: number) => {
        const updatedActions = [...tradeDetails.actions];
        const currentType = updatedActions[index].type;
        const newType = currentType === 'BUY' ? 'SELL' : 'BUY';
        updatedActions[index] = {
            ...updatedActions[index],
            type: newType
        };

        setTradeDetails(prev => ({
            ...prev,
            actions: updatedActions
        }));

        // Update currentAction if this is the action being toggled
        if (currentAction && index === tradeDetails.actions.length - 1) {
            setCurrentAction({
                ...currentAction,
                type: newType
            });
        }
    };

    const addAction = (type: 'BUY' | 'SELL') => {
        // Get the date from the last action, or use current date if no actions exist
        const lastAction = tradeDetails.actions[tradeDetails.actions.length - 1];
        const newAction = {
            type,
            date: lastAction ? new Date(lastAction.date) : new Date(), // Copy last action's time or use current
            shares: '',
            price: '',
        };
        setTradeDetails({
            ...tradeDetails,
            actions: [...tradeDetails.actions, newAction]
        });
        setCurrentAction(newAction);
    };

    const removeAction = (index: number) => {
        const updatedActions = [...tradeDetails.actions];
        updatedActions.splice(index, 1);
        setTradeDetails({ ...tradeDetails, actions: updatedActions });
        setCurrentAction(null);
    };

    const handleActionChange = (index: number, field: string, value: any) => {
        try {
            const updatedActions = [...tradeDetails.actions];
            const action = { ...updatedActions[index] };

            if (field === 'date') {
                // Validate date before setting
                const newDate = new Date(value);
                if (isNaN(newDate.getTime())) {
                    toast.error('Invalid date format', {
                        position: "top-right",
                        autoClose: 3000
                    });
                    return;
                }
                action[field] = newDate;
                setReferenceDateTime(action.date);  // Keep reference time update
            } else {
                action[field] = value;
            }

            updatedActions[index] = action;
            
            setTradeDetails(prev => ({
                ...prev,
                actions: updatedActions
            }));

            // Keep tracking current action
            if (index === tradeDetails.actions.length - 1) {
                setCurrentAction(action);
            }
        } catch (error) {
            toast.error('Invalid input format', {
                position: "top-right",
                autoClose: 3000
            });
        }
    };

    const handleDateTimeChange = (field: string, value: string) => {
        try {
            const parsedDate = dayjs(value);
            if (!parsedDate.isValid()) {
                toast.error(`Invalid ${field} format`);
                return;
            }
            setTradeDetails(prev => ({
                ...prev,
                [field]: value
            }));
        } catch (error) {
            toast.error(`Invalid ${field} format`);
        }
    };

    const hasChanges = (): boolean => {
        if (!existingTrade) {
            console.log('New trade, always has changes');
            return true;
        }

        console.log('Checking for changes...');

        // Helper function to normalize numbers/strings for comparison
        const normalize = (val: any): string => {
            if (val === null || val === undefined) return '';
            return val.toString().trim();
        };

        // Helper function to normalize dates for comparison
        const normalizeDate = (date: Date | string): string => {
            if (!date) return '';
            if (typeof date === 'string') return new Date(date).toISOString();
            return date.toISOString();
        };

        // Compare trade details
        const tradeChanged = 
            normalize(existingTrade.ticker) !== normalize(tradeDetails.ticker) ||
            normalize(existingTrade.direction) !== normalize(tradeDetails.direction) ||
            normalize(existingTrade.asset_type) !== normalize(tradeDetails.assetType) ||
            normalize(existingTrade.stop_loss_price) !== normalize(tradeDetails.stopLossPrice) ||
            normalize(existingTrade.trailing_stoploss) !== normalize(tradeDetails.trailingStopLoss) ||
            normalize(existingTrade.strategy) !== normalize(tradeDetails.strategy) ||
            JSON.stringify(existingTrade.setups?.sort()) !== JSON.stringify(tradeDetails.setups?.sort());

        console.log('Trade details changed?', tradeChanged);
        if (tradeChanged) {
            console.log('Different values:', {
                ticker: { old: existingTrade.ticker, new: tradeDetails.ticker },
                direction: { old: existingTrade.direction, new: tradeDetails.direction },
                assetType: { old: existingTrade.asset_type, new: tradeDetails.assetType },
                stopLoss: { old: existingTrade.stop_loss_price, new: tradeDetails.stopLossPrice },
                trailing: { old: existingTrade.trailing_stoploss, new: tradeDetails.trailingStopLoss },
                strategy: { old: existingTrade.strategy, new: tradeDetails.strategy },
                setups: { old: existingTrade.setups, new: tradeDetails.setups }
            });
        }

        // Compare actions - normalize all values first
        const normalizedExistingActions = existingTrade.action_types?.map((type, index) => ({
            type: normalize(type),
            price: normalize(existingTrade.action_prices[index]),
            shares: normalize(existingTrade.action_shares[index]),
            date: normalizeDate(existingTrade.action_datetimes[index])
        })) || [];

        const normalizedCurrentActions = tradeDetails.actions.map(action => ({
            type: normalize(action.type),
            price: normalize(action.price),
            shares: normalize(action.shares),
            date: normalizeDate(action.date)
        }));

        const actionsChanged = 
            normalizedExistingActions.length !== normalizedCurrentActions.length ||
            JSON.stringify(normalizedExistingActions) !== JSON.stringify(normalizedCurrentActions);

        console.log('Actions changed?', actionsChanged);
        if (actionsChanged) {
            console.log('Actions comparison:', {
                oldActions: normalizedExistingActions,
                newActions: normalizedCurrentActions
            });
        }

        // Compare tags - sort arrays before comparing to ignore order
        const normalizeTags = (tags: string[] = []): string[] => 
            [...tags].sort().map(normalize);

        const tagsChanged =
            JSON.stringify(normalizeTags(existingTrade.applied_entry_tags)) !== JSON.stringify(normalizeTags(selectedEntryTags)) ||
            JSON.stringify(normalizeTags(existingTrade.applied_market_tags)) !== JSON.stringify(normalizeTags(selectedMarketTags)) ||
            JSON.stringify(normalizeTags(existingTrade.applied_management_tags)) !== JSON.stringify(normalizeTags(selectedManagementTags)) ||
            JSON.stringify(normalizeTags(existingTrade.applied_mistake_tags)) !== JSON.stringify(normalizeTags(selectedMistakeTags)) ||
            JSON.stringify(normalizeTags(existingTrade.applied_strength_tags)) !== JSON.stringify(normalizeTags(selectedStrengthTags));

        console.log('Tags changed?', tagsChanged);
        if (tagsChanged) {
            console.log('Tags comparison:', {
                entry: { old: existingTrade.applied_entry_tags, new: selectedEntryTags },
                market: { old: existingTrade.applied_market_tags, new: selectedMarketTags },
                management: { old: existingTrade.applied_management_tags, new: selectedManagementTags },
                mistakes: { old: existingTrade.applied_mistake_tags, new: selectedMistakeTags },
                strengths: { old: existingTrade.applied_strength_tags, new: selectedStrengthTags }
            });
        }

        // Compare notes - normalize to handle null/undefined
        const notesChanged =
            normalize(existingTrade.entry_notes) !== normalize(entryNotes) ||
            normalize(existingTrade.context_notes) !== normalize(contextNotes) ||
            normalize(existingTrade.management_notes) !== normalize(managementNotes) ||
            normalize(existingTrade.mistake_notes) !== normalize(mistakeNotes) ||
            normalize(existingTrade.strength_notes) !== normalize(strengthNotes);

        console.log('Notes changed?', notesChanged);
        if (notesChanged) {
            console.log('Notes comparison:', {
                entry: { old: existingTrade.entry_notes, new: entryNotes },
                context: { old: existingTrade.context_notes, new: contextNotes },
                management: { old: existingTrade.management_notes, new: managementNotes },
                mistakes: { old: existingTrade.mistake_notes, new: mistakeNotes },
                strengths: { old: existingTrade.strength_notes, new: strengthNotes }
            });
        }

        const hasChanged = tradeChanged || actionsChanged || tagsChanged || notesChanged;
        console.log('Final result - Has changes?', hasChanged);
        return hasChanged;
    };

    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        console.log('Submit button clicked, checking for changes...');
        
        // If no changes, just close the modal
        if (!hasChanges()) {
            console.log('No changes detected, closing modal without computation');
            onClose();
            return;
        }

        console.log('Changes detected, proceeding with save...');
        setIsSubmitting(true);
        
        try {
            // Calculate if the trade will be closed based on remaining shares
            const remainingShares = tradeDetails.actions.reduce((total, action) => {
                const shares = parseFloat(action.shares);
                return action.type === 'BUY' ? total + shares : total - shares;
            }, 0);
            
            // Only show calculation progress for closed trades without existing metrics
            const needsMetricsCalculation = remainingShares === 0 && 
                (!metrics.mae.price || !metrics.mfe.price);
            
            console.log("Needs metrics calculation?", needsMetricsCalculation, remainingShares, metrics.mae, metrics.mfe);
                
            if (needsMetricsCalculation) {
                console.log("Entering calculation stage since no MAE and MFE price logged");
                setCalculationStage('calculating');
            }

            // Include tags and notes in tradeDetails
            const updatedTradeDetails = {
                ...tradeDetails,
                selectedEntryTags,
                selectedMarketTags,
                selectedManagementTags,
                selectedMistakeTags,
                selectedStrengthTags,
                entryNotes,
                contextNotes,
                managementNotes,
                mistakeNotes,
                strengthNotes
            };

            const result = await tradeSubmissionService.submitTrade(
                updatedTradeDetails,
                existingTrade,
                metrics,
                setMetrics,
                () => {
                    if (onTradeAdded) {
                        onTradeAdded(existingTrade);
                    }
                },
                onSave,
                onClose,
                setCalculationStage,
                setShowMetrics,
                setMetricsModalProps,
                initialMetricsState,
                setLoading
            );
        } catch (error: any) {
            console.error('Failed to save trade:', error);
            setCalculationStage(null);
            setShowMetrics(false);
            // Display specific error message if available
            if (error.message) {
                toast.error(`Failed to save trade: ${error.message}`);
            } else {
                toast.error('Failed to save trade. Please try again.');
            }
            // Log additional error details if available
            if (error.details) console.error('Error details:', error.details);
            if (error.hint) console.error('Error hint:', error.hint);
        } finally {
            setIsSubmitting(false);
        }
    };

    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

    return (
        <>
            {isOpen && (
                
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
                    <div className="relative max-w-[90vw] max-h-[90vh] w-full h-full bg-base-100 rounded-lg shadow-xl overflow-auto">
                        <Tab.Group>
                            {/* Modal Header */}
                            <div className="bg-base-100 border-b border-base-200 px-6 py-4">
                                <div className="flex justify-between items-center">
                                    <h2 className="text-xl font-bold text-base-content">{t('tradeHistory.modal.tradeManager')}</h2>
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
                                        {t('tradeHistory.modal.details')}
                                    </Tab>
                                    <Tab
                                        className={({ selected }) =>
                                            `px-4 py-2 rounded-lg transition-colors duration-200 ${selected ? 'bg-primary text-primary-content' : 'hover:bg-base-200'
                                            }`
                                        }
                                    >
                                        {t('tradeHistory.modal.notesAndMistakes')}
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
                                                <div className="card bg-base-200 shadow-xl">
                                                    <div className="card-body p-6">
                                                        <h3 className="card-title text-gray-300 mb-4">{t('tradeHistory.modal.tradeDetails')}</h3>
                                                        <div className="grid grid-cols-5 gap-4">
                                                            {/* Trade Details Fields */}
                                                            <div>
                                                                <label className="label text-sm font-medium text-base-content/70">{t('tradeHistory.form.ticker')}</label>
                                                                <input
                                                                    type="text"
                                                                    className="input input-bordered w-full bg-base-300 font-medium"
                                                                    value={tradeDetails.ticker}
                                                                    onChange={e => setTradeDetails(prev => ({ ...prev, ticker: e.target.value.toUpperCase() }))}
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="label text-sm font-medium text-base-content/70">{t('tradeHistory.form.assetType')}</label>
                                                                <select
                                                                    className="select select-bordered w-full bg-base-300 font-medium"
                                                                    value={tradeDetails.assetType}
                                                                    onChange={e => setTradeDetails(prev => ({ ...prev, assetType: e.target.value }))}
                                                                >
                                                                    <option value={ASSET_TYPES.STOCK}>{t('tradeHistory.form.stock')}</option>
                                                                    <option value={ASSET_TYPES.OPTION}>{t('tradeHistory.form.option')}</option>
                                                                    <option value={ASSET_TYPES.CRYPTO}>{t('tradeHistory.form.crypto')}</option>
                                                                    {/* <option value={ASSET_TYPES.FOREX}>{t('tradeHistory.form.forex')}</option> */}
                                                                </select>
                                                            </div>
                                                            <div>
                                                                <label className="label text-sm font-medium text-base-content/70">{t('tradeHistory.form.initialSL')}</label>
                                                                <input
                                                                    type="number"
                                                                    step="0.01"
                                                                    className="input input-bordered w-full bg-base-300 font-medium"
                                                                    value={tradeDetails.stopLossPrice}
                                                                    onChange={e => setTradeDetails(prev => ({ ...prev, stopLossPrice: e.target.value }))}
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="label text-sm font-medium text-base-content/70">{t('tradeHistory.form.trailingSL')}</label>
                                                                <input
                                                                    type="number"
                                                                    step="0.01"
                                                                    className="input input-bordered w-full bg-base-300 font-medium"
                                                                    value={tradeDetails.trailingStopLoss}
                                                                    onChange={e => setTradeDetails(prev => ({ ...prev, trailingStopLoss: e.target.value }))}
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="label text-sm font-medium text-base-content/70">{t('tradeHistory.form.direction')}</label>
                                                                <button
                                                                    className={`btn w-full font-medium ${tradeDetails.direction === 'LONG' ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-rose-500 hover:bg-rose-600'} text-white border-none`}
                                                                    onClick={() => setTradeDetails(prev => ({
                                                                        ...prev,
                                                                        direction: prev.direction === 'LONG' ? 'SHORT' : 'LONG'
                                                                    }))}
                                                                >
                                                                    {tradeDetails.direction}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    {/* Strategy and Setups Selection */}
                                                    <div className="grid grid-cols-2 gap-4 mb-4 px-6"> {/* Added px-6 for padding */}
                                                        <div className="max-w-[300px]"> {/* Added max-width constraint */}
                                                            <label className="text-sm text-base-content/70 mb-2 block">{t('tradeHistory.form.strategy')}</label>
                                                            <Combobox
                                                                as="div"
                                                                value={tradeDetails.strategy}
                                                                onChange={(value) => setTradeDetails(prev => ({ ...prev, strategy: value }))}
                                                            >
                                                                <div className="relative">
                                                                    <Combobox.Input
                                                                        className="w-full rounded-lg border border-base-content/10 bg-base-200/50 py-2 pl-3 pr-10 text-sm leading-5 focus:border-primary/30 focus:ring-2 focus:ring-primary/20 focus:outline-none"
                                                                        onChange={(event) => setStrategyQuery(event.target.value)}
                                                                        displayValue={(strategy: string) => strategy}
                                                                    />
                                                                    <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                                                                        <ChevronUpDownIcon className="h-5 w-5 text-base-content/40" aria-hidden="true" />
                                                                    </Combobox.Button>
                                                                </div>
                                                                <Transition
                                                                    as={Fragment}
                                                                    leave="transition ease-in duration-100"
                                                                    leaveFrom="opacity-100"
                                                                    leaveTo="opacity-0"
                                                                    afterLeave={() => setStrategyQuery('')}
                                                                >
                                                                    <Combobox.Options className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-md bg-base-200 py-1 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none text-sm">
                                                                        {filteredStrategies.length === 0 && strategyQuery !== '' ? (
                                                                            <div className="relative cursor-default select-none py-2 px-4 text-base-content/70">
                                                                                Nothing found.
                                                                            </div>
                                                                        ) : (
                                                                            filteredStrategies.map((strategy) => (
                                                                                <Combobox.Option
                                                                                    key={strategy}
                                                                                    className={({ active }) =>
                                                                                        `relative cursor-pointer select-none py-2 pl-10 pr-4 ${active ? 'bg-primary/20 text-base-content' : 'text-base-content/70'}`
                                                                                    }
                                                                                    value={strategy}
                                                                                >
                                                                                    {({ selected, active }) => (
                                                                                        <>
                                                                                            <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                                                {strategy}
                                                                                            </span>
                                                                                            {selected ? (
                                                                                                <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${active ? 'text-base-content' : 'text-primary'}`}>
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
                                                            </Combobox>
                                                        </div>
                                                        <div>
                                                            <label className="text-sm text-base-content/70 mb-2 block">{t('tradeHistory.form.setups')}</label>
                                                            <div className="space-y-2">
                                                                <Combobox
                                                                    as="div"
                                                                    value=""
                                                                    onChange={(value) => {
                                                                        if (value && !tradeDetails.setups.includes(value)) {
                                                                            setTradeDetails(prev => ({
                                                                                ...prev,
                                                                                setups: [...prev.setups, value]
                                                                            }));
                                                                        }
                                                                    }}
                                                                >
                                                                    <div className="relative">
                                                                        <Combobox.Input
                                                                            className="w-full rounded-lg border border-base-content/10 bg-base-200/50 py-2 pl-3 pr-10 text-sm leading-5 focus:border-primary/30 focus:ring-2 focus:ring-primary/20 focus:outline-none"
                                                                            onChange={(event) => setSetupsQuery(event.target.value)}
                                                                            displayValue={() => ""}
                                                                        />
                                                                        <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                                                                            <ChevronUpDownIcon className="h-5 w-5 text-base-content/40" aria-hidden="true" />
                                                                        </Combobox.Button>
                                                                    </div>
                                                                    <Transition
                                                                        as={Fragment}
                                                                        leave="transition ease-in duration-100"
                                                                        leaveFrom="opacity-100"
                                                                        leaveTo="opacity-0"
                                                                        afterLeave={() => setSetupsQuery('')}
                                                                    >
                                                                        <Combobox.Options className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-md bg-base-200 py-1 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none text-sm">
                                                                            {filteredSetups.length === 0 && setupsQuery !== '' ? (
                                                                                <div className="relative cursor-default select-none py-2 px-4 text-base-content/70">
                                                                                    Nothing found.
                                                                                </div>
                                                                            ) : (
                                                                                filteredSetups.map((setup) => (
                                                                                    <Combobox.Option
                                                                                        key={setup}
                                                                                        className={({ active }) =>
                                                                                            `relative cursor-pointer select-none py-2 pl-10 pr-4 ${active ? 'bg-primary/20 text-base-content' : 'text-base-content/70'}`
                                                                                        }
                                                                                        value={setup}
                                                                                    >
                                                                                        {({ selected, active }) => (
                                                                                            <>
                                                                                                <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                                                                    {setup}
                                                                                                </span>
                                                                                                {selected ? (
                                                                                                    <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${active ? 'text-base-content' : 'text-primary'}`}>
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
                                                                </Combobox>

                                                                <div className="flex flex-wrap gap-2 mt-2">
                                                                    {tradeDetails.setups.map((setup) => (
                                                                        <div key={setup} className="badge badge-primary gap-1">
                                                                            {setup}
                                                                            <button
                                                                                onClick={() => setTradeDetails(prev => ({
                                                                                    ...prev,
                                                                                    setups: prev.setups.filter(s => s !== setup)
                                                                                }))}
                                                                                className="btn btn-ghost btn-xs btn-circle"
                                                                            >
                                                                                <XMarkIcon className="h-3 w-3" />
                                                                            </button>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Trade Actions Table */}
                                                <div className="mt-6">

                                                    {/* Added wrapper div for grouping */}
                                                    <div className="mt-4 pt-8"> {/* Increased top margin for separation */}
                                                        <div className="card bg-base-200 shadow-xl"> {/* Using DaisyUI card component */}

                                                            <div className="card-body p-6">
                                                                <h3 className="card-title text-gray-300 mb-4">{t('tradeHistory.modal.managePositions')}</h3>
                                                                {/* Added max height and overflow for scrolling */}
                                                                <div className="max-h-[500px] overflow-y-auto overflow-x-auto rounded-lg bg-base-100 p-4">
                                                                    <table className="table w-full">
                                                                        <thead className="sticky top-0 bg-base-100 z-10"> {/* Make header sticky */}
                                                                            <tr>
                                                                                <th>{t('tradeHistory.modal.type')}</th>
                                                                                <th>{t('tradeHistory.modal.dateTime')}</th>
                                                                                <th>{t('tradeHistory.modal.shares')}</th>
                                                                                <th>{t('tradeHistory.modal.price')}</th>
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
                                                                                            name="shares"
                                                                                            value={action.shares}
                                                                                            onChange={(e) => handleActionChange(index, 'shares', parseFloat(e.target.value))}
                                                                                            className="input input-bordered input-sm w-full max-w-xs bg-base-200"
                                                                                        />
                                                                                    </td>
                                                                                    <td>
                                                                                        <input
                                                                                            type="number"
                                                                                            name="price"
                                                                                            value={action.price}
                                                                                            onChange={(e) => handleActionChange(index, 'price', parseFloat(e.target.value))}
                                                                                            className="input input-bordered input-sm w-full max-w-xs bg-base-200"
                                                                                        />
                                                                                    </td>
                                                                                </tr>
                                                                            ))}
                                                                        </tbody>
                                                                    </table>
                                                                </div>

                                                                <div className="flex justify-center items-center gap-2 mt-4">
                                                                    <button
                                                                        className="btn btn-sm bg-emerald-500 hover:bg-emerald-800 text-white border-none"
                                                                        onClick={() => addAction('BUY')}
                                                                    >
                                                                        {t('tradeHistory.modal.buy')}
                                                                    </button>
                                                                    <button
                                                                        className="btn btn-sm bg-rose-500 hover:bg-rose-800 text-white border-none"
                                                                        onClick={() => addAction('SELL')}
                                                                    >
                                                                        {t('tradeHistory.modal.sell')}
                                                                    </button>
                                                                    {tradeDetails.actions.length > 0 && (
                                                                        <button
                                                                            className="btn btn-sm btn-warning"
                                                                            onClick={() => removeAction(tradeDetails.actions.length - 1)}
                                                                        >
                                                                            {t('tradeHistory.modal.deleteAction')}
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Right Column - Trade Analytics */}
                                            <div className="w-full pl-4">
                                                {existingTrade?.status === TRADE_STATUS.OPEN ? (
                                                    <OpenTradeAnalytics
                                                        tradeDetails={tradeDetails}
                                                        currentAction={currentAction}
                                                        trailingStopLoss={tradeDetails.trailingStopLoss}
                                                        existingTrade={existingTrade}
                                                        currentCapital={currentCapital}
                                                        currentPrice={currentPrice}
                                                        riskPerShare={riskPerShare}
                                                    />
                                                ) : (
                                                    <ClosedTradeAnalytics
                                                        metrics={metrics}
                                                        tradeDetails={tradeDetails}
                                                    />
                                                )}
                                            </div>
                                        </div>
                                    </Tab.Panel>

                                    <Tab.Panel>
                                        <div className="space-y-6">
                                            {/* Trade Header - Now spans full width */}
                                            <div className="bg-base-200/50 backdrop-blur-sm rounded-lg p-4">
                                                <div className="flex items-center justify-between mb-4">
                                                    <div className="flex items-center gap-4">
                                                        <div className="text-2xl font-bold">{tradeDetails.ticker}</div>
                                                        <div className="badge badge-lg" style={{
                                                            backgroundColor: tradeDetails.direction === 'LONG' ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                                                            color: tradeDetails.direction === 'LONG' ? 'rgb(34, 197, 94)' : 'rgb(239, 68, 68)'
                                                        }}>
                                                            {tradeDetails.direction}
                                                        </div>
                                                        {/* {metrics?.realized?.rrr && (
                                                            <div className={`badge badge-lg ${metrics?.realized?.rrr >= 1 ? 'badge-success' : 'badge-error'}`}>
                                                                {metrics?.realized?.rrr.toFixed(2)}R
                                                            </div>
                                                        )} */}
                                                        {tradeDetails.strategy && (
                                                            <div className="badge badge-lg badge-info">{tradeDetails.strategy}</div>
                                                        )}
                                                        {tradeDetails.setups && tradeDetails.setups.map((setup, idx) => (
                                                            <div key={idx} className="badge badge-lg badge-ghost">{setup}</div>
                                                        ))}
                                                    </div>
                                                </div>

                                                {/* Trade Stats Grid */}
                                                <div className="grid grid-cols-6 gap-4">
                                                    {/* P&L Stats */}
                                                    <div className="stats shadow bg-base-300/30">
                                                        <div className="stat p-2">
                                                            <div className="stat-title text-xs">{t('tradeHistory.modal.pnl')}</div>
                                                            <div className={`stat-value text-lg ${metrics?.realized?.gain >= 0 ? 'text-success' : 'text-error'}`}>
                                                                ${metrics?.realized?.gain.toFixed(2)}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="stats shadow bg-base-300/30">
                                                        <div className="stat p-2">
                                                            <div className="stat-title text-xs">{t('tradeHistory.modal.pnlPercentage')}</div>
                                                            <div className={`stat-value text-lg ${metrics?.realized?.percentage >= 0 ? 'text-success' : 'text-error'}`}>
                                                                {metrics?.realized?.percentage.toFixed(2)}%
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="stats shadow bg-base-300/30">
                                                        <div className="stat p-2">
                                                            <div className="stat-title text-xs">{t('tradeHistory.modal.realizedRRR')}</div>
                                                            <div className={`stat-value text-lg ${metrics?.realized?.rrr >= 0 ? 'text-success' : 'text-error'}`}>
                                                                {metrics?.realized?.rrr.toFixed(2)}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* MAE Stats */}
                                                    <div className="stats shadow bg-base-300/30">
                                                        <div className="stat p-2">
                                                            <div className="stat-title text-xs">{t('tradeHistory.modal.mae')}</div>
                                                            <div className="stat-value text-lg text-error">
                                                                {metrics?.mae?.r ? `${metrics?.mae?.r.toFixed(2)}R` : '-'}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* MFE Stats */}
                                                    <div className="stats shadow bg-base-300/30">
                                                        <div className="stat p-2">
                                                            <div className="stat-title text-xs">{t('tradeHistory.modal.mfe')}</div>
                                                            <div className="stat-value text-lg text-success">
                                                                {metrics?.mfe?.r ? `${metrics?.mfe?.r.toFixed(2)}R` : '-'}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Duration */}
                                                    <div className="stats shadow bg-base-300/30">
                                                        <div className="stat p-2">
                                                            <div className="stat-title text-xs">{t('tradeHistory.modal.holdingPeriod')}</div>
                                                            <div className="stat-value text-lg">
                                                                {dayjs(tradeDetails.actions[tradeDetails.actions.length - 1]?.date).diff(dayjs(tradeDetails.actions[0]?.date), 'minute')}m
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Two Column Layout */}
                                            <div className="grid grid-cols-2 gap-6">
                                                {/* Left Column - Notes and Inputs */}
                                                <div>
                                                    <TagsAndNotesSection
                                                        // Tags props
                                                        entryTags={entryTags}
                                                        marketContextTags={marketContextTags}
                                                        managementTags={managementTags}
                                                        mistakeTags={mistakeTags}
                                                        strengthTags={strengthTags}
                                                        selectedEntryTags={selectedEntryTags}
                                                        selectedMarketTags={selectedMarketTags}
                                                        selectedManagementTags={selectedManagementTags}
                                                        selectedMistakeTags={selectedMistakeTags}
                                                        selectedStrengthTags={selectedStrengthTags}
                                                        newEntryTag={newEntryTag}
                                                        newMarketTag={newMarketTag}
                                                        newManagementTag={newManagementTag}
                                                        newMistakeTag={newMistakeTag}
                                                        newStrengthTag={newStrengthTag}
                                                        setNewEntryTag={setNewEntryTag}
                                                        setNewMarketTag={setNewMarketTag}
                                                        setNewManagementTag={setNewManagementTag}
                                                        setNewMistakeTag={setNewMistakeTag}
                                                        setNewStrengthTag={setNewStrengthTag}
                                                        toggleTag={toggleTag}
                                                        addCustomTag={addCustomTag}
                                                        deleteTag={deleteTag}
                                                        isTagSelected={isTagSelected}
                                                        
                                                        // Notes props
                                                        entryNotes={entryNotes}
                                                        managementNotes={managementNotes}
                                                        contextNotes={contextNotes}
                                                        mistakeNotes={mistakeNotes}
                                                        strengthNotes={strengthNotes}
                                                        setEntryNotes={setEntryNotes}
                                                        setManagementNotes={setManagementNotes}
                                                        setContextNotes={setContextNotes}
                                                        setMistakeNotes={setMistakeNotes}
                                                        setStrengthNotes={setStrengthNotes}
                                                        tradeId={existingTrade?.id}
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
                                                                maePrice={metrics?.mae?.price}
                                                                mfePrice={metrics?.mfe?.price}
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
                                    {/* <button className="btn" onClick={onClose}>{t('tradeHistory.modal.close')}</button> */}
                                    <button className="btn btn-error" onClick={handleDeleteClick}>{t('tradeHistory.modal.deleteTrade')}</button>
                                    <button className="btn btn-primary" onClick={handleSubmit}>{t('tradeHistory.modal.save')}</button>
                                </div>
                            </div>

                            {isSubmitting && (
                                <LoadingOverlay 
                                    loading={isSubmitting}
                                    children={null}
                                    message={t('tradeHistory.modal.savingTrade')}
                                />
                            )}

                            <ConfirmationModal
                                isOpen={isDeleteModalOpen}
                                onClose={handleCancelDelete}
                                onConfirm={handleConfirmDelete}
                                title={t('tradeHistory.modal.deleteTrade')}
                                message={`${t('tradeHistory.modal.deleteTradeConfirmation')} ${t('tradeHistory.modal.deleteTradeWarning')}`}
                                confirmText={t('tradeHistory.modal.deleteTrade')}
                                cancelText={t('tradeHistory.modal.cancel')}
                                confirmButtonClass="btn-error"
                            />
                        </Tab.Group>

                        {/* Add MetricsCalculationProgress */}
                        <MetricsCalculationProgress
                            isVisible={showMetrics}
                            stage={calculationStage}
                            metrics={metrics}
                            ticker={tradeDetails.ticker}
                            entryDate={tradeDetails.actions[0]?.date}
                            exitDate={tradeDetails.actions[tradeDetails.actions.length - 1]?.date}
                            entryPrice={calculateEntryPrice(tradeDetails.actions)}
                            firstEntryPrice={tradeDetails.actions[0]?.price ? parseFloat(tradeDetails.actions[0].price) : null}
                            exitPrice={tradeDetails.actions[tradeDetails.actions.length - 1]?.price ? parseFloat(tradeDetails.actions[tradeDetails.actions.length - 1].price) : null}
                            isLongTrade={tradeDetails.direction === DIRECTIONS.LONG}
                            {...metricsModalProps}
                        />
                    </div>
                </div>
            )}
        </>
    );
};

export default TradeHistoryModal;