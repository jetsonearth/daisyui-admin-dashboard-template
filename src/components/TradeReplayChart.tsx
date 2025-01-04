import { 
    createChart, 
    IChartApi, 
    UTCTimestamp,
    ColorType,
    CrosshairMode,
    SeriesMarkerPosition,
    SeriesMarkerShape,
    ISeriesApi,
    HistogramData
} from 'lightweight-charts';
import React, { useEffect, useRef } from 'react';
import { formatInTimeZone } from 'date-fns-tz';
import { OHLCVData } from '../features/marketData/marketDataService';
import { EMA } from '@debut/indicators';

// Convert NY market time (4pm) to China local time (next day 5am)
const convertNYMarketTimeToLocal = (nyTimestamp: number): number => {
    const date = new Date(nyTimestamp * 1000);
    // NY market close at 4pm = next day 5am China time
    // Add 13 hours to convert 4pm NY to 5am China
    const localDate = new Date(date.getTime() + 13 * 60 * 60 * 1000);
    
    // console.log('🕒 Market time conversion:', {
    //     original: date.toISOString(),
    //     localTime: localDate.toISOString(),
    //     timestamp: Math.floor(localDate.getTime() / 1000)
    // });
    
    return Math.floor(localDate.getTime() / 1000);
};

// Convert local time to NY time and align with trading day
const alignTradeTimeToNYTradingDay = (timestamp: number): number => {
    const localDate = new Date(timestamp * 1000);
    
    // Convert local time to NY time by subtracting 13 hours
    // If it's 11pm China time on Dec 4, this becomes 10am NY time on Dec 4
    const nyDate = new Date(localDate.getTime() - 13 * 60 * 60 * 1000);
    
    // In NY time: if before 4pm, it belongs to current trading day
    // If after 4pm, it belongs to next trading day
    const nyHours = nyDate.getHours();
    const marketDate = new Date(nyDate);
    
    if (nyHours >= 16) { // After 4pm NY
        marketDate.setDate(marketDate.getDate() + 1);
    }
    
    // Set to market open (we'll display this as 5am China time)
    marketDate.setHours(16, 0, 0, 0);
    
    // Convert back to local display time
    const localDisplayTime = new Date(marketDate.getTime() + 13 * 60 * 60 * 1000);
    
    // console.log('🎯 Trade time alignment:', {
    //     localTime: localDate.toISOString(),
    //     nyTime: nyDate.toISOString(),
    //     nyHour: nyHours,
    //     marketDayNY: marketDate.toISOString(),
    //     displayTime: localDisplayTime.toISOString(),
    //     timestamp: Math.floor(localDisplayTime.getTime() / 1000)
    // });
    
    return Math.floor(localDisplayTime.getTime() / 1000);
};

interface TradeAction {
    type: 'BUY' | 'SELL';
    price: number;
    time: UTCTimestamp;
    shares: number;
}

interface TradeReplayChartProps {
    data: OHLCVData[];
    actions: TradeAction[];
    containerClassName?: string;
    stopLossPrice?: number;
    maePrice?: number;  // Maximum Adverse Excursion price
    mfePrice?: number;  // Maximum Favorable Excursion price
}

