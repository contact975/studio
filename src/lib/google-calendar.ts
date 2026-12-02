/**
 * เชื่อมฟอร์มนัดหมายกับ Google Calendar ของบริษัท (เพิ่ม 2 ธ.ค. 2569) — ใช้ได้เฉพาะฝั่งเซิร์ฟเวอร์
 *
 * ทำสองอย่าง
 *   1. ถามว่าช่วงไหนไม่ว่าง (freeBusy) เพื่อปิดช่วงนั้นในฟอร์ม — อ่านแค่ว่าง/ไม่ว่าง ไม่อ่านชื่อหรือรายละเอียดนัด
 *   2. พอลูกค้าจองสำเร็จ สร้างนัดลงปฏิทินให้ทันที ช่วงนั้นจึงถูกปิดสำหรับคนถัดไป (กันจองซ้ำ)
 *
 * ── ยืนยันตัวตนอย่างไร (ไม่มีไฟล์ key) ──
 * เว็บรันบน Firebase App Hosting (Cloud Run) ซึ่งมี service account ประจำเครื่องอยู่แล้ว
 * ขอ access token จาก metadata server ของ Cloud Run ได้เลย ไม่ต้องสร้างหรือเก็บ key ใดๆ
 * แค่ "แชร์ปฏิทิน" ให้อีเมลของ service account นั้น สิทธิ์ "ทำการเปลี่ยนแปลงกิจกรรม"
 * (ดูขั้นตอนตั้งค่าในคอมเมนต์ของ GOOGLE_CALENDAR_ID ใน apphosting.yaml)
 *
 * ── ล่มแล้วต้องไม่พาฟอร์มล่มตาม ──
 * ถ้ายังไม่ได้ตั้งค่า (เช่นในเครื่องพัฒนาที่ไม่มี metadata server) หรือ Calendar API ตอบผิดพลาด
 * ฟอร์มยังจองได้ทุกช่วงเหมือนก่อนมีระบบนี้ และแจ้งเตือนยังไปถึง LINE ผ่าน Make ตามปกติ
 * ทุกความผิดพลาดถูก log ไว้ (ค้นคำว่า [calendar] ใน Firebase Console → App Hosting → Logs)
 */

import { BOOKING_TIMES } from './booking-options';

const CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID;
const TZ_OFFSET = '+07:00'; // เวลาไทย ไม่มี daylight saving
const API = 'https://www.googleapis.com/calendar/v3';
const METADATA = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default';

export type BookingSlot = (typeof BOOKING_TIMES)[number];

/** ช่วงเวลาของแต่ละ slot เป็น ISO พร้อมเขตเวลาไทย เช่น 2026-12-03T09:00:00+07:00 */
export function slotRange(date: string, slot: string) {
  const [start, end] = slot.split('-');
  return { start: `${date}T${start}:00${TZ_OFFSET}`, end: `${date}T${end}:00${TZ_OFFSET}` };
}

let cachedToken: { value: string; expiresAt: number } | null = null;

async function accessToken(): Promise<string | null> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  try {
    const res = await fetch(`${METADATA}/token?scopes=https://www.googleapis.com/auth/calendar.events,https://www.googleapis.com/auth/calendar.freebusy`, {
      headers: { 'Metadata-Flavor': 'Google' },
      signal: AbortSignal.timeout(3_000),
      cache: 'no-store',
    });
    if (!res.ok) {
      console.error('[calendar] ขอ token จาก metadata server ไม่ได้', res.status);
      return null;
    }
    const json = (await res.json()) as { access_token: string; expires_in: number };
    cachedToken = { value: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
    return json.access_token;
  } catch {
    // ในเครื่องพัฒนาไม่มี metadata server — ปกติ ไม่ต้อง log ให้รก
    return null;
  }
}

/** บอกอีเมลของ service account ที่ต้องแชร์ปฏิทินให้ — log ไว้ตอนสิทธิ์ไม่พอ จะได้รู้ว่าต้องแชร์ให้ใคร */
async function serviceAccountEmail(): Promise<string> {
  try {
    const res = await fetch(`${METADATA}/email`, { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(2_000), cache: 'no-store' });
    return res.ok ? await res.text() : '(unknown)';
  } catch {
    return '(unknown)';
  }
}

