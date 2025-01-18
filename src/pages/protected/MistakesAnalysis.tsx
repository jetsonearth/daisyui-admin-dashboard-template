import React, { useEffect, useState } from 'react';
import { metricsService } from '../../features/metrics/metricsService';
import { Trade } from '../../types';
import { 
  Chart as ChartJS,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  CategoryScale,
  BarElement,
} from 'chart.js';
import { Bar, Scatter } from 'react-chartjs-2';
import { format } from 'date-fns';

ChartJS.register(
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  CategoryScale,
  BarElement
);

interface MistakeMetrics {
  frequency: number;
  totalLoss: number;
  averageLoss: number;
  averageMAE: number;
  averageMFE: number;
  missedProfitOpportunities: number;
}

interface MistakeAnalysis {
  tag: string;
  metrics: MistakeMetrics;
  trades: Trade[];
}

const MistakesAnalysis = () => {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [mistakeAnalysis, setMistakeAnalysis] = useState<MistakeAnalysis[]>([]);
  const [selectedMistake, setSelectedMistake] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('frequency');

  useEffect(() => {
    const fetchData = async () => {
      try {
        const columns = [
          'id', 'status', 'applied_mistake_tags', 'outcome_status', 'ticker',
          'entry_datetime', 'exit_datetime', 'entry_price', 'exit_price',
          'initial_risk_amount', 'realized_pnl', 'risk_reward_ratio',
          'mae_r', 'mfe_r', 'holding_period', 'realized_pnl_percentage',
          'entry_efficiency', 'exit_efficiency', 'total_efficiency'
        ];

        const fetchedTrades = await metricsService.fetchTrades({ columns });
        const closedTrades = fetchedTrades.filter(trade => trade.status === 'Closed');
        setTrades(closedTrades);
        
        // Process trades for mistake analysis
        const mistakeMap = new Map<string, Trade[]>();
        
        // Group trades by mistake tags
        closedTrades.forEach(trade => {
          if (!trade.applied_mistake_tags?.length) return;
          
          trade.applied_mistake_tags.forEach(tag => {
            if (!mistakeMap.has(tag)) {
              mistakeMap.set(tag, []);
            }
            mistakeMap.get(tag)?.push(trade);
          });
        });

        // Calculate metrics for each mistake
        const analysis: MistakeAnalysis[] = Array.from(mistakeMap.entries()).map(([tag, trades]) => {
          const metrics: MistakeMetrics = {
            frequency: trades.length,
            totalLoss: trades.reduce((acc, t) => acc + (t.realized_pnl < 0 ? t.realized_pnl : 0), 0),
            averageLoss: trades.filter(t => t.realized_pnl < 0).length > 0 
              ? trades.filter(t => t.realized_pnl < 0).reduce((acc, t) => acc + t.realized_pnl, 0) / 
                trades.filter(t => t.realized_pnl < 0).length
              : 0,
            averageMAE: trades.length > 0 
              ? trades.reduce((acc, t) => acc + (t.mae_r || 0), 0) / trades.length
              : 0,
            averageMFE: trades.length > 0
              ? trades.reduce((acc, t) => acc + (t.mfe_r || 0), 0) / trades.length
              : 0,
            missedProfitOpportunities: trades.filter(t => (t.mfe_r || 0) > 1 && t.realized_pnl <= 0).length,
          };

          return {
            tag,
            metrics,
            trades,
          };
        });

        // Sort by frequency
        analysis.sort((a, b) => b.metrics.frequency - a.metrics.frequency);
        setMistakeAnalysis(analysis);
        
        if (analysis.length > 0) {
          setSelectedMistake(analysis[0].tag);
        }
      } catch (error) {
        console.error('Error fetching trade data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  const renderFrequencyChart = () => {
    if (!mistakeAnalysis.length) return null;

    const data = {
      labels: mistakeAnalysis.map(m => m.tag),
      datasets: [
        {
          label: 'Frequency of Mistakes',
          data: mistakeAnalysis.map(m => m.metrics.frequency),
          backgroundColor: 'rgba(255, 99, 132, 0.5)',
          borderColor: 'rgba(255, 99, 132, 1)',
          borderWidth: 1,
        },
      ],
    };

    return (
      <Bar
        data={data}
        options={{
          responsive: true,
          plugins: {
            legend: {
              position: 'top' as const,
            },
            title: {
              display: true,
              text: 'Mistake Frequency Distribution',
            },
          },
          scales: {
            y: {
              beginAtZero: true,
            },
          },
        }}
      />
    );
  };

  const renderMAEvsRRRChart = () => {
    if (!selectedMistake || !mistakeAnalysis.length) return null;

    const selectedData = mistakeAnalysis.find(m => m.tag === selectedMistake);
    if (!selectedData) return null;

    const data = {
      datasets: [
        {
          label: 'MAE vs RRR',
          data: selectedData.trades.map(trade => ({
            x: trade.mae_r || 0,
            y: trade.risk_reward_ratio || 0,
          })),
          backgroundColor: 'rgba(53, 162, 235, 0.5)',
        },
      ],
    };

    return (
      <Scatter
        data={data}
        options={{
          responsive: true,
          plugins: {
            legend: {
              position: 'top' as const,
            },
            title: {
              display: true,
              text: `MAE vs RRR for ${selectedMistake}`,
            },
          },
          scales: {
            x: {
              title: {
                display: true,
                text: 'Maximum Adverse Excursion (R)',
              },
            },
            y: {
              title: {
                display: true,
                text: 'Risk-Reward Ratio',
              },
            },
          },
        }}
      />
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <span className="loading loading-spinner loading-lg text-primary"></span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-base-content">Mistakes Analysis</h1>
        <div className="tabs tabs-boxed">
          <button 
            className={`tab ${activeTab === 'frequency' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('frequency')}
          >
            Frequency
          </button>
          <button 
            className={`tab ${activeTab === 'impact' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('impact')}
          >
            Impact
          </button>
          <button 
            className={`tab ${activeTab === 'correlation' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('correlation')}
          >
            Correlation
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Mistake Overview Cards */}
        <div className="stats shadow">
          <div className="stat">
            <div className="stat-title">Total Mistakes</div>
            <div className="stat-value">
              {mistakeAnalysis.reduce((acc, m) => acc + m.metrics.frequency, 0)}
            </div>
          </div>
          <div className="stat">
            <div className="stat-title">Most Common Mistake</div>
            <div className="stat-value text-primary text-lg">
              {mistakeAnalysis[0]?.tag || 'N/A'}
            </div>
            <div className="stat-desc">
              {mistakeAnalysis[0]?.metrics.frequency || 0} occurrences
            </div>
          </div>
          <div className="stat">
            <div className="stat-title">Costliest Mistake</div>
            <div className="stat-value text-error text-lg">
              {mistakeAnalysis.length > 0 
                ? mistakeAnalysis.reduce((prev, curr) => 
                    (curr.metrics.totalLoss < prev.metrics.totalLoss) ? curr : prev
                  ).tag 
                : 'N/A'}
            </div>
          </div>
        </div>

        {/* Main Chart Area */}
        <div className="card bg-base-100 shadow-xl">
          <div className="card-body">
            <h2 className="card-title">Mistake Distribution</h2>
            {renderFrequencyChart()}
          </div>
        </div>

        {/* Detailed Analysis Section */}
        <div className="card bg-base-100 shadow-xl col-span-1 lg:col-span-2">
          <div className="card-body">
            <h2 className="card-title mb-4">Detailed Analysis</h2>
            
            {/* Mistake Selection */}
            <div className="flex flex-wrap gap-2 mb-4">
              {mistakeAnalysis.map(m => (
                <button
                  key={m.tag}
                  className={`btn btn-sm ${selectedMistake === m.tag ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setSelectedMistake(m.tag)}
                >
                  {m.tag}
                </button>
              ))}
            </div>

            {/* Selected Mistake Details */}
            {selectedMistake && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="stats shadow">
                  {/* Mistake Metrics */}
                  <div className="stat">
                    <div className="stat-title">Average Loss</div>
                    <div className="stat-value text-error">
                      {mistakeAnalysis.find(m => m.tag === selectedMistake)?.metrics.averageLoss.toFixed(2)}R
                    </div>
                  </div>
                  <div className="stat">
                    <div className="stat-title">Missed Opportunities</div>
                    <div className="stat-value">
                      {mistakeAnalysis.find(m => m.tag === selectedMistake)?.metrics.missedProfitOpportunities}
                    </div>
                    <div className="stat-desc">Trades with MFE more than 1R but closed negative</div>
                  </div>
                </div>

                {/* MAE vs RRR Chart */}
                <div className="card bg-base-100 shadow-xl">
                  <div className="card-body">
                    <h3 className="card-title">MAE vs RRR Analysis</h3>
                    {renderMAEvsRRRChart()}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MistakesAnalysis;
