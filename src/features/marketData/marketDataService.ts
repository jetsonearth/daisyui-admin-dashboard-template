// marketDataService.ts
import { Trade } from '../../types';
import { supabase } from '../../config/supabaseClient'
import { TRADE_STATUS } from '../../types';
import store from '../../app/store';
import { cacheOHLCV, generateOHLCVCacheKey, selectCachedOHLCV, accessCache } from './ohlcvCacheSlice';

export interface Quote {
    price: number;
    timestamp: number;
    lastUpdate: string;
}

export interface HistoricalPrices {
    minPrice: number;
    maxPrice: number;
    ticker: string;
    entryDate: string;
    exitDate: string;
    status: string;
}

export interface OHLCVData {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}

export interface OHLCVResponse {
    ohlcv: OHLCVData[];
    ticker: string;
    startDate: string;
    endDate: string;
    status: string;
    error?: string;  
    message?: string; 
}

// export interface OHLCVResponse {
//     stockData: {
//         ohlcv: OHLCVData[];
//         ticker: string;
//     };
//     qqqData: {
//         ohlcv: OHLCVData[];
//         ticker: string;
//     };
//     startDate: string;
//     endDate: string;
//     status: string;
// }

export interface CachedQuote {
    data: Quote;
    timestamp: number;
}

class MarketDataService {
    private cache: Map<string, CachedQuote>;
    private cacheTimeout: number;
    private appScriptUrl: string;

    constructor() {
        this.cache = new Map();
        this.cacheTimeout = 300000; // 5 minutes cache
        this.appScriptUrl = 'https://script.google.com/a/*/macros/s/AKfycbwV9bv-8pfFvaHHAj-YV0c5mUYPxFxhG0WzxtBYczhLcD3YSVUgxdup97cJn0LqDkOm/exec';
    }

    private async getUserId(): Promise<string> {
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        
        if (userError || !user) {
            console.error('Authentication error:', userError);
            throw new Error('Please log in to fetch market data');
        }

        return user.id;
    }

    // async getHighLowPrices(ticker: string, entryDate: Date, exitDate: Date): Promise<HistoricalPrices> {
    //     try {
    //         const userId = await this.getUserId();
    //         console.log(`🔄 Fetching historical high/low prices for ${ticker} from ${entryDate} to ${exitDate}`);

    //         const response = await fetch(this.appScriptUrl, {
    //             redirect: "follow",
    //             method: 'POST',
    //             headers: {
    //                 'Content-Type': "text/plain;charset=utf-8"
    //             },
    //             body: JSON.stringify({
    //                 type: 'historical',
    //                 userId,
    //                 ticker,
    //                 entryDate: entryDate.toISOString(),
    //                 exitDate: exitDate.toISOString()
    //             })
    //         });

    //         const textResponse = await response.text();
            
    //         try {
    //             const data = JSON.parse(textResponse);
                
    //             if (!data || data.error) {
    //                 throw new Error(data?.error || 'Invalid response from server');
    //             }

    //             console.log('✅ Historical prices fetched successfully:', data);
    //             return data as HistoricalPrices;

    //         } catch (error: any) {
    //             console.error('Error parsing historical data response:', textResponse);
    //             throw new Error(`Failed to parse historical data: ${error.message}`);
    //         }
    //     } catch (error) {
    //         console.error('❌ Error fetching historical prices:', error);
    //         throw error;
    //     }
    // }

