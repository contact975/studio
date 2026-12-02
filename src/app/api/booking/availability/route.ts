import { NextRequest, NextResponse } from 'next/server';
import { busySlotsInMonth, busySlotsOn, calendarConfigured } from '@/lib/google-calendar';

/**
 * ช่วงเวลาที่ไม่ว่างจาก Google Calendar ของบริษัท สำหรับฟอร์มนัดหมาย
 *   ?month=2026-12  →  { configured, days: { "2026-12-03": ["09:00-10:00", ...] } }  ใช้ระบายวันสีแดงในปฏิทิน
 *   ?date=2026-12-03 →  { configured, busy: ["09:00-10:00", ...] }                      ใช้ปิดช่วงเวลาในวันที่เลือก
 *
 * ตอบแค่ว่าช่วงไหนไม่ว่าง ไม่มีชื่อหรือรายละเอียดนัดใดๆ หลุดออกไป
 * ถ้าปฏิทินยังไม่ได้ตั้งค่าหรือถามไม่ได้ ตอบค่าว่าง = ทุกช่วงจองได้ (ฟอร์มทำงานเหมือนก่อนมีระบบนี้)
 * และ /api/booking จะตรวจซ้ำอีกรอบตอนกดยืนยัน
 */
export const dynamic = 'force-dynamic';
const noStore = { headers: { 'Cache-Control': 'no-store' } };

export async function GET(request: NextRequest) {
  const month = request.nextUrl.searchParams.get('month');
  if (month !== null) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return NextResponse.json({ error: 'invalid_month' }, { status: 400 });
    }
    if (!calendarConfigured()) return NextResponse.json({ configured: false, days: {} }, noStore);
    const days = await busySlotsInMonth(month);
    return NextResponse.json({ configured: true, days: days ?? {}, unavailable: days === null }, noStore);
  }

  const date = request.nextUrl.searchParams.get('date') ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    return NextResponse.json({ error: 'invalid_date' }, { status: 400 });
  }
  if (!calendarConfigured()) return NextResponse.json({ configured: false, busy: [] }, noStore);
  const slots = await busySlotsOn(date);
  return NextResponse.json({ configured: true, busy: slots ?? [], unavailable: slots === null }, noStore);
}
