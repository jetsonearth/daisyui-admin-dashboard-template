import {
    createChart,
    IChartApi,
    UTCTimestamp,
    ColorType,
    CrosshairMode,
    SeriesMarkerPosition,
    SeriesMarkerShape,
    ISeriesApi,
    HistogramData,
    LineStyle
} from 'lightweight-charts';
import React, { useEffect, useRef, useMemo } from 'react';
import { formatInTimeZone, toZonedTime } from 'date-fns-tz';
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
    const localDate = new Date(timestamp);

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

    console.log('🎯 Trade time alignment:', {
        localTime: localDate.toISOString(),
        nyTime: nyDate.toISOString(),
        nyHour: nyHours,
        marketDayNY: marketDate.toISOString(),
        displayTime: localDisplayTime.toISOString(),
        timestamp: Math.floor(localDisplayTime.getTime() / 1000)
    });

    return Math.floor(localDisplayTime.getTime() / 1000);
};

interface TradeAction {
    type: 'BUY' | 'SELL';
    price: string | number;
    date: string | number;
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
    containerClassName = 'w-full h-[700px]',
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

    const chartOptions = useMemo<DeepPartial<ChartOptions>>(() => ({
        layout: {
            background: { color: 'transparent' },
            textColor: '#9ca3af',
            fontSize: 12,
            fontFamily: 'system-ui',
        },
        grid: {
            vertLines: { color: '#1f2937' },
            horzLines: { color: '#1f2937' },
        },
        crosshair: {
            vertLine: { color: '#4b5563' },
            horzLine: { color: '#4b5563' },
            mode: CrosshairMode.Normal,  // Makes crosshair more precise
            labelVisible: true  // Shows values when hovering
        },
        rightPriceScale: {
            borderColor: '#374151',
            scaleMargins: {
                top: 0.1,
                bottom: 0.2, // Space for volume
            },
        },
        leftPriceScale: {
            borderColor: '#374151',
            visible: true,
            scaleMargins: {
                top: 0.8, // Reduce volume height
                bottom: 0,
            },
        },
        timeScale: {
            borderColor: '#374151',
            timeVisible: true,
        },

        legends: [
            {
                show: true,
                position: 'top',
                textColor: '#9ca3af',
                fontSize: 12
            }
        ]
    }), []);

    useEffect(() => {
        if (!chartContainerRef.current || !data || data.length === 0) return;

        // Convert market data times
        const localData = data.map(item => ({
            ...item,
            time: convertNYMarketTimeToLocal(item.time)
        }));

        // Sort data by time
        const sortedData = [...localData].sort((a, b) => a.time - b.time);

        // Format actions with proper type conversion
        const formattedActions = actions.map(action => {
            console.log('Original Action:', {
                type: action.type,
                price: action.price,
                date: action.date,
                shares: action.shares
            });

            let timestamp;
            if (typeof action.date === 'string') {
                timestamp = Math.floor(new Date(action.date).getTime() / 1000);
            } else {
                timestamp = action.date as number;
            }

            const formatted = {
                ...action,
                price: typeof action.price === 'string' ? parseFloat(action.price) : action.price,
                time: alignTradeTimeToNYTradingDay(timestamp)
            };

            console.log('Formatted Action:', {
                type: formatted.type,
                price: formatted.price,
                time: formatted.time,
                originalDate: action.date,
                alignedDate: new Date(formatted.time * 1000).toISOString(),
                shares: formatted.shares
            });

            return formatted;
        });

        // Sort the formatted actions by time
        formattedActions.sort((a, b) => a.time - b.time);

        console.log('Chart Data Range:', {
            start: new Date(sortedData[0].time * 1000).toISOString(),
            end: new Date(sortedData[sortedData.length - 1].time * 1000).toISOString(),
            dataPoints: sortedData.length
        });

        // console.log('📊 Rendering chart with data:', {
        //     dataPoints: sortedData.length,
        //     firstDate: new Date(sortedData[0].time * 1000).toISOString(),
        //     lastDate: new Date(sortedData[sortedData.length - 1].time * 1000).toISOString(),
        //     actions: formattedActions.map(a => ({
        //         type: a.type,
        //         time: new Date(a.time * 1000).toISOString(),
        //         price: a.price
        //     }))
        // });

        // Create chart
        const chart = createChart(chartContainerRef.current, chartOptions);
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
            color: '#3b82f6',
            priceFormat: {
                type: 'volume',
            },
            priceScaleId: 'left',
        });

