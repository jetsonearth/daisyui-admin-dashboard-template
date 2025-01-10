import React, { Fragment } from 'react';
import { Combobox, Transition } from '@headlessui/react';
import { ChevronUpDownIcon, CheckIcon, XMarkIcon } from '@heroicons/react/20/solid';

interface SetupsSelectorProps {
    setups: string[];
    selectedSetups: string[];
    setupsQuery: string;
    setSetupsQuery: (query: string) => void;
    onSetupAdd: (setup: string) => void;
    onSetupRemove: (setup: string) => void;
}

export const SetupsSelector: React.FC<SetupsSelectorProps> = ({
    setups,
    selectedSetups,
    setupsQuery,
    setSetupsQuery,
    onSetupAdd,
    onSetupRemove,
}) => {
    const filteredSetups = setupsQuery === ''
        ? setups
        : setups.filter((setup) =>
            setup.toLowerCase().includes(setupsQuery.toLowerCase())
        );

    return (
        <div>
            <label className="text-sm text-base-content/70 mb-2 block">Setups</label>
            <div className="space-y-2">
                <div className="relative">
                    <Combobox
                        as="div"
                        value=""
                        onChange={(value) => {
                            if (value && !selectedSetups.includes(value)) {
                                onSetupAdd(value);
                            }
                        }}
                    >
                        <div className="relative">
                            <Combobox.Input
                                className="w-full rounded-lg border border-base-content/10 bg-base-200/50 py-2 pl-3 pr-10 text-sm leading-5 focus:border-primary/30 focus:ring-2 focus:ring-primary/20 focus:outline-none"
                                onChange={(event) => setSetupsQuery(event.target.value)}
                                displayValue={() => ""}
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
                            afterLeave={() => setSetupsQuery('')}
                        >
                            <Combobox.Options className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-md bg-base-200 py-1 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none text-sm">
                                {filteredSetups.length === 0 && setupsQuery !== '' ? (
                                    <div className="relative cursor-default select-none py-2 px-4 text-base-content/70">
                                        Nothing found.
                                    </div>
                                ) : (
                                    filteredSetups.map((setup) => (
                                        <Combobox.Option
                                            key={setup}
                                            className={({ active }) =>
                                                `relative cursor-pointer select-none py-2 pl-10 pr-4 ${active ? 'bg-primary/20 text-base-content' : 'text-base-content/70'}`
                                            }
                                            value={setup}
                                        >
                                            {({ selected, active }) => (
                                                <>
                                                    <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                        {setup}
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

                <div className="flex flex-wrap gap-2 mt-2">
                    {selectedSetups.map((setup) => (
                        <div key={setup} className="badge badge-primary gap-1">
                            {setup}
                            <button
                                onClick={() => onSetupRemove(setup)}
                                className="btn btn-ghost btn-xs btn-circle"
                            >
                                <XMarkIcon className="h-3 w-3" />
                            </button>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};
