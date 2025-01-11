import React from 'react';
import { TagCategory } from './TagsState';

interface TagsSectionProps {
    category: TagCategory;
    title: string;
    tags: string[];
    selectedTags: string[];
    newTag: string;
    setNewTag: (tag: string) => void;
    onToggleTag: (tag: string, category: TagCategory) => void;
    onAddCustomTag: (tag: string, category: TagCategory) => void;
    isTagSelected: (tag: string, category: TagCategory) => boolean;
}

export const TagsSection: React.FC<TagsSectionProps> = ({
    category,
    title,
    tags,
    selectedTags,
    newTag,
    setNewTag,
    onToggleTag,
    onAddCustomTag,
    isTagSelected
}) => {
    const handleAddTag = (e: React.FormEvent) => {
        e.preventDefault();
        if (newTag.trim()) {
            onAddCustomTag(newTag.trim(), category);
            setNewTag('');
        }
    };

    return (
        <div className="mb-4">
            <h3 className="text-lg font-semibold mb-2">{title}</h3>
            <div className="flex flex-wrap gap-2 mb-2">
                {tags.map((tag) => (
                    <button
                        key={tag}
                        onClick={() => onToggleTag(tag, category)}
                        className={`px-3 py-1 rounded-full text-sm ${
                            isTagSelected(tag, category)
                                ? 'bg-blue-500 text-white'
                                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                        }`}
                    >
                        {tag}
                    </button>
                ))}
            </div>
            <form onSubmit={handleAddTag} className="flex gap-2">
                <input
                    type="text"
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    placeholder="Add custom tag..."
                    className="flex-1 px-3 py-1 border rounded"
                />
                <button
                    type="submit"
                    className="px-4 py-1 bg-blue-500 text-white rounded hover:bg-blue-600"
                >
                    Add
                </button>
            </form>
        </div>
    );
};
