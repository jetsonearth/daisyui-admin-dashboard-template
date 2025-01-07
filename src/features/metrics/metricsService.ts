import { Trade, TRADE_STATUS } from '../../types';
import { supabase } from '../../config/supabaseClient';
import { tradeService } from '../../services/tradeService';
import { userSettingsService } from '../../services/userSettingsService';
import { marketDataService } from '../marketData/marketDataService';
import { capitalService } from '../../services/capitalService';

import dayjs from 'dayjs';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';
import isToday from 'dayjs/plugin/isToday';  // Use this instead of isSame for checking same day

dayjs.extend(isSameOrBefore);
dayjs.extend(isSameOrAfter);
dayjs.extend(isToday);

// Logging utility
const log = (level: 'info' | 'warn' | 'error', message: string, data?: any) => {
    const prefix = '[MetricsService]';
    switch (level) {
        case 'info':
            console.log(`${prefix} ${message}`, data || '');
            break;
        case 'warn':
            console.warn(`${prefix} ${message}`, data || '');
            break;
        case 'error':
            console.error(`${prefix} ${message}`, data || '');
            break;
    }
};

// Interfaces for metrics calculations
interface PerformanceMetrics {
    winRate: number;
    avgWin: number;
    avgLoss: number;
    profitFactor: number;
    expectancy: number;
    payoffRatio: number;
    totalTrades: number;
    profitableTradesCount: number;
    lossTradesCount: number;
    breakEvenTradesCount: number;
    totalProfits: number;
    totalLosses: number;
    largestWin: number;
    largestLoss: number;
    avgWinR: number;
    avgLossR: number;
    avgRRR: number;
    currentStreak?: number;
    longestWinStreak?: number;
    longestLossStreak?: number;
    avgGainPercentage: number;
    avgLossPercentage: number;
}

interface StreakMetrics {
    currentStreak: number;
    longestWinStreak: number;
    longestLossStreak: number;
}

interface ExposureMetrics {
    // Daily Exposure (DE)
    der: number;           // Daily Exposure Risk
    dep: number;           // Daily Exposure Profit
    deltaDE: number;       // Delta DER/DEP

    // New Exposure (NE) - for trades opened in past week
    ner: number;           // New Exposure Risk
    nep: number;           // New Exposure Profit
    deltaNE: number;       // Delta NER/NEP

    // Open Exposure (OE)
    oer: number;           // Open Exposure Risk (Open Heat)
    oep: number;           // Open Exposure Profit
    deltaOE: number;       // Delta OER/OEP

    // Portfolio Allocation
    // portfolioAllocation: number;  // Total capital in stocks / Total available capital
}

interface PortfolioMetrics {
    startingCapital: number;
    currentCapital: number;
    performanceMetrics: PerformanceMetrics;
    streakMetrics: StreakMetrics;
    exposureMetrics: ExposureMetrics;
}

interface CapitalSnapshot {
    date: string;
    totalValue: number;  // Realized + Unrealized
    highWaterMark: number;
    drawdown: number;
    runup: number;
}

interface Quote {
    price: number;
    timestamp: number;
    lastUpdate: string;
}

interface FetchTradesOptions {
    status?: TRADE_STATUS;
    fromDate?: string;
    columns?: string[];
    includeActions?: boolean;
    userId?: string;  // Make userId optional since we can get it from auth
}

export class MetricsService {
    private metricsCache: {
        data: any;
        timestamp: number;
    } | null = null;

    private readonly CACHE_DURATION = 15 * 60 * 1000; // 15 minutes in milliseconds

    // Safely convert value to number with optional default
    public safeNumeric(value: any, defaultValue: number = 0): number {
        const numValue = Number(value);
        return isNaN(numValue) ? defaultValue : numValue;
    }

    // Validate and clean trades input
    public validateTrades(trades: Trade[]): Trade[] {
        log('info', 'Validating trades', { tradesCount: trades.length });

        return trades.filter(trade => {
            const isValid = trade &&
                trade.ticker &&
                trade.status !== undefined &&
                trade.entry_price !== undefined;

            if (!isValid) {
                log('warn', 'Invalid trade filtered out', { trade });
            }

            return isValid;
        });
    }

    async fetchTrades(options: FetchTradesOptions = {}): Promise<Trade[]> {

        console.log('-------- 🔄 Attempting to fetch trades --------');
        try {
            // Get user if not provided
            let userId = options.userId;
            if (!userId) {
                const { data } = await supabase.auth.getUser();
                if (!data.user) {
                    log('error', 'No authenticated user found');
                    return [];
                }
                userId = data.user.id;
            }

            // Start building query
            let query = supabase
                .from('trades')
                .select(options.columns?.join(',') || '*')
                .eq('user_id', userId);

            // Apply filters if provided
            if (options.status) {
                query = query.eq('status', options.status);
            }
            if (options.fromDate) {
                query = query.gte('entry_datetime', options.fromDate);
            }

            // Execute query
            const { data: trades, error } = await query.order('entry_datetime', { ascending: false });

            if (error) throw error;

            log('info', 'Trades fetched successfully', {
                tradesCount: trades?.length || 0,
                filters: {
                    status: options.status,
                    fromDate: options.fromDate,
                    columns: options.columns
                }
            });

            return trades || [];

        } catch (error) {
            log('error', 'Error fetching trades', {
                errorMessage: (error as Error).message,
                errorStack: (error as Error).stack
            });
            return [];
        }
    }

    public calculateCurrentRiskAmount(trade: Trade, currentPrice: number): number {
        if (trade.status === TRADE_STATUS.CLOSED) return 0;

        // Use remaining shares from trade
        const remainingShares = trade.remaining_shares;
        // console.log("Trade Risk Calculation:", {
        //     ticker: trade.ticker,
        //     remainingShares,
        //     currentPrice,
        //     direction: trade.direction,
        //     trailingStop: trade.trailing_stoploss,
        //     entryPrice: trade.entry_price,
        //     stopLossPrice: trade.stop_loss_price
        // });

        // If trailing stop is set
        if (trade.trailing_stoploss) {
            const riskAmount = trade.direction === 'LONG'
                ? (currentPrice - trade.trailing_stoploss) * remainingShares
                : (trade.trailing_stoploss - currentPrice) * remainingShares;
            // console.log("Risk Amount (Trailing Stop):", riskAmount);
            return riskAmount;
        }

        // If no trailing stop, use original stop based on open_risk
        // const stopPrice = trade.direction === 'LONG'
        //     ? trade.entry_price * (1 - trade.open_risk)
        //     : trade.entry_price * (1 + trade.open_risk);

        const riskAmount = trade.direction === 'LONG'
            ? (currentPrice - trade.stop_loss_price) * remainingShares
            : (trade.stop_loss_price - currentPrice) * remainingShares;

        return riskAmount;
    }

