import React from 'react';
import { OHLCVData } from '../features/marketData/marketDataService';
import { TradeAction } from './TradeReplayChart';
import { TradeReplayChart } from './TradeReplayChart';
import QQQChart from './QQQChart';

interface CombinedTradeChartProps {
    stockData: OHLCVData[];
    qqqData: OHLCVData[];
    actions: TradeAction[];
    stopLossPrice?: number;
    maePrice?: number;
    mfePrice?: number;
}

export const CombinedTradeChart: React.FC<CombinedTradeChartProps> = ({
    stockData,
    qqqData,
    actions,
    stopLossPrice,
    maePrice,
    mfePrice
}) => {
    const syncGroup = 'trade-charts';

    return (
        <div className="flex flex-col gap-1">
            {/* QQQ Chart - 3 parts height */}
            <QQQChart 
                data={qqqData} 
                containerClassName="w-full h-[300px]"
                syncGroup={syncGroup}
            />
            
            {/* Stock Chart - 5 parts height */}
            <TradeReplayChart
                data={stockData}
                actions={actions}
                containerClassName="w-full h-[500px]"
                stopLossPrice={stopLossPrice}
                maePrice={maePrice}
                mfePrice={mfePrice}
                syncGroup={syncGroup}
            />
        </div>
    );
};

export default CombinedTradeChart;
