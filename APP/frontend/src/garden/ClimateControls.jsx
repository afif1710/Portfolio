import React, { useEffect, useRef } from 'react';
import {
  Sun,
  Sunset,
  Moon,
  CloudSun,
  CloudFog,
  CloudRain,
  CloudSnow,
  Rainbow,
  Wind,
  ChevronDown,
  X,
  Check,
  Flower2,
  Leaf,
  Snowflake,
  Trees,
} from 'lucide-react';
import './climate.css';

const lights = [
  ['day', 'Day', Sun],
  ['gold', 'Golden hour', Sunset],
  ['night', 'Night', Moon],
];
const seasons = [
  ['spring', 'Spring', Flower2],
  ['summer', 'Summer', Trees],
  ['autumn', 'Autumn', Leaf],
  ['winter', 'Winter', Snowflake],
];

export default function ClimateControls({ choice, change, open, toggle, ready, report }) {
  const area = useRef(null),
    trigger = useRef(null);
  const winter = choice.season === 'winter';
  const night = choice.light === 'night';
  const skies = [
    ['auto', 'Auto', Wind],
    ['clear', 'Clear', Sun],
    ['mist', 'Mist', CloudFog],
    ['rain', winter ? 'Snow' : 'Rain', winter ? CloudSnow : CloudRain],
    ['break', winter ? 'Thaw' : 'After rain', night ? Moon : winter ? CloudSun : Rainbow],
  ];
  const current = choice.weather === 'auto' ? report : choice.weather;
  const Current =
    current === 'clear'
      ? choice.light === 'day'
        ? CloudSun
        : choice.light === 'gold'
          ? Sunset
          : Moon
      : current === 'break' && night
        ? Moon
        : skies.find((s) => s[0] === current)[2];
  useEffect(() => {
    if (!open) return;
    const outside = (event) => {
      if (!area.current?.contains(event.target)) toggle(false);
    };
    const escape = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        toggle(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open, toggle]);
  function group(key, title, choices) {
    return (
      <fieldset className={'pick-' + key}>
        <legend>{title}</legend>
        <div>
          {choices.map(([id, name, Icon]) => {
            const active = choice[key] === id;
            return (
              <button
                type="button"
                key={id}
                data-option={id}
                aria-pressed={active}
                onClick={() => change({ ...choice, [key]: id })}
              >
                <Icon aria-hidden="true" />
                {name}
                {active && <Check className="chosen" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  }
  const message = !ready
    ? 'Your choices will appear when the garden opens.'
    : choice.weather === 'auto'
      ? 'Weather changes gradually every 5–8 minutes.'
      : current === 'break' && !winter && !night
        ? 'Look away from the sun for a rainbow over the hills.'
        : 'Switch to Auto to let the weather change.';
  return (
    <div className="climate" ref={area}>
      <button
        ref={trigger}
        type="button"
        className="climate-open"
        aria-controls={open ? 'garden-weather' : undefined}
        aria-label="Weather, seasons and light"
        title="Weather, seasons and light"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <Current aria-hidden="true" />
        <span>Weather</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <section className="climate-sheet" id="garden-weather" role="dialog" aria-label="Garden settings">
          <div className="climate-title">
            <h2>Garden settings</h2>
            <button
              type="button"
              aria-label="Close garden settings"
              onClick={() => {
                toggle(false);
                trigger.current.focus();
              }}
            >
              <X size={18} />
            </button>
          </div>
          {group('light', 'Time of day', lights)}
          {group('season', 'Season', seasons)}
          {group('weather', 'Weather', skies)}
          <p role="status">{message}</p>
        </section>
      )}
    </div>
  );
}
