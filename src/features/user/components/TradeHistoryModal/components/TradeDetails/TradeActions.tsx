import React from 'react';
import { XMarkIcon, PlusIcon } from '@heroicons/react/24/outline';
import { TradeActionsProps, Action } from '../../types';
import DateTimePicker from '../../../../../../components/DateTimePicker';
import { useTradeActions } from '../hooks/useTradeActions';
import { useTradeCalculations } from '../hooks/useTradeCalculations';

export const TradeActions: React.FC<TradeActionsProps> = ({
    actions,
    onActionsChange,
    direction
}) => {
    const { addAction, removeAction, updateAction } = useTradeActions();
    const { calculateTotalShares, calculateAverageCost } = useTradeCalculations();

    const handleAddAction = (type: 'BUY' | 'SELL') => {
        const newActions = addAction(actions, type, '', '', new Date());
        onActionsChange(newActions);
    };

    const handleRemoveAction = (index: number) => {
        const newActions = removeAction(actions, index);
        onActionsChange(newActions);
    };

    const handleUpdateAction = (index: number, field: keyof Action, value: any) => {
        const newActions = updateAction(actions, index, { [field]: value });
        onActionsChange(newActions);
    };

    const totalShares = calculateTotalShares(actions);
    const averageCost = calculateAverageCost(actions);

    return (
        <div className="space-y-4">
            <div className="bg-white rounded-lg shadow">
                <div className="p-4">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-medium text-gray-900">Trade Actions</h3>
                        <div className="flex space-x-2">
                            <button
                                onClick={() => handleAddAction('BUY')}
                                className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
                            >
                                <PlusIcon className="h-4 w-4 mr-1" />
                                Add Buy
                            </button>
                            <button
                                onClick={() => handleAddAction('SELL')}
                                className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                            >
                                <PlusIcon className="h-4 w-4 mr-1" />
                                Add Sell
                            </button>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Type
                                    </th>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Date/Time
                                    </th>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Shares
                                    </th>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Price
                                    </th>
                                    <th scope="col" className="relative px-6 py-3">
                                        <span className="sr-only">Actions</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {actions.map((action, index) => (
                                    <tr key={index}>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                                action.type === 'BUY' 
                                                    ? 'bg-green-100 text-green-800'
                                                    : 'bg-red-100 text-red-800'
                                            }`}>
                                                {action.type}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <DateTimePicker
                                                value={action.date}
                                                onChange={(date) => handleUpdateAction(index, 'date', date)}
                                            />
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <input
                                                type="number"
                                                value={action.shares}
                                                onChange={(e) => handleUpdateAction(index, 'shares', e.target.value)}
                                                className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                                                placeholder="Enter shares"
                                            />
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={action.price}
                                                onChange={(e) => handleUpdateAction(index, 'price', e.target.value)}
                                                className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                                                placeholder="Enter price"
                                            />
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                            <button
                                                onClick={() => handleRemoveAction(index)}
                                                className="text-red-600 hover:text-red-900"
                                            >
                                                <XMarkIcon className="h-5 w-5" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-4">
                        <div className="bg-gray-50 rounded-md p-4">
                            <div className="text-sm font-medium text-gray-500">Total Shares</div>
                            <div className="mt-1 text-lg font-semibold text-gray-900">{totalShares}</div>
                        </div>
                        <div className="bg-gray-50 rounded-md p-4">
                            <div className="text-sm font-medium text-gray-500">Average Cost</div>
                            <div className="mt-1 text-lg font-semibold text-gray-900">
                                ${averageCost.toFixed(2)}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};