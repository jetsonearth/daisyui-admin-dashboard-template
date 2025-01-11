import React, { useEffect, useState } from 'react';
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
  const [trades, setTrades] = useState<Trade[]>([]);
  const [setupMetrics, setSetupMetrics] = useState({});
  const [selectedSetup, setSelectedSetup] = useState(null);
  const [setupSummaries, setSetupSummaries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [topTrades, setTopTrades] = useState<TradeAnalysis[]>([]);
  const [worstTrades, setWorstTrades] = useState<TradeAnalysis[]>([]);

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
          <div className="stat-title">Win Rate</div>
          <div className="stat-value text-primary">{metrics.winRate.toFixed(1)}%</div>
          <div className="stat-desc">{metrics.profitableTrades} of {metrics.totalTrades}</div>
        </div>

        <div className="stat">
          <div className="stat-title">Avg R-Multiple</div>
          <div className="stat-value text-secondary">{metrics.avgRMultiple.toFixed(2)}R</div>
          <div className="stat-desc">Risk-adjusted return</div>
        </div>

        <div className="stat">
          <div className="stat-title">Avg Win</div>
          <div className="stat-value text-success">${metrics.avgWin.toFixed(2)}</div>
          <div className="stat-desc">Per winning trade</div>
        </div>

        <div className="stat">
          <div className="stat-title">Avg Loss</div>
          <div className="stat-value text-error">${metrics.avgLoss.toFixed(2)}</div>
          <div className="stat-desc">Per losing trade</div>
        </div>

        <div className="stat">
          <div className="stat-title">Efficiency</div>
          <div className="stat-value">{(metrics.efficiency.total * 100).toFixed(1)}%</div>
          <div className="stat-desc">
            Entry: {(metrics.efficiency.entry * 100).toFixed(1)}% | 
            Exit: {(metrics.efficiency.exit * 100).toFixed(1)}%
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
        text: 'MAE vs Trade Outcome',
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
          text: 'Risk-Reward Ratio (R)',
        },
      },
      y: {
        ...getCommonOptions().scales.y,
        title: {
          ...getCommonOptions().scales.y.title,
          text: 'Maximum Adverse Excursion (R)',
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
        text: 'MFE vs Trade Outcome',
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
          text: 'Risk-Reward Ratio (R)',
        },
      },
      y: {
        ...getCommonOptions().scales.y,
        title: {
          ...getCommonOptions().scales.y.title,
          text: 'Maximum Favorable Excursion (R)',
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
          label: 'Winning Trades',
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
          label: 'Losing Trades',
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
          label: 'Winning Trades',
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
          label: 'Losing Trades',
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
      backgroundColor: 'transparent',
      scales: {
        r: {
          min: 0,
          max: 100,
          beginAtZero: true,
          grid: {
            color: 'rgba(166, 173, 186, 0.1)',
            circular: true,
          },
          angleLines: {
            color: 'rgba(166, 173, 186, 0.2)',
          },
          ticks: {
            color: '#a6adba',
            backdropColor: 'transparent',
            font: {
              size: 10
            },
            stepSize: 20,
            showLabelBackdrop: false,
            count: 5,
          },
          pointLabels: {
            color: '#a6adba',
            font: {
              size: 13,
              weight: 'bold',
              family: 'system-ui'
            },
            padding: 25, // Increased padding for better spacing
            centerPointLabels: true,
            formatter: (value: string, index: number) => {
              // Custom positioning for each label
              switch(index) {
                case 0: return 'Entry\nEfficiency'; // Top
                case 1: return 'Exit\nEfficiency';  // Bottom Right
                case 2: return 'Total\nEfficiency'; // Bottom Left
              }
            }
          }
        }
      },
      plugins: {
        legend: {
          display: false, // Hide legend since we only have one dataset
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
        title: {
          display: true,
          text: 'Setup Efficiency Analysis',
          color: '#a6adba',
          font: {
            size: 16,
            weight: 'bold',
            family: 'system-ui'
          },
          padding: {
            top: 10,
            bottom: 30
          }
        },
      },
    };
  };
  
  const renderEfficiencyRadar = () => {
    if (!selectedSetup || !setupMetrics[selectedSetup]) return null;
    const metrics = setupMetrics[selectedSetup];
  
    const data = {
      labels: [
        'Entry',
        'Exit',
        'Total'
      ],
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
          pointBorderWidth: 2,
          pointHoverBackgroundColor: '#ffffff',
          pointHoverBorderColor: '#34d399',
          pointHoverBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 5,
          fill: true,
        }
      ]
    };
  
    return (
      <div className="card bg-base-100 shadow-xl">
        <div className="card-body p-6">
          <div className="h-[400px] flex items-center justify-center">
            <Radar 
              data={data} 
              options={getRadarOptions()} 
              className="max-w-[500px]" // Limit max width for better proportions
            />
          </div>
          <div className="grid grid-cols-3 gap-4 mt-4">
            {Object.entries(metrics.efficiency).map(([key, value]) => (
              <div key={key} className="text-center">
                <div className="text-xs text-base-content/70 mb-1 capitalize">
                  {key} Efficiency
                </div>
                <div className={`text-lg font-semibold ${
                  value * 100 >= 70 ? 'text-success' : 
                  value * 100 >= 50 ? 'text-warning' : 'text-error'
                }`}>
                  {(value * 100).toFixed(1)}%
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderTradeTable = (trades: TradeAnalysis[], title: string) => {
    const avgRRR = trades.reduce((acc, t) => acc + t.rrr, 0) / trades.length;
    const avgPnlPct = trades.reduce((acc, t) => acc + t.pnlPercentage, 0) / trades.length;

    return (
      <div className="card bg-base-100 shadow-xl">
        <div className="card-body">
          <h2 className="card-title">{title}</h2>
          <div className="stats stats-minimal bg-base-200 rounded-box mb-4">
            <div className="stat">
              <div className="stat-title">Avg RRR</div>
              <div className={`stat-value text-lg ${avgRRR >= 0 ? 'text-success' : 'text-error'}`}>
                {avgRRR.toFixed(2)}R
              </div>
            </div>
            <div className="stat">
              <div className="stat-title">Avg PnL %</div>
              <div className={`stat-value text-lg ${avgPnlPct >= 0 ? 'text-success' : 'text-error'}`}>
                {avgPnlPct.toFixed(2)}%
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="table table-zebra w-full">
              <thead>
                <tr>
                  <th>Ticker</th>
                  <th>Date</th>
                  <th>RRR</th>
                  <th>PnL ($)</th>
                  <th>PnL (%)</th>
                  <th className="hidden md:table-cell">Hold Time</th>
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

  return (
    <div className="drawer lg:drawer-open">
      <input id="setup-drawer" type="checkbox" className="drawer-toggle" />
      
      <div className="drawer-content p-6">
        <label htmlFor="setup-drawer" className="btn btn-primary drawer-button lg:hidden mb-4">
          Select Setup
        </label>

        {selectedSetup && (
          <>
            <div className="text-3xl font-bold mb-6">{selectedSetup} Analysis</div>
            
            {/* Stats Row */}
            {renderMetricCards()}
            
            {/* Main content grid */}
            <div className="grid grid-cols-1 lg:grid-cols-7 gap-6 mt-6">
              {/* Left side - Charts */}
              <div className="lg:col-span-5 space-y-6">
                {renderMAEChart()}
                {renderMFEChart()}
              </div>
              
              {/* Right side - Radar and Trade Tables */}
              <div className="lg:col-span-2 space-y-6">
                {renderEfficiencyRadar()}
                {renderTradeTable(topTrades, 'Top Performing Trades')}
                {renderTradeTable(worstTrades, 'Underperforming Trades')}
              </div>
            </div>
          </>
        )}
      </div>
      
      <div className="drawer-side">
  <label htmlFor="setup-drawer" className="drawer-overlay"></label>
  <ul className="menu p-3 w-64 min-h-full bg-base-100 text-base-content gap-1">
    <li>
      <h3 className="font-bold text-lg">Trading Setups</h3>
      <span className="text-xs text-base-content/70">
        Number of Trades & Win Rate
      </span>
    </li>
    {setupSummaries.map(({ setup, tradeCount, winRate }) => (
      <li key={setup}>
        <a 
          className={`flex items-center py-2 hover:bg-base-200 rounded-lg transition-colors ${
            selectedSetup === setup ? 'bg-primary/10 text-primary' : ''
          }`}
          onClick={() => setSelectedSetup(setup)}
        >
          <div className="flex-1 truncate">{setup}</div>
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2 py-1 rounded-md bg-primary/10 text-primary">
              {tradeCount}
            </span>
            <span className={`px-2 py-1 rounded-md ${
              winRate >= 50 ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
            }`}>
              {winRate.toFixed(0)}%
            </span>
          </div>
        </a>
      </li>
    ))}
  </ul>
</div>
    </div>
  );
};

export default SetupAnalysis;