export type TagCategory = 'entry' | 'market' | 'management' | 'mistake' | 'strength';

export interface TagState {
    available: string[];
    selected: string[];
    new: string;
}

export interface TagsState {
    entry: TagState;
    market: TagState;
    management: TagState;
    mistake: TagState;
    strength: TagState;
}

export interface NotesState {
    entry: string;
    management: string;
    context: string;
    mistake: string;
    strength: string;
}

export interface TradeNotesProps {
    existingTrade?: any; // Replace with your Trade type
    onTagsChange: (category: TagCategory, tags: string[]) => void;
    onNotesChange: (category: TagCategory, note: string) => void;
}

// Re-export the default tags
export const DEFAULT_TAGS = {
    entry: [
        // Technical Patterns
        'Inside Bar', 'Upside Reversal', 'Three Weeks Tight', 'High Tight Flag',
        // Volume Signals
        'HVE', 'Above Average Volume', 'Volume Climax',
        // Price Action
        'Strong RS', 'Breaking Out', 'Tight Price Action', 'Low Volume Pullback',
        // Moving Averages
        'Above EMA8', 'Above EMA21', 'EMA8 Cross EMA21',
        // Market Structure
        'Higher Lows', 'Higher Highs', 'Base Breakout'
    ],
    market: [
        // QQQ Conditions
        'QQQ > EMA8', 'QQQ > EMA21', 'QQQ EMA8 > EMA21',
        // SPY Conditions
        'SPY > EMA8', 'SPY > EMA21', 'SPY EMA8 > EMA21',
        // Market Health
        'IBD Market Uptrend', 'Distribution Day', 'Follow-through Day',
        // Sector Rotation
        'Sector Leading', 'Sector Lagging', 'Growth Strong',
        // Volume Analysis
        'Market High Volume', 'Market Low Volume', 'Rotation Day'
    ],
    management: [
        // Entry Management
        'Starter Position', 'Full Position', 'Scaled In Lower',
        // Profit Taking
        'Trimmed 2R', 'Trimmed 3R', 'Trimmed 5R', 'Partial at Target',
        // Stop Management
        'Moved Stop to Entry', 'Trailed with EMA8', 'Trailed with EMA21',
        // Exit Execution
        'Stopped Out', 'Mental Stop Hit', 'Technical Exit',
        // Position Adjustments
        'Added on Strength', 'Added on Pullback', 'Reduced Size'
    ],
    mistake: [
        // Entry Mistakes
        'Late Entry', 'Chased Entry', 'Poor Location', 'No Setup',
        // Technical Mistakes
        'Ignored Stop', 'Moved Stop Wrong', 'Position Too Large',
        // Emotional Mistakes
        'FOMO', 'Revenge Trade', 'Overconfident', 'Rushed Entry',
        // Analysis Mistakes
        'Missed Market Context', 'Ignored Weakness', 'Poor Planning'
    ],
    strength: [
        // Entry Execution
        'Perfect Entry', 'Great Location', 'Patient Entry',
        // Management
        'Perfect Stop', 'Great Scale In', 'Excellent Sizing',
        // Emotional Control
        'Stayed Calm', 'Followed Plan', 'Good Patience',
        // Analysis
        'Read Price Action', 'Caught Movement', 'Timed Market Well'
    ]
} as const;
