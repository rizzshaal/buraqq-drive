import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import { POPULAR_LOCATIONS } from '../data/locations';

export default function LocationAutocomplete({
  id,
  label,
  value,
  onChange,
  placeholder = 'Search city, airport, or type address...',
  required = false,
  excludeValue = '',
}) {
  const wrapperRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const suggestions = useMemo(() => {
    const q = (value || '').trim().toLowerCase();
    const exclude = (excludeValue || '').trim().toLowerCase();

    return POPULAR_LOCATIONS.filter((loc) => {
      const fullLabel = `${loc.name}, ${loc.city}`;
      if (exclude && fullLabel.toLowerCase() === exclude) return false;
      if (!q) return true;
      return (
        loc.name.toLowerCase().includes(q) ||
        loc.city.toLowerCase().includes(q) ||
        loc.type.toLowerCase().includes(q) ||
        fullLabel.toLowerCase().includes(q)
      );
    }).slice(0, 8);
  }, [value, excludeValue]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const selectLocation = (loc) => {
    onChange(`${loc.name}, ${loc.city}`);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      selectLocation(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div className="form-group autocomplete-wrap" ref={wrapperRef}>
      <label htmlFor={id} className="form-label">
        {label}
      </label>
      <div className="autocomplete-input-box">
        <MapPin size={16} className="autocomplete-icon" aria-hidden="true" />
        <input
          id={id}
          type="text"
          className="form-input autocomplete-input"
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          required={required}
          minLength={3}
          maxLength={255}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={`${id}-listbox`}
        />
        {value && (
          <button
            type="button"
            className="autocomplete-clear"
            aria-label={`Clear ${label}`}
            onClick={() => {
              onChange('');
              setOpen(true);
              setActiveIndex(-1);
            }}
          >
            <X size={15} />
          </button>
        )}
      </div>

      {open && (
        <ul className="autocomplete-list" id={`${id}-listbox`} role="listbox">
          {suggestions.length > 0 ? (
            suggestions.map((loc, idx) => (
              <li
                key={`${loc.name}-${loc.city}`}
                role="option"
                aria-selected={idx === activeIndex}
                className={`autocomplete-item ${idx === activeIndex ? 'active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectLocation(loc);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
              >
                <div className="autocomplete-item-main">
                  <span className="autocomplete-item-name">{loc.name}</span>
                  <span className="autocomplete-item-city">{loc.city}</span>
                </div>
                <span className="autocomplete-item-type">{loc.type}</span>
              </li>
            ))
          ) : (
            <li className="autocomplete-empty">
              No preset match — press Enter or continue to use &ldquo;{value}&rdquo;
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
