import React, { useState } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { StrategySetupsProps } from '../../types';
import { STRATEGIES, SETUPS } from '../../../../../../types';

export const StrategySetups: React.FC<StrategySetupsProps> = ({
    strategy,
    setups,
    onStrategyChange,
    onSetupsChange,
}) => {
    const [newSetup, setNewSetup] = useState('');

    const handleAddSetup = () => {
        if (newSetup && !setups.includes(newSetup)) {
            onSetupsChange([...setups, newSetup]);
            setNewSetup('');
        }
    };

    const handleRemoveSetup = (setupToRemove: string) => {
        onSetupsChange(setups.filter(setup => setup !== setupToRemove));
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-lg shadow">
                <div className="p-4">
                    <h3 className="text-lg font-medium text-gray-900 mb-4">Strategy & Setups</h3>

                    {/* Strategy Selection */}
                    <div className="mb-6">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Trading Strategy
                        </label>
                        <select
                            value={strategy}
                            onChange={(e) => onStrategyChange(e.target.value)}
                            className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                        >
                            <option value="">Select a strategy</option>
                            {Object.values(STRATEGIES).map((strat) => (
                                <option key={strat} value={strat}>
                                    {strat}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Setups Selection */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Trade Setups
                        </label>
                        <div className="flex gap-2 mb-4">
                            <select
                                value={newSetup}
                                onChange={(e) => setNewSetup(e.target.value)}
                                className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                            >
                                <option value="">Select a setup</option>
                                {Object.values(SETUPS)
                                    .filter(setup => !setups.includes(setup))
                                    .map((setup) => (
                                        <option key={setup} value={setup}>
                                            {setup}
                                        </option>
                                    ))
                                }
                            </select>
                            <button
                                onClick={handleAddSetup}
                                disabled={!newSetup}
                                className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-gray-300 disabled:cursor-not-allowed"
                            >
                                Add
                            </button>
                        </div>

                        {/* Selected Setups */}
                        <div className="flex flex-wrap gap-2">
                            {setups.map((setup) => (
                                <div
                                    key={setup}
                                    className="inline-flex items-center px-2.5 py-1.5 rounded-full text-sm font-medium bg-blue-100 text-blue-800"
                                >
                                    {setup}
                                    <button
                                        onClick={() => handleRemoveSetup(setup)}
                                        className="ml-1.5 inline-flex items-center justify-center text-blue-400 hover:text-blue-600"
                                    >
                                        <XMarkIcon className="h-4 w-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};