/**
 * ข้อมูลตัวอย่างสำหรับดูหน้าตาในเครื่องพัฒนา — เปิดด้วย GOOGLE_CALENDAR_MOCK=1 ใน .env.local เท่านั้น
 * ทุกวันมีช่วง 10:30-11:30 ไม่ว่าง ไม่มีผลกับเว็บจริง (production ไม่สนค่านี้)
 */
const MOCK = process.env.GOOGLE_CALENDAR_MOCK === '1' && process.env.NODE_ENV !== 'production';

export function calendarConfigured() {
  return MOCK || Boolean(CALENDAR_ID);
}

type Busy = { start: string; end: string };

/**
 * ช่วงไม่ว่างระหว่าง from–to (YYYY-MM-DD ทั้งคู่ นับรวมวัน to)
 * คืน null เมื่อถามไม่ได้ — ผู้เรียกต้องถือว่า "ไม่รู้" แล้วปล่อยให้จองได้ ไม่ใช่ถือว่าเต็ม
 */
export async function getBusy(from: string, to: string): Promise<Busy[] | null> {
  if (!CALENDAR_ID) return null;
  const token = await accessToken();
  if (!token) return null;
  try {
    const res = await fetch(`${API}/freeBusy`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        timeMin: `${from}T00:00:00${TZ_OFFSET}`,
        timeMax: `${to}T23:59:59${TZ_OFFSET}`,
        timeZone: 'Asia/Bangkok',
        items: [{ id: CALENDAR_ID }],
      }),
      signal: AbortSignal.timeout(5_000),
      cache: 'no-store',
    });
    const json = (await res.json().catch(() => null)) as {
      calendars?: Record<string, { busy?: Busy[]; errors?: { reason: string }[] }>;
    } | null;
    const cal = json?.calendars?.[CALENDAR_ID];
    if (!res.ok || !cal || cal.errors?.length) {
      // reason "notFound" = ยังไม่ได้แชร์ปฏิทินให้ service account
      console.error('[calendar] freeBusy ไม่สำเร็จ', {
        status: res.status,
        errors: cal?.errors,
        shareWith: await serviceAccountEmail(),
      });
      return null;
    }
    return cal.busy ?? [];
  } catch (err) {
    console.error('[calendar] เรียก freeBusy ไม่ได้', err instanceof Error ? err.message : err);
    return null;
  }
}

/** ช่วงที่ทับกับนัดในปฏิทินแม้แค่บางส่วน ถือว่าไม่ว่าง */
export function overlaps(busy: Busy[], start: string, end: string) {
  const s = Date.parse(start);
  const e = Date.parse(end);
  return busy.some((b) => Date.parse(b.start) < e && Date.parse(b.end) > s);
}

/** slot ที่ไม่ว่าง แยกตามวัน — เฉพาะวันที่มีช่วงไม่ว่างอย่างน้อยหนึ่งช่วง */
export function busySlotsByDate(busy: Busy[], dates: string[]): Record<string, BookingSlot[]> {
  const out: Record<string, BookingSlot[]> = {};
  for (const date of dates) {
    const taken = BOOKING_TIMES.filter((slot) => {
      const { start, end } = slotRange(date, slot);
      return overlaps(busy, start, end);
    });
    if (taken.length) out[date] = taken;
  }
  return out;
}

/**
 * สร้างนัดลงปฏิทินหลังลูกค้าจองสำเร็จ
 * คืน false เมื่อสร้างไม่ได้ — ผู้เรียกแค่ log ไว้ ไม่ต้องบอกลูกค้าว่าจองไม่สำเร็จ
 * เพราะแจ้งเตือนไปถึงทีมทาง LINE แล้ว ทีมลงนัดเองได้
 */
