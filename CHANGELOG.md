# Changelog

รายการเปลี่ยนแปลงของ SoloNexOS เรียงจากล่าสุดไปเก่าสุด เขียนไว้ให้ทั้งคนและ AI coding agent (เช่น Google Antigravity, Claude Code) ที่มาทำงานต่อใน repo นี้อ่านแล้วเข้าใจบริบทได้ทันทีโดยไม่ต้องไล่ดู commit log ย้อนหลัง

## 2026-12-16 — Security Rules Training Mode, Emulator CI & FlowAccount-Inspired UX Upgrades (Phases A–D)

### Security, Testing & CI
1. **Training Mode Guard for Firestore Delete Rules (`b82236b`, `26290a4`)**
   - เพิ่ม `settings.isTrainingMode?: boolean` และล็อก `firestore.rules` ให้ `documents/{docId}` ลบได้เฉพาะ `Draft` และ `stock_ledger` เป็น append-only (ลบสถานะอื่น/ประวัติสต็อกได้เฉพาะเมื่อ `isTrainingMode == true` สำหรับรีเซ็ตชุดฝึกอบรม)
   - แก้ `sanitizeSettingsForFirestore()` ใน `src/services/firestoreAdapter.ts` ให้ส่ง `isTrainingMode` ขึ้น Firestore ครบถ้วน และเพิ่มปุ่ม **"เริ่มใช้งานจริง (ปิดโหมดฝึกอบรม)"** ใน `SettingsPage.tsx`
2. **Firestore Emulator Functional Tests in GitHub Actions (`77286af`, `1f26ce5`)**
   - เพิ่ม `firebase-tools` ใน `devDependencies` และอัปเดต `.github/workflows/ci.yml` ให้รัน `npm run test:rules` บน GitHub Actions จริงด้วย Java 21 + Emulator Cache

### FlowAccount-Inspired UX & Accounting Features
1. **Phase A — Search/Date Filters, 1-Click Cash Sale & Internal Notes (`64636f0`)**
   - เพิ่มช่องค้นหา + ตัวกรองช่วงวันที่ใน `DocumentsPage.tsx` และ `LedgerPage.tsx` (`src/domain/searchFilters.ts`)
   - เพิ่มปุ่ม **ขายสด (Submit & รับเงินทันที)** (`planCashSale` + `cashSaleDocument`) ที่สร้าง/ยืนยันเอกสาร ตัดสต็อก และรับชำระเต็มจำนวนแบบ Atomic Transaction ทั้ง Demo และ Live Firestore (รองรับสิทธิ์ `owner` และ `staff`)
   - แยกโน้ต 2 ชั้น (`notes` แสดงบน PDF vs `internal_notes` เฉพาะภายในบริษัท ไม่พิมพ์บน `PrintDocumentView.tsx`)
2. **Phase B — Unified Customer/Vendor Contacts & RD Prep `.txt` Export (`9820a0c`)**
   - เพิ่ม `contact_role` (`customer` / `vendor` / `both`) และ `address` ใน `Customer` + `CustomersPage.tsx` พร้อม Auto-fill ผู้ขาย/Outsource ใน `LedgerPage.tsx` สำหรับภาษีซื้อและ 50 ทวิ
   - เพิ่มปุ่ม Export ไฟล์ **RD Prep `.txt`** (คั่นด้วย `|`, UTF-8, CRLF, วันที่ พ.ศ. `DD/MM/YYYY`) สำหรับ ภ.ง.ด.3 และ ภ.ง.ด.53 ฝั่ง client 100% ใน `TaxCenterPage.tsx`
3. **Phase C — Full-Page Document Editor, Discount & VAT Inclusive/Exclusive (`3cfeb0b`)**
   - ยกเครื่อง `DocumentFormModal.tsx` เป็น **Full-Page Document Editor** พร้อม Sticky Save Bar, ปุ่มเครดิตเทอมด่วน, **ส่วนลดท้ายบิล (`บาท` / `%`)**, และโหมด **VAT 7% แยกนอก vs รวมใน** (ถอดฐานภาษี + คำนวณ WHT บนฐานก่อน VAT อัตโนมัติ)
4. **Phase D — Stock-Purchase Link & Dashboard Top 5 / Period Presets**
   - เชื่อมการรับสต็อกเข้า (`adjustStock`) กับการบันทึกรายจ่าย `ซื้อสินค้าเข้าคลัง (Stock Purchase)` และ Input VAT 7% เข้าสมุดบัญชีและรายงาน ภ.พ.30 แบบ Atomic ใน `ItemsPage.tsx`
   - เพิ่มการ์ด **Top 5 สินค้า/บริการขายดี & Top 5 ลูกค้ายอดขายสูงสุด** (`TopRankingsPanel.tsx`), ตัวกรองรายไตรมาส และปุ่มช่วงเวลาด่วน (`ทั้งหมด` / `เดือนนี้` / `ไตรมาสนี้` / `ปีนี้`) บน `DashboardPage.tsx`

## 2026-12-02 — Dependency security audit & CI fix (by Claude Code)

**บริบท:** ตรวจสอบความปลอดภัยของโค้ด `SoloNexOS` ทั้ง repo ตามคำขอของเจ้าของโปรเจกต์ (อ่าน Firestore rules, domain logic, CSV bridge, PromptPay QR generator, RBAC) แล้วอัปเกรด dependency ที่มีช่องโหว่

