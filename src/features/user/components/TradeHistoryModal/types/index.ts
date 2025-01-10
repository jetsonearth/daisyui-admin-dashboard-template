import { UTCTimestamp } from 'lightweight-charts';

export interface Action {
    type: 'BUY' | 'SELL';
    date: Date;
    shares: string;
    price: string;
    notes?: string;
}

export interface TradeDetails {
    ticker: string;
    direction: 'LONG' | 'SHORT';
    assetType: string;
    stopLossPrice: string;
    trailingStopLoss: string;
    actions: Action[];
    strategy: string;
    setups: string[];
}

export interface TradeMetrics {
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
    price?: {
        entry: number;
        exit: number;
        avgCost: number;
        stopLoss: number;
    };
}

export interface MetricsState {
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
    price?: {
        entry: number;
        exit: number;
        avgCost: number;
        stopLoss: number;
    };
}

export interface ChartAction {
    type: 'BUY' | 'SELL';
    price: number;
    time: UTCTimestamp;
    shares: number;
}

export interface TradeBasicInfoProps {
    tradeDetails: TradeDetails;
    onTradeDetailsChange: (details: TradeDetails) => void;
}

export interface TradeActionsProps {
    actions: Action[];
    onActionsChange: (actions: Action[]) => void;
    direction: 'LONG' | 'SHORT';
}

export interface StrategySetupsProps {
    strategy: string;
    setups: string[];
    onStrategyChange: (strategy: string) => void;
    onSetupsChange: (setups: string[]) => void;
}

export interface UseTradeCalculationsResult {
    calculateEntryPrice: (actions: Action[]) => number;
    calculateTotalShares: (actions: Action[]) => number;
    calculateRemainingShares: (actions: Action[]) => number;
    calculateAverageCost: (actions: Action[]) => number;
    calculateRealizedPnL: (actions: Action[], entryPrice: number) => number;
}

export interface TradeHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    onTradeAdded?: (trade: TradeDetails) => void;
    onSave?: (trade: TradeDetails) => Promise<void>;
    existingTrade?: TradeDetails; 
}

export interface TradeAnalyticsProps {
    tradeDetails: TradeDetails;
    metrics: TradeMetrics;
    isOpen: boolean;
    currentPrice?: number;
    currentCapital?: number;
}

export interface TradeMetricsProps {
    actions: Action[];
    currentPrice?: number;
    direction: 'LONG' | 'SHORT';
}

export interface StrategySetupsProps {
    strategy: string;
    setups: string[];
    onStrategyChange: (strategy: string) => void;
    onSetupsChange: (setups: string[]) => void;
}