import React from 'react';
import { Line } from 'react-chartjs-2';
import { useTranslation } from 'react-i18next';
import {
    ArrowTrendingUpIcon,
    ArrowTrendingDownIcon,
    ChartBarIcon,
    ArrowPathIcon,
    ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { MetricsState, TradeDetails } from '../../../../types';
import { AnimatedEfficiency } from './AnimatedEfficiency';

interface ClosedTradeAnalyticsProps {
    metrics: MetricsState;
    tradeDetails: TradeDetails;
}

export const ClosedTradeAnalytics: React.FC<ClosedTradeAnalyticsProps> = ({ metrics, tradeDetails }) => {
    const { t } = useTranslation();

    const metricsData = [
        {
            label: t('closedTradeAnalytics.metrics.etd.label'),
            icon: <ArrowTrendingDownIcon className="h-6 w-6" />,
            r: metrics?.etd?.r,
            description: t('closedTradeAnalytics.metrics.etd.description'),
        },
        {
            label: t('closedTradeAnalytics.metrics.rdt.label'),
            icon: <ArrowTrendingUpIcon className="h-6 w-6" />,
            r: metrics?.rdt?.r,
            description: t('closedTradeAnalytics.metrics.rdt.description'),
        },
        {
            label: t('closedTradeAnalytics.metrics.mfe.label'),
            icon: <ChartBarIcon className="h-6 w-6" />,
            r: metrics?.mfe?.r,
            description: t('closedTradeAnalytics.metrics.mfe.description'),
        },
        {
            label: t('closedTradeAnalytics.metrics.mae.label'),
            icon: <ChartBarIcon className="h-6 w-6" />,
            r: metrics?.mae?.r,
            description: t('closedTradeAnalytics.metrics.mae.description'),
        },
        {
            label: t('closedTradeAnalytics.metrics.rds.label'),
            icon: <ArrowPathIcon className="h-6 w-6" />,
            r: metrics?.rds?.r,
            description: t('closedTradeAnalytics.metrics.rds.description'),
        }
    ];

    return (
        <div className="space-y-8">
            {/* Efficiency Metrics */}
            <div className="grid grid-cols-3 gap-4">
                <AnimatedEfficiency
                    value={(metrics?.efficiency?.entry || 0) * 100}
                    label={t('closedTradeAnalytics.efficiency.entry')}
                    icon={<ArrowTrendingUpIcon className="w-5 h-5 text-primary" />}
                />
                <AnimatedEfficiency
                    value={(metrics?.efficiency?.exit || 0) * 100}
                    label={t('closedTradeAnalytics.efficiency.exit')}
                    icon={<ArrowTrendingDownIcon className="w-5 h-5 text-primary" />}
                />
                <AnimatedEfficiency
                    value={(metrics?.efficiency?.total || 0) * 100}
                    label={t('closedTradeAnalytics.efficiency.total')}
                    icon={<ChartBarIcon className="w-5 h-5 text-primary" />}
                />
            </div>

            <div className="grid grid-cols-2 gap-4">
                {/* Left Column - Metrics */}
                <div className="grid grid-cols-1 gap-2">
                    {metricsData.map((metric) => (
                        <div
                            key={metric.label}
                            className="bg-base-200/50 backdrop-blur-sm rounded-lg transition-all duration-200 hover:bg-base-200"
                        >
                            <div className="flex items-center justify-between p-4">
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-3">
                                        <div>{metric.icon}</div>
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm font-medium">{metric.label}</span>
                                            <span className="text-sm text-base-content/50">{metric.description}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="text-base font-semibold text-primary">
                                        {metric.r?.toFixed(2)}R
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Right Column - Chart */}
                <div className="bg-base-200/50 backdrop-blur-sm p-4 rounded-lg h-[500px] flex flex-col transition-all duration-200 hover:bg-base-200">
                    <div className="flex justify-between items-center mb-4">
                        <span className="text-sm font-medium">{t('closedTradeAnalytics.chart.priceLevels')}</span>
                    </div>
                    <div className="flex-1 w-full">
                        <Line
                            data={{
                                labels: [''],
                                datasets: [{
                                    data: [0],
                                    borderWidth: 0,
                                    pointStyle: false
                                }]
                            }}
                            options={{
                                responsive: true,
                                maintainAspectRatio: false,
                                interaction: {
                                    intersect: false,
                                    mode: 'index'
                                },
                                scales: {
                                    y: {
                                        grid: {
                                            color: 'rgba(255, 255, 255, 0.1)',
                                        },
                                        min: Math.floor(-Math.max(1.2, metrics?.mae?.r)),
                                        max: Math.ceil(Math.max(metrics?.mfe?.r, metrics?.realized?.rrr)),
                                        ticks: {
                                            color: '#666',
                                            callback: function (value) {
                                                return value.toFixed(2) + 'R';
                                            }
                                        }
                                    },
                                    x: {
                                        display: false,
                                        grid: {
                                            display: false
                                        }
                                    }
                                },
                                plugins: {
                                    legend: {
                                        display: false
                                    },
                                    annotation: {
                                        clip: false,
                                        common: {
                                            drawTime: 'afterDraw'
                                        },
                                        annotations: {
                                            mfe: {
                                                type: 'line',
                                                scaleID: 'y',
                                                value: metrics?.mfe?.r,
                                                borderColor: '#10B981',
                                                borderWidth: 2,
                                                borderDash: [5, 5],
                                                label: {
                                                    backgroundColor: 'transparent',
                                                    content: t('closedTradeAnalytics.chart.labels.mfe', { value: metrics?.mfe?.r?.toFixed(2) }),
                                                    display: true,
                                                    position: 'center',
                                                    xAdjust: 0,
                                                    yAdjust: -8,
                                                    color: '#10B981',
                                                    font: {
                                                        size: 12,
                                                        weight: 'bold'
                                                    }
                                                }
                                            },
                                            exit: {
                                                type: 'line',
                                                scaleID: 'y',
                                                value: metrics?.realized?.rrr,
                                                borderColor: metrics?.realized?.rrr >= 0 ? '#10B981' : '#EF4444',
                                                borderWidth: 2,
                                                label: {
                                                    backgroundColor: 'transparent',
                                                    content: t('closedTradeAnalytics.chart.labels.exit', { value: metrics?.realized?.rrr?.toFixed(2) }),
                                                    display: true,
                                                    position: 'start',
                                                    xAdjust: 10,
                                                    yAdjust: -8,
                                                    color: metrics?.realized?.rrr >= 0 ? '#10B981' : '#EF4444',
                                                    font: {
                                                        size: 12,
                                                        weight: 'bold'
                                                    }
                                                }
                                            },
                                            entry: {
                                                type: 'line',
                                                scaleID: 'y',
                                                value: 0,
                                                borderColor: '#FFFFFF',
                                                borderWidth: 2,
                                                label: {
                                                    backgroundColor: 'transparent',
                                                    content: t('closedTradeAnalytics.chart.labels.entry'),
                                                    display: true,
                                                    position: 'center',
                                                    xAdjust: 0,
                                                    yAdjust: -8,
                                                    color: 'white',
                                                    font: {
                                                        size: 12,
                                                        weight: 'bold'
                                                    }
                                                }
                                            },
                                            mae: {
                                                type: 'line',
                                                scaleID: 'y',
                                                value: -metrics?.mae?.r,
                                                borderColor: '#EF4444',
                                                borderWidth: 2,
                                                borderDash: [5, 5],
                                                label: {
                                                    backgroundColor: 'transparent',
                                                    content: t('closedTradeAnalytics.chart.labels.mae', { value: metrics?.mae?.r?.toFixed(2) }),
                                                    display: true,
                                                    position: 'center',
                                                    xAdjust: 0,
                                                    yAdjust: -8,
                                                    color: '#EF4444',
                                                    font: {
                                                        size: 12,
                                                        weight: 'bold'
                                                    }
                                                }
                                            },
                                            stop: {
                                                type: 'line',
                                                scaleID: 'y',
                                                value: -1,
                                                borderColor: '#EF4444',
                                                borderWidth: 2,
                                                label: {
                                                    backgroundColor: 'transparent',
                                                    content: t('closedTradeAnalytics.chart.labels.stop'),
                                                    display: true,
                                                    position: 'end',
                                                    xAdjust: -10,
                                                    yAdjust: -8,
                                                    color: '#EF4444',
                                                    font: {
                                                        size: 12,
                                                        weight: 'bold'
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }}
                        />
                    </div>
                </div>
            </div>

            {/* Risk & Profit Metrics */}
            <div className="grid grid-cols-2 gap-4">
                {/* Risk Card */}
                <div className="bg-base-200/50 backdrop-blur-sm p-6 rounded-lg transition-all duration-200 hover:bg-base-200">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="text-primary/75">
                            <ExclamationTriangleIcon className="w-5 h-5" />
                        </div>
                        <div className="text-sm font-medium">{t('closedTradeAnalytics.risk.title')}</div>
                    </div>
                    <div className="grid grid-cols-2 gap-6">
                        <div>
                            <div className="text-sm opacity-75">{t('closedTradeAnalytics.risk.perShare')}</div>
                            <div className="text-lg font-semibold mt-1">
                                ${metrics?.price?.entry ? Math.abs(metrics?.price?.entry - parseFloat(tradeDetails.stopLossPrice)).toFixed(2) : '-'}
                            </div>
                        </div>
                        <div>
                            <div className="text-sm opacity-75">{t('closedTradeAnalytics.risk.total')}</div>
                            <div className="text-lg font-semibold mt-1">
                                ${metrics?.risk?.total.toFixed(2)}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Profit Card */}
                <div className="bg-base-200/50 backdrop-blur-sm p-6 rounded-lg transition-all duration-200 hover:bg-base-200">
                    <div className="flex items-center gap-3 mb-4">
                        <div className={metrics?.realized?.gain >= 0 ? "text-emerald-400" : "text-rose-400"}>
                            <ArrowTrendingUpIcon className="w-5 h-5" />
                        </div>
                        <div className="text-sm font-medium">{t('closedTradeAnalytics.profit.title')}</div>
                    </div>
                    <div className="grid grid-cols-3 gap-6">
                        <div>
                            <div className="text-sm opacity-75">{t('closedTradeAnalytics.profit.pl')}</div>
                            <div className={`text-lg font-semibold mt-1 ${metrics?.realized?.gain >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                ${metrics?.realized?.gain.toFixed(2)}
                            </div>
                        </div>
                        <div>
                            <div className="text-sm opacity-75">{t('closedTradeAnalytics.profit.percentage')}</div>
                            <div className={`text-lg font-semibold mt-1 ${metrics?.realized?.percentage >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                {metrics?.realized?.percentage.toFixed(2)}%
                            </div>
                        </div>
                        <div>
                            <div className="text-sm opacity-75">{t('closedTradeAnalytics.profit.r')}</div>
                            <div className={`text-lg font-semibold mt-1 ${metrics?.realized?.rrr >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                {metrics?.realized?.rrr.toFixed(2)}R
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
