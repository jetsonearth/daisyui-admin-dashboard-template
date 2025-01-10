import React from 'react';
import { TradeBasicInfoProps } from '../../types';
import { DIRECTIONS, ASSET_TYPES } from '../../../../../../types';

export const TradeBasicInfo: React.FC<TradeBasicInfoProps> = ({
    tradeDetails,
    onTradeDetailsChange,
}) => {
    const handleChange = (field: keyof typeof tradeDetails, value: string) => {
        onTradeDetailsChange({
            ...tradeDetails,
            [field]: value,
        });
    };

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
                {/* Ticker Input */}
                <div>
                    <label className="block text-sm font-medium text-gray-700">
                        Ticker Symbol
                    </label>
                    <input
                        type="text"
                        value={tradeDetails.ticker}
                        onChange={(e) => handleChange('ticker', e.target.value.toUpperCase())}
                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                        placeholder="e.g., AAPL"
                    />
                </div>

                {/* Direction Select */}
                <div>
                    <label className="block text-sm font-medium text-gray-700">
                        Direction
                    </label>
                    <select
                        value={tradeDetails.direction}
                        onChange={(e) => handleChange('direction', e.target.value as 'LONG' | 'SHORT')}
                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                    >
                        <option value={DIRECTIONS.LONG}>Long</option>
                        <option value={DIRECTIONS.SHORT}>Short</option>
                    </select>
                </div>

                {/* Asset Type Select */}
                <div>
                    <label className="block text-sm font-medium text-gray-700">
                        Asset Type
                    </label>
                    <select
                        value={tradeDetails.assetType}
                        onChange={(e) => handleChange('assetType', e.target.value)}
                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                    >
                        {Object.values(ASSET_TYPES).map((type) => (
                            <option key={type} value={type}>
                                {type}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Stop Loss Price Input */}
                <div>
                    <label className="block text-sm font-medium text-gray-700">
                        Stop Loss Price
                    </label>
                    <input
                        type="number"
                        step="0.01"
                        value={tradeDetails.stopLossPrice}
                        onChange={(e) => handleChange('stopLossPrice', e.target.value)}
                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                        placeholder="Enter stop loss price"
                    />
                </div>

                {/* Trailing Stop Loss Input */}
                <div>
                    <label className="block text-sm font-medium text-gray-700">
                        Trailing Stop Loss (%)
                    </label>
                    <input
                        type="number"
                        step="0.1"
                        value={tradeDetails.trailingStopLoss}
                        onChange={(e) => handleChange('trailingStopLoss', e.target.value)}
                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                        placeholder="Enter trailing stop %"
                    />
                </div>
            </div>
        </div>
    );
};