import React, { Fragment } from 'react';
import { Combobox, Transition } from '@headlessui/react';
import { ChevronUpDownIcon, CheckIcon } from '@heroicons/react/20/solid';

interface StrategySelectorProps {
    strategies: string[];
    selectedStrategy: string;
    strategyQuery: string;
    setStrategyQuery: (query: string) => void;
    onStrategyChange: (strategy: string) => void;
}

export const StrategySelector: React.FC<StrategySelectorProps> = ({
    strategies,
    selectedStrategy,
    strategyQuery,
    setStrategyQuery,
    onStrategyChange,
}) => {
    // Ensure strategies is always an array
    const strategyOptions = Array.isArray(strategies) ? strategies : [];
    
    const filteredStrategies = strategyQuery === ''
        ? strategyOptions
        : strategyOptions.filter((strategy) =>
            strategy.toLowerCase().includes(strategyQuery.toLowerCase())
        );

    return (
        <div>
            <label className="text-sm text-base-content/70 mb-2 block">Strategy</label>
            <div className="relative">
                <Combobox
                    as="div"
                    value={selectedStrategy}
                    onChange={onStrategyChange}
                >
                    <div className="relative">
                        <Combobox.Input
                            className="w-full rounded-lg border border-base-content/10 bg-base-200/50 py-2 pl-3 pr-10 text-sm leading-5 focus:border-primary/30 focus:ring-2 focus:ring-primary/20 focus:outline-none"
                            onChange={(event) => setStrategyQuery(event.target.value)}
                            displayValue={(strategy: string) => strategy}
                        />
                        <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                            <ChevronUpDownIcon className="h-5 w-5 text-base-content/40" aria-hidden="true" />
                        </Combobox.Button>
                    </div>
                    <Transition
                        as={Fragment}
                        leave="transition ease-in duration-100"
                        leaveFrom="opacity-100"
                        leaveTo="opacity-0"
                        afterLeave={() => setStrategyQuery('')}
                    >
                        <Combobox.Options className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-md bg-base-200 py-1 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none text-sm">
                            {filteredStrategies.length === 0 ? (
                                <div className="relative cursor-default select-none py-2 px-4 text-base-content/70">
                                    Nothing found.
                                </div>
                            ) : (
                                filteredStrategies.map((strategy) => (
                                    <Combobox.Option
                                        key={strategy}
                                        className={({ active }) =>
                                            `relative cursor-pointer select-none py-2 pl-10 pr-4 ${active ? 'bg-primary/20 text-base-content' : 'text-base-content/70'}`
                                        }
                                        value={strategy}
                                    >
                                        {({ selected, active }) => (
                                            <>
                                                <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                    {strategy}
                                                </span>
                                                {selected ? (
                                                    <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${active ? 'text-base-content' : 'text-primary'}`}>
                                                        <CheckIcon className="h-5 w-5" aria-hidden="true" />
                                                    </span>
                                                ) : null}
                                            </>
                                        )}
                                    </Combobox.Option>
                                ))
                            )}
                        </Combobox.Options>
                    </Transition>
                </Combobox>
            </div>
        </div>
    );
};
