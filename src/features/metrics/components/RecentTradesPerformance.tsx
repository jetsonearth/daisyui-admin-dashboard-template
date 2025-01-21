import React, { useCallback, useMemo } from 'react';
import ReactApexChart from 'react-apexcharts';
import dayjs from 'dayjs';

interface Trade {
    status: string;
    risk_reward_ratio: number | null;
    exit_datetime: string;
    ticker: string;
    realized_pnl: number;
}

interface RecentTradesPerformanceProps {
    trades: Trade[];
}

export const RecentTradesPerformance: React.FC<RecentTradesPerformanceProps> = ({ trades }) => {
    const getRecentTradesData = useCallback(() => {
        if (!trades?.length) return { series: [], tradeDetails: [], stats: null };

        // Filter closed trades and sort by exit date
        const closedTrades = trades
            .filter(trade => trade.status === 'Closed' && trade.risk_reward_ratio !== null)
            .sort((a, b) => new Date(b.exit_datetime).getTime() - new Date(a.exit_datetime).getTime())
            .slice(0, 100);

        closedTrades.reverse();

        // Calculate stats for the overlay
        const stats = {
            winningTrades: closedTrades.filter(t => t.realized_pnl > 0).length,
            totalTrades: closedTrades.length,
            averageRRR: closedTrades.reduce((acc, t) => acc + Number(t.risk_reward_ratio), 0) / closedTrades.length,
            maxRRR: Math.max(...closedTrades.map(t => Number(t.risk_reward_ratio)))
        };

        const tradeDetails = closedTrades.map(trade => ({
            ticker: trade.ticker,
            exitDate: dayjs(trade.exit_datetime).format('MMM DD'),
            rrr: Number(trade.risk_reward_ratio).toFixed(2),
            isWin: trade.realized_pnl > 0,
            pnl: trade.realized_pnl
        }));

        const winningTrades = closedTrades.map(trade => {
            if (trade.realized_pnl <= 0) return 0;
            const rrr = Number(trade.risk_reward_ratio);
            return rrr > 8 ? 8 : rrr;
        });

        const losingTrades = closedTrades.map(trade => {
            if (trade.realized_pnl > 0) return 0;
            const rrr = Number(trade.risk_reward_ratio);
            return rrr < -2 ? -2 : rrr;
        });

        return {
            series: [
                {
                    name: 'Winners',
                    data: winningTrades,
                    color: '#34d399'
                },
                {
                    name: 'Losers',
                    data: losingTrades,
                    color: '#fb7185'
                }
            ],
            tradeDetails,
            stats
        };
    }, [trades]);

    const { series, tradeDetails, stats } = useMemo(() => getRecentTradesData(), [getRecentTradesData]);

    const chartOptions = {
        chart: {
            type: 'bar' as const,
            stacked: true,
            toolbar: { show: false },
            background: 'transparent',
            animations: {
                enabled: true,
                easing: 'easeinout',
                speed: 500,
                dynamicAnimation: {
                    speed: 350
                }
            },
            parentHeightOffset: 0
        },
        plotOptions: {
            bar: {
                horizontal: false,
                columnWidth: '60%',
                borderRadius: 2,
            }
        },
        dataLabels: {
            enabled: false
        },
        xaxis: {
            categories: tradeDetails.map(t => t.exitDate),
            labels: {
                show: false
            },
            axisBorder: { show: false },
            axisTicks: { show: false }
        },
        yaxis: {
            show: true,
            min: -2,
            max: 8,
            tickAmount: 5,
            labels: {
                show: true,
                style: {
                    colors: '#64748b',
                    fontSize: '10px'
                },
                formatter: function(val: number) {
                    return val + 'R';
                }
            }
        },
        grid: {
            show: true,
            borderColor: '#1e293b',
            strokeDashArray: 2,
            xaxis: {
                lines: { show: false }
            },
            yaxis: {
                lines: {
                    show: true,
                    opacity: 0.1
                }
            },
            padding: {
                right: 10
            }
        },
        annotations: {
            yaxis: [{
                y: 0,
                borderColor: '#475569',
                width: '100%',
                opacity: 0.2,
                strokeDashArray: 0
            }]
        },
        
        legend: { show: false },
        tooltip: {
            shared: false,
            intersect: true,
            custom: function({ seriesIndex, dataPointIndex }) {
                const trade = tradeDetails[dataPointIndex];
                if (!trade) return '';
                
                const actualRRR = Number(trade.rrr);
                if (actualRRR === 0) return '';

                let rrrDisplay = actualRRR.toFixed(2) + 'R';
                if (actualRRR > 8) rrrDisplay += ' (8R+)';
                if (actualRRR < -2) rrrDisplay += ' (-2R+)';

                const pnlColor = trade.isWin ? '#34d399' : '#fb7185';
                const pnlDisplay = trade.pnl.toLocaleString('en-US', {
                    style: 'currency',
                    currency: 'USD'
                });

                return `
                    <div style="
                        padding: 12px;
                        background: #1e293b;
                        border: 1px solid #475569;
                        border-radius: 6px;
                        box-shadow: 0 4px 6px rgba(0,0,0,0.2);
                    ">
                        <div style="font-weight: 600; color: ${pnlColor}; font-size: 14px;">
                            ${trade.ticker}
                        </div>
                        <div style="
                            color: #94a3b8;
                            font-size: 12px;
                            margin: 4px 0;
                        ">
                            ${trade.exitDate}
                        </div>
                        <div style="
                            display: flex;
                            justify-content: space-between;
                            margin-top: 8px;
                            border-top: 1px solid #475569;
                            padding-top: 8px;
                        ">
                            <span style="color: #e2e8f0; margin-right: 12px;">
                                ${rrrDisplay}
                            </span>
                            <span style="color: ${pnlColor}; font-weight: 500;">
                                ${pnlDisplay}
                            </span>
                        </div>
                    </div>
                `;
            }
        },
        states: {
            hover: {
                filter: {
                    type: 'darken',
                    value: 0.85
                }
            },
            active: {
                filter: {
                    type: 'darken',
                    value: 0.85
                }
            }
        }
    };

    return (
        <div className="h-64 bg-base-100 p-4 rounded-lg hover:shadow-lg hover:shadow-primary/10 shadow w-full relative">
            {stats && (
                <div className="flex items-center justify-between mb-2">
                    <div className="text-primary/90 text-sm font-semibold flex items-center gap-2">
                        Recent Trades Performance
                        <span className="text-xs text-slate-400">
                            ({stats.winningTrades}/{stats.totalTrades} Wins)
                        </span>
                    </div>
                    <div className="text-xs text-slate-400">
                        Avg: {stats.averageRRR.toFixed(2)}R
                    </div>
                </div>
            )}
            <div className="h-[calc(100%-24px)]">
                <ReactApexChart
                    options={chartOptions}
                    series={series}
                    type="bar"
                    height="100%"
                    width="100%"
                />
            </div>
        </div>
    );
};