import React, { useState, useCallback } from 'react';
import { XMarkIcon, ChevronUpIcon } from '@heroicons/react/20/solid';
import debounce from 'lodash/debounce';

interface TagManagementSectionProps {
  category: 'entry' | 'management' | 'market' | 'mistake' | 'strength';
  selectedTags: string[];
  availableTags: string[];
  onToggleTag: (tag: string) => void;
  onAddCustomTag?: (tag: string) => void;
}

const TagManagementSection = React.memo(({
  category,
  selectedTags,
  availableTags,
  onToggleTag,
  onAddCustomTag
}: TagManagementSectionProps) => {
  const [inputValue, setInputValue] = useState('');
  const [isOpen, setIsOpen] = useState(false);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value);
  }, []);

  const handleAddTag = useCallback(() => {
    if (inputValue.trim()) {
      if (onAddCustomTag) {
        onAddCustomTag(inputValue.trim());
      } else {
        onToggleTag(inputValue.trim());
      }
      setInputValue('');
    }
  }, [inputValue, onToggleTag, onAddCustomTag]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && inputValue.trim()) {
      handleAddTag();
    }
  }, [inputValue, handleAddTag]);

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <input
          type="text"
          className="input input-sm input-bordered flex-1 bg-base-200/50"
          placeholder="Add new tag to your library..."
          value={inputValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
        />
        <button
          className="btn btn-sm btn-primary"
          onClick={handleAddTag}
        >
          Add to Library
        </button>
      </div>

      {selectedTags.length > 0 && (
        <div>
          <h4 className="text-sm font-medium mb-2 text-base-content/70">Selected Tags</h4>
          <div className="flex flex-wrap gap-2">
            {selectedTags.map((tag) => (
              <div key={tag} className="badge badge-lg badge-primary gap-2">
                {tag}
                <button
                  onClick={() => onToggleTag(tag)}
                  className="hover:bg-primary-focus rounded-full p-0.5"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="collapse collapse-arrow bg-base-200/50">
        <input 
          type="checkbox" 
          checked={isOpen} 
          onChange={() => setIsOpen(!isOpen)}
          className="peer" 
        /> 
        <div className="collapse-title text-sm font-medium">
          Available Tags ({availableTags.length})
        </div>
        <div className="collapse-content">
          <div className="flex flex-wrap gap-2 pt-2">
            {availableTags
              .filter(tag => !selectedTags.includes(tag))
              .map((tag) => (
                <button
                  key={tag}
                  onClick={() => onToggleTag(tag)}
                  className={`btn btn-xs ${selectedTags.includes(tag) ? 'btn-primary' : 'btn-ghost'}`}
                >
                  {tag}
                </button>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
});

TagManagementSection.displayName = 'TagManagementSection';

export { TagManagementSection };