    public calculateRiskRewardRatio(trade: Trade): number {
        try {
            // if (!trade.action_prices || !trade.action_prices.length || !trade.stop_loss_price || !trade.total_shares) {
            //     // console.log('Missing required fields for RRR calculation:', {
            //     //     trade,
            //     //     ticker: trade.ticker,
            //     //     action_prices: trade.action_prices,
            //     //     stop_loss_price: trade.stop_loss_price,
            //     //     total_shares: trade.total_shares
            //     // });
            //     // return 0;
            // }

            // Get opening price from first action price
            const openingPrice = trade.action_prices![0];

            // Calculate risk per share as difference between opening price and stop loss
            const riskPerShare = Math.abs(openingPrice - trade.stop_loss_price);

            // Calculate total risk for the position
            const totalRisk = riskPerShare * trade.total_shares;

            // For closed trades, use realized PnL
            if (trade.status === TRADE_STATUS.CLOSED) {
                const rrr = trade.realized_pnl / totalRisk;
                // console.log('RRR Calculation (Closed Trade):', {
                //     ticker: trade.ticker,
                //     opening_price: openingPrice,
                //     stop_loss_price: trade.stop_loss_price,
                //     risk_per_share: riskPerShare,
                //     total_risk: totalRisk,
                //     realized_pnl: trade.realized_pnl,
                //     rrr
                // });
                return rrr;
            }

            // For open trades, use realized + unrealized PnL
            const totalPnL = (trade.realized_pnl || 0) + (trade.unrealized_pnl || 0);
            const rrr = totalPnL / totalRisk;

            // console.log('RRR Calculation (Open Trade):', {
            //     ticker: trade.ticker,
            //     opening_price: openingPrice,
            //     stop_loss_price: trade.stop_loss_price,
            //     risk_per_share: riskPerShare,
            //     total_risk: totalRisk,
            //     realized_pnl: trade.realized_pnl,
            //     unrealized_pnl: trade.unrealized_pnl,
            //     total_pnl: totalPnL,
            //     rrr
            // });

            return rrr;
        } catch (error) {
            console.error('Error calculating RRR:', error);
            return 0;
        }
    }

    public async calculateTradeMetrics(
        trade: Trade,
        quotes: Record<string, Quote>,
        startingCapital: number,
        currentCapital: number
    ): Promise<{
        trimmedPercentage: number;
        unrealizedPnL: number;
        unrealizedPnLPercentage: number;
        marketValue: number;
        portfolioWeight: number;
        portfolioImpact: number;
        riskRewardRatio: number;
        lastPrice: number;
        realizedPnL: number;
        realizedPnLPercentage: number;
        current_risk_amount: number;
        initial_position_risk: number;
        current_var: number;
    }> {
        // For closed trades, use stored values and skip market data
        if (trade.status === TRADE_STATUS.CLOSED) {
            const riskRewardRatio = this.calculateRiskRewardRatio(trade);

            return {
                lastPrice: trade.exit_price || 0,
                marketValue: 0,
                unrealizedPnL: 0,
                unrealizedPnLPercentage: 0,
                realizedPnL: trade.realized_pnl || 0,
                realizedPnLPercentage: trade.realized_pnl ? (trade.realized_pnl / (trade.entry_price * trade.total_shares)) * 100 : 0,
                trimmedPercentage: 100,
                portfolioWeight: 0,
                portfolioImpact: 0,
                current_risk_amount: 0,
                initial_position_risk: 0,
                current_var: 0,
                riskRewardRatio
            };
        }

        // For active trades, calculate metrics using market data
        const quote = quotes[trade.ticker];
        if (!quote) {
            const currentRiskAmount = this.calculateCurrentRiskAmount(trade, trade.entry_price);
            const initialPositionRisk = ((trade.initial_risk_amount || 0) / currentCapital) * 100;

            // Calculate metrics using existing values
            const marketValue = trade.remaining_shares * trade.entry_price;
            const trimmedPercentage = ((trade.total_shares - trade.remaining_shares) / trade.total_shares) * 100;
            const portfolioWeight = (marketValue / currentCapital) * 100;
            const portfolioImpact = (trade.realized_pnl / startingCapital) * 100;
            const currentVar = (currentRiskAmount / currentCapital) * 100;

            return {
                lastPrice: trade.entry_price,
                marketValue,
                unrealizedPnL: trade.unrealized_pnl,
                unrealizedPnLPercentage: trade.unrealized_pnl_percentage,
                realizedPnL: trade.realized_pnl,
                realizedPnLPercentage: trade.realized_pnl_percentage,
                trimmedPercentage,
                portfolioWeight,
                portfolioImpact,
                current_risk_amount: currentRiskAmount,
                initial_position_risk: initialPositionRisk,
                current_var: currentVar,
                riskRewardRatio: this.calculateRiskRewardRatio(trade)
            };
        }

        const currentPrice = quote.price;

        // Calculate metrics with current market price
        const marketValue = trade.remaining_shares * currentPrice;
        // Only calculate unrealized PnL based on current price
        const unrealizedPnL = (currentPrice - trade.entry_price) * trade.remaining_shares;
        const unrealizedPnLPercentage = (unrealizedPnL / (trade.entry_price * trade.remaining_shares)) * 100;
        const realizedPnL = trade.realized_pnl || 0;
        const realizedPnLPercentage = (realizedPnL / (trade.entry_price * trade.total_shares)) * 100;
        const trimmedPercentage = ((trade.total_shares - trade.remaining_shares) / trade.total_shares) * 100;

        // Portfolio metrics
        const portfolioWeight = (marketValue / currentCapital) * 100;
        const portfolioImpact = ((unrealizedPnL + realizedPnL) / startingCapital) * 100;

        // Risk metrics
        const currentRiskAmount = this.calculateCurrentRiskAmount(trade, currentPrice);
        // const initialPositionRisk = ((trade.initial_risk_amount!) / currentCapital) * 100;

        const current_var = (currentRiskAmount / currentCapital) * 100;
        // Risk reward ratio using current risk amount
        const riskRewardRatio = this.calculateRiskRewardRatio(trade);

        return {
            lastPrice: currentPrice,
            marketValue,
            unrealizedPnL,
            unrealizedPnLPercentage,
            realizedPnL,
            realizedPnLPercentage,
            trimmedPercentage,
            portfolioWeight,
            portfolioImpact,
            current_risk_amount: currentRiskAmount,
            // initial_position_risk: initialPositionRisk,
            current_var,
            riskRewardRatio
        };
    }