    async getBatchQuotes(symbols: string[]): Promise<Record<string, Quote>> {
        if (!symbols || symbols.length === 0) {
            console.warn('No symbols provided for quotes');
            return {};
        }

        try {
            console.log('🔍 getBatchQuotes called with symbols:', symbols);
            
            const now = Date.now();
            const result: Record<string, Quote> = {};

            // Check cache first
            const symbolsToFetch: string[] = [];
            symbols.forEach(symbol => {
                const cached = this.cache.get(symbol);
                if (cached && (now - cached.timestamp) < this.cacheTimeout) {
                    console.log(`✅ Using cached quote for ${symbol}:`, cached.data);
                    result[symbol] = cached.data;
                } else {
                    symbolsToFetch.push(symbol);
                }
            });

            // If all data was cached, return immediately
            if (symbolsToFetch.length === 0) {
                return result;
            }

            const userId = await this.getUserId();
            console.log(`🔄 Fetching fresh data for: ${symbolsToFetch.join(', ')}`);

            const requestBody = {
                type: 'market_data',
                userId,
                tickers: symbolsToFetch
            };
            console.log('📤 Request body:', JSON.stringify(requestBody, null, 2));

            // Fetch fresh data for uncached symbols
            console.log('🌐 Sending request to:', this.appScriptUrl);
            const response = await fetch(this.appScriptUrl, {
                redirect: "follow",
                method: 'POST',
                headers: {
                    'Content-Type': "text/plain;charset=utf-8"
                },
                body: JSON.stringify(requestBody)
            });

            console.log('📥 Response status:', response.status);
            console.log('📥 Response headers:', Object.fromEntries(response.headers.entries()));

            // First get the text response
            const textResponse = await response.text();
            console.log('📡 Raw response:', textResponse);
            
            try {
                // Then parse it as JSON
                const data = JSON.parse(textResponse);
                console.log('🎯 Parsed data:', data);
                
                if (!data) {
                    throw new Error('Empty response from server');
                }

                if (data.error) {
                    throw new Error(data.error);
                }

                if (!data.prices || typeof data.prices !== 'object') {
                    throw new Error('Invalid response format: missing or invalid prices data');
                }

                // Update cache and result with new data
                Object.entries(data.prices).forEach(([symbol, price]) => {
                    if (typeof price !== 'number') {
                        console.warn(`Invalid price data for ${symbol}:`, price);
                        return;
                    }

                    const quote: Quote = {
                        price: price,
                        timestamp: now,
                        lastUpdate: data.timestamp || new Date().toISOString()
                    };
                    this.cache.set(symbol, { data: quote, timestamp: now });
                    result[symbol] = quote;
                });

                // Check for any missing tickers
                const missingTickers = symbolsToFetch.filter(symbol => !data.prices[symbol]);
                if (missingTickers.length > 0) {
                    console.warn('⚠️ Missing data for tickers:', missingTickers);
                }

                return result;

            } catch (error: any) {
                console.error('❌ Error parsing response:', error);
                console.error('Raw response:', textResponse);
                throw new Error(`Failed to parse market data: ${error.message}`);
            }
        } catch (error: any) {
            console.error('❌ Error fetching quotes:', error);
            // Return cached data if available, even if expired
            const fallbackResult: Record<string, Quote> = {};
            symbols.forEach(symbol => {
                const cached = this.cache.get(symbol);
                if (cached) {
                    console.log(`⚠️ Using expired cache for ${symbol} due to error:`, cached.data);
                    fallbackResult[symbol] = cached.data;
                }
            });
            if (Object.keys(fallbackResult).length > 0) {
                return fallbackResult;
            }
            throw error;
        }
    }

    async getQuote(symbol: string): Promise<Quote | null> {
        try {
            const quotes = await this.getBatchQuotes([symbol]);
            return quotes[symbol] || null;
        } catch (error) {
            console.error(`❌ Error fetching quote for ${symbol}:`, error);
            return null;
        }
    }

