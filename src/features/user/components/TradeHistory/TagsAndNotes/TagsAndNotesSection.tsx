import React from 'react';
import { TagsSection } from './TagsSection';
import { NotesSection } from './NotesSection';
import { TagCategory } from './TagsState';

// Icons for each category
const categoryIcons = {
    entry: '📈',
    market: '🌍',
    management: '⚙️',
    mistake: '⚠️',
    strength: '💪'
};

interface TagsAndNotesSectionProps {
    // Tags props
    entryTags: string[];
    marketContextTags: string[];
    managementTags: string[];
    mistakeTags: string[];
    strengthTags: string[];
    selectedEntryTags: string[];
    selectedMarketTags: string[];
    selectedManagementTags: string[];
    selectedMistakeTags: string[];
    selectedStrengthTags: string[];
    newEntryTag: string;
    newMarketTag: string;
    newManagementTag: string;
    newMistakeTag: string;
    newStrengthTag: string;
    setNewEntryTag: (tag: string) => void;
    setNewMarketTag: (tag: string) => void;
    setNewManagementTag: (tag: string) => void;
    setNewMistakeTag: (tag: string) => void;
    setNewStrengthTag: (tag: string) => void;
    toggleTag: (tag: string, category: TagCategory) => void;
    addCustomTag: (tag: string, category: TagCategory) => void;
    isTagSelected: (tag: string, category: TagCategory) => boolean;

    // Notes props
    entryNotes: string;
    managementNotes: string;
    contextNotes: string;
    mistakeNotes: string;
    strengthNotes: string;
    setEntryNotes: (notes: string) => void;
    setManagementNotes: (notes: string) => void;
    setContextNotes: (notes: string) => void;
    setMistakeNotes: (notes: string) => void;
    setStrengthNotes: (notes: string) => void;
}

export const TagsAndNotesSection: React.FC<TagsAndNotesSectionProps> = ({
    // Tags props
    entryTags,
    marketContextTags,
    managementTags,
    mistakeTags,
    strengthTags,
    selectedEntryTags,
    selectedMarketTags,
    selectedManagementTags,
    selectedMistakeTags,
    selectedStrengthTags,
    newEntryTag,
    newMarketTag,
    newManagementTag,
    newMistakeTag,
    newStrengthTag,
    setNewEntryTag,
    setNewMarketTag,
    setNewManagementTag,
    setNewMistakeTag,
    setNewStrengthTag,
    toggleTag,
    addCustomTag,
    isTagSelected,

    // Notes props
    entryNotes,
    managementNotes,
    contextNotes,
    mistakeNotes,
    strengthNotes,
    setEntryNotes,
    setManagementNotes,
    setContextNotes,
    setMistakeNotes,
    setStrengthNotes,
}) => {
    const categories = [
        {
            id: 'entry',
            title: 'Entry',
            icon: categoryIcons.entry,
            tags: entryTags,
            selectedTags: selectedEntryTags,
            newTag: newEntryTag,
            setNewTag: setNewEntryTag,
            notes: entryNotes,
            setNotes: setEntryNotes,
            notesTitle: 'Entry Analysis & Reasoning',
            notesPlaceholder: 'What was your thought process behind entering this trade?'
        },
        {
            id: 'market',
            title: 'Market Context',
            icon: categoryIcons.market,
            tags: marketContextTags,
            selectedTags: selectedMarketTags,
            newTag: newMarketTag,
            setNewTag: setNewMarketTag,
            notes: contextNotes,
            setNotes: setContextNotes,
            notesTitle: 'Market Environment Analysis',
            notesPlaceholder: 'What was the market environment like during this trade?'
        },
        {
            id: 'management',
            title: 'Management',
            icon: categoryIcons.management,
            tags: managementTags,
            selectedTags: selectedManagementTags,
            newTag: newManagementTag,
            setNewTag: setNewManagementTag,
            notes: managementNotes,
            setNotes: setManagementNotes,
            notesTitle: 'How did you manage this trade? What adjustments did you make?',
            notesPlaceholder: 'How did you manage this trade? What adjustments did you make?'
        },
        {
            id: 'mistake',
            title: 'Mistakes',
            icon: categoryIcons.mistake,
            tags: mistakeTags,
            selectedTags: selectedMistakeTags,
            newTag: newMistakeTag,
            setNewTag: setNewMistakeTag,
            notes: mistakeNotes,
            setNotes: setMistakeNotes,
            notesTitle: 'Areas for Improvement',
            notesPlaceholder: 'What mistakes did you make in this trade?'
        },
        {
            id: 'strength',
            title: 'Strengths',
            icon: categoryIcons.strength,
            tags: strengthTags,
            selectedTags: selectedStrengthTags,
            newTag: newStrengthTag,
            setNewTag: setNewStrengthTag,
            notes: strengthNotes,
            setNotes: setStrengthNotes,
            notesTitle: 'What Worked Well',
            notesPlaceholder: 'What did you do well in this trade?'
        }
    ];

    return (
        <div className="w-full">
            <div className="tabs tabs-boxed bg-base-200/50 backdrop-blur-sm p-1 rounded-xl mb-4">
                {categories.map((category, index) => (
                    <label
                        key={`tab-${category.id}`}
                        className="tab tab-lg flex-1 transition-all duration-200 hover:bg-base-300"
                    >
                        <input
                            type="radio"
                            name="trade_tabs"
                            className="hidden"
                            defaultChecked={index === 0}
                            onChange={() => {
                                // Update visibility of all tab panels
                                document.querySelectorAll('.tab-content').forEach((panel, i) => {
                                    (panel as HTMLElement).style.display = i === index ? 'block' : 'none';
                                });
                            }}
                        />
                        <span className="flex items-center gap-2">
                            <span className="text-lg">{category.icon}</span>
                            <span>{category.title}</span>
                            <span className="badge badge-sm ml-1">
                                {category.selectedTags.length}
                            </span>
                        </span>
                    </label>
                ))}
            </div>

            {categories.map((category, index) => (
                <div
                    key={`content-${category.id}`}
                    role="tabpanel"
                    className="tab-content"
                    style={{ display: index === 0 ? 'block' : 'none' }}
                >
                    <div className="bg-base-200/30 backdrop-blur-sm rounded-xl p-6 space-y-6">
                        <TagsSection
                            category={category.id as TagCategory}
                            title={`${category.title} Tags`}
                            tags={category.tags}
                            selectedTags={category.selectedTags}
                            newTag={category.newTag}
                            setNewTag={category.setNewTag}
                            onToggleTag={toggleTag}
                            onAddCustomTag={addCustomTag}
                            isTagSelected={isTagSelected}
                        />
                        <NotesSection
                            title={category.notesTitle}
                            value={category.notes}
                            onChange={category.setNotes}
                            placeholder={category.notesPlaceholder}
                            category={category.id as 'entry' | 'market' | 'management' | 'mistake' | 'strength'}
                        />
                    </div>
                </div>
            ))}
        </div>
    );
};