    ///////// Compute using Closed Trades Only ////////
    // public calculateStreakMetrics(trades: Trade[]): StreakMetrics {
    //     const closedTrades = trades
    //         .filter(t => t.status === TRADE_STATUS.CLOSED)
    //         .sort((a, b) => new Date(b.exit_datetime!).getTime() - new Date(a.exit_datetime!).getTime()); // Sort by most recent first

    //     let currentStreak = 0;
    //     let longestWinStreak = 0;
    //     let longestLossStreak = 0;
    //     let currentStreakType: 'win' | 'loss' | null = null;

    //     // Process trades from most recent to oldest
    //     for (const trade of closedTrades) {
    //         const isWin = trade.realized_pnl > 0;

    //         if (currentStreakType === null) {
    //             // First trade sets the streak
    //             currentStreakType = isWin ? 'win' : 'loss';
    //             currentStreak = isWin ? 1 : -1;
    //         } else if ((isWin && currentStreakType === 'win') || (!isWin && currentStreakType === 'loss')) {
    //             // Continuing the streak
    //             currentStreak = currentStreakType === 'win' ? currentStreak + 1 : currentStreak - 1;
    //         } else {
    //             // Streak broken, update longest streaks
    //             if (currentStreakType === 'win') {
    //                 longestWinStreak = Math.max(longestWinStreak, currentStreak);
    //             } else {
    //                 longestLossStreak = Math.max(longestLossStreak, Math.abs(currentStreak));
    //             }
    //             // Start new streak
    //             currentStreakType = isWin ? 'win' : 'loss';
    //             currentStreak = isWin ? 1 : -1;
    //         }
    //     }

    //     // Don't forget to update longest streaks one final time for the last streak
    //     if (currentStreakType === 'win') {
    //         longestWinStreak = Math.max(longestWinStreak, currentStreak);
    //     } else if (currentStreakType === 'loss') {
    //         longestLossStreak = Math.max(longestLossStreak, Math.abs(currentStreak));
    //     }

    //     // For display, currentStreak should be positive for wins, negative for losses
    //     const displayCurrentStreak = currentStreakType === 'loss' ? -Math.abs(currentStreak) : Math.abs(currentStreak);

    //     console.log("Streak Calculation:", {
    //         closedTrades: closedTrades.map(t => ({
    //             ticker: t.ticker,
    //             exitDate: t.exit_datetime,
    //             pnl: t.realized_pnl,
    //             isWin: t.realized_pnl > 0
    //         })),
    //         rawCurrentStreak: currentStreak,
    //         displayCurrentStreak,
    //         currentStreakType,
    //         longestWinStreak,
    //         longestLossStreak
    //     });

    //     return {
    //         currentStreak: displayCurrentStreak,
    //         longestWinStreak,
    //         longestLossStreak
    //     };
    // }

    // Calculate performance metrics for trades

