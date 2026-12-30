'use client';

import React, { useCallback, useEffect, useRef } from 'react';

/**
 * Hours and minutes on two wheels.
 *
 * A fixed-time session is not always 30, 60, 90 or 120 minutes: people sit for
 * an hour and a half, or two hours and twenty. Each column is a scroll wheel
 * that snaps to a value, and tapping a value selects it too, so it works with a
 * thumb as well as with a flick. The price beside it is the shop's own hourly
 * pricing, computed from whatever the wheels land on.
 */

const ITEM_HEIGHT = 44;
const VISIBLE = 3;
const LIST_HEIGHT = ITEM_HEIGHT * VISIBLE;

interface ColumnProps {
  values: number[];
  value: number;
  format: (value: number) => string;
  onSelect: (value: number) => void;
  label: string;
}

const WheelColumn: React.FC<ColumnProps> = ({ values, value, format, onSelect, label }) => {
  const listRef = useRef<HTMLDivElement>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const index = Math.max(0, values.indexOf(value));

  const scrollToIndex = useCallback(
    (next: number, behavior: ScrollBehavior = 'auto') => {
      const list = listRef.current;
      if (!list) return;
      list.scrollTo({ top: next * ITEM_HEIGHT, behavior });
    },
    []
  );

  // Start on the value the session already has.
  useEffect(() => {
    scrollToIndex(index, 'auto');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleScroll = () => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      const list = listRef.current;
      if (!list) return;
      const next = Math.min(values.length - 1, Math.max(0, Math.round(list.scrollTop / ITEM_HEIGHT)));
      if (values[next] !== value) onSelect(values[next]);
    }, 110);
  };

  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-[10px] font-bold text-[#8C8C8C]">{label}</span>
      <div
        className="relative overflow-hidden rounded-2xl border border-[#333333] bg-[#141414]"
        style={{ height: LIST_HEIGHT, width: 84 }}
      >
        {/* The band the chosen value sits in. */}
        <div
          className="pointer-events-none absolute inset-x-1 z-10 rounded-xl border border-white/25 bg-white/[0.06]"
          style={{ height: ITEM_HEIGHT, top: (LIST_HEIGHT - ITEM_HEIGHT) / 2 }}
        />
        <div
          ref={listRef}
          onScroll={handleScroll}
          className="h-full overflow-y-auto"
          style={{
            scrollSnapType: 'y mandatory',
            WebkitOverflowScrolling: 'touch',
            touchAction: 'pan-y',
            overscrollBehavior: 'contain',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}
        >
          <div style={{ height: ITEM_HEIGHT }} />
          {values.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                scrollToIndex(values.indexOf(item), 'smooth');
                onSelect(item);
              }}
              className={`flex w-full items-center justify-center font-black tabular-nums transition-colors ${
                item === value ? 'text-white' : 'text-[#5C5C5C]'
              }`}
              style={{ height: ITEM_HEIGHT, scrollSnapAlign: 'center', fontSize: 20 }}
            >
              {format(item)}
            </button>
          ))}
          <div style={{ height: ITEM_HEIGHT }} />
        </div>
      </div>
    </div>
  );
};

interface DurationWheelProps {
  minutes: number;
  onChange: (minutes: number) => void;
  maxHours?: number;
  minuteStep?: number;
}

export const DurationWheel: React.FC<DurationWheelProps> = ({
  minutes,
  onChange,
  maxHours = 6,
  minuteStep = 5,
}) => {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const hourValues = Array.from({ length: maxHours + 1 }, (_, i) => i);
  const minuteValues = Array.from({ length: Math.ceil(60 / minuteStep) }, (_, i) => i * minuteStep);

  return (
    <div className="flex items-center justify-center gap-2" dir="rtl">
      <WheelColumn
        values={hourValues}
        value={Math.min(hours, maxHours)}
        format={(v) => String(v)}
        onSelect={(v) => onChange(v * 60 + mins)}
        label="ساعات"
      />
      <span className="pb-5 text-lg font-black text-[#5C5C5C]">:</span>
      <WheelColumn
        values={minuteValues}
        value={mins - (mins % minuteStep)}
        format={(v) => String(v).padStart(2, '0')}
        onSelect={(v) => onChange(Math.min(hours, maxHours) * 60 + v)}
        label="دقايق"
      />
    </div>
  );
};
