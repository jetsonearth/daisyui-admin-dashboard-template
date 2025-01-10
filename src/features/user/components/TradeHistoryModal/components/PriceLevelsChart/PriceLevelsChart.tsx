import React from 'react';
import { Line } from 'react-chartjs-2';

interface PriceLevelsChartProps {
    metrics: {
        mae: { r: number };
        mfe: { r: number };
        realized: { rrr: number };
    };
}

export const PriceLevelsChart: React.FC<PriceLevelsChartProps> = ({ metrics }) => {
    return (
        <div className="bg-base-200/50 backdrop-blur-sm p-4 rounded-lg h-[500px] flex flex-col transition-all duration-200 hover:bg-base-200">
            <div className="flex justify-between items-center mb-4">
                <span className="text-sm font-medium">Price Levels (R)</span>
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
                            x: {
                                display: true,
                                grid: {
                                    display: false
                                }
                            },
                            y: {
                                grid: {
                                    color: 'rgba(255, 255, 255, 0.1)',
                                },
                                min: Math.floor(-Math.max(1.2, metrics.mae.r)),
                                max: Math.ceil(Math.max(metrics.mfe.r, metrics.realized.rrr)),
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
                            tooltip: {
                                enabled: false
                            },
                            annotation: {
                                clip: false,
                                common: {
                                    drawTime: 'afterDraw'
                                },
                                annotations: {
                                    // MFE centered with level value
                                    mfe: {
                                        type: 'line',
                                        scaleID: 'y',
                                        value: metrics.mfe.r,
                                        borderColor: '#10B981',
                                        borderWidth: 2,
                                        borderDash: [5, 5],
                                        label: {
                                            backgroundColor: 'transparent',
                                            content: `MFE ${metrics.mfe.r.toFixed(2)}R`,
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
                                    // Exit on the left side
                                    exit: {
                                        type: 'line',
                                        scaleID: 'y',
                                        value: metrics.realized.rrr,
                                        borderColor: metrics.realized.rrr >= 0 ? '#10B981' : '#EF4444',
                                        borderWidth: 2,
                                        label: {
                                            backgroundColor: 'transparent',
                                            content: `Exit ${metrics.realized.rrr.toFixed(2)}R`,
                                            display: true,
                                            position: 'start',
                                            xAdjust: 10,
                                            yAdjust: -8,
                                            color: metrics.realized.rrr >= 0 ? '#10B981' : '#EF4444',
                                            font: {
                                                size: 12,
                                                weight: 'bold'
                                            }
                                        }
                                    },
                                    // Entry line in white, no label
                                    entry: {
                                        type: 'line',
                                        scaleID: 'y',
                                        value: 0,
                                        borderColor: '#FFFFFF',
                                        borderWidth: 2,
                                        label: {
                                            backgroundColor: 'transparent',
                                            content: `Entry 0R`,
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
                                    // MAE centered with level value
                                    mae: {
                                        type: 'line',
                                        scaleID: 'y',
                                        value: -metrics.mae.r,
                                        borderColor: '#EF4444',
                                        borderWidth: 2,
                                        borderDash: [5, 5],
                                        label: {
                                            backgroundColor: 'transparent',
                                            content: `MAE ${(-metrics.mae.r).toFixed(2)}R`,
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
                                    // Stop on the right side
                                    stop: {
                                        type: 'line',
                                        scaleID: 'y',
                                        value: -1,
                                        borderColor: '#EF4444',
                                        borderWidth: 2,
                                        label: {
                                            backgroundColor: 'transparent',
                                            content: 'Stop -1.00R',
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
    );
};