    public calculateTradePerformanceMetrics(trades: Trade[]): PerformanceMetrics {
        log('info', 'Calculating trade performance metrics');

        const closedTrades = trades.filter(trade =>
            trade.status === TRADE_STATUS.CLOSED
        );

        // Sort trades by exit date for streak calculation
        const sortedTrades = [...closedTrades].sort((a, b) =>
            new Date(b.exit_datetime!).getTime() - new Date(a.exit_datetime!).getTime()
        );

        // Initialize streak tracking
        let currentStreak = 0;
        let longestWinStreak = 0;
        let longestLossStreak = 0;
        let currentStreakType: 'win' | 'loss' | null = null;

        // Initialize performance tracking
        let totalProfits = 0;
        let totalLosses = 0;
        let totalGainPercentage = 0;
        let totalLossPercentage = 0;
        let profitableTrades = 0;
        let lossTrades = 0;
        let breakEvenTrades = 0;

        // Single pass through trades for both streak and performance metrics
        for (const trade of sortedTrades) {
            const pnl = this.safeNumeric(trade.realized_pnl);
            const pnlPercentage = this.safeNumeric(trade.realized_pnl_percentage);
            const isWin = pnl > 0;

            // Performance metrics
            if (isWin) {
                profitableTrades++;
                totalProfits += pnl;
                totalGainPercentage += pnlPercentage;
            } else if (pnl < 0) {
                lossTrades++;
                totalLosses += pnl;
                totalLossPercentage += pnlPercentage;
            } else {
                breakEvenTrades++;
            }

            // Streak calculation
            if (currentStreakType === null) {
                currentStreakType = isWin ? 'win' : 'loss';
                currentStreak = isWin ? 1 : -1;
            } else if ((isWin && currentStreakType === 'win') || (!isWin && currentStreakType === 'loss')) {
                currentStreak = currentStreakType === 'win' ? currentStreak + 1 : currentStreak - 1;
            } else {
                if (currentStreakType === 'win') {
                    longestWinStreak = Math.max(longestWinStreak, currentStreak);
                } else {
                    longestLossStreak = Math.max(longestLossStreak, Math.abs(currentStreak));
                }
                currentStreakType = isWin ? 'win' : 'loss';
                currentStreak = isWin ? 1 : -1;
            }
        }

        // Update longest streaks one final time
        if (currentStreakType === 'win') {
            longestWinStreak = Math.max(longestWinStreak, currentStreak);
        } else if (currentStreakType === 'loss') {
            longestLossStreak = Math.max(longestLossStreak, Math.abs(currentStreak));
        }

        const totalTrades = closedTrades.length;
        const winRate = totalTrades > 0 ? (profitableTrades / totalTrades) * 100 : 0;

        const avgWin = profitableTrades > 0 ? totalProfits / profitableTrades : 0;
        const avgLoss = lossTrades > 0 ? Math.abs(totalLosses / lossTrades) : 0;
        const profitFactor = totalLosses !== 0 ? totalProfits / Math.abs(totalLosses) : totalProfits > 0 ? Number.POSITIVE_INFINITY : 0;
        const payoffRatio = avgLoss !== 0 ? avgWin / avgLoss : avgWin > 0 ? Number.POSITIVE_INFINITY : 0;
        const expectancy = (winRate / 100 * avgWin) - ((1 - winRate / 100) * avgLoss);

        // Helper function to calculate R value for a trade
        const calculateTradeR = (trade: Trade): number => {
            const openingPrice = this.safeNumeric(trade.action_prices?.[0]);
            const stopLossPrice = this.safeNumeric(trade.stop_loss_price);
            const totalShares = this.safeNumeric(trade.total_shares);

            if (!openingPrice || !stopLossPrice || !totalShares) {
                return 0;
            }

            const riskPerShare = Math.abs(openingPrice - stopLossPrice);
            if (riskPerShare === 0) {
                return 0;
            }

            const totalRisk = riskPerShare * totalShares;
            return this.safeNumeric(trade.realized_pnl) / totalRisk;
        };

        const avgWinR = profitableTrades > 0
            ? sortedTrades.filter(trade => this.safeNumeric(trade.realized_pnl) > 0)
                .reduce((sum, trade) => sum + calculateTradeR(trade), 0) / profitableTrades
            : 0;

        const avgLossR = lossTrades > 0
            ? sortedTrades.filter(trade => this.safeNumeric(trade.realized_pnl) < 0)
                .reduce((sum, trade) => sum + Math.abs(calculateTradeR(trade)), 0) / lossTrades
            : 0;

        const avgRRR = closedTrades.length > 0
            ? closedTrades.reduce((sum, trade) => sum + calculateTradeR(trade), 0) / closedTrades.length
            : 0;

        const avgGainPercentage = profitableTrades > 0 ? totalGainPercentage / profitableTrades : 0;
        const avgLossPercentage = lossTrades > 0 ? totalLossPercentage / lossTrades : 0;

        const largestWin = profitableTrades > 0
            ? Math.max(...sortedTrades.filter(t => this.safeNumeric(t.realized_pnl) > 0).map(t => this.safeNumeric(t.realized_pnl)))
            : 0;

        const largestLoss = lossTrades > 0
            ? Math.abs(Math.min(...sortedTrades.filter(t => this.safeNumeric(t.realized_pnl) < 0).map(t => this.safeNumeric(t.realized_pnl))))
            : 0;

        // For display, currentStreak should be positive for wins, negative for losses
        const displayCurrentStreak = currentStreakType === 'loss' ? -Math.abs(currentStreak) : Math.abs(currentStreak);

        return {
            winRate,
            avgWin,
            avgLoss,
            profitFactor,
            expectancy,
            payoffRatio,
            totalTrades,
            profitableTradesCount: profitableTrades,
            lossTradesCount: lossTrades,
            breakEvenTradesCount: breakEvenTrades,
            totalProfits,
            totalLosses,
            largestWin,
            largestLoss,
            avgWinR,
            avgLossR,
            avgRRR,
            currentStreak: displayCurrentStreak,
            longestWinStreak,
            longestLossStreak,
            avgGainPercentage,
            avgLossPercentage
        };
    }