1. **`fix(ci): restore cross-platform lockfile entries dropped by prior vitest bump` (`8d26c4b`), `chore(deps): bump vitest to ^5.1.2 ...` (`9c212d7`)**
   - อัปเกรด `vitest` จาก `^3.0.5` → `^5.1.2` เพื่อแก้ช่องโหว่ Critical (`tinypool` prototype pollution → RCE) และ High (`@vitest/mocker`, `websocket-driver` ทาง `@firebase/database`)
   - **คงเวอร์ชัน `firebase` ไว้ที่ `^11.3.0` โดยตั้งใจ** — ลองอัปขึ้นไปถึง `13.4.0` (ล่าสุด ณ วันนั้น) แล้วแต่ `@grpc/grpc-js` ที่มีช่องโหว่ (High) ยังติดมาทุกเวอร์ชันของ `@firebase/firestore` ไม่มีเวอร์ชันไหนแก้ และ Firebase 13.x ไปเพิ่ม engine requirement เป็น Node `>=24.12.0` ซึ่งขัดกับ README ที่บอก Node 20+ ได้ จึงอัปขึ้นไปแลกมาคือพังข้อกำหนด Node โดยไม่ได้อะไรเพิ่ม เพราะ `@grpc/grpc-js` เป็น transport สำหรับ Node เท่านั้น ไม่ถูกรวมเข้า JS bundle ของเบราว์เซอร์จริง (ตรวจแล้วจาก `dist/assets/firebase-*.js` ที่ build ออกมา)
   - **บั๊กระหว่างทาง (เป็นบทเรียน):** การ bump ครั้งแรกลบ `package-lock.json` ทิ้งแล้วสร้างใหม่บน Windows ทำให้ lockfile เสีย — ขาด entry ของ Rollup เวอร์ชัน Linux ไป ไปชน npm bug ที่รู้จักกันอยู่แล้ว ([npm/cli#4828](https://github.com/npm/cli/issues/4828)) ทำให้ `npm ci` บน GitHub Actions (`ubuntu-latest`) หา `@rollup/rollup-linux-x64-gnu` ไม่เจอ แก้โดยกู้ lockfile เดิมกลับมาแล้วอัป `vitest` แบบ incremental (`npm install vitest@^5.1.2` ไม่ลบทั้งไฟล์) แทน — **บทเรียนสำหรับครั้งหน้า: ห้ามลบ `package-lock.json` ทิ้งทั้งไฟล์แล้วสร้างใหม่บนเครื่อง dev เพื่ออัปเกรด dependency เดียว ให้ใช้ `npm install <pkg>@<version>` แบบ incremental เท่านั้น เพื่อรักษา optional-dependency matrix ข้าม platform (Rollup/esbuild) ไว้**

2. **`ci: bump actions/checkout and actions/setup-node to v7` (`0b22f3c`)**
   - GitHub deprecate runtime Node 20 ของ Actions แล้ว ทำให้ `actions/checkout@v4` / `actions/setup-node@v4` เดิมถูกบังคับรันบน Node 24 พร้อม deprecation warning ทุก run — bump เป็น `v7` (checkout `v7.0.1`, setup-node `v7.2.0`) เพื่อรองรับ Node 24 runtime โดยตรง ไม่มี warning ค้างแล้ว

**ผลตรวจสอบโค้ดเพิ่มเติม (ยังไม่ได้แก้ เป็นข้อสังเกตสำหรับงานต่อไป):**
- `firestore.rules`: ตอนนี้ `allow delete` ของ `documents`/`ledger` ให้เจ้าของลบได้แม้สถานะ `Submitted`/`Paid` แล้ว (ตั้งใจไว้เพื่อ reset ข้อมูลตอนฝึกอบรม) — **ก่อนเอาไปใช้กับเงินจริงของลูกค้านอกห้องเรียน ควรล็อกให้ `delete` ได้เฉพาะสถานะ `Draft`** บังคับให้ใช้ปุ่ม Cancel (มีอยู่แล้ว เก็บ audit trail) แทน เพื่อไม่ให้ลบใบแจ้งหนี้ที่จ่ายแล้วแบบไม่เหลือร่องรอย
- Logic ทางธุรกิจ (oversell guard, เพดานยอดชำระ ฯลฯ) enforce ที่ client + field-shape validation ใน rules เท่านั้น เพราะไม่มี Cloud Functions (Spark Plan) — เป็น trade-off ที่ README ระบุ disclaimer ไว้แล้ว ไม่ใช่บั๊ก แต่ควรสื่อสารกับลูกค้าให้ชัดว่านี่คือ "trust the authenticated owner" model ไม่ใช่ tamper-proof ledger
- จุดอื่นที่ตรวจแล้วผ่าน: Firestore rules แยก `uid`/RBAC แน่นหนา, ป้องกัน CSV formula injection, ป้องกัน path traversal ใน doc ID, PromptPay QR ถูกต้องตามสเปก EMVCo, ไม่มี `dangerouslySetInnerHTML`/`eval` ที่ไหนเลย, test suite 39/39 ผ่าน

**สถานะ ณ ท้าย session นี้:** `npm audit` เหลือ 4 High ที่มาจากสายเดียวกัน (`@grpc/grpc-js` ใน `@firebase/firestore`) ซึ่งไม่กระทบแอปจริงตามที่อธิบายข้างต้น ไม่มี action ค้างที่ต้องทำต่อทันที CI เขียวครบทุกขั้นตอน (`Typecheck` → `Unit Tests` → `Spark Guard` → `Build`)
