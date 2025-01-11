import { supabase } from '../config/supabaseClient';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { TRADE_STATUS, Trade, DIRECTIONS } from '../types';
import { userSettingsService } from './userSettingsService';
import { EquityPoint, CapitalChangeMetadata } from '../types/capital';
import { marketDataService } from '../features/marketData/marketDataService';

dayjs.extend(utc);
dayjs.extend(timezone);

export const capitalService = {
    // Compute unrealized capital for active trades
    // async computeUnrealizedCapital(
    //     activeTrades: Trade[], 
    //     quotes?: Record<string, { price: number }>
    // ): Promise<{
    //     totalUnrealizedPnL: number, 
    //     computationDate: string
    // }> {
    //     try {
    //         if (!quotes) {
    //             quotes = await marketDataService.getBatchQuotes(
    //                 activeTrades.map(trade => trade.ticker)
    //             );
    //         }
    
    //         const totalUnrealizedPnL = activeTrades.reduce((sum, trade) => {
    //             const quote = quotes![trade.ticker];
    //             const unrealizedPnL = quote 
    //                 ? (quote.price - trade.entry_price) * trade.remaining_shares
    //                 : (trade.unrealized_pnl || 0);
    //             return sum + unrealizedPnL;
    //         }, 0);
    
    //         return {
    //             totalUnrealizedPnL,
    //             computationDate: dayjs().format('YYYY-MM-DD')
    //         };
    //     } catch (error) {
    //         console.error('Error computing unrealized capital:', error);
    //         return {
    //             totalUnrealizedPnL: 0,
    //             computationDate: dayjs().format('YYYY-MM-DD')
    //         };
    //     }
    // },

    // Update capital with unrealized PnL
    // async updateCapitalWithUnrealizedPnL(unrealizedData: {
    //     totalUnrealizedPnL: number, 
    //     computationDate: string
    // }): Promise<void> {
    //     try {
    //         const { data: { user } } = await supabase.auth.getUser();
    //         if (!user) throw new Error('User not authenticated');

    //         // Get starting cash from user settings
    //         const startingCash = await this.getStartingCapital();

    //         // Simply add unrealized PnL to starting cash
    //         await supabase
    //             .from('capital_changes')
    //             .upsert({
    //                 user_id: user.id,
    //                 date: unrealizedData.computationDate,
    //                 capital_amount: startingCash + unrealizedData.totalUnrealizedPnL,
    //                 unrealized_pnl: unrealizedData.totalUnrealizedPnL,
    //                 updated_at: new Date().toISOString()
    //             }, {
    //                 onConflict: 'user_id,date',
    //                 ignoreDuplicates: false
    //             });
    //     } catch (error) {
    //         console.error('Error updating capital with unrealized PnL:', error);
    //     }
    // },

    // Compute realized capital for a specific trade
    // async computeRealizedCapital(
    //     trade: Trade,
    //     partialSellOrders?: any[] // Optional parameter for partial sell orders
    // ): Promise<{
    //     realizedPnL: number,
    //     computationDate: string
    // }> {
    //     // For closed trades, use the total realized_pnl
    //     if (trade.status === TRADE_STATUS.CLOSED) {
    //         return {
    //             realizedPnL: trade.realized_pnl || 0,
    //             computationDate: dayjs(trade.exit_datetime).format('YYYY-MM-DD')
    //         };
    //     }
    
    //     // For active trades with partial take profits
    //     if (partialSellOrders?.length) {
    //         const partialRealizedPnL = partialSellOrders.reduce((sum, order) => 
    //             sum + ((order.sell_price - trade.entry_price) * order.shares_sold), 0);
    
    //         return {
    //             realizedPnL: partialRealizedPnL,
    //             computationDate: dayjs(partialSellOrders[partialSellOrders.length - 1].sell_datetime)
    //                 .format('YYYY-MM-DD')
    //         };
    //     }
    
    //     // Default case: no realized PnL
    //     return {
    //         realizedPnL: 0,
    //         computationDate: dayjs().format('YYYY-MM-DD')
    //     };
    // },

    // Update capital with realized PnL
    // async updateCapitalWithRealizedPnL(realizedData: {
    //     realizedPnL: number, 
    //     computationDate: string
    // }): Promise<void> {
    //     try {
    //         const { data: { user } } = await supabase.auth.getUser();
    //         if (!user) throw new Error('User not authenticated');

    //         // Efficiently retrieve or compute base capital
    //         const baseCapital = await this.getBaseCapital();

    //         // Upsert capital change record
    //         await supabase
    //             .from('capital_changes')
    //             .upsert({
    //                 user_id: user.id,
    //                 date: realizedData.computationDate,
    //                 capital_amount: baseCapital + realizedData.realizedPnL,
    //                 realized_pnl: realizedData.realizedPnL,
    //                 updated_at: new Date().toISOString()
    //             }, {
    //                 onConflict: 'user_id,date',
    //                 ignoreDuplicates: false
    //             });
    //     } catch (error) {
    //         console.error('Error updating capital with realized PnL:', error);
    //     }
    // },

    // Compute partial take profit capital
    // async computePartialTakeProfileCapital(
    //     trade: Trade, 
    //     partialSellOrders: any[] // Define a more specific type if possible
    // ): Promise<{
    //     partialRealizedPnL: number[],
    //     computationDates: string[]
    // }> {
    //     return {
    //         partialRealizedPnL: partialSellOrders.map(order => 
    //             (order.sell_price - trade.entry_price) * order.shares_sold
    //         ),
    //         computationDates: partialSellOrders.map(order => 
    //             dayjs(order.sell_datetime).format('YYYY-MM-DD')
    //         )
    //     };
    // },

    // Efficiently get base capital
    async getCurrentCapital(): Promise<{data: {capital_amount: number}[]}> {
        try {
            console.log('🏦 Getting current user...');
            const { data: { user } } = await supabase.auth.getUser();
            console.log('🏦 Got user:', user?.id);
            
            console.log('🏦 Fetching capital changes...');
            const { data: latestRecord } = await supabase
                .from('capital_changes')
                .select('capital_amount')
                .eq('user_id', user!.id)
                .order('date', { ascending: false })
                .limit(1);

            console.log('🏦 Latest capital changes:', latestRecord);
            
            // If no capital changes found, return starting capital
            if (!latestRecord || latestRecord.length === 0) {
                console.log('🏦 No capital changes found, getting starting capital...');
                const startingCapital = await this.getStartingCapital();
                console.log('🏦 Using starting capital:', startingCapital);
                return { data: [{ capital_amount: startingCapital }] };
            }

            console.log('🏦 Returning latest capital record:', latestRecord);
            return { data: latestRecord };
        } catch (error) {
            console.error('🏦 Error getting base capital:', error);
            console.log('🏦 Falling back to starting capital...');
            const startingCapital = await this.getStartingCapital();
            console.log('🏦 Using fallback starting capital:', startingCapital);
            return { data: [{ capital_amount: startingCapital }] };
        }
    },

    // Get starting capital
    async getStartingCapital(): Promise<number> {
        try {
            console.log('🏦 Getting user settings...');
            const settings = await userSettingsService.getUserSettings();
            console.log('🏦 User settings:', settings);
            return settings?.starting_cash || 25000;
        } catch (error) {
            console.error('🏦 Error getting starting capital:', error);
            return 25000;
        }
    },

    // Get equity curve for visualization
    async getEquityCurve(startDate?: string, endDate?: string): Promise<EquityPoint[]> {
        try {
            const { data: { user } } = await supabase.auth.getUser();

            const query = supabase
                .from('capital_changes')
                .select('date, capital_amount, realized_pnl, unrealized_pnl')
                .eq('user_id', user!.id)
                .order('date', { ascending: true });

            if (startDate) query.gte('date', startDate);
            if (endDate) query.lte('date', endDate);

            const { data } = await query;
            
            return data?.map(point => ({
                date: new Date(point.date),
                capital: point.capital_amount,
                drawdown: 0, // Calculate this if needed
                runup: 0, // Calculate this if needed
                realized_pnl: point.realized_pnl || 0,
                unrealized_pnl: point.unrealized_pnl || 0
            })) || [];
        } catch (error) {
            console.error('Error getting equity curve:', error);
            return [];
        }
    },

    // Handle a historical trade (called when a trade is closed or has partial TP)
    async handleRealizedPnL(trade: Trade): Promise<void> {
        try {
            console.log('Processing trade for capital changes:', {
                ticker: trade.ticker,
                status: trade.status,
                exit_datetime: trade.exit_datetime,
                realized_pnl: trade.realized_pnl
            });

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('User not authenticated');

            // For closed trades - update capital from exit date
            if (trade.status === TRADE_STATUS.CLOSED && trade.exit_datetime) {
                const effectiveDate = dayjs(trade.exit_datetime).format('YYYY-MM-DD');
                console.log('Updating capital for closed trade:', {
                    effectiveDate,
                    pnl: trade.realized_pnl
                });
                await this.updateCapitalFromDate(effectiveDate, trade.realized_pnl || 0);
                return;
            }

            // For trades with sell actions - handle each sell order chronologically
            if (trade.action_types?.includes('SELL')) {
                const sellOrders = trade.action_types.map((type, index) => {
                    if (type === 'SELL') {
                        return {
                            date: dayjs(trade.action_datetimes![index]).format('YYYY-MM-DD'),
                            pnl: (trade.action_prices![index] - trade.entry_price) * trade.action_shares![index]
                        };
                    }
                    return null;
                }).filter((order): order is NonNullable<typeof order> => order !== null);
            
                console.log('Processing sell orders:', sellOrders);

                // Update capital for each sell order chronologically
                for (const order of sellOrders.sort((a, b) => dayjs(a.date).diff(dayjs(b.date)))) {
                    console.log('Updating capital for sell order:', order);
                    await this.updateCapitalFromDate(order.date, order.pnl);
                }
            }
        } catch (error) {
            console.error('Error handling historical trade:', error);
        }
    },

    // Helper method to update capital from a specific date onwards
    async updateCapitalFromDate(date: string, pnlToAdd: number): Promise<void> {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

        // Get all capital records from this date onwards
        const { data: affectedRecords } = await supabase
                .from('capital_changes')
                .select('*')
                .eq('user_id', user.id)
                .gte('date', date)
                .order('date', { ascending: true });

        console.log("Capital Record affected, in Capital Service: ", affectedRecords);
        // Update each affected record
        const updates = affectedRecords?.map(record => ({
            ...record,
            capital_amount: record.capital_amount + pnlToAdd,
            realized_pnl: (record.realized_pnl || 0) + pnlToAdd,
            updated_at: new Date().toISOString()
        }));

        // Batch update all affected records
        if (updates?.length) {
            await supabase
                .from('capital_changes')
                .upsert(updates);
        }

        // Create a new record for this date if it doesn't exist
        if (!affectedRecords?.some(r => r.date === date)) {
            const startingCash = await this.getStartingCapital();
                
            // Get the latest capital record before this date
            const { data: latestRecord } = await supabase
                    .from('capital_changes')
                .select('realized_pnl')
                    .eq('user_id', user.id)
                    .lt('date', date)
                    .order('date', { ascending: false })
                    .limit(1);

            const previousRealizedPnL = latestRecord?.[0]?.realized_pnl || 0;

                await supabase
                    .from('capital_changes')
                    .insert({
                        user_id: user.id,
                        date,
                    capital_amount: startingCash + previousRealizedPnL + pnlToAdd,
                    realized_pnl: previousRealizedPnL + pnlToAdd,
                    updated_at: new Date().toISOString()
                });
        }
    },

    // Handle unrealized PnL updates from market data sync
    async handleUnrealizedPnL(activeTrades: Trade[], quotes: Record<string, { price: number }>): Promise<void> {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('User not authenticated');

            // Calculate total unrealized PnL
            const totalUnrealizedPnL = activeTrades.reduce((sum, trade) => {
                const quote = quotes[trade.ticker];
                if (!quote) return sum;
                
                const unrealizedPnL = (quote.price - trade.entry_price) * trade.remaining_shares;
                return sum + unrealizedPnL;
            }, 0);

            // Get current capital record
            const { data: latestRecord } = await supabase
                .from('capital_changes')
                .select('realized_pnl')
                .eq('user_id', user.id)
                .order('date', { ascending: false })
                .limit(1);

            const realizedPnL = latestRecord?.[0]?.realized_pnl || 0;
            const startingCash = await this.getStartingCapital();

            // Update today's capital record with new unrealized PnL
            await supabase
                .from('capital_changes')
                .upsert({
                    user_id: user.id,
                    date: dayjs().format('YYYY-MM-DD'),
                    capital_amount: startingCash + realizedPnL + totalUnrealizedPnL,
                    realized_pnl: realizedPnL,
                    unrealized_pnl: totalUnrealizedPnL,
                    updated_at: new Date().toISOString()
                }, {
                    onConflict: 'user_id,date',
                    ignoreDuplicates: false
                });

        } catch (error) {
            console.error('Error handling unrealized PnL:', error);
            throw error;
        }
    },

    // Handle reversing capital changes when a closing action (SELL for longs, BUY for shorts) is deleted
    async handleDeletedClosingAction(trade: Trade, deletedAction: { 
        type: string, 
        date: string, 
        price: number, 
        shares: number 
    }): Promise<void> {
        try {
            console.log('🔄 Reversing capital changes for deleted action:', {
                trade: {
                    ticker: trade.ticker,
                    direction: trade.direction,
                    entry_price: trade.entry_price
                },
                deletedAction
            });

            // Get user session
            const { data: session } = await supabase.auth.getSession();
            const user = session?.user;
            if (!user) {
                console.log('Session not found, trying direct user fetch...');
                // Instead of throwing, we'll try to get the user directly
                const { data: { user: directUser } } = await supabase.auth.getUser();
                if (!directUser) {
                    throw new Error('No authenticated user found after retry');
                }
                console.log('Successfully retrieved user through direct fetch');
            }

            // Calculate the PnL to reverse based on trade direction
            let pnlToReverse = 0;
            if (trade.direction === DIRECTIONS.LONG && deletedAction.type === 'SELL') {
                // For longs, profit = sell price - entry price
                pnlToReverse = (deletedAction.price - trade.entry_price) * deletedAction.shares;
            } else if (trade.direction === DIRECTIONS.SHORT && deletedAction.type === 'BUY') {
                // For shorts, profit = entry price - buy price
                pnlToReverse = (trade.entry_price - deletedAction.price) * deletedAction.shares;
            } else {
                console.log('Action type does not match trade direction, skipping reversal');
                return;
            }

            // Negate the PnL since we're reversing it
            pnlToReverse = -pnlToReverse;

            console.log('Calculated PnL to reverse:', { pnlToReverse });

            try {
                // Use the existing updateCapitalFromDate function to handle the reversal
                // This will automatically update all subsequent records
                await this.updateCapitalFromDate(
                    dayjs(deletedAction.date).format('YYYY-MM-DD'),
                    pnlToReverse
                );
                console.log('Successfully reversed capital changes');
            } catch (updateError) {
                console.error('Error updating capital:', updateError);
                // If updateCapitalFromDate fails, try direct update
                const { data: affectedRecords } = await supabase
                    .from('capital_changes')
                    .select('*')
                    .gte('date', dayjs(deletedAction.date).format('YYYY-MM-DD'))
                    .order('date', { ascending: true });

                if (affectedRecords?.length) {
                    const updates = affectedRecords.map(record => ({
                        ...record,
                        capital_amount: record.capital_amount + pnlToReverse,
                        realized_pnl: (record.realized_pnl || 0) + pnlToReverse,
                        updated_at: new Date().toISOString()
                    }));

                    await supabase
                        .from('capital_changes')
                        .upsert(updates);
                    console.log('Successfully reversed capital changes through direct update');
                }
            }
        } catch (error) {
            console.error('Error reversing capital changes:', error);
            throw error;
        }
    },
};