    ///////// Compute using Closed Trades Only ////////
    public async fetchLatestPortfolioMetrics(userId: string, forceRefresh: boolean = false): Promise<any> {
        // Return cached data if available and not expired
        if (!forceRefresh && this.metricsCache &&
            (Date.now() - this.metricsCache.timestamp) < this.CACHE_DURATION) {
            console.log('🟢 Using cached metrics data');
            return this.metricsCache.data;
        }

        // First get the latest metrics row which will have exposure metrics
        const { data: latestMetrics, error: latestError } = await supabase
            .from('trading_metrics')
            .select('*')
            .eq('user_id', userId)
            .order('date', { ascending: false })
            .limit(1)
            .single();

        console.log("🔍 Latest metrics query result:", { latestMetrics, latestError });

        if (latestError) {
            console.error('Error fetching latest metrics:', latestError);
            return null;
        }

        // NEW LOGIC: Check if latest metrics has everything we need
        if (latestMetrics?.win_rate !== null && latestMetrics?.avg_rrr !== null) {
            console.log("🟢 Latest metrics row is complete, it was an active trading day, using as is");
            this.metricsCache = {
                data: latestMetrics,
                timestamp: Date.now()
            };
            return latestMetrics;
        }

        // Then get the latest row that has performance metrics
        const { data: latestPerformanceMetrics, error: perfError } = await supabase
            .from('trading_metrics')
            .select('*')
            .eq('user_id', userId)
            .not('win_rate', 'is', null)  // Only get rows where win_rate is not null
            .not('avg_win', 'is', null)   // Additional check for robustness
            .order('date', { ascending: false })
            .limit(1)
            .maybeSingle();  // Use maybeSingle instead of single to prevent error if no rows found

        // console.log("🔍 Performance metrics query result:", {
        //     latestPerformanceMetrics,
        //     perfError,
        //     hasPerformanceMetrics: !!latestPerformanceMetrics
        // });

        // If no performance metrics found at all, return default metrics
        if (!latestPerformanceMetrics) {
            console.log("ℹ️ No historical performance metrics found, returning default metrics");
            const defaultMetrics = {
                date: latestMetrics?.date || new Date().toISOString().split('T')[0],
                win_rate: 0,
                avg_win: 0,
                avg_loss: 0,
                profit_factor: 0,
                expectancy: 0,
                payoff_ratio: 0,
                total_trades: 0,
                profitable_trades_count: 0,
                loss_trades_count: 0,
                break_even_trades_count: 0,
                avg_rrr: 0,
                avg_r_win: 0,
                avg_r_loss: 0,
                avg_gain_percentage: 0,
                avg_loss_percentage: 0,
                total_profits: 0,
                total_losses: 0,
                largest_win: 0,
                largest_loss: 0,
                current_streak: 0,
                longest_win_streak: 0,
                longest_loss_streak: 0,
                // Keep any exposure metrics if they exist
                ner: latestMetrics?.ner || 0,
                nep: latestMetrics?.nep || 0,
                oer: latestMetrics?.oer || 0,
                oep: latestMetrics?.oep || 0,
                delta_ne: latestMetrics?.delta_ne || 0,
                delta_oe: latestMetrics?.delta_oe || 0,
                updated_at: latestMetrics?.updated_at || new Date().toISOString()
            };
        
            // Cache these default metrics
            this.metricsCache = {
                data: defaultMetrics,
                timestamp: Date.now()
            };
        
            return defaultMetrics;
        }

        // Merge the metrics
        const mergedMetrics = {
            ...latestPerformanceMetrics,
            date: latestMetrics.date,
            ner: latestMetrics.ner,
            nep: latestMetrics.nep,
            oer: latestMetrics.oer,
            oep: latestMetrics.oep,
            delta_ne: latestMetrics.delta_ne,
            delta_oe: latestMetrics.delta_oe,
            updated_at: latestMetrics.updated_at
        };
        
        // // If no performance metrics found, just return latest metrics
        // if (!latestPerformanceMetrics) {
        //     console.log("⚠️ No historical performance metrics found, returning only latest metrics");
        //     this.metricsCache = {
        //         data: latestMetrics,
        //         timestamp: Date.now()
        //     };
        //     return latestMetrics;
        // }

        // // Merge the metrics
        // const mergedMetrics = {
        //     // Take all fields from latest performance metrics
        //     ...latestPerformanceMetrics,
        //     // Only override exposure metrics and date from latest
        //     date: latestMetrics.date,
        //     // Exposure metrics
        //     ner: latestMetrics.ner,
        //     nep: latestMetrics.nep,
        //     oer: latestMetrics.oer,
        //     oep: latestMetrics.oep,
        //     delta_ne: latestMetrics.delta_ne,
        //     delta_oe: latestMetrics.delta_oe,
        //     // Keep the latest updated_at
        //     updated_at: latestMetrics.updated_at
        // };

        // console.log("🟢 Merged portfolio metrics:", {
        //     latestDate: latestMetrics?.date,
        //     perfDate: latestPerformanceMetrics?.date,
        //     exposureMetrics: {
        //         ner: mergedMetrics?.ner,
        //         nep: mergedMetrics?.nep,
        //         oer: mergedMetrics?.oer,
        //         oep: mergedMetrics?.oep,
        //     },
        //     performanceMetrics: {
        //         win_rate: mergedMetrics?.win_rate,
        //         avg_win: mergedMetrics?.avg_win,
        //         avg_loss: mergedMetrics?.avg_loss,
        //         total_trades: mergedMetrics?.total_trades,
        //         profitable_trades_count: mergedMetrics?.profitable_trades_count
        //     }
        // });

        // Update cache
        this.metricsCache = {
            data: mergedMetrics,
            timestamp: Date.now()
        };

        return mergedMetrics;
    }

    public async calculateExposureMetrics(
        trades: Trade[],
        currentCapital: number
    ): Promise<ExposureMetrics> {
        try {
            const activeTrades = trades.filter(trade => trade.status === TRADE_STATUS.OPEN);
            const allTrades = trades.filter(trade => trade.status === TRADE_STATUS.OPEN || trade.status === TRADE_STATUS.CLOSED);

            // 1. Daily Exposure
            // const todaysTrades = activeTrades.filter(trade => 
            //     dayjs(trade.entry_datetime).isSame(dayjs(), 'day'));

            // const der = todaysTrades.reduce((sum, trade) => 
            //     sum + (trade.initial_position_risk ?? 0), 0);

            // const dep = todaysTrades.reduce((sum, trade) => {
            //     const unrealizedPnL = trade.unrealized_pnl ?? 0;
            //     return sum + (unrealizedPnL / currentCapital * 100);
            // }, 0);

            // 2. New Exposure (Past Week)
            const recentTrades = allTrades.filter(trade =>
                dayjs(trade.entry_datetime).isAfter(dayjs().subtract(7, 'days')));

            // Use a Map to track processed trades
            const processedTrades = new Map();

            const ner = recentTrades.reduce((sum, trade) => {
                // Skip if already processed
                if (processedTrades.has(trade.id)) {
                    return sum;
                }
                processedTrades.set(trade.id, true);

                // Calculate risk_per_share if not available
                const riskPerShare = trade.risk_per_share ??
                    Math.abs(trade.entry_price - trade.stop_loss_price);
                // Use total_shares to get the initial risk taken
                const riskAmount = riskPerShare * trade.total_shares;
                const riskPercentage = (riskAmount / currentCapital) * 100;
                console.log(`Trade ${trade.ticker} (${trade.id}): Risk Amount = ${riskAmount}, Risk % = ${riskPercentage}%, Total = ${sum + riskPercentage}%`);
                return sum + riskPercentage;
            }, 0);

            const nep = recentTrades.reduce((sum, trade) => {
                const unrealizedPnL = trade.unrealized_pnl ?? 0;
                return sum + (unrealizedPnL / currentCapital * 100);
            }, 0);

            // 3. Open Exposure
            const oer = activeTrades.reduce((sum, trade) => {
                const currentPrice = trade.last_price || trade.entry_price;
                const currentRiskAmount = this.calculateCurrentRiskAmount(trade, currentPrice);
                const positionRisk = (currentRiskAmount / currentCapital) * 100;
                console.log(`OER Trade ${trade.ticker}: Current Price = ${currentPrice}, Risk Amount = ${currentRiskAmount}, Risk % = ${positionRisk}%`);
                return sum + positionRisk;
            }, 0);

            const oep = activeTrades.reduce((sum, trade) => {
                const unrealizedPnL = trade.unrealized_pnl || 0;
                const realizedPnL = trade.realized_pnl || 0;
                const totalPnL = unrealizedPnL + realizedPnL;
                const profitPercentage = (totalPnL / currentCapital) * 100;
                console.log(`OEP Trade ${trade.ticker}: Unrealized PnL = ${unrealizedPnL}, Realized PnL = ${realizedPnL}, Total % = ${profitPercentage}%`);
                return sum + profitPercentage;
            }, 0);

            // Delta calculations
            // const deltaDE = dep - der;
            const deltaNE = nep - ner;
            const deltaOE = oep - oer;

            return {
                // der,
                // dep,
                // deltaDE,
                ner,
                nep,
                deltaNE,
                oer,
                oep,
                deltaOE
            };
        } catch (error) {
            console.error('Error calculating exposure metrics:', error);
            throw error;
        }
    }

