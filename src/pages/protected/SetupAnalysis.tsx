import React, { useEffect, useState } from 'react';
import { metricsService } from '../../features/metrics/metricsService';
import { Trade, SETUPS } from '../../types';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  RadialLinearScale,
  ArcElement,
} from 'chart.js';
import { Bar, Line, Radar } from 'react-chartjs-2';
import 'chart.js/auto';
import TitleCard from '../../components/Cards/TitleCard';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  RadialLinearScale,
  ArcElement
);

interface SetupMetrics {
  winRate: number;
  avgRMultiple: number;
  frequency: number;
  totalTrades: number;
  profitableTrades: number;
  avgWin: number;
  avgLoss: number;
  rrr: number;
  mae: {
    avg: number;
    max: number;
  };
  mfe: {
    avg: number;
    max: number;
  };
  efficiency: {
    entry: number;
    exit: number;
    total: number;
  };
  holdingPeriods: {
    avg: number;
    max: number;
    min: number;
  };
}

interface SetupSummary {
  setup: string;
  tradeCount: number;
  winRate: number;
}

const SetupAnalysis: React.FC = () => {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [setupMetrics, setSetupMetrics] = useState<Record<string, SetupMetrics>>({});
  const [selectedSetup, setSelectedSetup] = useState<string | null>(null);
  const [setupSummaries, setSetupSummaries] = useState<SetupSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const columns = [
          // Basic trade info
          'status',
          'setups',
          'outcome_status',
          
          // Risk metrics
          'initial_risk_amount',
          'realized_pnl',
          'risk_reward_ratio',
          
          // MAE/MFE
          'mae_r',
          'mfe_r',
          
          // Time metrics
          'holding_period',
          
          // Efficiency metrics
          'entry_efficiency',
          'exit_efficiency',
          'total_efficiency'
        ];

        const fetchedTrades = await metricsService.fetchTrades({ columns });
        const closedTrades = fetchedTrades.filter(trade => trade.status === 'Closed');
        
        // Calculate metrics for each setup
        const metrics: Record<string, SetupMetrics> = {};
        const summaries: SetupSummary[] = [];
        
        SETUPS.forEach(setup => {
          const setupTrades = closedTrades.filter(trade => trade.setups?.includes(setup));
          if (setupTrades.length === 0) return;

          const winningTrades = setupTrades.filter(trade => trade.outcome_status === 1);
          const losingTrades = setupTrades.filter(trade => trade.outcome_status === -1);
          
          const winRate = (winningTrades.length / setupTrades.length) * 100;
          
          // Calculate R-multiples
          const rMultiples = setupTrades.map(trade => {
            const riskAmount = trade.initial_risk_amount || 0;
            return riskAmount !== 0 ? trade.realized_pnl / riskAmount : 0;
          });

          // Calculate MAE and MFE averages
          const maeValues = setupTrades.map(t => t.mae_r || 0);
          const mfeValues = setupTrades.map(t => t.mfe_r || 0);

          // Calculate holding periods
          const holdingPeriods = setupTrades.map(t => t.holding_period || 0);

          metrics[setup] = {
            winRate,
            avgRMultiple: rMultiples.reduce((acc, curr) => acc + curr, 0) / setupTrades.length,
            frequency: (setupTrades.length / closedTrades.length) * 100,
            totalTrades: setupTrades.length,
            profitableTrades: winningTrades.length,
            avgWin: winningTrades.length > 0 
              ? winningTrades.reduce((acc, t) => acc + t.realized_pnl, 0) / winningTrades.length 
              : 0,
            avgLoss: losingTrades.length > 0
              ? Math.abs(losingTrades.reduce((acc, t) => acc + t.realized_pnl, 0)) / losingTrades.length
              : 0,
            rrr: setupTrades.reduce((acc, t) => acc + (t.risk_reward_ratio || 0), 0) / setupTrades.length,
            mae: {
              avg: maeValues.reduce((acc, val) => acc + val, 0) / maeValues.length,
              max: Math.max(...maeValues),
            },
            mfe: {
              avg: mfeValues.reduce((acc, val) => acc + val, 0) / mfeValues.length,
              max: Math.max(...mfeValues),
            },
            efficiency: {
              entry: setupTrades.reduce((acc, t) => acc + (t.entry_efficiency || 0), 0) / setupTrades.length,
              exit: setupTrades.reduce((acc, t) => acc + (t.exit_efficiency || 0), 0) / setupTrades.length,
              total: setupTrades.reduce((acc, t) => acc + (t.total_efficiency || 0), 0) / setupTrades.length,
            },
            holdingPeriods: {
              avg: holdingPeriods.reduce((acc, val) => acc + val, 0) / holdingPeriods.length,
              max: Math.max(...holdingPeriods),
              min: Math.min(...holdingPeriods),
            },
          };

          summaries.push({
            setup,
            tradeCount: setupTrades.length,
            winRate,
          });
        });

        // Sort summaries by trade count
        summaries.sort((a, b) => b.tradeCount - a.tradeCount);
        
        setSetupMetrics(metrics);
        setSetupSummaries(summaries);
        if (!selectedSetup && summaries.length > 0) {
          setSelectedSetup(summaries[0].setup);
        }
        setIsLoading(false);
      } catch (error) {
        console.error('Error fetching trade data:', error);
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <span className="loading loading-spinner loading-lg"></span>
      </div>
    );
  }

  const renderRadarChart = () => {
    if (!selectedSetup || !setupMetrics[selectedSetup]) return null;

    const metrics = setupMetrics[selectedSetup];
    const data = {
      labels: ['Win Rate', 'R-Multiple', 'Entry Efficiency', 'Exit Efficiency', 'Risk/Reward'],
      datasets: [{
        label: selectedSetup,
        data: [
          metrics.winRate,
          metrics.avgRMultiple * 20, // Scale for visibility
          metrics.efficiency.entry * 100,
          metrics.efficiency.exit * 100,
          metrics.rrr * 20, // Scale for visibility
        ],
        backgroundColor: 'rgba(54, 162, 235, 0.2)',
        borderColor: 'rgba(54, 162, 235, 1)',
        borderWidth: 2,
      }]
    };

    return (
      <div className="card bg-base-100 shadow-xl">
        <div className="card-body">
          <h2 className="card-title">Performance Radar</h2>
          <div className="h-[300px]">
            <Radar 
              data={data}
              options={{
                scales: {
                  r: {
                    beginAtZero: true,
                    max: 100,
                  }
                }
              }}
            />
          </div>
        </div>
      </div>
    );
  };

  const renderMetricsCards = () => {
    if (!selectedSetup || !setupMetrics[selectedSetup]) return null;

    const metrics = setupMetrics[selectedSetup];

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="stats shadow">
          <div className="stat">
            <div className="stat-title">Win Rate</div>
            <div className="stat-value text-primary">{metrics.winRate.toFixed(1)}%</div>
            <div className="stat-desc">{metrics.profitableTrades} of {metrics.totalTrades} trades</div>
          </div>
        </div>

        <div className="stats shadow">
          <div className="stat">
            <div className="stat-title">Avg R-Multiple</div>
            <div className="stat-value text-secondary">{metrics.avgRMultiple.toFixed(2)}R</div>
            <div className="stat-desc">Risk-adjusted return</div>
          </div>
        </div>

        <div className="stats shadow">
          <div className="stat">
            <div className="stat-title">Risk/Reward</div>
            <div className="stat-value">{metrics.rrr.toFixed(2)}</div>
            <div className="stat-desc">Average RRR</div>
          </div>
        </div>

        <div className="stats shadow">
          <div className="stat">
            <div className="stat-title">MAE</div>
            <div className="stat-value text-error">{metrics.mae.avg.toFixed(2)}R</div>
            <div className="stat-desc">Max: {metrics.mae.max.toFixed(2)}R</div>
          </div>
        </div>

        <div className="stats shadow">
          <div className="stat">
            <div className="stat-title">MFE</div>
            <div className="stat-value text-success">{metrics.mfe.avg.toFixed(2)}R</div>
            <div className="stat-desc">Max: {metrics.mfe.max.toFixed(2)}R</div>
          </div>
        </div>

        <div className="stats shadow">
          <div className="stat">
            <div className="stat-title">Efficiency</div>
            <div className="stat-value">{(metrics.efficiency.total * 100).toFixed(1)}%</div>
            <div className="stat-desc">
              Entry: {(metrics.efficiency.entry * 100).toFixed(1)}% | 
              Exit: {(metrics.efficiency.exit * 100).toFixed(1)}%
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="drawer lg:drawer-open">
      <input id="setup-drawer" type="checkbox" className="drawer-toggle" />
      
      {/* Drawer content */}
      <div className="drawer-content p-6">
        {/* Drawer toggle button for mobile */}
        <label htmlFor="setup-drawer" className="btn btn-primary drawer-button lg:hidden mb-4">
          Select Setup
        </label>

        {selectedSetup && (
          <>
            <div className="text-3xl font-bold mb-6">{selectedSetup} Analysis</div>
            
            {/* Metrics Cards */}
            {renderMetricsCards()}
            
            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
              {renderRadarChart()}
              
              {/* Additional charts can be added here */}
            </div>
          </>
        )}
      </div>
      
      {/* Sidebar */}
      <div className="drawer-side">
        <label htmlFor="setup-drawer" className="drawer-overlay"></label>
        <ul className="menu p-4 w-80 min-h-full bg-base-200 text-base-content">
          <li className="menu-title">
            <span>Trading Setups</span>
          </li>
          {setupSummaries.map(({ setup, tradeCount, winRate }) => (
            <li key={setup}>
              <a 
                className={`flex justify-between items-center ${selectedSetup === setup ? 'active' : ''}`}
                onClick={() => setSelectedSetup(setup)}
              >
                <span>{setup}</span>
                <div className="flex flex-col items-end text-sm">
                  <span className="badge badge-primary">{tradeCount} trades</span>
                  <span className="badge badge-ghost">{winRate.toFixed(1)}% win</span>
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