import React, { useEffect, useState, useCallback, Fragment, useMemo } from 'react';
import { UTCTimestamp } from 'lightweight-charts';
import "react-datepicker/dist/react-datepicker.css";
import { supabase } from '../../../../config/supabaseClient';
import debounce from 'lodash/debounce';
import { Disclosure } from '@headlessui/react';
import { ChevronUpIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { toast } from 'react-toastify';
import { Trade, TRADE_STATUS, DIRECTIONS, ASSET_TYPES, STRATEGIES, SETUPS } from '../../../../types';
import { metricsService } from '../../../../features/metrics/metricsService';
import { capitalService } from '../../../../services/capitalService';
import OpenTradeAnalytics from './OpenTradeAnalytics';
import dayjs from 'dayjs';
import { TradeReplayChart } from '../../../../components/TradeReplayChart';
import { useDispatch, useSelector } from 'react-redux';
import { fetchOHLCVData, selectOHLCVData } from '../../../marketData/ohlcvSlice';
import { AppDispatch } from '../../../../app/store';
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from 'framer-motion';
import { Tab } from '@headlessui/react';
import { CheckIcon } from '@heroicons/react/20/solid';
import { Combobox } from '@headlessui/react';
import {
    ArrowTrendingUpIcon, ArrowTrendingDownIcon, ArrowsPointingOutIcon,
    ChartBarIcon, ExclamationTriangleIcon, ShieldCheckIcon
} from '@heroicons/react/24/outline';
import MetricsCalculationProgress from '../../../../components/TradeMetrics/MetricsCalculationProgress';
import { ArrowPathIcon, ChevronUpDownIcon } from '@heroicons/react/24/outline';
import { Line } from 'react-chartjs-2';
import { AnimatedEfficiency } from './AnimatedEfficiency';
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
import { TradeDetails, Action, MetricsState, TradeMarker, PredictiveMetrics, TradeHistoryModalProps, Tag } from '../../../../types';
import TagManagementSection from './TagManagementSection';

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

// Component Implementation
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
        if (!existingTrade) return;

        const initializeModal = async () => {
            // Fetch capital
            const { data: capitalData } = await capitalService.getCurrentCapital();
            const capital = capitalData?.[0]?.capital_amount || await capitalService.getStartingCapital();
            setCurrentCapital(capital);

            // Calculate metrics directly
            const actualEntryPrice = existingTrade.entry_price || 0;
            const actualExitPrice = existingTrade.exit_price || 0;
            const stopLossPrice = existingTrade.stop_loss_price || 0;

            const metrics = {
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
                    perShare: Math.abs(actualEntryPrice - stopLossPrice),
                    total: Math.abs(actualEntryPrice - stopLossPrice) * (existingTrade.total_shares || 0)
                },
            };

            setMetrics(metrics);
        };

        initializeModal();
    }, [existingTrade]); // Only depend on existingTrade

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

    // Add state to track if MAE/MFE have been entered
    const [hasMaeMfeValues, setHasMaeMfeValues] = useState(false);

    // Check for existing MAE/MFE values when trade loads
    useEffect(() => {
        if (existingTrade) {
            setHasMaeMfeValues(
                existingTrade.mae_price != null && 
                existingTrade.mfe_price != null && 
                existingTrade.mae_price !== 0 && 
                existingTrade.mfe_price !== 0
            );
        }
    }, [existingTrade]);

    // State for tags from user_settings
    const [entryTags, setEntryTags] = useState<string[]>([
        // Volume Signals
        'HVE', 'Above Average Volume', 'HVY', 'HVIPO',
        // Price Action
        'Strong RS', 'Trendline Breakout', 'Tight Price Action', 'Low Volume Pullback',
        // Moving Averages
        'Above EMA8', 'Above EMA21', 'EMA8 Cross EMA21',
        // Market Structure
        'Higher Lows',
        // Fundemntal Analysis
        'News', 'Sales Growth', 'Earning Growth', 'Earning Catalyst', 'Analyst Upgrade'
    ]);

    const [marketContextTags, setMarketContextTags] = useState<string[]>([
        // QQQ Conditions
        'QQQ > EMA8', 'QQQ > EMA21', 'QQQ EMA8 > EMA21',
        // SPY Conditions
        'SPY > EMA8', 'SPY > EMA21', 'SPY EMA8 > EMA21',
        // Sector Rotation
        'Sector Leading', 'Sector Lagging',
    ]);

    const [managementTags, setManagementTags] = useState<string[]>([
        // Entry Management
        'Starter Position', 'Full Position', 'Scaled In Lower',
        // Profit Taking
        'Trimmed 2R', 'Trimmed 3R', 'Trimmed 5R', 'Partial at Target',
        // Stop Management
        'Moved Stop to Entry', 'Trailed with EMA8', 'Trailed with EMA21',
        // Exit Execution
        'Stopped Out', 'Mental Stop Hit', 'Technical Exit',
        // Position Adjustments
        'Added on Strength', 'Added on Pullback'
    ]);

    const [mistakeTags, setMistakeTags] = useState<string[]>([
        // Entry Mistakes
        'Late Entry', 'Chased Entry', 'Poor Location', 'No Setup',
        // Technical Mistakes
        'Ignored Stop', 'Position Too Large', 'Exit Too Early', 'Exit Too Late', 'Did not Trail Stop',
        // Emotional Mistakes
        'FOMO', 'Revenge Trade', 'Overconfident',
        // Analysis Mistakes
        'Missed Market Context', 'Ignored Stock Weakness', 'Poor Planning', 'Traded on Weak Volume', 'Traded in Weak Market'
    ]);

    // New category for what went well
    const [strengthTags, setStrengthTags] = useState<string[]>([
        // Entry Execution
        'Perfect Entry', 'Patient Entry',
        // Management
        'Great Execution', 'Great Scale In', 'Appropriate Position Sizing',
        // Emotional Control
        'Stayed Calm', 'Followed Plan', 'Good Patience',
        // Analysis
        'Traded in Strong Market', 'Traded Leader Stock'
    ]);

    // State for new tag inputs
    // const [newTags, setNewTags] = useState<{ [key: string]: string }>({
    //     entry: '',
    //     management: '',
    //     market: '',
    //     mistake: '',
    //     strength: ''
    // });

    // Notes states
    const [entryNotes, setEntryNotes] = useState(existingTrade?.entry_notes || '');
    const [managementNotes, setManagementNotes] = useState(existingTrade?.management_notes || '');
    const [contextNotes, setContextNotes] = useState(existingTrade?.context_notes || '');
    const [mistakeNotes, setMistakeNotes] = useState(existingTrade?.mistake_notes || '');
    const [strengthNotes, setStrengthNotes] = useState(existingTrade?.strength_notes || '');

    useEffect(() => {
        if (existingTrade) {
            setEntryNotes(existingTrade.entry_notes || '');
            setManagementNotes(existingTrade.management_notes || '');
            setContextNotes(existingTrade.context_notes || '');
            setMistakeNotes(existingTrade.mistake_notes || '');
            setStrengthNotes(existingTrade.strength_notes || '');
        }
    }, [existingTrade]);

    // const handleNewTagChange = (value: string, category: 'entry' | 'management' | 'market' | 'mistake' | 'strength') => {
    //     setNewTags(prev => ({
    //         ...prev,
    //         [category]: value
    //     }));
    // };

    const [selectedEntryTags, setSelectedEntryTags] = useState<string[]>([]);
    const [selectedMarketTags, setSelectedMarketTags] = useState<string[]>([]);
    const [selectedManagementTags, setSelectedManagementTags] = useState<string[]>([]);
    const [selectedMistakeTags, setSelectedMistakeTags] = useState<string[]>([]);
    const [selectedStrengthTags, setSelectedStrengthTags] = useState<string[]>([]);

    // Helper functions for tag management
    const removeTag = (tag: string, category: 'entry' | 'market' | 'management' | 'mistake' | 'strength') => {
        switch (category) {
            case 'entry':
                setSelectedEntryTags(prev => prev.filter(t => t !== tag));
                break;
            case 'market':
                setSelectedMarketTags(prev => prev.filter(t => t !== tag));
                break;
            case 'management':
                setSelectedManagementTags(prev => prev.filter(t => t !== tag));
                break;
            case 'mistake':
                setSelectedMistakeTags(prev => prev.filter(t => t !== tag));
                break;
            case 'strength':
                setSelectedStrengthTags(prev => prev.filter(t => t !== tag));
                break;
        }
    };

    // Function to update user settings with new tags
    const updateUserTags = async (newTag: string, category: 'entry' | 'management' | 'market' | 'mistake' | 'strength') => {
        try {
            const { data: userData, error: userError } = await supabase
                .from('user_settings')
                .select('*')
                .single();

            if (userError) throw userError;

            const columnMap = {
                entry: 'entry_tags',
                management: 'management_tags',
                market: 'market_context_tags',
                mistake: 'mistake_tags',
                strength: 'strength_tags'
            };

            const columnName = columnMap[category];
            const currentTags = userData[columnName] || [];

            if (!currentTags.includes(newTag)) {
                const updatedTags = [...currentTags, newTag];
                console.log('Updating tags to:', updatedTags);

                const { error: updateError } = await supabase
                    .from('user_settings')
                    .update({ [columnName]: updatedTags })
                    .eq('user_id', userData.user_id);

                if (updateError) throw updateError;
            }
        } catch (error) {
            console.error('Error updating user tags:', error);
            toast.error('Failed to save new tag');
        }
    };

    // Function to update trade tags and notes
    const updateTradeTagsAndNotes = async () => {
        if (!existingTrade?.id) return;

        try {
            const { error } = await supabase
                .from('trades')
                .update({
                    applied_entry_tags: selectedEntryTags,
                    applied_management_tags: selectedManagementTags,
                    applied_market_tags: selectedMarketTags,
                    applied_mistake_tags: selectedMistakeTags,
                    applied_strength_tags: selectedStrengthTags,
                    entry_notes: entryNotes,
                    management_notes: managementNotes,
                    context_notes: contextNotes,
                    mistake_notes: mistakeNotes,
                    strength_notes: strengthNotes,
                })
                .eq('id', existingTrade.id);

            if (error) throw error;
        } catch (error) {
            console.error('Error updating trade tags and notes:', error);
            toast.error('Failed to save trade tags and notes');
        }
    };

    // Modify the tag toggle function to handle both user settings and trade updates
    const toggleTag = async (tag: string, category: 'entry' | 'management' | 'market' | 'mistake' | 'strength') => {
        const setterMap = {
            entry: setSelectedEntryTags,
            management: setSelectedManagementTags,
            market: setSelectedMarketTags,
            mistake: setSelectedMistakeTags,
            strength: setSelectedStrengthTags
        };

        const currentTags = {
            entry: selectedEntryTags,
            management: selectedManagementTags,
            market: selectedMarketTags,
            mistake: selectedMistakeTags,
            strength: selectedStrengthTags
        }[category];

        const setter = setterMap[category];

        // Update state
        if (currentTags.includes(tag)) {
            setter(currentTags.filter(t => t !== tag));
        } else {
            setter([...currentTags, tag]);
        }

        // Wait for state to update before saving
        await new Promise(resolve => setTimeout(resolve, 0));

        // Update database
        try {
            if (!existingTrade?.id) return;

            const tagFieldMap = {
                entry: 'applied_entry_tags',
                management: 'applied_management_tags',
                market: 'applied_market_tags',
                mistake: 'applied_mistake_tags',
                strength: 'applied_strength_tags'
            };

            const updatedTags = currentTags.includes(tag)
                ? currentTags.filter(t => t !== tag)
                : [...currentTags, tag];

            const { error } = await supabase
                .from('trades')
                .update({
                    [tagFieldMap[category]]: updatedTags
                })
                .eq('id', existingTrade.id);

            if (error) throw error;

            console.log(`Updated ${category} tags:`, updatedTags);
        } catch (error) {
            console.error('Error updating trade tags:', error);
            toast.error('Failed to save tags');
        }
    };

    const handleAddEntryTag = useCallback(async (tag: string) => {
        if (!selectedEntryTags.includes(tag)) {
            setSelectedEntryTags(prev => [...prev, tag]);
            await updateTradeTagsAndNotes();
        }
    }, [selectedEntryTags, updateTradeTagsAndNotes]);

    const handleRemoveEntryTag = useCallback(async (tag: string) => {
        setSelectedEntryTags(prev => prev.filter(t => t !== tag));
        await updateTradeTagsAndNotes();
    }, [updateTradeTagsAndNotes]);

    // Add auto-save for notes with proper debouncing
    const debouncedUpdateNotes = useMemo(
        () => debounce(async () => {
            if (!existingTrade?.id) return;

            try {
                const { error } = await supabase
                    .from('trades')
                    .update({
                        entry_notes: entryNotes,
                        management_notes: managementNotes,
                        context_notes: contextNotes,
                        mistake_notes: mistakeNotes,
                        strength_notes: strengthNotes,
                    })
                    .eq('id', existingTrade.id);

                if (error) throw error;
                console.log('Notes auto-saved successfully');
            } catch (error) {
                console.error('Error auto-saving notes:', error);
                toast.error('Failed to auto-save notes');
            }
        }, 1000),
        [existingTrade?.id, entryNotes, managementNotes, contextNotes, mistakeNotes, strengthNotes]
    );

    // Call debounced update when notes change
    useEffect(() => {
        if (existingTrade?.id) {
            debouncedUpdateNotes();
            // Cleanup
            return () => {
                debouncedUpdateNotes.cancel();
            };
        }
    }, [debouncedUpdateNotes, existingTrade?.id]);

    useEffect(() => {
        if (existingTrade) {
            console.log('Setting metrics from existing trade:', existingTrade);
            setMetrics(initialMetricsState);
        }
    }, [existingTrade]);

    // Load user's custom tags from user_settings
    useEffect(() => {
        const loadUserTags = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) return;

                const { data: userSettings, error } = await supabase
                    .from('user_settings')
                    .select('entry_tags, market_context_tags, management_tags, mistake_tags, strength_tags')
                    .eq('user_id', user.id)
                    .single();

                if (error) throw error;

                console.log('User settings fetched:', userSettings); // Log user settings

                if (userSettings) {
                    setEntryTags(prev => [...new Set([...prev, ...(userSettings.entry_tags || [])])]);
                    setMarketContextTags(prev => [...new Set([...prev, ...(userSettings.market_context_tags || [])])]);
                    setManagementTags(prev => [...new Set([...prev, ...(userSettings.management_tags || [])])]);
                    setMistakeTags(prev => [...new Set([...prev, ...(userSettings.mistake_tags || [])])]);
                    setStrengthTags(prev => [...new Set([...prev, ...(userSettings.strength_tags || [])])]);
                    console.log('Strength tags set:', userSettings.strength_tags); // Log strength tags
                }
            } catch (error) {
                console.error('Error loading user tags:', error);
                toast.error('Failed to load custom tags');
            }
        };

        loadUserTags();
    }, []);

    // Load existing trade tags if editing
    useEffect(() => {
        if (existingTrade) {
            const cachedTags = tagCache[existingTrade.id];
            const cacheExpiry = 30 * 24 * 60 * 60 * 1000; // 30 days in milliseconds

            // Use cache if available and not expired
            if (cachedTags && (Date.now() - cachedTags.timestamp) < cacheExpiry) {
                setSelectedEntryTags(cachedTags.entry);
                setSelectedMarketTags(cachedTags.market);
                setSelectedManagementTags(cachedTags.management);
                setSelectedMistakeTags(cachedTags.mistake);
                setSelectedStrengthTags(cachedTags.strength);
            } else {
                // Fetch from database if cache miss or expired
                setSelectedEntryTags(existingTrade.applied_entry_tags || []);
                setSelectedMarketTags(existingTrade.applied_market_tags || []);
                setSelectedManagementTags(existingTrade.applied_management_tags || []);
                setSelectedMistakeTags(existingTrade.applied_mistake_tags || []);
                setSelectedStrengthTags(existingTrade.applied_strength_tags || []);

                // Update cache
                setTagCache(prev => ({
                    ...prev,
                    [existingTrade.id]: {
                        entry: existingTrade.applied_entry_tags || [],
                        market: existingTrade.applied_market_tags || [],
                        management: existingTrade.applied_management_tags || [],
                        mistake: existingTrade.applied_mistake_tags || [],
                        strength: existingTrade.applied_strength_tags || [],
                        timestamp: Date.now()
                    }
                }));
            }
        }
    }, [existingTrade?.id]);

    // Cache for selected tags
    const [tagCache, setTagCache] = useState<{
        [tradeId: string]: {
            entry: string[];
            management: string[];
            market: string[];
            mistake: string[];
            strength: string[];
            timestamp: number;
        };
    }>({});

    // Notes cache
    const [notesCache, setNotesCache] = useState<{
        [tradeId: string]: {
            entry: string;
            management: string;
            context: string;
            mistake: string;
            strength: string;
            timestamp: number;
        };
    }>({});

    // Function to save notes
    const saveNotes = async () => {
        if (!existingTrade?.id) return;

        try {
            const { error } = await supabase
                .from('trades')
                .update({
                    entry_notes: entryNotes,
                    management_notes: managementNotes,
                    context_notes: contextNotes,
                    mistake_notes: mistakeNotes,
                    strength_notes: strengthNotes,
                })
                .eq('id', existingTrade.id);

            if (error) throw error;

            // Update cache
            setNotesCache(prev => ({
                ...prev,
                [existingTrade.id]: {
                    entry: entryNotes,
                    management: managementNotes,
                    context: contextNotes,
                    mistake: mistakeNotes,
                    strength: strengthNotes,
                    timestamp: Date.now()
                }
            }));

            toast.success('Notes saved successfully');
            console.log('Notes saved to database:', {
                entry_notes: entryNotes,
                management_notes: managementNotes,
                context_notes: contextNotes,
                mistake_notes: mistakeNotes,
                strength_notes: strengthNotes,
            });
        } catch (error) {
            console.error('Error saving notes:', error);
            toast.error('Failed to save notes');
        }
    };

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
        const newAction = {
            type,
            date: new Date(),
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

    const handleActionChange = (index: number, field: keyof Action, value: any) => {
        // Update the actions array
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

        // Also update currentAction if this is the last action
        if (index === tradeDetails.actions.length - 1) {
            setCurrentAction(action);
        }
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
            const { totalShares, remainingShares, entryPrice, exitPrice, avgCost, totalCost, trimmedPercentage, realizedGain, realizedPercentage } = calculateTradeBaseValues(tradeDetails.actions);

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
                mae: metrics.mae || { price: 0, r: 0, dollars: 0 },
                mfe: metrics.mfe || { price: 0, r: 0, dollars: 0 },
                etd: metrics.etd || { dollars: 0, r: 0 },
                rdt: metrics.rdt || { dollars: 0, r: 0 },
                rds: metrics.rds || { dollars: 0, r: 0 },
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
                entry_price: avgCost,
                total_shares: totalShares,
                total_cost: avgCost * totalShares,
                remaining_shares: remainingShares,
                trimmed_percentage: trimmedPercentage,
                status: remainingShares > 0 ? TRADE_STATUS.OPEN : TRADE_STATUS.CLOSED,
                risk_per_share: Math.abs(entryPrice - parseFloat(tradeDetails.stopLossPrice)),
                ...(remainingShares === 0 && {
                    exit_datetime: tradeDetails.actions[tradeDetails.actions.length - 1].date.toISOString()
                }),

                // Calculate holding period in days
                holding_period: exitPrice ?
                    Math.ceil((tradeDetails.actions[tradeDetails.actions.length - 1].date.getTime() -
                        tradeDetails.actions[0].date.getTime()) / (1000 * 60 * 60 * 24)) : 0,

                // Metrics from calculation
                mae_price: updatedMetrics.mae.price,
                mae_r: updatedMetrics.mae.r,
                mae_dollars: updatedMetrics.mae.dollars,

                mfe_price: updatedMetrics.mfe.price,
                mfe_r: updatedMetrics.mfe.r,
                mfe_dollars: updatedMetrics.mfe.dollars,

                // atr_dollars: metrics.atr.dollars,
                // atr_ticks: metrics.atr.ticks,
                // atr_r: metrics.atr.r,

                entry_efficiency: updatedMetrics.efficiency.entry,
                exit_efficiency: updatedMetrics.efficiency.exit,
                total_efficiency: updatedMetrics.efficiency.total,

                rdt_dollars: updatedMetrics.rdt.dollars,
                rdt_r: updatedMetrics.rdt.r,

                rds_dollars: updatedMetrics.rds.dollars,
                rds_r: updatedMetrics.rds.r,

                etd_dollars: updatedMetrics.etd.dollars,
                etd_r: updatedMetrics.etd.r,

                r_target_5: updatedMetrics.realized.target,
                realized_pnl: realizedGain,
                realized_pnl_percentage: realizedPercentage,
                risk_reward_ratio: updatedMetrics.realized.rrr,
                outcome_status: remainingShares === 0
                    ? updatedMetrics.realized.gain > 0
                        ? 1  // winning trade
                        : updatedMetrics.realized.gain < 0
                            ? -1  // losing trade
                            : 0   // wash trade
                    : null,  // trade not closed yet

                // mistake_notes: tradeDetails.mistakeNotes || null,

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
                const { data: { user } } = await supabase.auth.getUser();
                if (!user?.id) {
                    toast.error('User not authenticated');
                    return;
                }
                await metricsService.handleTradeModification(user.id, result[0]);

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
            if (result[0].status === TRADE_STATUS.CLOSED || updatedMetrics.realized.gain !== 0) {
                console.log('Handling capital changes for trade with realized PnL:', result[0]);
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
                // const exitDateTime: 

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

            // If onSave is provided (from PortfolioOverview), call it to trigger market data update
            if (onSave) {
                onSave();
            }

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
        let entryPrice = 0;
        let avgCost = 0;
        let trimmedPercentage = 0;
        let exitPrice = null;
        let realizedGain = 0;
        let realizedPercentage = 0;

        for (const action of actions) {
            const shares = parseFloat(action.shares);
            const price = parseFloat(action.price);

            if (action.type === 'BUY') {
                totalShares += shares;
                remainingShares += shares;
                totalCost += shares * price;
                if (totalShares > 0) {
                    avgCost = totalCost / totalShares;
                    if (entryPrice === 0) {
                        entryPrice = price;
                    }
                }
            } else {
                remainingShares -= shares;
                trimmedPercentage = (remainingShares / totalShares) * 100;
                // Calculate realized PnL for this sell
                const gainOnThisSell = (price - avgCost) * shares;
                realizedGain += gainOnThisSell;
                realizedPercentage = (realizedGain / (avgCost * totalShares)) * 100;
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
            avgCost,
            totalCost,
            trimmedPercentage,
            realizedGain,
            realizedPercentage
        };
    };

    // New state for structured analysis fields
    // const [setupNotes, setSetupNotes] = useState('');
    // const [managementNotes, setManagementNotes] = useState('');
    // const [contextNotes, setContextNotes] = useState('');
    // const [mistakeTags, setMistakeTags] = useState(['Overtrading', 'Poor risk management', 'Insufficient research']);
    // const [selectedMistakeTags, setSelectedMistakeTags] = useState<string[]>([]);
    // const emotions = ['Happy', 'Sad', 'Neutral', 'Angry', 'Fearful'];

    // const toggleMistakeTag = (tag: string) => {
    //     if (selectedMistakeTags.includes(tag)) {
    //         setSelectedMistakeTags(selectedMistakeTags.filter(t => t !== tag));
    //     } else {
    //         setSelectedMistakeTags([...selectedMistakeTags, tag]);
    //     }
    // };

    const addCustomTag = async (newTag: string, category: 'entry' | 'management' | 'market' | 'mistake' | 'strength') => {
        if (!newTag.trim()) return;

        console.log('Adding new tag:', { newTag, category });

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                console.error('No user found');
                return;
            }

            console.log('Current user:', user.id);

            const { data: userData, error: userError } = await supabase
                .from('user_settings')
                .select('*')
                .eq('user_id', user.id)
                .single();

            if (userError) {
                console.error('Error fetching user settings:', userError);
                throw userError;
            }

            console.log('Current user settings:', userData);

            const columnMap = {
                entry: 'entry_tags',
                management: 'management_tags',
                market: 'market_context_tags',
                mistake: 'mistake_tags',
                strength: 'strength_tags'
            };

            const columnName = columnMap[category];
            const currentTags = userData[columnName] || [];

            console.log('Current tags for category:', { category, columnName, currentTags });

            if (!currentTags.includes(newTag)) {
                const updatedTags = [...currentTags, newTag];
                console.log('Updating tags to:', updatedTags);

                const { error: updateError } = await supabase
                    .from('user_settings')
                    .update({ [columnName]: updatedTags })
                    .eq('user_id', user.id);

                if (updateError) {
                    console.error('Error updating user settings:', updateError);
                    throw updateError;
                }

                // Update local state
                const setterMap = {
                    entry: setEntryTags,
                    management: setManagementTags,
                    market: setMarketContextTags,
                    mistake: setMistakeTags,
                    strength: setStrengthTags
                };

                setterMap[category](prev => {
                    console.log('Updating local state:', { category, prev, newTag });
                    return [...prev, newTag];
                });
                toast.success('New tag added to your library');
            } else {
                console.log('Tag already exists:', newTag);
                toast.info('Tag already exists in your library');
            }
        } catch (error) {
            console.error('Error adding custom tag:', error);
            toast.error('Failed to add new tag');
        }
    };

    // Component for tag management in each tab
    // const debouncedHandleNewTagChange = useCallback(
    //     debounce((value: string, category: 'entry' | 'management' | 'market' | 'mistake' | 'strength') => {
    //         setNewTags(prev => ({
    //             ...prev,
    //             [category]: value
    //         }));
    //     }, 100),
    //     []
    // );

    const TagManagementSection = React.memo(({
        category,
        selectedTags,
        availableTags,
        onToggleTag
    }: {
        category: 'entry' | 'management' | 'market' | 'mistake' | 'strength';
        selectedTags: string[];
        availableTags: string[];
        onToggleTag: (tag: string) => void;
    }) => {
        const [inputValue, setInputValue] = useState('');

        const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
            const value = e.target.value;
            setInputValue(value);
            // debouncedHandleNewTagChange(value, category);
        }, [category]);

        const handleAddTag = useCallback(() => {
            if (inputValue.trim()) {
                addCustomTag(inputValue.trim(), category);
                setInputValue('');
                // handleNewTagChange('', category);
            }
        }, [inputValue, category]);

        const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
            if (e.key === 'Enter' && inputValue.trim()) {
                handleAddTag();
            }
        }, [inputValue, handleAddTag]);

        console.log('TagManagementSection render:', { category, selectedTags, availableTags, inputValue });

        return (
            <div className="space-y-4">
                {/* Add New Tag Input */}
                <div className="flex gap-2">
                    <input
                        type="text"
                        className="input input-sm input-bordered flex-1 bg-base-200/50"
                        placeholder="Add new tag to your library..."
                        value={inputValue}
                        onChange={handleInputChange}
                        onKeyDown={handleKeyDown}
                    />
                    <button
                        className="btn btn-sm btn-primary"
                        onClick={handleAddTag}
                    >
                        Add to Library
                    </button>
                </div>

                {/* Selected Tags */}
                {selectedTags.length > 0 && (
                    <div>
                        <h4 className="text-sm font-medium mb-2 text-base-content/70">Selected Tags</h4>
                        <div className="flex flex-wrap gap-2">
                            {selectedTags.map((tag) => (
                                <div key={tag} className="badge badge-lg badge-primary gap-2">
                                    {tag}
                                    <button
                                        onClick={() => onToggleTag(tag)}
                                        className="hover:bg-primary-focus rounded-full p-0.5"
                                    >
                                        <XMarkIcon className="h-4 w-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Available Tags */}
                <Disclosure defaultOpen={false}>
                    {({ open }) => (
                        <>
                            <Disclosure.Button className="flex w-full justify-between rounded-lg bg-base-200/50 px-4 py-2 text-left text-sm font-medium hover:bg-base-200">
                                <span>Available Tags ({availableTags.length})</span>
                                <ChevronUpIcon
                                    className={`${open ? 'rotate-180 transform' : ''} h-5 w-5`}
                                />
                            </Disclosure.Button>
                            <Disclosure.Panel className="px-4 pt-4 pb-2">
                                <div className="flex flex-wrap gap-2">
                                    {availableTags.map((tag) => (
                                        <button
                                            key={tag}
                                            onClick={() => onToggleTag(tag)}
                                            className={`btn btn-xs ${selectedTags.includes(tag)
                                                ? 'btn-primary'
                                                : 'btn-ghost'
                                                }`}
                                        >
                                            {tag}
                                        </button>
                                    ))}
                                </div>
                            </Disclosure.Panel>
                        </>
                    )}
                </Disclosure>
            </div>
        );
    }, (prevProps, nextProps) => {
        // Custom comparison function for memo
        return (
            prevProps.category === nextProps.category &&
            prevProps.selectedTags.length === nextProps.selectedTags.length &&
            prevProps.availableTags.length === nextProps.availableTags.length &&
            prevProps.selectedTags.every((tag, i) => tag === nextProps.selectedTags[i]) &&
            prevProps.availableTags.every((tag, i) => tag === nextProps.availableTags[i])
        );
    });

    const NotesSection = React.memo(({ 
        title, 
        value, 
        onChange, 
        onSave 
    }: { 
        title: string; 
        value: string; 
        onChange: (value: string) => void;
        onSave: () => void;
    }) => (
        <div className="space-y-2">
            <div className="flex justify-between items-center">
                <h3 className="text-base font-medium text-gray-300">{title}</h3>
                <button 
                    onClick={onSave}
                    className="btn btn-sm btn-primary"
                >
                    Save Notes
                </button>
            </div>
            <textarea
                className="textarea textarea-bordered w-full h-80 bg-base-200/50"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={`Enter ${title.toLowerCase()}...`}
            />
        </div>
    ));

    const handleSave = async () => {
        // Skip MAE/MFE modal if values already exist
        if (hasMaeMfeValues) {
            await updateTradeTagsAndNotes();
            onClose();
            return;
        }

        // Show MAE/MFE modal only if values don't exist
        if (existingTrade?.ticker && existingTrade.entry_date && existingTrade.exit_date) {
            setMetricsModalProps({
                ticker: existingTrade.ticker,
                entryDate: new Date(existingTrade.entry_date),
                exitDate: new Date(existingTrade.exit_date),
                onPricesSubmit: async (minPrice: number, maxPrice: number) => {
                    try {
                        const { error } = await supabase
                            .from('trades')
                            .update({
                                mae_price: minPrice,
                                mfe_price: maxPrice
                            })
                            .eq('id', existingTrade.id);

                        if (error) throw error;

                        // Update local state to skip modal next time
                        setHasMaeMfeValues(true);
                        
                        // Close modal and update other fields
                        await updateTradeTagsAndNotes();
                        onClose();
                    } catch (error) {
                        console.error('Error updating MAE/MFE prices:', error);
                        toast.error('Failed to save MAE/MFE prices');
                    }
                }
            });
        } else {
            await updateTradeTagsAndNotes();
            onClose();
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
                                            `px-4 py-2 rounded-lg transition-colors duration-200 ${selected ? 'bg-primary text-white' : 'hover:bg-base-200'
                                            }`
                                        }
                                    >
                                        Details
                                    </Tab>
                                    <Tab
                                        className={({ selected }) =>
                                            `px-4 py-2 rounded-lg transition-colors duration-200 ${selected ? 'bg-primary text-white' : 'hover:bg-base-200'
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
                                                <div className="card bg-base-200 shadow-xl">
                                                    <div className="card-body p-6">
                                                        <h3 className="card-title text-gray-300 mb-4">Trade Details</h3>
                                                        <div className="grid grid-cols-5 gap-4">
                                                            {/* Trade Details Fields */}
                                                            <div>
                                                                <label className="label text-sm font-medium text-base-content/70">Ticker</label>
                                                                <input
                                                                    type="text"
                                                                    className="input input-bordered w-full bg-base-300 font-medium"
                                                                    value={tradeDetails.ticker}
                                                                    onChange={e => setTradeDetails(prev => ({ ...prev, ticker: e.target.value.toUpperCase() }))}
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="label text-sm font-medium text-base-content/70">Asset Type</label>
                                                                <select
                                                                    className="select select-bordered w-full bg-base-300 font-medium"
                                                                    value={tradeDetails.assetType}
                                                                    onChange={e => setTradeDetails(prev => ({ ...prev, assetType: e.target.value }))}
                                                                >
                                                                    <option value={ASSET_TYPES.STOCK}>Stock</option>
                                                                    <option value={ASSET_TYPES.OPTION}>Option</option>
                                                                    <option value={ASSET_TYPES.CRYPTO}>Crypto</option>
                                                                    <option value={ASSET_TYPES.FOREX}>Forex</option>
                                                                </select>
                                                            </div>
                                                            <div>
                                                                <label className="label text-sm font-medium text-base-content/70">Initial SL</label>
                                                                <input
                                                                    type="number"
                                                                    step="0.01"
                                                                    className="input input-bordered w-full bg-base-300 font-medium"
                                                                    value={tradeDetails.stopLossPrice}
                                                                    onChange={e => setTradeDetails(prev => ({ ...prev, stopLossPrice: e.target.value }))}
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="label text-sm font-medium text-base-content/70">Trailing SL</label>
                                                                <input
                                                                    type="number"
                                                                    step="0.01"
                                                                    className="input input-bordered w-full bg-base-300 font-medium"
                                                                    value={tradeDetails.trailingStopLoss}
                                                                    onChange={e => setTradeDetails(prev => ({ ...prev, trailingStopLoss: e.target.value }))}
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="label text-sm font-medium text-base-content/70">Direction</label>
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
                                                </div>

                                                {/* Trade Actions Table */}
                                                <div className="mt-6">

                                                    {/* Strategy and Setups Selection */}
                                                    <div className="card bg-base-200 shadow-xl mb-4">
                                                        <div className="card-body p-4">
                                                            <div className="grid grid-cols-2 gap-6">
                                                                <div className="space-y-3">
                                                                    <h3 className="card-title text-gray-300 text-lg">
                                                                        <span className="flex items-center gap-2">
                                                                            Strategy
                                                                        </span>
                                                                    </h3>
                                                                    <Combobox
                                                                        as="div"
                                                                        value={tradeDetails.strategy}
                                                                        onChange={(value) => setTradeDetails(prev => ({ ...prev, strategy: value }))}
                                                                    >
                                                                        <div className="relative">
                                                                            <Combobox.Input
                                                                                className="w-full rounded-lg border-2 border-base-300 bg-base-100 py-2.5 pl-3 pr-10 text-sm leading-5 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                                                                                onChange={(event) => setStrategyQuery(event.target.value)}
                                                                                displayValue={(strategy: string) => strategy}
                                                                                placeholder="Select or type strategy..."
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
                                                                            <Combobox.Options className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-md bg-base-100 py-1 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none text-sm">
                                                                                {filteredStrategies.length === 0 && strategyQuery !== '' ? (
                                                                                    <div className="relative cursor-default select-none py-2 px-4 text-base-content/70">
                                                                                        Nothing found.
                                                                                    </div>
                                                                                ) : (
                                                                                    filteredStrategies.map((strategy) => (
                                                                                        <Combobox.Option
                                                                                            key={strategy}
                                                                                            className={({ active }) =>
                                                                                                `relative cursor-pointer select-none py-2.5 pl-10 pr-4 ${active ? 'bg-primary/20 text-base-content' : 'text-base-content/70'}`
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

                                                                <div className="space-y-3">
                                                                    <h3 className="card-title text-gray-300 text-lg">
                                                                        <span className="flex items-center gap-2">
                                                                            Setups
                                                                        </span>
                                                                    </h3>
                                                                    <div className="space-y-3">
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
                                                                                    className="w-full rounded-lg border-2 border-base-300 bg-base-100 py-2.5 pl-3 pr-10 text-sm leading-5 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                                                                                    onChange={(event) => setSetupsQuery(event.target.value)}
                                                                                    displayValue={() => ""}
                                                                                    placeholder="Add setups..."
                                                                                />
                                                                                <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                                                                                </Combobox.Button>
                                                                            </div>
                                                                            <Transition
                                                                                as={Fragment}
                                                                                leave="transition ease-in duration-100"
                                                                                leaveFrom="opacity-100"
                                                                                leaveTo="opacity-0"
                                                                                afterLeave={() => setSetupsQuery('')}
                                                                            >
                                                                                <Combobox.Options className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-md bg-base-100 py-1 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none text-sm">
                                                                                    {filteredSetups.length === 0 && setupsQuery !== '' ? (
                                                                                        <div className="relative cursor-default select-none py-2 px-4 text-base-content/70">
                                                                                            Nothing found.
                                                                                        </div>
                                                                                    ) : (
                                                                                        filteredSetups.map((setup) => (
                                                                                            <Combobox.Option
                                                                                                key={setup}
                                                                                                className={({ active }) =>
                                                                                                    `relative cursor-pointer select-none py-2.5 pl-10 pr-4 ${active ? 'bg-primary/20 text-base-content' : 'text-base-content/70'}`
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

                                                                        <div className="flex flex-wrap gap-2">
                                                                            {tradeDetails.setups.map((setup) => (
                                                                                <div key={setup}
                                                                                    className="badge badge-lg badge-primary gap-2 py-3">
                                                                                    {setup}
                                                                                    <button
                                                                                        onClick={() => setTradeDetails(prev => ({
                                                                                            ...prev,
                                                                                            setups: prev.setups.filter(s => s !== setup)
                                                                                        }))}
                                                                                        className="hover:bg-primary-focus rounded-full p-0.5"
                                                                                    >
                                                                                        <XMarkIcon className="h-4 w-4" />
                                                                                    </button>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Added wrapper div for grouping */}
                                                    <div className="mt-4 pt-8"> {/* Increased top margin for separation */}
                                                        <div className="card bg-base-200 shadow-xl"> {/* Using DaisyUI card component */}

                                                            <div className="card-body p-6">
                                                                <h3 className="card-title text-gray-300 mb-4">Manage Positions</h3>
                                                                {/* Added max height and overflow for scrolling */}
                                                                <div className="max-h-[500px] overflow-y-auto overflow-x-auto rounded-lg bg-base-100 p-4">
                                                                    <table className="table w-full">
                                                                        <thead className="sticky top-0 bg-base-100 z-10"> {/* Make header sticky */}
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
                                                                        Buy
                                                                    </button>
                                                                    <button
                                                                        className="btn btn-sm bg-rose-500 hover:bg-rose-800 text-white border-none"
                                                                        onClick={() => addAction('SELL')}
                                                                    >
                                                                        Sell
                                                                    </button>
                                                                    {tradeDetails.actions.length > 0 && (
                                                                        <button
                                                                            className="btn btn-sm btn-warning"
                                                                            onClick={() => removeAction(tradeDetails.actions.length - 1)}
                                                                        >
                                                                            Delete Action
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
                                                    <>
                                                        {/* {console.log("Passing currentPrice to OpenTradeAnalytics:", currentPrice)} */}
                                                        <OpenTradeAnalytics
                                                            tradeDetails={tradeDetails}
                                                            currentAction={currentAction}
                                                            trailingStopLoss={tradeDetails.trailingStopLoss}
                                                            existingTrade={existingTrade}
                                                            currentCapital={currentCapital}
                                                            currentPrice={currentPrice}
                                                            riskPerShare={riskPerShare}
                                                        />
                                                    </>
                                                ) : (

                                                    <div className="space-y-8">
                                                        {/* Efficiency Metrics */}
                                                        <div className="grid grid-cols-3 gap-4">
                                                            <AnimatedEfficiency
                                                                value={metrics.efficiency.entry * 100}
                                                                label="Entry Efficiency"
                                                                icon={<ArrowTrendingUpIcon className="w-5 h-5 text-primary" />}
                                                            />
                                                            <AnimatedEfficiency
                                                                value={metrics.efficiency.exit * 100}
                                                                label="Exit Efficiency"
                                                                icon={<ArrowTrendingDownIcon className="w-5 h-5 text-primary" />}
                                                            />
                                                            <AnimatedEfficiency
                                                                value={metrics.efficiency.total * 100}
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
                                                                        className="bg-base-200/50 backdrop-blur-sm rounded-lg transition-all duration-200 hover:bg-base-200"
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
                                                                            ${metrics.price.entry ? Math.abs(metrics.price.entry - parseFloat(tradeDetails.stopLossPrice)).toFixed(2) : '-'}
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
                                                        {tradeDetails.strategy && (
                                                            <div className="badge badge-lg badge-warning">{tradeDetails.strategy}</div>
                                                        )}

                                                        {tradeDetails.setups && tradeDetails.setups.map((setup, idx) => (
                                                            <div key={idx} className="badge badge-lg badge-ghost">{setup}</div>
                                                        ))}
                                                    </div>
                                                </div>

                                                {/* Trade Stats Grid */}
                                                <div className="grid grid-cols-6 gap-4">
                                                    <div className="stats shadow bg-base-300/30">
                                                        <div className="stat p-2">
                                                            <div className="stat-title text-xs">Realized PnL</div>
                                                            <div className="stat-value text-lg font-semibold text-primary">
                                                                ${metrics.realized.gain.toFixed(2)}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="stats shadow bg-base-300/30">
                                                        <div className="stat p-2">
                                                            <div className="stat-title text-xs">Realized PnL %</div>
                                                            <div className="stat-value text-lg font-semibold text-primary">
                                                                {metrics.realized.percentage.toFixed(2)}%
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="stats shadow bg-base-300/30">
                                                        <div className="stat p-2">
                                                            <div className="stat-title text-xs">RRR</div>
                                                            <div className="stat-value text-lg font-semibold text-primary">
                                                                {metrics.realized.rrr.toFixed(2)}R
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="stats shadow bg-base-300/30">
                                                        <div className="stat p-2">
                                                            <div className="stat-title text-xs">Maximum Adverse Excursion (R)</div>
                                                            <div className="stat-value text-lg text-rose-400">
                                                                {metrics.mae?.r ? `${metrics.mae.r.toFixed(2)}R` : '-'}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="stats shadow bg-base-300/30">
                                                        <div className="stat p-2">
                                                            <div className="stat-title text-xs">Maximum Favorable Excursion (R)</div>
                                                            <div className="stat-value text-lg text-emerald-400">
                                                                {metrics.mfe?.r ? `${metrics.mfe.r.toFixed(2)}R` : '-'}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="stats shadow bg-base-300/30">
                                                        <div className="stat p-2">
                                                            <div className="stat-title text-xs">Hold Time</div>
                                                            <div className="stat-value text-lg">
                                                                {dayjs(tradeDetails.actions[tradeDetails.actions.length - 1]?.date).diff(dayjs(tradeDetails.actions[0]?.date), 'd')}d
                                                            </div>
                                                            <div className="stat-desc text-xs">Duration</div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Two Column Layout */}
                                            <div className="grid grid-cols-2 gap-6">
                                                {/* Left Column - Notes and Inputs */}
                                                <div className="space-y-6">
                                                    {/* Trade Analysis Section */}
                                                    <Tab.Group>
                                                        <Tab.List className="flex space-x-1 rounded-xl bg-base-200/50 p-1 mb-4">
                                                            {['Entry Reasoning', 'Trade Management', 'Market Context', 'Mistakes', 'What Went Well'].map((tab) => (
                                                                <Tab
                                                                    key={tab}
                                                                    className={({ selected }) =>
                                                                        `w-full rounded-lg py-2.5 text-sm font-medium leading-5 ring-white ring-opacity-60 focus:outline-none
                                                                        ${selected
                                                                            ? 'bg-base-content/30 text-white shadow'
                                                                            : 'text-base-content/70 hover:bg-base-300/50 hover:text-base-content'
                                                                        }`
                                                                    }
                                                                >
                                                                    {tab}
                                                                </Tab>
                                                            ))}
                                                        </Tab.List>

                                                        <Tab.Panels className="mt-2">
                                                            {/* Entry Panel */}
                                                            <Tab.Panel className="space-y-4">
                                                                <NotesSection 
                                                                    title="Entry Reasoning"
                                                                    value={entryNotes}
                                                                    onChange={setEntryNotes}
                                                                    onSave={saveNotes}
                                                                />
                                                                <TagManagementSection
                                                                    category="entry"
                                                                    selectedTags={selectedEntryTags}
                                                                    availableTags={entryTags}
                                                                    onToggleTag={(tag) => toggleTag(tag, 'entry')}
                                                                    onAddCustomTag={(tag) => addCustomTag(tag, 'entry')}
                                                                />
                                                            </Tab.Panel>

                                                            {/* Management Panel */}
                                                            <Tab.Panel className="space-y-4">
                                                                <NotesSection 
                                                                    title="Trade Management"
                                                                    value={managementNotes}
                                                                    onChange={setManagementNotes}
                                                                    onSave={saveNotes}
                                                                />
                                                                <TagManagementSection
                                                                    category="management"
                                                                    selectedTags={selectedManagementTags}
                                                                    availableTags={managementTags}
                                                                    onToggleTag={(tag) => toggleTag(tag, 'management')}
                                                                />
                                                            </Tab.Panel>

                                                            {/* Context Panel */}
                                                            <Tab.Panel className="space-y-4">
                                                                <NotesSection 
                                                                    title="Market Context"
                                                                    value={contextNotes}
                                                                    onChange={setContextNotes}
                                                                    onSave={saveNotes}
                                                                />
                                                                <TagManagementSection
                                                                    category="market"
                                                                    selectedTags={selectedMarketTags}
                                                                    availableTags={marketContextTags}
                                                                    onToggleTag={(tag) => toggleTag(tag, 'market')}
                                                                />
                                                            </Tab.Panel>

                                                            {/* Mistakes Panel */}
                                                            <Tab.Panel className="space-y-4">
                                                                <NotesSection 
                                                                    title="Mistakes & Lessons"
                                                                    value={mistakeNotes}
                                                                    onChange={setMistakeNotes}
                                                                    onSave={saveNotes}
                                                                />
                                                                <TagManagementSection
                                                                    category="mistake"
                                                                    selectedTags={selectedMistakeTags}
                                                                    availableTags={mistakeTags}
                                                                    onToggleTag={(tag) => toggleTag(tag, 'mistake')}
                                                                />
                                                            </Tab.Panel>

                                                            {/* Strengths Panel */}
                                                            <Tab.Panel className="space-y-4">
                                                                <NotesSection 
                                                                    title="What Went Well"
                                                                    value={strengthNotes}
                                                                    onChange={setStrengthNotes}
                                                                    onSave={saveNotes}
                                                                />
                                                                <TagManagementSection
                                                                    category="strength"
                                                                    selectedTags={selectedStrengthTags}
                                                                    availableTags={strengthTags}
                                                                    onToggleTag={(tag) => toggleTag(tag, 'strength')}
                                                                />
                                                            </Tab.Panel>
                                                        </Tab.Panels>
                                                    </Tab.Group>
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
                                    {/* <button className="btn btn-primary" onClick={handleSave}>Save</button> */}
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
                            entryPrice={calculateEntryPrice(tradeDetails.actions)}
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