    ///////// Compute using Closed Trades Only ////////
    // public async calculatePortfolioMetrics(
    //     trades: Trade[] | null = null, 
    //     startingCapital: number | null = null
    // ): Promise<PortfolioMetrics> {
    //     try {
    //         // 1. Get and validate trades
    //         const validatedTrades = this.validateTrades(trades || await this.fetchTrades());

    //         // 2. Get starting capital (could be moved to app initialization)
    //         const actualStartingCapital = startingCapital ?? 
    //             (await userSettingsService.getUserSettings()).starting_cash ?? 
    //             25000;

    //         // 3. Calculate current portfolio state
    //         const currentCapital = await capitalService.calculateCurrentCapital();

    //         // 4. Calculate actual metrics
    //         const performanceMetrics = this.calculateTradePerformanceMetrics(validatedTrades);

    //         const exposureMetrics = await this.calculateExposureMetrics(
    //             validatedTrades, 
    //             currentCapital
    //         );

    //         return {
    //             startingCapital: actualStartingCapital,
    //             currentCapital,
    //             performanceMetrics,
    //             exposureMetrics,
    //             streakMetrics: {
    //                 currentStreak: performanceMetrics.currentStreak,
    //                 longestWinStreak: performanceMetrics.longestWinStreak,
    //                 longestLossStreak: performanceMetrics.longestLossStreak
    //             }
    //         };
    //     } catch (error) {
    //         log('error', 'Portfolio metrics calculation failed', { error });
    //         throw error;
    //     }
    // }

    private async getTradesForDate(userId: string, date: string): Promise<Trade[]> {
        try {
            const endOfDay = dayjs(date).endOf('day').toISOString();

            // Get all trades up to this date
            const { data: trades, error } = await supabase
                .from('trades')
                .select('*')
                .eq('user_id', userId)
                .lte('created_at', endOfDay)
                .order('created_at', { ascending: true });

            if (error) throw error;
            return trades || [];
        } catch (error) {
            console.error('Error fetching trades for date:', error);
            throw error;
        }
    }

    public async updateDailyMetrics(userId: string, date: string): Promise<void> {
        try {
            // Get all trades up to this date for cumulative metrics
            const trades = await this.getTradesForDate(userId, date);
            const performanceMetrics = this.calculateTradePerformanceMetrics(trades);

            // Get today's trades for checking if we need to carry forward
            const todaysTrades = trades.filter(trade =>
                dayjs(trade.created_at).isSame(dayjs(date), 'day')
            );

            // Fetch the previous day's metrics
            const { data: previousMetrics, error: prevError } = await supabase
                .from('trading_metrics')
                .select('*')
                .eq('user_id', userId)
                .lt('date', date)
                .order('date', { ascending: false })
                .limit(1);

            if (prevError) {
                console.error('Error fetching previous metrics:', prevError);
            }

            const previousMetricsData = previousMetrics?.[0];

            // If no trades today, carry forward previous metrics
            const tradeMetrics = todaysTrades.length === 0 && previousMetricsData ? {
                win_rate: previousMetricsData.win_rate,
                avg_win: previousMetricsData.avg_win,
                avg_loss: previousMetricsData.avg_loss,
                profit_factor: previousMetricsData.profit_factor,
                avg_rrr: previousMetricsData.avg_rrr,
                avg_r_win: previousMetricsData.avg_r_win,
                avg_r_loss: previousMetricsData.avg_r_loss,
                total_profits: previousMetricsData.total_profits,
                total_losses: previousMetricsData.total_losses,
                expectancy: previousMetricsData.expectancy,
                payoff_ratio: previousMetricsData.payoff_ratio,
                total_trades: previousMetricsData.total_trades,
                profitable_trades_count: previousMetricsData.profitable_trades_count,
                loss_trades_count: previousMetricsData.loss_trades_count,
                break_even_trades_count: previousMetricsData.break_even_trades_count,
                largest_win: previousMetricsData.largest_win,
                largest_loss: previousMetricsData.largest_loss
            } : {
                win_rate: performanceMetrics.winRate,
                avg_win: performanceMetrics.avgWin,
                avg_loss: performanceMetrics.avgLoss,
                profit_factor: performanceMetrics.profitFactor,
                expectancy: performanceMetrics.expectancy,
                payoff_ratio: performanceMetrics.payoffRatio,
                total_trades: performanceMetrics.totalTrades,
                profitable_trades_count: performanceMetrics.profitableTradesCount,
                loss_trades_count: performanceMetrics.lossTradesCount,
                break_even_trades_count: performanceMetrics.breakEvenTradesCount,
                total_profits: performanceMetrics.totalProfits,
                total_losses: performanceMetrics.totalLosses,
                largest_win: performanceMetrics.largestWin,
                largest_loss: performanceMetrics.largestLoss,
                avg_win_r: performanceMetrics.avgWinR,
                avg_loss_r: performanceMetrics.avgLossR,
                avg_rrr: performanceMetrics.avgRRR
            };

            const { error } = await supabase
                .from('trading_metrics')
                .upsert({
                    user_id: userId,
                    date,
                    ...tradeMetrics,
                    updated_at: new Date().toISOString()
                },
                    {
                        onConflict: 'user_id,date'
                    });

            if (error) throw error;
        } catch (error) {
            console.error('Error updating daily metrics:', error);
            throw error;
        }
    }

    // public async calculateMaxDrawdownAndRunup(trades: Trade[]): Promise<{maxDrawdown: number, maxRunup: number}> {
    //     try {
    //         // Get capital changes data
    //         const { data: capitalChanges } = await supabase
    //             .from('capital_changes')
    //             .select('*')
    //             .order('date', { ascending: true });

    //         if (!capitalChanges || capitalChanges.length === 0) {
    //             return { maxDrawdown: 0, maxRunup: 0 };
    //         }

    //         let highWaterMark = -Infinity;
    //         let maxDrawdown = 0;
    //         let maxRunup = 0;
    //         let lastValue: number | null = null; // Explicitly define the type