        // Set volume colors
        // Better volume coloring with opacity
        const volumeData = sortedData.map((d): HistogramData => ({
            time: d.time,
            value: d.volume,
            color: d.close >= d.open
                ? 'rgba(52, 211, 153, 0.7)'  // Green with opacity
                : 'rgba(248, 113, 113, 0.7)'  // Red with opacity
        }));
        // Add EMAs
        // Remove horizontal lines by setting priceLineVisible to false
        const ema8Series = chart.addLineSeries({
            color: '#60a5fa',
            lineWidth: 1,
            title: 'EMA 8',
            priceScaleId: 'right',
            priceLineVisible: false,  // Add this
            lastValueVisible: false   // Add this to remove the last value label
        });

        const ema21Series = chart.addLineSeries({
            color: '#34d399',
            lineWidth: 1,
            title: 'EMA 21',
            priceScaleId: 'right',
            priceLineVisible: false,
            lastValueVisible: false
        });

        const ema50Series = chart.addLineSeries({
            color: '#f472b6',
            lineWidth: 1,
            title: 'EMA 50',
            priceScaleId: 'right',
            priceLineVisible: false,
            lastValueVisible: false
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

        // Add trade markers
        const markers = formattedActions.map(action => ({
            time: action.time,
            position: action.type === 'BUY' ? 'belowBar' : 'aboveBar',
            color: action.type === 'BUY' ? '#34d399' : '#f87171',
            shape: action.type === 'BUY' ? 'arrowUp' : 'arrowDown',
            text: action.type === 'BUY' ? 'ENTRY' : 'EXIT',
            size: 2
        }));
        candlestickSeries.setMarkers(markers);

        if (formattedActions[0]?.price) {  // First action is entry
            candlestickSeries.createPriceLine({
                price: formattedActions[0].price,
                color: 'rgba(52, 211, 153, 0.8)',  // Green with opacity
                lineWidth: 1,
                lineStyle: LineStyle.Solid,
                axisLabelVisible: true,
                title: 'Entry',
            });
        }

        const lastAction = formattedActions[formattedActions.length - 1];
if (lastAction?.price && lastAction.type === 'SELL') {
    candlestickSeries.createPriceLine({
        price: lastAction.price,
        color: 'rgba(239, 68, 68, 0.8)',  // Red with opacity
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: 'Exit',
    });
}

        // Add MAE and MFE markers if they exist
        // if (maePrice) {
        //     candlestickSeries.createPriceLine({
        //         price: maePrice,
        //         color: '#f87171',
        //         lineWidth: 1,
        //         lineStyle: LineStyle.Dotted,
        //         axisLabelVisible: false,
        //         title: 'MAE'
        //     });
        // }

        // if (mfePrice) {
        //     candlestickSeries.createPriceLine({
        //         price: mfePrice,
        //         color: '#34d399',
        //         lineWidth: 1,
        //         lineStyle: LineStyle.Dotted,
        //         axisLabelVisible: false,
        //         title: 'MFE'
        //     });
        // }

        // Add stop loss line
        // if (stopLossPrice) {
        //     candlestickSeries.createPriceLine({
        //         price: stopLossPrice,
        //         color: '#dc2626',
        //         lineWidth: 1,
        //         lineStyle: LineStyle.Solid,
        //         axisLabelVisible: true,
        //         title: 'Stop Loss'
        //     });
        // }

        chart.timeScale().fitContent();
        

        // Store refs
        candlestickSeriesRef.current = candlestickSeries;
        volumeSeriesRef.current = volumeSeries;
        ema8SeriesRef.current = ema8Series;
        ema21SeriesRef.current = ema21Series;
        ema50SeriesRef.current = ema50Series;

        chartRef.current = chart;

        // Cleanup
        return () => {
            chart.remove();
        };
    }, [data, actions, chartOptions, stopLossPrice, maePrice, mfePrice]);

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
