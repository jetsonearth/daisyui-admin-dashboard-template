import React from 'react';
import { Tab } from '@headlessui/react';
import { Combobox, Transition } from '@headlessui/react';
import { Fragment } from 'react';
import { ChevronUpDownIcon, CheckIcon, XMarkIcon } from '@heroicons/react/20/solid';

interface TradeNotesProps {
    notes: string;
    tags: {
        [key: string]: {
            available: string[];
            selected: string[];
        };
    };
    updateNote: (note: string) => void;
    setTags: React.Dispatch<React.SetStateAction<{
        [key: string]: {
            available: string[];
            selected: string[];
        };
    }>>;
    setNewTag: (category: string, value: string) => void;
    removeTag: (category: string, tag: string) => void;
    toggleTag: (category: string, tag: string) => void;
}

export const TradeNotes: React.FC<TradeNotesProps> = ({
    notes,
    tags,
    updateNote,
    setTags,
    setNewTag,
    removeTag,
    toggleTag,
}) => {
    return (
        <div className="space-y-6">
            {/* Trade Analysis Section */}
            <Tab.Group>
                <Tab.List className="flex space-x-1 rounded-xl bg-base-200/50 p-1 mb-4">
                    {['Entry Reasoning', 'Trade Management', 'Market Context', 'Mistakes', 'What Went Well'].map((tab) => (
                        <Tab
                            key={tab}
                            className={({ selected }) =>
                                `w-full rounded-lg py-2.5 text-sm font-medium leading-5 ring-white ring-opacity-60 focus:outline-none
                                ${selected
                                    ? 'bg-secondary text-white shadow'
                                    : 'text-base-content/70 hover:bg-base-300/50 hover:text-base-content'
                                }`
                            }
                        >
                            {tab}
                        </Tab>
                    ))}
                </Tab.List>

                <Tab.Panels className="mt-2">
                    {/* Entry Panel */}
                    <Tab.Panel className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-medium text-base-content/70">Trade Entry Reasoning</h3>
                            <div className="text-xs text-base-content/60">{notes.length}/1000</div>
                        </div>

                        <Combobox value={tags['entry'].selected} onChange={(selected) => setTags(prev => ({
                            ...prev,
                            entry: { ...prev.entry, selected }
                        }))}>
                            <div className="relative">
                                <Combobox.Input
                                    className="input input-sm input-bordered w-full bg-base-200/50"
                                    placeholder="Add entry pattern or setup..."
                                    displayValue={(tags: string[]) => tags.join(', ')}
                                    onChange={(event) => setNewTag('entry', event.target.value)}
                                />
                                <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2">
                                    <ChevronUpDownIcon className="h-4 w-4 text-base-content/50" aria-hidden="true" />
                                </Combobox.Button>
                            </div>

                            <Transition
                                enter="transition duration-100 ease-out"
                                enterFrom="transform scale-95 opacity-0"
                                enterTo="transform scale-100 opacity-100"
                                leave="transition duration-75 ease-out"
                                leaveFrom="transform scale-100 opacity-100"
                                leaveTo="transform scale-95 opacity-0"
                            >
                                <Combobox.Options className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-md bg-base-200 py-1 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none text-sm z-10">
                                    {tags['entry'].available.map((tag) => (
                                        <Combobox.Option
                                            key={tag}
                                            value={tag}
                                            className={({ active }) =>
                                                `relative cursor-pointer select-none py-2 pl-10 pr-4 ${active ? 'bg-primary/20 text-primary' : 'text-base-content'}`
                                            }
                                        >
                                            {({ selected, active }) => (
                                                <>
                                                    <span className={`block truncate ${selected ? 'font-medium' : 'font-normal'}`}>
                                                        {tag}
                                                    </span>
                                                    {selected && (
                                                        <span className={`absolute inset-y-0 left-0 flex items-center pl-3 ${active ? 'text-primary' : 'text-primary/70'}`}>
                                                            <CheckIcon className="h-4 w-4" aria-hidden="true" />
                                                        </span>
                                                    )}
                                                </>
                                            )}
                                        </Combobox.Option>
                                    ))}
                                </Combobox.Options>
                            </Transition>
                        </Combobox>

                        <div className="flex flex-wrap gap-2">
                            {tags['entry'].selected.map((tag) => (
                                <div key={tag} className="badge badge-primary gap-1">
                                    {tag}
                                    <button onClick={() => removeTag('entry', tag)} className="btn btn-ghost btn-xs btn-circle">
                                        <XMarkIcon className="h-3 w-3" />
                                    </button>
                                </div>
                            ))}
                        </div>

                        <textarea
                            className="textarea textarea-bordered w-full bg-base-200/50 min-h-[200px] focus:border-primary/30 focus:ring-2 focus:ring-primary/20 text-sm"
                            placeholder="Describe your analysis and rationale for entering the trade..."
                            value={notes}
                            onChange={(e) => updateNote(e.target.value)}
                        />
                    </Tab.Panel>

                    {/* Management Panel */}
                    <Tab.Panel className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-medium text-base-content/70">Trade Management</h3>
                            <div className="text-xs text-base-content/60">{notes.length}/1000</div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {tags['management'].available.map((tag) => (
                                <button
                                    key={tag}
                                    onClick={() => toggleTag('management', tag)}
                                    className={`btn btn-xs ${tags['management'].selected.includes(tag)
                                        ? 'btn-primary'
                                        : 'btn-ghost'
                                        }`}
                                >
                                    {tag}
                                </button>
                            ))}
                        </div>

                        <textarea
                            className="textarea textarea-bordered w-full bg-base-200/50 min-h-[200px] focus:border-primary/30 focus:ring-2 focus:ring-primary/20 text-sm"
                            placeholder="Document your trade management decisions and rationale..."
                            value={notes}
                            onChange={(e) => updateNote(e.target.value)}
                        />
                    </Tab.Panel>

                    {/* Context Panel */}
                    <Tab.Panel className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-medium text-base-content/70">Market Context</h3>
                            <div className="text-xs text-base-content/60">{notes.length}/1000</div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {tags['market'].available.map((tag) => (
                                <button
                                    key={tag}
                                    onClick={() => toggleTag('market', tag)}
                                    className={`btn btn-xs ${tags['market'].selected.includes(tag)
                                        ? 'btn-info'
                                        : 'btn-ghost'
                                        }`}
                                >
                                    {tag}
                                </button>
                            ))}
                        </div>

                        <textarea
                            className="textarea textarea-bordered w-full bg-base-200/50 min-h-[200px] focus:border-primary/30 focus:ring-2 focus:ring-primary/20 text-sm"
                            placeholder="Describe overall market conditions and sector performance..."
                            value={notes}
                            onChange={(e) => updateNote(e.target.value)}
                        />
                    </Tab.Panel>

                    {/* Mistakes Panel */}
                    <Tab.Panel className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-medium text-base-content/70">Mistakes & Lessons</h3>
                            <div className="text-xs text-base-content/60">{notes.length}/1000</div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {tags['mistake'].available.map((tag) => (
                                <button
                                    key={tag}
                                    onClick={() => toggleTag('mistake', tag)}
                                    className={`btn btn-xs ${tags['mistake'].selected.includes(tag)
                                        ? 'btn-error'
                                        : 'btn-ghost'
                                        }`}
                                >
                                    {tag}
                                </button>
                            ))}
                        </div>

                        <textarea
                            className="textarea textarea-bordered w-full bg-base-200/50 min-h-[200px] focus:border-primary/30 focus:ring-2 focus:ring-primary/20 text-sm"
                            placeholder="Reflect on mistakes made and lessons learned..."
                            value={notes}
                            onChange={(e) => updateNote(e.target.value)}
                        />
                    </Tab.Panel>

                    {/* Strengths Panel */}
                    <Tab.Panel className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-medium text-base-content/70">What Went Well</h3>
                            <div className="text-xs text-base-content/60">{notes.length}/1000</div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {tags['strength'].available.map((tag) => (
                                <button
                                    key={tag}
                                    onClick={() => toggleTag('strength', tag)}
                                    className={`btn btn-xs ${tags['strength'].selected.includes(tag)
                                        ? 'btn-success'
                                        : 'btn-ghost'
                                        }`}
                                >
                                    {tag}
                                </button>
                            ))}
                        </div>

                        <textarea
                            className="textarea textarea-bordered w-full bg-base-200/50 min-h-[200px] focus:border-primary/30 focus:ring-2 focus:ring-primary/20 text-sm"
                            placeholder="Highlight what you did well in this trade..."
                            value={notes}
                            onChange={(e) => updateNote(e.target.value)}
                        />
                    </Tab.Panel>
                </Tab.Panels>
            </Tab.Group>
        </div>
    );
};
