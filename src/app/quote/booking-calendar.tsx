'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { BOOKING_TIMES, isClosedDay } from '@/lib/booking-options';

/**
 * ปฏิทินเลือกวันของฟอร์มนัดหมาย (เพิ่ม 2 ธ.ค. 2569 แทน <input type="date"> ของเบราว์เซอร์)
 *
 * เจ้าของต้องการให้ลูกค้าเห็นแค่ "สี" ว่าวันไหนไม่ว่าง ไม่ต้องรู้รายละเอียดนัด
 *   แดง  = ไม่ว่างทั้งวัน (ทุกช่วงเต็มในปฏิทินบริษัท / วันอาทิตย์ปิดทำการ / ช่วงที่เหลือของวันนี้เต็มหรือเลยเวลา)
 *   จาง  = วันที่ผ่านไปแล้ว
 *   น้ำเงิน = วันที่เลือก
 * ช่องวันที่ input type="date" ของเบราว์เซอร์ระบายสีรายวันไม่ได้ จึงต้องทำปฏิทินเอง
 *
 * ข้อมูลมาจาก /api/booking/availability?month=YYYY-MM ซึ่งตอบแค่ slot ที่ไม่ว่าง
 * ถ้าถามไม่ได้ ทุกวันเป็นสีปกติ — ไม่ปิดวันเพราะระบบเราขัดข้อง (/api/booking ตรวจซ้ำตอนกดยืนยันอยู่แล้ว)
 */

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
/** วันนี้และเวลาตอนนี้ตามเวลาไทย ไม่ขึ้นกับเขตเวลาในเครื่องของผู้ใช้ */
const nowTh = () => new Date(Date.now() + 7 * 3600_000);

export type BookingCalendarCopy = {
  prevMonth: string;
  nextMonth: string;
  legendBusy: string;
  legendSelected: string;
};

export function BookingCalendar({
  value,
  onChange,
  lang,
  copy,
  maxMonthsAhead = 3,
}: {
  value: string;
  onChange: (date: string) => void;
  lang: string;
  copy: BookingCalendarCopy;
  maxMonthsAhead?: number;
}) {
  const today = nowTh().toISOString().slice(0, 10);
  const [ty, tm] = today.split('-').map(Number);
  const [view, setView] = useState({ y: ty, m: tm });
  const [busyDays, setBusyDays] = useState<Record<string, string[]>>({});

  const monthKey = `${view.y}-${pad(view.m)}`;
  useEffect(() => {
    let alive = true;
    fetch(`/api/booking/availability?month=${monthKey}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { days?: Record<string, string[]> } | null) => {
        if (alive) setBusyDays((prev) => ({ ...prev, ...(json?.days ?? {}) }));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [monthKey]);

  const locale = lang === 'en' ? 'en-GB' : 'th-TH';
  const title = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(view.y, view.m - 1, 1)),
  );
  // หัวคอลัมน์ อา.–ส. (1 ม.ค. 2023 เป็นวันอาทิตย์)
  const weekdays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + i))),
      ),
    [locale],
  );

  const firstWeekday = new Date(Date.UTC(view.y, view.m - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(view.y, view.m, 0)).getUTCDate();
  const monthsFromNow = (view.y - ty) * 12 + (view.m - tm);
  const canPrev = monthsFromNow > 0;
  const canNext = monthsFromNow < maxMonthsAhead;
  const shift = (delta: number) =>
    setView(({ y, m }) => {
      const t = new Date(Date.UTC(y, m - 1 + delta, 1));
      return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 };
    });

  /** ไม่ว่างทั้งวัน = ไม่มีช่วงไหนเหลือให้จอง */
  const isFull = (date: string) => {
    if (isClosedDay(date)) return true;
    const taken = busyDays[date] ?? [];
    const now = Date.now();
    return BOOKING_TIMES.every(
      (slot) => taken.includes(slot) || Date.parse(`${date}T${slot.slice(0, 5)}:00+07:00`) <= now,
    );
  };

  return (
    <div className="rounded-xl border p-4">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => shift(-1)}
          disabled={!canPrev}
          aria-label={copy.prevMonth}
          className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p className="font-bold text-slate-900" aria-live="polite">{title}</p>
        <button
          type="button"
          onClick={() => shift(1)}
          disabled={!canNext}
          aria-label={copy.nextMonth}
          className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500">
        {weekdays.map((w, i) => (
          <span key={i} className="py-1">{w}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1" role="grid">
        {Array.from({ length: firstWeekday }, (_, i) => (
          <span key={`pad-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1;
          const date = ymd(view.y, view.m, day);
          const past = date < today;
          const full = !past && isFull(date);
          const selected = date === value;
          return (
            <button
              key={date}
              type="button"
              disabled={past || full}
              onClick={() => onChange(date)}
              aria-pressed={selected}
              aria-label={full ? `${date} — ${copy.legendBusy}` : date}
              className={[
                'aspect-square rounded-lg text-sm font-medium transition',
                selected
                  ? 'bg-blue-600 text-white'
                  : full
                    ? 'bg-red-100 text-red-600 line-through decoration-red-300 cursor-not-allowed'
                    : past
                      ? 'text-slate-300 cursor-not-allowed'
                      : 'text-slate-800 hover:bg-blue-50',
                date === today && !selected ? 'ring-1 ring-blue-300' : '',
              ].join(' ')}
            >
              {day}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-red-100 ring-1 ring-red-300" /> {copy.legendBusy}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-blue-600" /> {copy.legendSelected}
        </span>
      </div>
    </div>
  );
}
