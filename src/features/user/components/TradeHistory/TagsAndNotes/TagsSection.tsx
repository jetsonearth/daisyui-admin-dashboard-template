import React, { useState, useRef } from 'react';
import { TagCategory } from './TagsState';

interface TagsSectionProps {
    category: TagCategory;
    title?: string;
    tags: string[];
    selectedTags: string[];
    newTag: string;
    setNewTag: (tag: string) => void;
    onToggleTag: (tag: string, category: TagCategory) => void;
    onAddCustomTag: (tag: string, category: TagCategory) => void;
    onDeleteTag?: (category: TagCategory, tag: string) => void;
    isTagSelected: (category: TagCategory, tag: string) => boolean;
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
    onDeleteTag,
    isTagSelected,
}) => {
    const [tagToDelete, setTagToDelete] = useState<string | null>(null);
    const modalRef = useRef<HTMLDialogElement>(null);

    const handleAddTag = (e: React.FormEvent) => {
        e.preventDefault();
        if (newTag.trim()) {
            onAddCustomTag(newTag.trim(), category);
            setNewTag('');
        }
    };

    const handleDeleteClick = (e: React.MouseEvent, tag: string) => {
        e.stopPropagation();
        setTagToDelete(tag);
        modalRef.current?.showModal();
    };

    const handleConfirmDelete = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (tagToDelete && onDeleteTag) {
            onDeleteTag(category, tagToDelete);
        }
        setTagToDelete(null);
        modalRef.current?.close();
    };

    const handleCancelDelete = (e: React.MouseEvent) => {
        e.stopPropagation();
        setTagToDelete(null);
        modalRef.current?.close();
    };

    return (
        <>
            <div className="space-y-4">
                {title && (
                    <div className="flex items-center justify-between">
                        <h3 className="text-lg font-semibold">{title}</h3>
                        <span className="text-sm text-base-content/70">
                            {selectedTags.length} selected
                        </span>
                    </div>
                )}
                <div className="flex flex-wrap gap-2 mb-2">
                    {tags.map((tag) => (
                        <div key={tag} className="indicator group">
                            {onDeleteTag && (
                                <button
                                    onClick={(e) => handleDeleteClick(e, tag)}
                                    className="indicator-item badge badge-xs badge-primary cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity duration-200 -right-1 -top-1"
                                >
                                    ×
                                </button>
                            )}
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleTag(tag, category);
                                }}
                                className={`btn btn-sm ${
                                    isTagSelected(category, tag)
                                        ? 'btn-primary'
                                        : 'btn-ghost'
                                }`}
                            >
                                {tag}
                            </button>
                        </div>
                    ))}
                </div>
                <form onSubmit={handleAddTag} className="flex gap-2">
                    <input
                        type="text"
                        value={newTag}
                        onChange={(e) => setNewTag(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        placeholder="Add custom tag..."
                        className="input input-bordered input-sm flex-grow"
                    />
                    <button 
                        type="submit" 
                        className="btn btn-primary btn-sm"
                        onClick={(e) => e.stopPropagation()}
                    >
                        Add
                    </button>
                </form>
            </div>

            <dialog ref={modalRef} className="modal modal-bottom sm:modal-middle">
                <div className="modal-box">
                    <h3 className="font-bold text-lg">Delete Tag</h3>
                    <p className="py-4">
                        Are you sure you want to delete the tag "{tagToDelete}"? This will remove it from the available tags list.
                        <br /><br />
                        <span className="text-base-content/70">Note: If you just want to unselect the tag, click on the tag itself instead.</span>
                    </p>
                    <div className="modal-action">
                        <button 
                            className="btn btn-ghost"
                            onClick={handleCancelDelete}
                        >
                            Cancel
                        </button>
                        <button 
                            className="btn btn-error"
                            onClick={handleConfirmDelete}
                        >
                            Delete Tag
                        </button>
                    </div>
                </div>
                <form method="dialog" className="modal-backdrop">
                    <button type="button" onClick={handleCancelDelete}>close</button>
                </form>
            </dialog>
        </>
    );
};
