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
        <div className="collapse collapse-arrow bg-base-200 mb-2">
            <input type="checkbox" /> 
            <div className="collapse-title text-lg font-semibold">
                {title}
                <span className="text-sm ml-2 text-base-content/70">
                    ({selectedTags.length} selected)
                </span>
            </div>
            <div className="collapse-content">
                <div className="flex flex-wrap gap-2 mb-2">
                    {tags.map((tag) => (
                        <button
                            key={tag}
                            onClick={() => onToggleTag(tag, category)}
                            className={`btn btn-sm ${
                                isTagSelected(tag, category)
                                    ? 'btn-primary'
                                    : 'btn-ghost'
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
                        className="input input-bordered input-sm flex-grow"
                    />
                    <button type="submit" className="btn btn-primary btn-sm">
                        Add
                    </button>
                </form>
            </div>
        </div>
    );
};
