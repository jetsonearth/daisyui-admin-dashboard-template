import React, { useEffect, useState } from 'react';
import { metricsService } from '../../features/metrics/metricsService';
import { Trade } from '../../types';
import { useTranslation } from 'react-i18next';
import {
  Chart as ChartJS,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  TimeScale,
  CategoryScale,
} from 'chart.js';
import { Scatter } from 'react-chartjs-2';
import 'chart.js/auto';

ChartJS.register(
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  TimeScale,
  CategoryScale
);

const RiskAnalysis = () => {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('mae-outcome');
  const { t } = useTranslation();

  useEffect(() => {
    const fetchData = async () => {
      try {
        const columns = [
          'ticker',
          'strategy',
          'status',
          'exit_datetime',
          'holding_period',
          'risk_reward_ratio',
          'realized_pnl',
          'realized_pnl_percentage',
          'mae_price',
          'mae_r',
          'mae_dollars',
          'mfe_price',
          'mfe_r',
          'mfe_dollars',
          'entry_price',
          'direction'
        ];
        
        const fetchedTrades = await metricsService.fetchTrades({ columns });
        
        const processedTrades = fetchedTrades.map(trade => {
          const entryPrice = trade.entry_price || 0;
          if (!entryPrice) return trade;

          const calculatePercentage = (price: number) => {
            const diff = trade.direction ? (price - entryPrice) : (entryPrice - price);
            return (diff / entryPrice) * 100;
          };

          return {
            ...trade,
            mae_percentage: trade.mae_price ? calculatePercentage(trade.mae_price) : null,
            mfe_percentage: trade.mfe_price ? calculatePercentage(trade.mfe_price) : null
          };
        });

        setTrades(processedTrades);
      } catch (error) {
        console.error('Error fetching trade data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const calculateRiskMetrics = () => {
    const closedTrades = trades.filter(t => t.status === 'Closed');
    
    const getTimeBasedMAE = (trade: Trade) => {
      const exitDate = new Date(trade.exit_datetime || '');
      const entryDate = new Date(trade.entry_datetime || '');
      const hoursDiff = (exitDate.getTime() - entryDate.getTime()) / (1000 * 60 * 60);
      
      return {
        firstHour: hoursDiff <= 1,
        firstDay: hoursDiff <= 24,
        multiDay: hoursDiff > 24
      };
    };

    const timeBasedMAE = closedTrades.reduce((acc, trade) => {
      const timePhase = getTimeBasedMAE(trade);
      if (timePhase.firstHour) acc.firstHour.push(trade.mae || 0);
      if (timePhase.firstDay) acc.firstDay.push(trade.mae || 0);
      if (timePhase.multiDay) acc.multiDay.push(trade.mae || 0);
      return acc;
    }, { firstHour: [] as number[], firstDay: [] as number[], multiDay: [] as number[] });

    const tradesWithStops = closedTrades.filter(t => t.stop_loss_33_percent || t.stop_loss_66_percent);
    const stopsHit = tradesWithStops.filter(t => 
      (t.mae_price || 0) <= (t.stop_loss_33_percent || 0) || 
      (t.mae_price || 0) <= (t.stop_loss_66_percent || 0)
    );

    const strategyGroups = closedTrades.reduce((acc, t) => {
      const strategy = t.strategy || 'Unknown';
      if (!acc[strategy]) acc[strategy] = [];
      acc[strategy].push(t);
      return acc;
    }, {} as Record<string, Trade[]>);

    const strategyMAEs = Object.entries(strategyGroups).map(([strategy, trades]) => ({
      strategy,
      avgMAE: (trades.reduce((acc, t) => acc + (t.mae || 0), 0) / trades.length).toFixed(2),
      count: trades.length
    }));

    const calcAvg = (arr: number[]) => arr.length ? (arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2) : '0.00';

    return {
      totalTrades: closedTrades.length,
      avgMAER: (closedTrades.reduce((acc, t) => acc + (t.mae_r || 0), 0) / closedTrades.length).toFixed(2),
      avgMAEPercent: (closedTrades.reduce((acc, t) => acc + (t.mae || 0), 0) / closedTrades.length).toFixed(2),
      avgMAEDollars: (closedTrades.reduce((acc, t) => acc + (t.mae_dollars || 0), 0) / closedTrades.length).toFixed(2),
      avgMAEPercentage: (closedTrades.reduce((acc, t) => acc + (t.mae_percentage || 0), 0) / closedTrades.length).toFixed(2),
      avgMFER: (closedTrades.reduce((acc, t) => acc + (t.mfe_r || 0), 0) / closedTrades.length).toFixed(2),
      avgMFEPercent: (closedTrades.reduce((acc, t) => acc + (t.mfe || 0), 0) / closedTrades.length).toFixed(2),
      avgMFEDollars: (closedTrades.reduce((acc, t) => acc + (t.mfe_dollars || 0), 0) / closedTrades.length).toFixed(2),
      avgMFEPercentage: (closedTrades.reduce((acc, t) => acc + (t.mfe_percentage || 0), 0) / closedTrades.length).toFixed(2),
      stopLossHitRate: ((stopsHit.length / tradesWithStops.length) * 100).toFixed(1),
      avgStopDistance: (closedTrades.reduce((acc, t) => acc + (t.open_risk || 0), 0) / closedTrades.length).toFixed(2),
      firstHourMAE: calcAvg(timeBasedMAE.firstHour),
      firstDayMAE: calcAvg(timeBasedMAE.firstDay),
      multiDayMAE: calcAvg(timeBasedMAE.multiDay),
      strategyMAEs,
    };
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
        tooltip: {
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          titleColor: '#ffffff',
          bodyColor: '#ffffff',
          borderColor: 'rgba(166, 173, 186, 0.3)',
          borderWidth: 1,
          padding: 10,
          displayColors: true,
          callbacks: {
            label: function(context) {
              const point = context.raw;
              return [
                `${point.ticker} (${point.strategy})`,
                `Exit Date: ${point.exitDate}`,
                `MAE: ${point.maePrice?.toFixed(2)}% / ${point.maeR?.toFixed(2)}R`,
                `MFE: ${point.mfePrice?.toFixed(2)}% / ${point.mfeR?.toFixed(2)}R`,
                `PnL: ${point.realized_pnl_percentage?.toFixed(2)}% / $${point.realized_pnl?.toFixed(2)}`,
                `Hold Time: ${point.holding_period} days`,
                `RRR: ${point.risk_reward_ratio?.toFixed(2)}R`,
              ].filter(Boolean);
            }
          }
        }
      },
    };
  };

  const addJitter = (value: number, factor: number = 0.05) => {
    const jitter = (Math.random() - 0.5) * factor;
    return value + jitter;
  };

  const chartConfigs = {
    'mae-outcome': {
      title: t('riskAnalysis.charts.maeOutcome.title'),
      description: t('riskAnalysis.charts.maeOutcome.description'),
      data: {
        datasets: [
          {
            label: t('riskAnalysis.charts.series.winningTrades'),
            data: trades
              .filter(t => t.status === 'Closed' && (t.risk_reward_ratio || 0) > 0)
              .map(t => ({
                x: addJitter(t.risk_reward_ratio || 0),
                y: addJitter(-(t.mae_r || 0)),
                ticker: t.ticker,
                exitDate: new Date(t.exit_datetime || '').toLocaleDateString(),
                strategy: t.strategy || 'Unknown',
                mae: t.mae || 0,
                maeR: t.mae_r || 0,
                maeDollars: t.mae_dollars || 0,
                mfe: t.mfe || 0,
                mfeR: t.mfe_r || 0,
                mfeDollars: t.mfe_dollars || 0,
                pnl: t.realized_pnl || 0,
                pnlPercent: t.realized_pnl_percentage || 0,
              })),
            backgroundColor: 'rgba(52, 211, 153, 0.8)',
            borderColor: '#34d399',
            pointRadius: 6,
            pointHoverRadius: 8,
          },
          {
            label: t('riskAnalysis.charts.series.losingTrades'),
            data: trades
              .filter(t => t.status === 'Closed' && (t.risk_reward_ratio || 0) <= 0)
              .map(t => ({
                x: addJitter(t.risk_reward_ratio || 0),
                y: addJitter(-(t.mae_r || 0)),
                ticker: t.ticker,
                exitDate: new Date(t.exit_datetime || '').toLocaleDateString(),
                strategy: t.strategy || 'Unknown',
                mae: t.mae || 0,
                maeR: t.mae_r || 0,
                maeDollars: t.mae_dollars || 0,
                mfe: t.mfe || 0,
                mfeR: t.mfe_r || 0,
                mfeDollars: t.mfe_dollars || 0,
                pnl: t.realized_pnl || 0,
                pnlPercent: t.realized_pnl_percentage || 0,
              })),
            backgroundColor: 'rgba(251, 113, 133, 0.8)',
            borderColor: '#fb7185',
            pointRadius: 6,
            pointHoverRadius: 8,
          },
        ],
      },
      options: {
        ...getCommonOptions(),
        plugins: {
          ...getCommonOptions().plugins,
          title: {
            display: true,
            text: t('riskAnalysis.charts.maeOutcome.title'),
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
              text: t('riskAnalysis.charts.maeOutcome.xAxis'),
            },
          },
          y: {
            ...getCommonOptions().scales.y,
            title: {
              ...getCommonOptions().scales.y.title,
              text: t('riskAnalysis.charts.maeOutcome.yAxis'),
            },
          },
        },
      },
    },
    'mfe-outcome': {
      title: t('riskAnalysis.charts.mfeOutcome.title'),
      description: t('riskAnalysis.charts.mfeOutcome.description'),
      data: {
        datasets: [
          {
            label: t('riskAnalysis.charts.series.winningTrades'),
            data: trades
              .filter(t => t.status === 'Closed' && (t.risk_reward_ratio || 0) > 0)
              .map(t => ({
                x: addJitter(t.risk_reward_ratio || 0),
                y: addJitter(t.mfe_r || 0),
                ticker: t.ticker,
                exitDate: new Date(t.exit_datetime || '').toLocaleDateString(),
                strategy: t.strategy || 'Unknown',
                mae: t.mae || 0,
                maeR: t.mae_r || 0,
                maeDollars: t.mae_dollars || 0,
                mfe: t.mfe || 0,
                mfeR: t.mfe_r || 0,
                mfeDollars: t.mfe_dollars || 0,
                pnl: t.realized_pnl || 0,
                pnlPercent: t.realized_pnl_percentage || 0,
                slDistance: t.open_risk || 0,
              })),
            backgroundColor: 'rgba(52, 211, 153, 0.8)',
            borderColor: '#34d399',
            pointRadius: 6,
            pointHoverRadius: 8,
          },
          {
            label: t('riskAnalysis.charts.series.losingTrades'),
            data: trades
              .filter(t => t.status === 'Closed' && (t.risk_reward_ratio || 0) <= 0)
              .map(t => ({
                x: addJitter(t.risk_reward_ratio || 0),
                y: addJitter(t.mfe_r || 0),
                ticker: t.ticker,
                exitDate: new Date(t.exit_datetime || '').toLocaleDateString(),
                strategy: t.strategy || 'Unknown',
                mae: t.mae || 0,
                maeR: t.mae_r || 0,
                maeDollars: t.mae_dollars || 0,
                mfe: t.mfe || 0,
                mfeR: t.mfe_r || 0,
                mfeDollars: t.mfe_dollars || 0,
                pnl: t.realized_pnl || 0,
                pnlPercent: t.realized_pnl_percentage || 0,
                slDistance: t.open_risk || 0,
              })),
            backgroundColor: 'rgba(251, 113, 133, 0.8)',
            borderColor: '#fb7185',
            pointRadius: 6,
            pointHoverRadius: 8,
          },
        ],
      },
      options: {
        ...getCommonOptions(),
        plugins: {
          ...getCommonOptions().plugins,
          title: {
            display: true,
            text: t('riskAnalysis.charts.mfeOutcome.title'),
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
              text: t('riskAnalysis.charts.mfeOutcome.xAxis'),
            },
          },
          y: {
            ...getCommonOptions().scales.y,
            title: {
              ...getCommonOptions().scales.y.title,
              text: t('riskAnalysis.charts.mfeOutcome.yAxis'),
            },
          },
        },
      },
    },
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="flex flex-col items-center gap-4">
          <span className="loading loading-spinner loading-lg"></span>
          <p className="text-base-content/60">{t('riskAnalysis.loading')}</p>
        </div>
      </div>
    );
  }

  const metrics = calculateRiskMetrics();
  const activeChart = chartConfigs[activeTab];

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-base-content mb-2">{t('riskAnalysis.title')}</h1>
          <p className="text-base-content/60">{t('riskAnalysis.subtitle')}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
        <div className="stats shadow bg-base">
          <div className="stat">
            <div className="stat-title">{t('riskAnalysis.metrics.mae.r')}</div>
            <div className="stat-value text-rose-400 text-2xl">{metrics.avgMAER}</div>
            <div className="stat-desc">{t('riskAnalysis.metrics.mae.rDesc')}</div>
          </div>
        </div>
        <div className="stats shadow bg-base">
          <div className="stat">
            <div className="stat-title">{t('riskAnalysis.metrics.mae.dollars')}</div>
            <div className="stat-value text-rose-400 text-2xl">${Math.abs(Number(metrics.avgMAEDollars)).toLocaleString()}</div>
            <div className="stat-desc">{t('riskAnalysis.metrics.mae.dollarsDesc')}</div>
          </div>
        </div>
        <div className="stats shadow bg-base">
          <div className="stat">
            <div className="stat-title">{t('riskAnalysis.metrics.mae.percentage')}</div>
            <div className="stat-value text-rose-400 text-2xl">{metrics.avgMAEPercentage}%</div>
            <div className="stat-desc">{t('riskAnalysis.metrics.mae.percentageDesc')}</div>
          </div>
        </div>
        <div className="stats shadow bg-base">
          <div className="stat">
            <div className="stat-title">{t('riskAnalysis.metrics.mfe.r')}</div>
            <div className="stat-value text-emerald-400 text-2xl">{metrics.avgMFER}</div>
            <div className="stat-desc">{t('riskAnalysis.metrics.mfe.rDesc')}</div>
          </div>
        </div>
        <div className="stats shadow bg-base">
          <div className="stat">
            <div className="stat-title">{t('riskAnalysis.metrics.mfe.dollars')}</div>
            <div className="stat-value text-emerald-400 text-2xl">${Math.abs(Number(metrics.avgMFEDollars)).toLocaleString()}</div>
            <div className="stat-desc">{t('riskAnalysis.metrics.mfe.dollarsDesc')}</div>
          </div>
        </div>
        <div className="stats shadow bg-base">
          <div className="stat">
            <div className="stat-title">{t('riskAnalysis.metrics.mfe.percentage')}</div>
            <div className="stat-value text-emerald-400 text-2xl">{metrics.avgMFEPercentage}%</div>
            <div className="stat-desc">{t('riskAnalysis.metrics.mfe.percentageDesc')}</div>
          </div>
        </div>
      </div>

      <div className="tabs tabs-boxed bg-base p-1">
        <a 
          className={`tab ${activeTab === 'mae-outcome' ? 'tab-active' : ''}`}
          onClick={() => setActiveTab('mae-outcome')}
        >
          {t('riskAnalysis.charts.maeOutcome.tab')}
        </a>
        <a 
          className={`tab ${activeTab === 'mfe-outcome' ? 'tab-active' : ''}`}
          onClick={() => setActiveTab('mfe-outcome')}
        >
          {t('riskAnalysis.charts.mfeOutcome.tab')}
        </a>
      </div>

      <div className="card bg-base-100 shadow-lg">
        <div className="card-body">
          <h2 className="card-title text-base-content">{activeChart.title}</h2>
          <p className="text-base-content/60">{activeChart.description}</p>
          <div className="h-[800px]">
            <Scatter data={activeChart.data} options={activeChart.options} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default RiskAnalysis;