    //         capitalChanges.forEach(change => {
    //             const metadata = JSON.parse(change.metadata);
    //             const totalValue = change.capital_amount;
    //             const dayHigh = metadata.day_high || totalValue;
    //             const dayLow = metadata.day_low || totalValue;

    //             if (dayHigh > highWaterMark) {
    //                 highWaterMark = dayHigh;
    //                 if (lastValue !== null) {
    //                     const runup = ((dayHigh - lastValue) / lastValue) * 100;
    //                     maxRunup = Math.max(maxRunup, runup);
    //                 }
    //             }

    //             const drawdown = ((highWaterMark - dayLow) / highWaterMark) * 100;
    //             maxDrawdown = Math.max(maxDrawdown, drawdown);

    //             lastValue = totalValue; // Use EOD value for next day's comparison
    //         });

    //         return { maxDrawdown, maxRunup };
    //     } catch (error) {
    //         log('error', 'Error calculating max drawdown and runup:', error);
    //         return { maxDrawdown: 0, maxRunup: 0 };
    //     }
    // }

    async updateTradesWithDetailedMetrics(quotes: Record<string, Quote>, trades: Trade[]): Promise<Trade[]> {
        log('info', '[MetricsService] Updating trades with detailed metrics');

        // Get starting capital
        const startingCapital = await this.retrieveStartingCapital();

        // Update capital with unrealized PnL and get current capital
        const activeTrades = trades.filter(t => t.status === TRADE_STATUS.OPEN);
        await capitalService.handleUnrealizedPnL(activeTrades, quotes);
        const { data: capitalData } = await capitalService.getCurrentCapital();
        const currentCapital = capitalData[0].capital_amount;

        // Process trades with detailed metrics - only update open trades
        const updatedTrades = await Promise.all(trades.map(async (trade) => {
            // Skip closed trades - return as is
            if (trade.status === TRADE_STATUS.CLOSED) {
                return trade;
            }

            // Calculate trade-specific metrics
            const tradeMetrics = await this.calculateTradeMetrics(
                trade,
                quotes,
                startingCapital,
                currentCapital
            );

            // Prepare trade update payload
            const tradeUpdate = {
                last_price: tradeMetrics.lastPrice,
                market_value: tradeMetrics.marketValue,
                unrealized_pnl: tradeMetrics.unrealizedPnL,
                unrealized_pnl_percentage: tradeMetrics.unrealizedPnLPercentage,
                realized_pnl: tradeMetrics.realizedPnL,
                realized_pnl_percentage: tradeMetrics.realizedPnLPercentage,
                trimmed_percentage: tradeMetrics.trimmedPercentage,
                portfolio_weight: tradeMetrics.portfolioWeight,
                portfolio_impact: tradeMetrics.portfolioImpact,
                current_risk_amount: tradeMetrics.current_risk_amount,
                initial_position_risk: tradeMetrics.initial_position_risk,
                current_var: tradeMetrics.current_var,
                risk_reward_ratio: tradeMetrics.riskRewardRatio,
                updated_at: new Date().toISOString()
            };

            // Update trade in Supabase
            try {
                await tradeService.updateTrade(trade.id, tradeUpdate);
                log('info', `Successfully updated trade ${trade.id} metrics`);
            } catch (error) {
                log('error', `Failed to update trade ${trade.id} metrics`, error);
            }

            return { ...trade, ...tradeUpdate };
        }));

        return updatedTrades;
    }

    // Helper method to retrieve starting capital
    public async retrieveStartingCapital(): Promise<number> {
        try {
            const currentSettings = await userSettingsService.getUserSettings();
            return this.safeNumeric(currentSettings.starting_cash) || 25000; // Default to 25000 if not found
        } catch (error) {
            log('warn', 'Failed to retrieve starting capital, using default', error);
            return 25000;
        }
    }

    async fetchHistoricalExposureMetrics(userId: string, days: number = 21): Promise<any[]> {
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);

        const { data, error } = await supabase
            .from('trading_metrics')
            .select('date, der, dep, delta_de, ner, nep, delta_ne, oer, oep, delta_oe')
            .eq('user_id', userId)
            .gte('date', startDate.toISOString().split('T')[0])
            .lte('date', endDate.toISOString().split('T')[0])
            .order('date', { ascending: true });