    async getOHLCVData(ticker: string, startTime: Date, endTime: Date): Promise<OHLCVData[]> {
        try {
            // Generate cache key
            const cacheKey = generateOHLCVCacheKey(ticker, startTime, endTime);
            // console.log('🔑 Cache key generated:', {
            //     ticker,
            //     startTime: startTime.toISOString(),
            //     endTime: endTime.toISOString(),
            //     key: cacheKey
            // });
            
            // Check cache first
            const cachedData = selectCachedOHLCV(store.getState(), cacheKey);
            if (cachedData) {
                // Create a new array before sorting to avoid modifying read-only array
                return [...cachedData].sort((a, b) => a.time - b.time);
            }

            const userId = await this.getUserId();
            console.log('🔄 Fetching OHLCV data for', ticker);

            const response = await fetch(this.appScriptUrl, {
                redirect: "follow",
                method: 'POST',
                headers: {
                    'Content-Type': "text/plain;charset=utf-8"
                },
                body: JSON.stringify({
                    type: 'ohlcv',
                    userId,
                    ticker,
                    entryDate: startTime.toISOString(),
                    exitDate: endTime.toISOString()
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const textResponse = await response.text();
            
            // Check if response starts with <!DOCTYPE> which indicates an HTML error page
            if (textResponse.trim().toLowerCase().startsWith('<!doctype')) {
                throw new Error('Chart data unavailable. Please try again later.');
            }

            try {
                const data = JSON.parse(textResponse) as (OHLCVResponse | { error: string; message: string });
                
                if ('error' in data) {
                    throw new Error(data.message || data.error || 'Invalid response from server');
                }
            
                console.log('✅ OHLCV data fetched successfully');

                // Create a new array before sorting
                const sortedData = [...data.ohlcv].sort((a, b) => a.time - b.time);

                // Cache the data before returning
                console.log('💾 Caching OHLCV data with key:', cacheKey);
                store.dispatch(cacheOHLCV({
                    key: cacheKey,
                    data: sortedData
                }));

                return sortedData;
            } catch (error: any) {
                console.error('Error parsing OHLCV data response:', textResponse);
                throw new Error(`Failed to parse OHLCV data: ${error.message}`);
            }
        } catch (error) {
            console.error('❌ Error fetching OHLCV data:', error);
            throw error;
        }
    }

    async updateTradesWithMarketData(trades: Trade[]): Promise<Trade[]> {
        // Only fetch market data for open trades
        const openTrades = trades.filter(trade => trade.status === TRADE_STATUS.OPEN);
        if (openTrades.length === 0) {
            return trades;
        }

        console.log('In marketDataService -------------------- Updating market data for open trades...', openTrades);
        // Get unique symbols from OPEN trades only
        const uniqueOpenSymbols = new Set(openTrades.map(trade => trade.ticker));
        const quotes = await this.getBatchQuotes(Array.from(uniqueOpenSymbols));

        // Clear cache for closed trades
        await this.clearCacheForClosedTrades(trades);

        return trades.map(trade => {
            // For closed trades, return as is
            if (trade.status === TRADE_STATUS.CLOSED) {
                return trade;
            }

            const quote = quotes[trade.ticker];
            if (!quote) {
                return trade;
            }

            const currentPrice = quote.price;
            const unrealizedPnL = (currentPrice - trade.entry_price) * trade.remaining_shares;
            const unrealizedPnLPercentage = (unrealizedPnL / (trade.entry_price * trade.remaining_shares)) * 100;

            return {
                ...trade,
                last_price: currentPrice,
                unrealized_pnl: unrealizedPnL,
                unrealized_pnl_percentage: unrealizedPnLPercentage,
                market_value: trade.remaining_shares * currentPrice
            };
        });
    }

    async clearCacheForClosedTrades(trades: Trade[]) {
        const closedTrades = trades.filter(trade => trade.status !== TRADE_STATUS.OPEN);
        closedTrades.forEach(trade => {
            if (this.cache.has(trade.ticker)) {
                console.log(`🧹 Clearing cache for closed trade ${trade.ticker}`);
                this.cache.delete(trade.ticker);
            }
        });
    }

    clearCache() {
        this.cache.clear();
        console.log('🧹 Market data cache cleared');
    }

    async testOHLCV() {
        const entryDate = new Date('2023-12-10');
        const exitDate = new Date('2023-12-15');
        const ticker = 'AAPL';

        console.log('🔄 Testing OHLCV data fetch...');
        console.log(`Ticker: ${ticker}`);
        console.log(`Entry Date: ${entryDate.toISOString()}`);
        console.log(`Exit Date: ${exitDate.toISOString()}`);

        try {
            const data = await this.getOHLCVData(ticker, entryDate, exitDate);
            
            console.log('\n✅ Successfully fetched OHLCV data:');
            console.log(`Number of candles: ${data.length}`);
            
            if (data.length > 0) {
                console.log('\nFirst 3 candles:');
                data.slice(0, 3).forEach(candle => {
                    console.log({
                        date: new Date(candle.time * 1000).toISOString(),
                        open: candle.open,
                        high: candle.high,
                        low: candle.low,
                        close: candle.close,
                        volume: candle.volume
                    });
                });

                console.log('\nLast 3 candles:');
                data.slice(-3).forEach(candle => {
                    console.log({
                        date: new Date(candle.time * 1000).toISOString(),
                        open: candle.open,
                        high: candle.high,
                        low: candle.low,
                        close: candle.close,
                        volume: candle.volume
                    });
                });
            }
            return data;
        } catch (error) {
            console.error('❌ Test failed:', error);
            throw error;
        }
    }
}

export const marketDataService = new MarketDataService();