export const TradeReplayChart: React.FC<TradeReplayChartProps> = ({
    data,
    actions,
    containerClassName = 'w-full h-[800px]',
    stopLossPrice,
    maePrice,
    mfePrice
}) => {
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<IChartApi | null>(null);
    const candlestickSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
    const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
    const ema8SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
    const ema21SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
    const ema50SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);

    useEffect(() => {
        if (!chartContainerRef.current || !data || data.length === 0) return;

        // Convert market data times
        const localData = data.map(item => ({
            ...item,
            time: convertNYMarketTimeToLocal(item.time)
        }));

        // Sort data by time
        const sortedData = [...localData].sort((a, b) => a.time - b.time);

        // Align trade action times with NY trading days
        const alignedActions = actions.map(action => ({
            ...action,
            time: alignTradeTimeToNYTradingDay(action.time)
        }));

        // console.log('📊 Rendering chart with data:', {
        //     dataPoints: sortedData.length,
        //     firstDate: new Date(sortedData[0].time * 1000).toISOString(),
        //     lastDate: new Date(sortedData[sortedData.length - 1].time * 1000).toISOString(),
        //     actions: alignedActions.map(a => ({
        //         type: a.type,
        //         time: new Date(a.time * 1000).toISOString(),
        //         price: a.price
        //     }))
        // });

        // Create chart
        const chart = createChart(chartContainerRef.current, {
            layout: {
                background: { type: ColorType.Solid, color: '#1B1B1B' },
                textColor: '#DDD',
            },
            grid: {
                vertLines: { color: '#2B2B2B' },
                horzLines: { color: '#2B2B2B' },
            },
            crosshair: {
                mode: CrosshairMode.Normal,
            },
            rightPriceScale: {
                borderColor: '#2B2B2B',
                scaleMargins: {
                    top: 0.1,
                    bottom: 0.3, // Leave space for volume
                },
            },
            leftPriceScale: {
                borderColor: '#2B2B2B',
                visible: true,
                scaleMargins: {
                    top: 0.7, // Start volume from 70% down
                    bottom: 0,
                },
            },
            timeScale: {
                borderColor: '#2B2B2B',
                timeVisible: true,
                secondsVisible: false,
            },
            width: chartContainerRef.current.clientWidth,
            height: chartContainerRef.current.clientHeight,
        });

        chartRef.current = chart;

        // Add candlestick series
        const candlestickSeries = chart.addCandlestickSeries({
            upColor: '#26a69a',
            downColor: '#ef5350',
            borderVisible: false,
            wickUpColor: '#26a69a',
            wickDownColor: '#ef5350',
            priceScaleId: 'right',
        });

        // Add volume series
        const volumeSeries = chart.addHistogramSeries({
            color: '#26a69a',
            priceFormat: {
                type: 'volume',
            },
            priceScaleId: 'left',
        });

        // Set volume colors
        const volumeData = sortedData.map((d): HistogramData => ({
            time: d.time,
            value: d.volume,
            color: d.close >= d.open ? '#26a69a' : '#ef5350',
        }));

        // Add EMA series
        const ema8Series = chart.addLineSeries({
            color: '#2962FF',
            lineWidth: 1,
            priceScaleId: 'right',
        });

        const ema21Series = chart.addLineSeries({
            color: '#B71C1C',
            lineWidth: 1,
            priceScaleId: 'right',
        });

        const ema50Series = chart.addLineSeries({
            color: '#E65100',
            lineWidth: 1,
            priceScaleId: 'right',
        });

        // Calculate EMAs
        const ema8 = new EMA(8);
        const ema21 = new EMA(21);
        const ema50 = new EMA(50);

        const ema8Data = sortedData.map(d => ({
            time: d.time,
            value: ema8.nextValue(d.close)
        }));

        const ema21Data = sortedData.map(d => ({
            time: d.time,
            value: ema21.nextValue(d.close)
        }));

        const ema50Data = sortedData.map(d => ({
            time: d.time,
            value: ema50.nextValue(d.close)
        }));

        // Set data
        candlestickSeries.setData(sortedData);
        volumeSeries.setData(volumeData);
        ema8Series.setData(ema8Data);
        ema21Series.setData(ema21Data);
        ema50Series.setData(ema50Data);

        // Store refs
        candlestickSeriesRef.current = candlestickSeries;
        volumeSeriesRef.current = volumeSeries;
        ema8SeriesRef.current = ema8Series;
        ema21SeriesRef.current = ema21Series;
        ema50SeriesRef.current = ema50Series;

        // Cleanup
        return () => {
            chart.remove();
        };
    }, [data, actions, stopLossPrice, maePrice, mfePrice]);

    // Handle resize
    useEffect(() => {
        const handleResize = () => {
            if (chartRef.current && chartContainerRef.current) {
                chartRef.current.applyOptions({
                    width: chartContainerRef.current.clientWidth,
                    height: chartContainerRef.current.clientHeight,
                });
            }
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    return (
        <div className={containerClassName} ref={chartContainerRef} />
    );
};
