/**
 * ทำเนียบนักศึกษาฝึกงาน — แหล่งข้อมูลเดียวของหน้า /internship
 *
 * ── ทำไมแยกเป็นไฟล์นี้ ──
 * ข้อมูลนักศึกษาเปลี่ยนทุกรุ่น (ปีละ 1-2 ครั้ง) คนที่มาอัปเดตอาจไม่ใช่คนเขียนโค้ด
 * แยกออกมาเพื่อให้เพิ่มรุ่นใหม่ได้โดยแตะไฟล์เดียว ไม่ต้องยุ่งกับหน้าเว็บ
 *
 * ── วิธีเพิ่มรุ่นใหม่ ──
 * 1. เพิ่ม object ใหม่ไว้บนสุดของ COHORTS (รุ่นล่าสุดอยู่บน)
 * 2. รูปถ่าย: อัปโหลดไว้ที่ public/images/interns/ แล้วใส่พาธ เช่น '/images/interns/2569-01.jpg'
 *    ถ้ายังไม่มีรูป เว้น photo ไว้ได้ ระบบจะแสดงอักษรย่อของชื่อแทน
 *
 * ── เรื่องความเป็นส่วนตัว ──
 * หน้านี้เผยแพร่ชื่อและรูปของนักศึกษาสู่สาธารณะ ต้องได้รับความยินยอมจากเจ้าตัวก่อน
 * ตาม พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล (PDPA) และไม่ควรใส่ข้อมูลที่ไม่จำเป็น
 * เช่น เลขบัตรประชาชน เบอร์โทร หรืออีเมลส่วนตัว
 */

export type Intern = {
  /** ชื่อ-นามสกุล ตามที่นักศึกษายินยอมให้เผยแพร่ */
  name: string;
  /** ชื่อสถาบัน เช่น 'มหาวิทยาลัยแม่โจ้' */
  university: string;
  /** ระดับการศึกษา เช่น 'ปริญญาตรี' หรือ 'ปวส.' */
  level: string;
  /** สาขาวิชา (ถ้ามี) เช่น 'การบัญชี' */
  major?: string;
  /** พาธรูปใน public/ — ถ้าไม่มีจะแสดงอักษรย่อแทน */
  photo?: string;
  /** ข้อความฉบับอังกฤษสำหรับหน้า /en/internship — ช่องที่ไม่ใส่จะแสดงค่าภาษาไทย */
  en?: { name?: string; university?: string; level?: string; major?: string };
};

export type InternCohort = {
  /** ปี พ.ศ. ของรุ่น ใช้เป็น key และหัวข้อ */
  year: string;
  /** ช่วงเวลาที่ฝึกงาน เช่น 'พฤศจิกายน 2568 – มีนาคม 2569' */
  period?: string;
  /** ช่วงเวลาฉบับอังกฤษสำหรับ /en/internship — ไม่ใส่จะแสดงค่าภาษาไทย */
  periodEn?: string;
  interns: Intern[];
};

/**
 * รุ่นล่าสุดอยู่บนสุด
 *
 * รุ่นแรก (เพิ่ม 2 ธ.ค. 2569) — ใช้ชื่อเล่นตามที่เจ้าของกำหนด
 * รูปครอปเป็นสี่เหลี่ยมจัตุรัส 400×400 WebP (~10 KB) ให้หน้าอยู่กลางวงกลม 96px ของการ์ด
 */
export const COHORTS: InternCohort[] = [
  {
    year: '2569',
    period: 'พ.ย. 2569 – ก.พ. 2570',
    periodEn: 'Nov 2026 – Feb 2027',
    interns: [
      {
        name: 'กีต้าร์',
        university: 'มหาวิทยาลัยแม่โจ้ เชียงใหม่',
        level: 'ปริญญาตรี',
        photo: '/images/interns/2569-01.webp',
        en: { name: 'Guitar', university: 'Maejo University, Chiang Mai', level: "Bachelor's degree" },
      },
      {
        name: 'ฟลุ๊ค',
        university: 'มหาวิทยาลัยแม่โจ้ เชียงใหม่',
        level: 'ปริญญาตรี',
        photo: '/images/interns/2569-02.webp',
        en: { name: 'Fluke', university: 'Maejo University, Chiang Mai', level: "Bachelor's degree" },
      },
    ],
  },
];

/** จำนวนนักศึกษาทั้งหมดที่เคยฝึกงานกับเรา — ใช้แสดงในหน้าเว็บ */
export const TOTAL_INTERNS = COHORTS.reduce((sum, c) => sum + c.interns.length, 0);

/** รายชื่อสถาบันที่เคยส่งนักศึกษามาฝึก (ไม่ซ้ำ) เรียงตามตัวอักษร */
export const PARTNER_UNIVERSITIES = [
  ...new Set(COHORTS.flatMap((c) => c.interns.map((i) => i.university))),
].sort((a, b) => a.localeCompare(b, 'th'));

// สิ่งที่นักศึกษาจะได้ทำระหว่างฝึกงาน (เดิมชื่อ LEARNING_POINTS) ย้ายไปอยู่ที่
// app/internship/internship-content.ts แล้ว เพราะเป็นข้อความที่ต้องมีทั้งสองภาษา
