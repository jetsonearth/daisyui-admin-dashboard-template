// Enums
export enum TRADE_STATUS {
    PLANNED = 'Planned',
    OPEN = 'Open',
    CLOSED = 'Closed',
    MISSED = 'Missed'
}

export enum ASSET_TYPES {
    STOCK = 'Stock',
    OPTION = 'Option',
    CRYPTO = 'Crypto',
    FOREX = 'Forex'
}

export enum DIRECTIONS {
    LONG = 'LONG',
    SHORT = 'SHORT'
}

export enum STRATEGIES {
    EP = 'Episodic Pivot',
    MB = 'Momentum Breakout',
    PBB = 'Pullback Buy',
    PBS = 'Pullback Surge',
    NA = 'No Strategy ❌'
}

// Setups as const array
export const SETUPS = [
    'EP', 'VCP', 'Inside Day', 'Inside Week', 'High Tight Flag', 
    'Flat Base', 'Bull Flag', 'Pullback', 'IPO Base', 
    'Ascending Triangle', 'Falling Wedge', 
    'Double Inside Week', 'Double Inside Day', 'HVE', 'HVIPO', 'HVY',
    'Upside Reversal', 'PEG', "Three Weeks Tight", "No Setups ❌",
    'Trendline Breakout', '5DEMA PB', '8DEMA PB', '21DEMA PB', 'Pennant', 
    'Cup and Handle', 'Wick Play', 'Oops Reversal'
] as const;

// Utility function
export function formatDateForUI(datetime?: string): string | null {
    if (!datetime) return null;
    const date = new Date(datetime);
    return date.toISOString().split('T')[0];
}

export interface Trade {
    // Identifiers (Required)
    id: string;
    user_id: string;
    
    // Basic Trade Info (Required)
    ticker: string;
    asset_type: string;
    direction: string;
    status: string;
    entry_price: number;
    stop_loss_price: number;
    total_shares: number;
    total_cost: number;
    remaining_shares: number;
    open_risk: number; // This is actually the SL distance in % from entry to stop loss
    realized_pnl: number;
    realized_pnl_percentage: number;
    unrealized_pnl: number;
    unrealized_pnl_percentage: number;
    last_price: number; 
    market_value: number;
    entry_date: string;
  
    // Optional Trade Info
    strategy?: string;
    setups?: string[];
    targets?: number[];
    risk_percentage?: number;
    portfolio_risk?: number;
    position_size?: number;
  
    // Entry/Exit Details
    entry_datetime?: string;
    exit_datetime?: string;
    exit_price?: number;
  
    // Risk Management
    stop_loss_33_percent?: number;
    stop_loss_66_percent?: number;
    initial_risk_amount?: number; // this is a fixed dollar value, its the amount of $ risked when placed the trade
    current_risk_amount?: number; // the amount of risk in dollar value from current price to trailin stop, if traling stop not set then use initial stop
    trailing_stoploss?: number;
    initial_position_risk?: number;
    current_var?: number;                 

    // Trade Metrics
    mae?: number; // mae in percentage
    mfe?: number; // mfe in percentage
    mae_dollars?: number;
    mfe_dollars?: number;
    mae_r?: number;
    mfe_r?: number;
    mae_price?: number;
    mfe_price?: number;

    // Available Trade Range metrics
    atr_dollars?: number;  // Dollar value of the range
    atr_percent?: number;  // Percentage of range relative to entry
    atr_r?: number;       // Range in terms of R

    // End Trade Drawdown metrics
    etd_dollars?: number;  // Dollar value of drawdown
    etd_percent?: number;  // Percentage drawdown from MFE
    etd_r?: number;       // Drawdown in terms of R

    // Remaining Distance to Target metrics
    rdt_dollars?: number;  // Dollar value to target
    rdt_percent?: number;  // Percentage to target
    rdt_r?: number;       // Distance to target in R

    // Remaining Distance to Stop metrics
    rds_dollars?: number;  // Dollar value to stop
    rds_percent?: number;  // Percentage to stop
    rds_r?: number;       // Distance to stop in R

    // Trade efficiency metrics
    entry_efficiency?: number;
    exit_efficiency?: number;
    total_efficiency?: number;

    // Risk per share
    risk_per_share?: number;

    // Portfolio Metrics
    portfolio_weight?: number; // the weight of the trade in the portfolio
    portfolio_impact?: number;
    trimmed_percentage?: number;
    risk_reward_ratio?: number;
  
    // Additional Metrics
    r_target_5?: number;
    pnl?: number;
    r_multiple?: number;
    commission?: number;
    
    // Trade Planning
    watching?: boolean;
    ready?: boolean;
    atr?: number;
    lod?: number;
    
    // Timestamps
    created_at?: string;
    updated_at?: string;
    closed_at?: string;

    // Documenting actions
    action_types?: string[];
    action_datetimes?: string[];
    action_prices?: number[];
    action_shares?: number[];

    // Documenting notes and analysis
    entry_notes?: string[];
    mistake_notes?: string[];
    management_notes?: string[];
    strength_notes?: string[];
    context_notes?: string[];
    holding_period?: number;
    applied_entry_tags?: string[];
    applied_market_context_tags?: string[];
    applied_management_tags?: string[];
    applied_mistake_tags?: string[];
    applied_strength_tags?: string[];
    outcome_status?: number;
}

export interface WatchlistTrade {
    id: string;
    ticker: string;
    entry_price: number;
    stop_loss_price: number;
    total_shares: number;
    initial_risk_amount: number;
    portfolio_weight: number;
    direction: 'LONG' | 'SHORT';
    strategy?: string;
    setups?: string[];
    atr: number;
    lod: number;
    initial_position_risk: number;
    notes?: string;
    created_at: string;
    status: string;
    r_target_5?: number;
}

export interface TradeDetails {
    ticker: string;
    direction: string;
    assetType: string;
    stopLossPrice: string;
    trailingStopLoss: string;
    actions: Action[];
    strategy: string;
    setups: string[];
}

export interface Action {
    type: 'BUY' | 'SELL';
    date: Date;
    shares: string;
    price: string;
}

// Interfaces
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
    price: {
        entry: number;     // First action price
        exit: number;      // Last action price
        avgCost: number;   // Average cost (for P&L)
        stopLoss: number;
    };
}

export interface TradeMarker {
    timestamp: number;
    price: number;
    type: 'entry' | 'exit';
}


export interface TradeHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    onTradeAdded: () => void;
    onSave?: () => void;
    existingTrade?: Trade;
}

// Selected tags state with proper typing
export interface Tag {
    id: string;
    value: string;
    category: string;
}

export interface PredictiveMetrics {
    currentPosition: {
        shares: number;
        avgCost: number;
        unrealizedPnL: number;
        unrealizedR: number;
    };
    potentialAction: {
        type: 'BUY' | 'SELL';
        shares: number;
        price: number;
        impact: {
            newAvgCost: number;
            newShares: number;
            realizedPnL: number;
            realizedR: number;
            remainingRisk: number;
        }
    };
    trailingStop: {
        price: number;
        potentialOutcome: {
            pnl: number;
            rrr: number;
            percentageGain: number;
        }
    }
}

export interface OpenTradeAnalyticsProps {
    tradeDetails: TradeDetails;
    currentAction: Action | null;
    trailingStopLoss: string;
    existingTrade: Trade;  // Add this
    currentCapital: number;  // Add this
    currentPrice: number;  // Add this
}