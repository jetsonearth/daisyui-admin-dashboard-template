import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { metricsService } from '../../features/metrics/metricsService';
import { Trade, SETUPS } from '../../types';
import { Scatter, Radar } from 'react-chartjs-2';
import { format } from 'date-fns';
import {
  Chart as ChartJS,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  RadialLinearScale,
  CategoryScale,
} from 'chart.js';

ChartJS.register(
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  RadialLinearScale,
  CategoryScale
);

interface TradeAnalysis {
  ticker: string;
  date: string;
  rrr: number;
  pnl: number;
  pnlPercentage: number;
  holdTime: number;
  mae: number;
  mfe: number;
}

const SetupAnalysis = () => {
  const { t } = useTranslation();
  const [trades, setTrades] = useState<Trade[]>([]);
  const [setupMetrics, setSetupMetrics] = useState({});
  const [selectedSetup, setSelectedSetup] = useState(null);
  const [setupSummaries, setSetupSummaries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [topTrades, setTopTrades] = useState<TradeAnalysis[]>([]);
  const [worstTrades, setWorstTrades] = useState<TradeAnalysis[]>([]);
  const [activeChartTab, setActiveChartTab] = useState('mae');
  const [activeTradeTab, setActiveTradeTab] = useState('top');

  useEffect(() => {
    const fetchData = async () => {
      try {
        const columns = [
          'id', 'status', 'setups', 'outcome_status', 'ticker',
          'entry_datetime', 'exit_datetime', 'entry_price', 'exit_price',
          'initial_risk_amount', 'realized_pnl', 'risk_reward_ratio',
          'mae_r', 'mfe_r', 'holding_period', 'realized_pnl_percentage',
          'entry_efficiency', 'exit_efficiency', 'total_efficiency'
        ];

        const fetchedTrades = await metricsService.fetchTrades({ columns });
        const closedTrades = fetchedTrades.filter(trade => trade.status === 'Closed');
        setTrades(closedTrades);
        
        // Calculate metrics for each setup
        const metrics = {};
        const summaries = [];
        
        SETUPS.forEach(setup => {
          const setupTrades = closedTrades.filter(trade => trade.setups?.includes(setup));
          if (setupTrades.length === 0) return;

          const winningTrades = setupTrades.filter(trade => trade.outcome_status === 1);
          const losingTrades = setupTrades.filter(trade => trade.outcome_status === -1);
          
          const winRate = (winningTrades.length / setupTrades.length) * 100;
          
          // Process trades for analysis
          const tradeAnalysis = setupTrades.map(trade => ({
            ticker: trade.ticker,
            date: format(new Date(trade.entry_datetime), 'MM/dd/yyyy'),
            rrr: trade.risk_reward_ratio || 0,
            pnl: trade.realized_pnl || 0,
            pnlPercentage: trade.realized_pnl_percentage || 0,
            holdTime: trade.holding_period || 0,
            mae: trade.mae_r || 0,
            mfe: trade.mfe_r || 0,
          }));

          // Sort by RRR for top/worst trades
          const sortedTrades = [...tradeAnalysis].sort((a, b) => b.rrr - a.rrr);
          const topFive = sortedTrades.slice(0, 5);
          const worstFive = sortedTrades.slice(-5).reverse();

          metrics[setup] = {
            winRate,
            avgRMultiple: setupTrades.reduce((acc, t) => acc + (t.risk_reward_ratio || 0), 0) / setupTrades.length,
            totalTrades: setupTrades.length,
            profitableTrades: winningTrades.length,
            avgWin: winningTrades.length > 0 
              ? winningTrades.reduce((acc, t) => acc + t.realized_pnl, 0) / winningTrades.length 
              : 0,
            avgLoss: losingTrades.length > 0
              ? Math.abs(losingTrades.reduce((acc, t) => acc + t.realized_pnl, 0)) / losingTrades.length
              : 0,
            efficiency: {
              entry: setupTrades.reduce((acc, t) => acc + (t.entry_efficiency || 0), 0) / setupTrades.length,
              exit: setupTrades.reduce((acc, t) => acc + (t.exit_efficiency || 0), 0) / setupTrades.length,
              total: setupTrades.reduce((acc, t) => acc + (t.total_efficiency || 0), 0) / setupTrades.length,
            },
            trades: setupTrades,
            topTrades: topFive,
            worstTrades: worstFive,
          };

          summaries.push({
            setup,
            tradeCount: setupTrades.length,
            winRate,
          });
        });

        setSetupMetrics(metrics);
        setSetupSummaries(summaries.sort((a, b) => b.tradeCount - a.tradeCount));
        
        if (!selectedSetup && summaries.length > 0) {
          setSelectedSetup(summaries[0].setup);
          setTopTrades(metrics[summaries[0].setup].topTrades);
          setWorstTrades(metrics[summaries[0].setup].worstTrades);
        }
        
        setIsLoading(false);
      } catch (error) {
        console.error('Error fetching trade data:', error);
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  useEffect(() => {
    if (selectedSetup && setupMetrics[selectedSetup]) {
      setTopTrades(setupMetrics[selectedSetup].topTrades);
      setWorstTrades(setupMetrics[selectedSetup].worstTrades);
    }
  }, [selectedSetup, setupMetrics]);

  const renderMetricCards = () => {
    if (!selectedSetup || !setupMetrics[selectedSetup]) return null;
    const metrics = setupMetrics[selectedSetup];

    return (
      <div className="stats shadow w-full">
        <div className="stat">
          <div className="stat-title">{t('setupAnalysis.winRate')}</div>
          <div className="stat-value">{metrics.winRate.toFixed(1)}%</div>
          <div className="stat-desc">{metrics.profitableTrades} of {metrics.totalTrades}</div>
        </div>

        <div className="stat">
          <div className="stat-title">{t('setupAnalysis.avgRMultiple')}</div>
          <div className="stat-value">{metrics.avgRMultiple.toFixed(2)}R</div>
          <div className="stat-desc">{t('setupAnalysis.riskAdjustedReturn')}</div>
        </div>

        <div className="stat">
          <div className="stat-title">{t('setupAnalysis.avgWin')}</div>
          <div className="stat-value">${metrics.avgWin.toFixed(2)}</div>
          <div className="stat-desc">{t('setupAnalysis.perWinningTrade')}</div>
        </div>

        <div className="stat">
          <div className="stat-title">{t('setupAnalysis.avgLoss')}</div>
          <div className="stat-value">${metrics.avgLoss.toFixed(2)}</div>
          <div className="stat-desc">{t('setupAnalysis.perLosingTrade')}</div>
        </div>

        <div className="stat">
          <div className="stat-title">{t('setupAnalysis.efficiency')}</div>
          <div className="stat-value">{(metrics.efficiency.total * 100).toFixed(1)}%</div>
          <div className="stat-desc">
            {t('setupAnalysis.entry')}: {(metrics.efficiency.entry * 100).toFixed(1)}% | 
            {t('setupAnalysis.exit')}: {(metrics.efficiency.exit * 100).toFixed(1)}%
          </div>
        </div>
      </div>
    );
  };

  const getCommonOptions = () => {
    return {
      responsive: true,
      maintainAspectRatio: false,
      backgroundColor: 'transparent',
      elements: {
        point: {
          radius: 6, // Increased point size
          hoverRadius: 8, // Increased hover size
          borderWidth: 2,
        }
      },
      scales: {
        x: {
          grid: {
            color: 'rgba(166, 173, 186, 0.2)',
            drawBorder: true,
            lineWidth: 1,
          },
          ticks: {
            color: '#a6adba',
            font: {
              size: 12
            }
          },
          border: {
            display: true,
            color: 'rgba(166, 173, 186, 0.3)',
          },
          title: {
            display: true,
            color: '#a6adba',
            font: {
              size: 14,
              weight: 'bold'
            }
          },
        },
        y: {
          grid: {
            color: 'rgba(166, 173, 186, 0.2)',
            drawBorder: true,
            lineWidth: 1,
          },
          ticks: {
            color: '#a6adba',
            font: {
              size: 12
            }
          },
          border: {
            display: true,
            color: 'rgba(166, 173, 186, 0.3)',
          },
          title: {
            display: true,
            color: '#a6adba',
            font: {
              size: 14,
              weight: 'bold'
            }
          },
        },
      },
      plugins: {
        tooltip: {
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          titleColor: '#ffffff',
          bodyColor: '#ffffff',
          borderColor: 'rgba(166, 173, 186, 0.3)',
          borderWidth: 1,
          padding: 10,
          titleFont: {
            size: 14,
            weight: 'bold'
          },
          bodyFont: {
            size: 13
          },
          callbacks: {
            title: (tooltipItems) => {
              const dataPoint = tooltipItems[0].raw;
              return dataPoint.ticker;
            },
            label: (context) => {
              const dataPoint = context.raw;
              return [
                `${t('setupAnalysis.exitDate')}: ${format(new Date(dataPoint.exitatetime), 'MMM dd, yyyy')}`,
                `${t('setupAnalysis.rrr')}: ${dataPoint.rrr.toFixed(2)}R`,
                `${t('setupAnalysis.pnl')}: ${dataPoint.pnlPercentage.toFixed(2)}%`,
                `${t('setupAnalysis.holdTime')}: ${dataPoint.holdTime}d`
              ];
            }
          }
        },
        legend: {
          labels: {
            color: '#a6adba',
            usePointStyle: true,
            pointStyle: 'circle',
            font: {
              size: 12
            }
          },
        },
        title: {
          display: true,
          color: '#a6adba',
          font: {
            size: 16,
            weight: 'bold'
          }
        },
      },
    };
  };

  const optionsMAE = {
    ...getCommonOptions(),
    plugins: {
      ...getCommonOptions().plugins,
      title: {
        display: true,
        text: t('setupAnalysis.maeVsTradeOutcome'),
        color: '#a6adba',
        font: {
          size: 16,
          weight: 'bold'
        }
      }
    },
    scales: {
      x: {
        ...getCommonOptions().scales.x,
        title: {
          ...getCommonOptions().scales.x.title,
          text: t('setupAnalysis.riskRewardRatio'),
        },
      },
      y: {
        ...getCommonOptions().scales.y,
        title: {
          ...getCommonOptions().scales.y.title,
          text: t('setupAnalysis.maximumAdverseExcursion'),
        },
      },
    },
  };
  
  const optionsMFE = {
    ...getCommonOptions(),
    plugins: {
      ...getCommonOptions().plugins,
      title: {
        display: true,
        text: t('setupAnalysis.mfeVsTradeOutcome'),
        color: '#a6adba',
        font: {
          size: 16,
          weight: 'bold'
        }
      }
    },
    scales: {
      x: {
        ...getCommonOptions().scales.x,
        title: {
          ...getCommonOptions().scales.x.title,
          text: t('setupAnalysis.riskRewardRatio'),
        },
      },
      y: {
        ...getCommonOptions().scales.y,
        title: {
          ...getCommonOptions().scales.y.title,
          text: t('setupAnalysis.maximumFavorableExcursion'),
        },
      },
    },
  };
  
  const renderMAEChart = () => {
    if (!selectedSetup || !setupMetrics[selectedSetup]) return null;
    const setupTrades = setupMetrics[selectedSetup].trades;
  
    const data = {
      datasets: [
        {
          label: t('setupAnalysis.winningTrades'),
          data: setupTrades
            .filter(t => (t.risk_reward_ratio || 0) > 0)
            .map(t => ({
              x: t.risk_reward_ratio || 0,
              y: -(t.mae_r || 0),
              ticker: t.ticker,
              pnl: t.realized_pnl || 0,
            })),
          backgroundColor: '#34d399',
        },
        {
          label: t('setupAnalysis.losingTrades'),
          data: setupTrades
            .filter(t => (t.risk_reward_ratio || 0) <= 0)
            .map(t => ({
              x: t.risk_reward_ratio || 0,
              y: -(t.mae_r || 0),
              ticker: t.ticker,
              pnl: t.realized_pnl || 0,
            })),
          backgroundColor: '#fb7185',
        },
      ],
    };
  
    const options = {
      ...getCommonOptions(),
    };
  
    return (
      <div className="card bg-base-100 shadow-xl">
        <div className="card-body">
          <div className="h-[400px]">
            <Scatter data={data} options={optionsMAE} />
          </div>
        </div>
      </div>
    );
  };
  
  const renderMFEChart = () => {
    if (!selectedSetup || !setupMetrics[selectedSetup]) return null;
    const setupTrades = setupMetrics[selectedSetup].trades;
  
    const data = {
      datasets: [
        {
          label: t('setupAnalysis.winningTrades'),
          data: setupTrades
            .filter(t => (t.risk_reward_ratio || 0) > 0)
            .map(t => ({
              x: t.risk_reward_ratio || 0,
              y: t.mfe_r || 0,
              ticker: t.ticker,
              pnl: t.realized_pnl || 0,
            })),
          backgroundColor: '#34d399',
        },
        {
          label: t('setupAnalysis.losingTrades'),
          data: setupTrades
            .filter(t => (t.risk_reward_ratio || 0) <= 0)
            .map(t => ({
              x: t.risk_reward_ratio || 0,
              y: t.mfe_r || 0,
              ticker: t.ticker,
              pnl: t.realized_pnl || 0,
            })),
          backgroundColor: '#fb7185',
        },
      ],
    };
  
    const options = {
      ...getCommonOptions(),
    };
  
    return (
      <div className="card bg-base-100 shadow-xl">
        <div className="card-body">
          <div className="h-[400px]">
            <Scatter data={data} options={optionsMFE} />
          </div>
        </div>
      </div>
    );
  };

  const getRadarOptions = () => {
    return {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          min: 0,
          max: 100,
          beginAtZero: true,
          grid: {
            color: 'rgba(166, 173, 186, 0.1)',
          },
          angleLines: {
            color: 'rgba(166, 173, 186, 0.1)',
            lineWidth: 1,
          },
          ticks: {
            display: false,
          },
          pointLabels: {
            display: false // Hide the default point labels
          }
        }
      },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          titleColor: '#ffffff',
          bodyColor: '#ffffff',
          borderColor: 'rgba(166, 173, 186, 0.3)',
          borderWidth: 1,
          padding: 10,
          callbacks: {
            label: (context: any) => {
              return `${context.label}: ${context.raw.toFixed(1)}%`;
            }
          }
        },
      },
    };
  };
  

  const renderTradeTable = (trades: TradeAnalysis[], title: string) => {
    const avgRRR = trades.reduce((acc, t) => acc + t.rrr, 0) / trades.length;
    const avgPnlPct = trades.reduce((acc, t) => acc + t.pnlPercentage, 0) / trades.length;

    return (
      <div className="card bg-base-100 shadow-xl">
        <div className="card-body">
          <div className="overflow-x-auto">
            <table className="table table-zebra w-full">
              <thead>
                <tr>
                  <th>{t('setupAnalysis.ticker')}</th>
                  <th>{t('setupAnalysis.date')}</th>
                  <th>{t('setupAnalysis.rrr')}</th>
                  <th>{t('setupAnalysis.pnl')}</th>
                  <th>{t('setupAnalysis.pnlPercentage')}</th>
                  <th className="hidden md:table-cell">{t('setupAnalysis.holdTime')}</th>
                </tr>
              </thead>
              <tbody>
                {trades.map((trade, index) => (
                  <tr key={index} className="hover">
                    <td className="font-medium">{trade.ticker}</td>
                    <td>{trade.date}</td>
                    <td className={`font-mono ${trade.rrr >= 0 ? 'text-success' : 'text-error'}`}>
                      {trade.rrr.toFixed(2)}R
                    </td>
                    <td className={`font-mono ${trade.pnl >= 0 ? 'text-success' : 'text-error'}`}>
                      ${Math.abs(trade.pnl).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      })}
                    </td>
                    <td className={`font-mono ${trade.pnlPercentage >= 0 ? 'text-success' : 'text-error'}`}>
                      {trade.pnlPercentage.toFixed(2)}%
                    </td>
                    <td className="hidden md:table-cell">
                      {trade.holdTime > 1 ? `${trade.holdTime}d` : `${trade.holdTime * 24}h`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <span className="loading loading-spinner loading-lg"></span>
      </div>
    );
  }

  const renderEfficiencyRadar = () => {
    if (!selectedSetup || !setupMetrics[selectedSetup]) return null;
    const metrics = setupMetrics[selectedSetup];

    const data = {
      labels: [t('setupAnalysis.entry'), t('setupAnalysis.exit'), t('setupAnalysis.total')],
      datasets: [{
        data: [
          metrics.efficiency.entry * 100,
          metrics.efficiency.exit * 100,
          metrics.efficiency.total * 100,
        ],
        backgroundColor: 'rgba(52, 211, 153, 0.15)',
        borderColor: '#34d399',
        borderWidth: 2,
        pointBackgroundColor: '#34d399',
        pointBorderColor: '#ffffff',
      }]
    };

    const options = {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          min: 0,
          max: 100,
          beginAtZero: true,
          grid: {
            color: 'rgba(166, 173, 186, 0.3)',
          },
          ticks: {
            display: false,
          },
          pointLabels: {
            display: false
          }
        }
      },
      plugins: {
        legend: {
          display: false,
        },
      },
    };

    return <Radar data={data} options={options} />;
  };

  return (
    <div className="drawer lg:drawer-open">
      <input id="setup-drawer" type="checkbox" className="drawer-toggle" />
      
      <div className="drawer-content">
        <div className="p-4 lg:p-6">
          {/* Header */}
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between mb-4 gap-4">
            <div className="flex items-center gap-4">
              <label htmlFor="setup-drawer" className="btn btn-circle btn-ghost drawer-button lg:hidden">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" className="w-5 h-5 stroke-current">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16"></path>
                </svg>
              </label>
              {selectedSetup && (
                <div>
                  <h1 className="text-2xl lg:text-3xl font-bold">{selectedSetup}</h1>
                  <p className="text-base-content/70 text-sm">{t('setupAnalysis.setupPerformanceAnalysis')}</p>
                </div>
              )}
            </div>
          </div>

          {selectedSetup && (
            <div className="space-y-3"> {/* Reduced spacing between sections */}
              {/* Metric Cards */}
              {renderMetricCards()}
              
              {/* Main Content Grid */}
              <div className="grid grid-cols-12 gap-3"> {/* Reduced grid gap */}
                {/* Charts Section - Increased height */}
                <div className="col-span-12 lg:col-span-8">
                  <div className="card bg-base-200 shadow-xl">
                    <div className="card-body p-3">
                      {/* Header with inline tabs */}
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-lg font-bold">{t('setupAnalysis.tradeAnalysis')}</h3>
                        <div className="tabs tabs-boxed bg-base-300 p-1">
                          <button 
                            className={`tab tab-sm ${activeChartTab === 'mae' ? 'tab-active' : ''}`}
                            onClick={() => setActiveChartTab('mae')}
                          >
                            {t('setupAnalysis.mae')}
                          </button>
                          <button 
                            className={`tab tab-sm ${activeChartTab === 'mfe' ? 'tab-active' : ''}`}
                            onClick={() => setActiveChartTab('mfe')}
                          >
                            {t('setupAnalysis.mfe')}
                          </button>
                        </div>
                      </div>

                      <div className="h-[400px]"> {/* Adjusted chart height */}
                        {activeChartTab === 'mae' ? renderMAEChart() : renderMFEChart()}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Efficiency Profile - Compact layout */}
                <div className="col-span-12 lg:col-span-4">
                  <div className="card bg-base-200 shadow-xl">
                    <div className="card-body p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-bold">{t('setupAnalysis.efficiencyProfile')}</h3>
                      </div>
                      <div className="h-[350px]"> {/* Matched height with MAE/MFE chart */}
                        {renderEfficiencyRadar()}
                      </div>
                      
                      <div className="grid grid-cols-3 gap-2">
                        <div className="text-center">
                          <div className="text-xl font-bold text-success">
                            {(setupMetrics[selectedSetup].efficiency.entry * 100).toFixed(1)}%
                          </div>
                          <div className="text-xs text-base-content/70">{t('setupAnalysis.entry')}</div>
                        </div>
                        <div className="text-center">
                          <div className="text-xl font-bold text-error">
                            {(setupMetrics[selectedSetup].efficiency.exit * 100).toFixed(1)}%
                          </div>
                          <div className="text-xs text-base-content/70">{t('setupAnalysis.exit')}</div>
                        </div>
                        <div className="text-center">
                          <div className="text-xl font-bold text-warning">
                            {(setupMetrics[selectedSetup].efficiency.total * 100).toFixed(1)}%
                          </div>
                          <div className="text-xs text-base-content/70">{t('setupAnalysis.total')}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Trade Tables - Reorganized header */}
                <div className="col-span-12">
                  <div className="card bg-base-200 shadow-xl">
                    <div className="card-body p-3">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        {/* Left side - Tabs */}
                        <div className="tabs tabs-boxed bg-base-300 p-1">
                          <button 
                            className={`tab ${activeTradeTab === 'top' ? 'tab-active' : ''}`}
                            onClick={() => setActiveTradeTab('top')}
                          >
                            {t('setupAnalysis.topPerformers')}
                          </button>
                          <button 
                            className={`tab ${activeTradeTab === 'worst' ? 'tab-active' : ''}`}
                            onClick={() => setActiveTradeTab('worst')}
                          >
                            {t('setupAnalysis.underperformers')}
                          </button>
                        </div>

                        {/* Right side - Stats */}
                        <div className="flex gap-4">
                          <div className="text-sm">
                            <span className="text-base-content/70">{t('setupAnalysis.avgRRR')}:</span>
                            <span className={`font-bold ${activeTradeTab === 'top' ? 'text-success' : 'text-error'}`}>
                              {activeTradeTab === 'top' ? '1.74R' : '-0.75R'}
                            </span>
                          </div>
                          <div className="text-sm">
                            <span className="text-base-content/70">{t('setupAnalysis.avgPnl')}:</span>
                            <span className={`font-bold ${activeTradeTab === 'top' ? 'text-success' : 'text-error'}`}>
                              {activeTradeTab === 'top' ? '8.36%' : '-6.24%'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Trade Table */}
                      {renderTradeTable(activeTradeTab === 'top' ? topTrades : worstTrades, '')}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    
      
      {/* Sidebar */}
      <div className="drawer-side">
        <label htmlFor="setup-drawer" className="drawer-overlay"></label>
        <div className="menu p-4 w-80 min-h-full bg-base-200 text-base-content">
          <div className="mb-6">
            <h3 className="font-bold text-xl mb-2">{t('setupAnalysis.tradingSetups')}</h3>
            <div className="text-sm text-base-content/70">{t('setupAnalysis.selectSetupToAnalyze')}</div>
          </div>
          
          <div className="space-y-2">
            {setupSummaries.map(({ setup, tradeCount, winRate }) => (
              <button
                key={setup}
                onClick={() => setSelectedSetup(setup)}
                className={`w-full p-4 rounded-lg transition-all ${
                  selectedSetup === setup 
                    ? 'bg-primary text-primary-content shadow-lg scale-[1.02]' 
                    : 'bg-base-100 hover:bg-base-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium">{setup}</span>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-1 text-xs rounded-full ${
                      selectedSetup === setup 
                        ? 'bg-primary-content/20' 
                        : 'bg-primary/10'
                    }`}>
                      {tradeCount} {t('setupAnalysis.trades')}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-base-300 rounded-full h-1.5">
                    <div 
                      className={`h-full rounded-full ${
                        winRate >= 50 ? 'bg-success' : 'bg-error'
                      }`}
                      style={{ width: `${winRate}%` }}
                    />
                  </div>
                  <span className={`text-xs font-medium ${
                    winRate >= 50 ? 'text-success' : 'text-error'
                  }`}>
                    {winRate.toFixed(0)}%
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SetupAnalysis;