export async function createBookingEvent(input: {
  date: string;
  time: string;
  service: string;
  name: string;
  phone: string;
  email: string;
  lineId: string;
  note: string;
}): Promise<boolean> {
  if (!CALENDAR_ID) return false;
  const token = await accessToken();
  if (!token) return false;
  const { start, end } = slotRange(input.date, input.time);
  const details = [
    `ชื่อ: ${input.name}`,
    `โทร: ${input.phone}`,
    input.email && `อีเมล: ${input.email}`,
    input.lineId && `LINE ID: ${input.lineId}`,
    `บริการ: ${input.service}`,
    input.note && `รายละเอียด: ${input.note}`,
  ].filter(Boolean);
  const description = [...details, '', 'จองผ่านหน้า /quote บนเว็บไซต์ icaccservice.com'].join('\n');
  try {
    const res = await fetch(`${API}/calendars/${encodeURIComponent(CALENDAR_ID)}/events`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: `นัดลูกค้า: ${input.name} — ${input.service}`,
        description,
        start: { dateTime: start, timeZone: 'Asia/Bangkok' },
        end: { dateTime: end, timeZone: 'Asia/Bangkok' },
        // ไม่เชิญลูกค้าเป็น attendee — service account ส่งคำเชิญออกนอกองค์กรไม่ได้ และทีมโทรยืนยันเองอยู่แล้ว
      }),
      signal: AbortSignal.timeout(5_000),
      cache: 'no-store',
    });
    if (!res.ok) {
      // 403/404 = แชร์ปฏิทินแล้วแต่ให้สิทธิ์แค่ดูว่าง/ไม่ว่าง หรือยังไม่ได้แชร์
      console.error('[calendar] สร้างนัดไม่สำเร็จ', {
        status: res.status,
        reply: (await res.text().catch(() => '')).slice(0, 300),
        shareWith: await serviceAccountEmail(),
      });
      return false;
    }
    return true;
  } catch (err) {
    console.error('[calendar] เรียกสร้างนัดไม่ได้', err instanceof Error ? err.message : err);
    return false;
  }
}

/**
 * slot ที่ไม่ว่างของวันเดียว พร้อม cache ในหน่วยความจำ 60 วินาที
 * คนเปลี่ยนวันไปมาในฟอร์มจะไม่ยิง Calendar API ซ้ำทุกครั้ง
 * คืน null เมื่อถามไม่ได้ (ไม่ได้ตั้งค่า / API ผิดพลาด) — ต้องถือว่า "ไม่รู้" ไม่ใช่ "เต็ม"
 */
const SLOT_CACHE_MS = 60_000;
const slotCache = new Map<string, { at: number; slots: BookingSlot[] }>();

export async function busySlotsOn(date: string): Promise<BookingSlot[] | null> {
  if (MOCK) return ['10:30-11:30'];
  const hit = slotCache.get(date);
  if (hit && Date.now() - hit.at < SLOT_CACHE_MS) return hit.slots;
  const busy = await getBusy(date, date);
  if (!busy) return null;
  const slots = busySlotsByDate(busy, [date])[date] ?? [];
  slotCache.set(date, { at: Date.now(), slots });
  return slots;
}

/** เรียกหลังสร้างนัดสำเร็จ ให้คนถัดไปเห็นทันทีว่าช่วงนั้นเต็มแล้ว ไม่ต้องรอ cache หมดอายุ */
export function forgetBusySlots(date: string) {
  slotCache.delete(date);
  monthCache.delete(date.slice(0, 7));
}

/**
 * slot ที่ไม่ว่างของทุกวันในเดือน (YYYY-MM) — ใช้ระบายสีแดงในปฏิทินของฟอร์ม
 * ถามครั้งเดียวทั้งเดือน cache 60 วินาที คืน null เมื่อถามไม่ได้
 */
const monthCache = new Map<string, { at: number; days: Record<string, BookingSlot[]> }>();

export async function busySlotsInMonth(month: string): Promise<Record<string, BookingSlot[]> | null> {
  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dates = Array.from({ length: lastDay }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  if (MOCK) return { [dates[9]]: [...BOOKING_TIMES], [dates[2]]: ['10:30-11:30'] };
  const hit = monthCache.get(month);
  if (hit && Date.now() - hit.at < SLOT_CACHE_MS) return hit.days;
  const busy = await getBusy(dates[0], dates[dates.length - 1]);
  if (!busy) return null;
  const days = busySlotsByDate(busy, dates);
  monthCache.set(month, { at: Date.now(), days });
  return days;
}
