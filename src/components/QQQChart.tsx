import { 
    createChart, 
    IChartApi, 
    UTCTimestamp,
    ColorType,
    CrosshairMode,
    ISeriesApi,
    LineStyle
} from 'lightweight-charts';
import React, { useEffect, useRef } from 'react';
import { OHLCVData } from '../features/marketData/marketDataService';
import { EMA } from '@debut/indicators';

interface QQQChartProps {
    data: OHLCVData[];
    containerClassName?: string;
    syncGroup?: string;
}

export const QQQChart: React.FC<QQQChartProps> = ({
    data,
    containerClassName = 'w-full h-[300px]',
    syncGroup
}) => {
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<IChartApi | null>(null);
    const candlestickSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
    const ema21SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);

    useEffect(() => {
        if (!chartContainerRef.current) return;

        // Create chart
        const chart = createChart(chartContainerRef.current, {
            layout: {
                background: { type: ColorType.Solid, color: 'transparent' },
                textColor: '#D9D9D9',
            },
            grid: {
                vertLines: { color: 'rgba(42, 46, 57, 0.5)' },
                horzLines: { color: 'rgba(42, 46, 57, 0.5)' },
            },
            crosshair: {
                mode: CrosshairMode.Normal,
            },
            rightPriceScale: {
                borderColor: 'rgba(197, 203, 206, 0.8)',
            },
            timeScale: {
                borderColor: 'rgba(197, 203, 206, 0.8)',
                timeVisible: true,
                secondsVisible: false,
            },
            handleScale: false,
            handleScroll: false,
        });

        // Set chart size
        chart.applyOptions({
            width: chartContainerRef.current.clientWidth,
            height: chartContainerRef.current.clientHeight,
        });

        // Add sync group if provided
        if (syncGroup) {
            chart.timeScale().applyOptions({
                syncGroup,
            });
        }

        // Create the candlestick series
        const candlestickSeries = chart.addCandlestickSeries({
            upColor: '#26a69a',
            downColor: '#ef5350',
            borderVisible: false,
            wickUpColor: '#26a69a',
            wickDownColor: '#ef5350',
        });

        // Calculate EMA 21
        const ema21 = new EMA(21);
        const ema21Data = data.map(candle => ({
            time: candle.time as UTCTimestamp,
            value: ema21.nextValue(candle.close)
        }));

        // Create the EMA line series
        const ema21Series = chart.addLineSeries({
            color: '#f48fb1',
            lineWidth: 2,
            lineStyle: LineStyle.Solid,
        });

        // Set the data
        candlestickSeries.setData(data.map(candle => ({
            time: candle.time as UTCTimestamp,
            open: candle.open,
            high: candle.high,
            low: candle.low,
            close: candle.close
        })));

        ema21Series.setData(ema21Data);

        // Store refs
        chartRef.current = chart;
        candlestickSeriesRef.current = candlestickSeries;
        ema21SeriesRef.current = ema21Series;

        // Cleanup
        return () => {
            chart.remove();
        };
    }, [data, syncGroup]);

    // Handle window resize
    useEffect(() => {
        const handleResize = () => {
            if (chartContainerRef.current && chartRef.current) {
                chartRef.current.applyOptions({
                    width: chartContainerRef.current.clientWidth,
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

export default QQQChart;