        if (error) throw error;
        return data || [];
    }

    public async upsertExposureMetrics(
        userId: string,
        exposureMetrics: ExposureMetrics
    ): Promise<void> {
        const today = new Date().toISOString().split('T')[0];  // YYYY-MM-DD
        console.log('Upserting exposure metrics:', exposureMetrics);

        const { error } = await supabase
            .from('trading_metrics')  // New table for exposure metrics
            .upsert({
                user_id: userId,
                date: today,
                // Exposure Metrics only
                // der: exposureMetrics.der,
                // dep: exposureMetrics.dep,
                // delta_de: exposureMetrics.deltaDE,
                ner: Number(exposureMetrics.ner.toFixed(2)),
                nep: Number(exposureMetrics.nep.toFixed(2)),
                delta_ne: Number(exposureMetrics.deltaNE.toFixed(2)),
                oer: Number(exposureMetrics.oer.toFixed(2)),
                oep: Number(exposureMetrics.oep.toFixed(2)),
                delta_oe: Number(exposureMetrics.deltaOE.toFixed(2))
            }, {
                onConflict: 'user_id,date'
            });

        if (error) {
            console.error('Error upserting exposure metrics:', error);
            throw error;
        }
    }

    // Keep the original for performance metrics
    public async upsertPerformanceMetrics(
        userId: string,
        performanceMetrics: PerformanceMetrics
    ): Promise<void> {
        const today = new Date().toISOString().split('T')[0];

        console.log(`Upserting performance metrics for user ${userId} on ${today}:`, performanceMetrics);

        const { error } = await supabase
            .from('trading_metrics')
            .upsert(
                {
                    user_id: userId,
                    date: today,
                    // Performance Metrics
                    win_rate: performanceMetrics.winRate,
                    avg_win: performanceMetrics.avgWin,
                    avg_loss: performanceMetrics.avgLoss,
                    profit_factor: performanceMetrics.profitFactor,
                    expectancy: performanceMetrics.expectancy,
                    payoff_ratio: performanceMetrics.payoffRatio,
                    total_trades: performanceMetrics.totalTrades,
                    profitable_trades_count: performanceMetrics.profitableTradesCount,
                    loss_trades_count: performanceMetrics.lossTradesCount,
                    break_even_trades_count: performanceMetrics.breakEvenTradesCount,
                    total_profits: performanceMetrics.totalProfits,
                    total_losses: performanceMetrics.totalLosses,
                    largest_win: performanceMetrics.largestWin,
                    largest_loss: performanceMetrics.largestLoss,
                    avg_r_win: performanceMetrics.avgWinR,
                    avg_r_loss: performanceMetrics.avgLossR,
                    avg_rrr: performanceMetrics.avgRRR,
                    // Streak Metrics
                    current_streak: performanceMetrics.currentStreak,
                    longest_win_streak: performanceMetrics.longestWinStreak,
                    longest_loss_streak: performanceMetrics.longestLossStreak,
                    avg_gain_percentage: performanceMetrics.avgGainPercentage,
                    avg_loss_percentage: performanceMetrics.avgLossPercentage,
                    updated_at: new Date().toISOString()
                },
                {
                    onConflict: 'user_id,date',
                    ignoreDuplicates: false
                }
            )
            .select();

        if (error) {
            console.error(`Error upserting performance metrics for user ${userId}:`, error);
            throw error;
        }

        console.log(`Successfully upserted performance metrics for user ${userId} on ${today}`);
    }

    // Add method to invalidate cache when metrics change
    public invalidateMetricsCache(): void {
        this.metricsCache = null;
        console.log('🔴 Metrics cache invalidated');
    }

    async handleTradeModification(userId: string, modifiedTrade: Trade): Promise<void> {
        try {
            log('info', 'Handling trade modification', {
                tradeId: modifiedTrade.id,
                status: modifiedTrade.status,
                hasRealizedPnL: !!modifiedTrade.realized_pnl
            });

            // Find last SELL action index if any
            const lastSellAction = modifiedTrade.action_types
                ?.findLastIndex(type => type === 'SELL');

            // Different handling based on trade status
            if (modifiedTrade.status === TRADE_STATUS.CLOSED) {
                log('info', 'Processing closed trade');

                // For closed trades: Only fetch closed trades with necessary columns
                const closedTrades = await this.fetchTrades({
                    userId,
                    status: TRADE_STATUS.CLOSED,
                    columns: [
                        'id', 'realized_pnl', 'realized_pnl_percentage', 'exit_datetime',
                        'action_prices', 'stop_loss_price', 'total_shares'
                    ]
                });

                const performanceMetrics = this.calculateTradePerformanceMetrics(closedTrades);

                // Update performance metrics
                await this.upsertPerformanceMetrics(userId, {
                    ...performanceMetrics,
                    currentStreak: performanceMetrics.currentStreak,
                    longestWinStreak: performanceMetrics.longestWinStreak,
                    longestLossStreak: performanceMetrics.longestLossStreak
                });

                // Handle realized PnL for closed trade
                await capitalService.handleRealizedPnL(modifiedTrade);

            } else {
                // Process open trades (with or without SELL actions)
                log('info', 'Processing open trade', {
                    hasSellAction: !!lastSellAction
                });

                // Fetch trades with all necessary columns
                const allTrades = await this.fetchTrades({
                    userId,
                    columns: ['id', 'ticker', 'remaining_shares', 'entry_price', 'realized_pnl', 'realized_pnl_percentage']
                });

                const currentCapital = await capitalService.getCurrentCapital();
                const exposureMetrics = await this.calculateExposureMetrics(
                    allTrades,
                    currentCapital
                );

                // Update exposure metrics
                await this.upsertExposureMetrics(userId, exposureMetrics);

                // Handle realized P&L if there are SELL actions
                if (lastSellAction) {
                    await capitalService.handleRealizedPnL(modifiedTrade);
                }
            }

            // Always invalidate cache
            this.invalidateMetricsCache();

            log('info', 'Trade modification handled successfully');
        } catch (error) {
            log('error', 'Failed to handle trade modification', error);
            throw error;
        }
    }

    // Handle trade deletion by reversing its capital impact
    public async handleTradeDelete(trade: Trade): Promise<void> {
        try {
            log('info', 'Processing trade deletion for capital changes:', {
                ticker: trade.ticker,
                status: trade.status,
                exit_datetime: trade.exit_datetime,
                realized_pnl: trade.realized_pnl
            });

            // For closed trades - reverse capital from exit date
            if (trade.status === TRADE_STATUS.CLOSED && trade.exit_datetime) {
                const effectiveDate = dayjs(trade.exit_datetime).format('YYYY-MM-DD');
                log('info', 'Reversing capital for closed trade:', {
                    effectiveDate,
                    pnl: -trade.realized_pnl // Negate the PnL to reverse its effect
                });
                await capitalService.updateCapitalFromDate(effectiveDate, -(trade.realized_pnl || 0));
                return;
            }

            // For trades with sell actions - reverse each sell order chronologically
            if (trade.action_types?.includes('SELL')) {
                const sellOrders = trade.action_types.map((type, index) => {
                    if (type === 'SELL') {
                        return {
                            date: dayjs(trade.action_datetimes![index]).format('YYYY-MM-DD'),
                            pnl: -((trade.action_prices![index] - trade.entry_price) * trade.action_shares![index]) // Negate the PnL
                        };
                    }
                    return null;
                }).filter((order): order is NonNullable<typeof order> => order !== null);

                log('info', 'Reversing sell orders:', sellOrders);

                // Reverse capital for each sell order chronologically
                for (const order of sellOrders.sort((a, b) => dayjs(a.date).diff(dayjs(b.date)))) {
                    log('info', 'Reversing capital for sell order:', order);
                    await capitalService.updateCapitalFromDate(order.date, order.pnl);
                }
            }
        } catch (error) {
            console.error('Error handling trade deletion:', error);
            throw error;
        }
    }
}

// Export an instance of the service
export const metricsService = new MetricsService();

// Export the method directly for easier import
export const calculatePortfolioMetrics = (
    trades: Trade[] | null = null,
    startingCapital: number | null = null
) => metricsService.calculatePortfolioMetrics(trades, startingCapital);

export const fetchLatestPortfolioMetrics = metricsService.fetchLatestPortfolioMetrics.bind(metricsService);