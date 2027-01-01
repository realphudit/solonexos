# SoloNexOS — Solo Operating System & Mini ERP

> **ระบบบริหารจัดการธุรกิจและมินิ ERP สำหรับผู้ประกอบการรายเดี่ยว (Solopreneur)**  
> สถาปัตยกรรม **Clean-Room** แรงบันดาลใจจากแนวคิด DocType, Submittable Document (`Draft → Submitted → Partial → Paid / CN / Cancelled`) และ Audit Ledger ของ **ERPNext** — พัฒนาใหม่ทั้งหมดด้วย TypeScript + React เพื่อรันฟรี 100% บน **Firebase Spark Plan (ไม่ต้องผูกบัตรเครดิต)**

| ลิงก์ด่วน (Quick Links) | รายละเอียด |
| :--- | :--- |
| **[เปิดใช้งาน SoloNexOS (Live Web App / PWA)](https://realphudit.github.io/solonexos/)** | ทดลอง Case A, Case B หรือใช้แท็บ **`ร้านของฉัน (ว่าง)`** ฟรีทันที |
| **[คู่มือการใช้งานฉบับเต็ม (Thai Docs Website)](https://realphudit.github.io/solonexos/docs/)** | เว็บคู่มือ VitePress ภาษาไทยพร้อมภาพหน้าจอจริง ค้นหาได้ ตั้งแต่ติดตั้งจนถึง AI Copilot |
| **[โครงการ DIPROM Solopreneur 2570 (ศภ.5 ขอนแก่น)](https://realphudit.github.io/solonexos/docs/about/team-and-consulting.html)** | หลักสูตรนำร่องรุ่นแรกของประเทศไทย (11–13 มกราคม 2570) & ทีมวิทยากรที่ปรึกษา |

### ไฮไลต์ล่าสุดสำหรับการฝึกอบรมและใช้งานจริง
- **3 พื้นที่ทำงานแยกขาด:** `Case A (บริการ)` · `Case B (ค้าขาย/สต็อก)` · **`ร้านของฉัน (ว่าง)`** พร้อมปุ่ม `Reset Demo` vs `ล้างข้อมูลร้านของฉัน`
- **สำรอง & กู้คืนทั้งระบบ (`.json` Snapshot):** Export/Import ข้อมูลทั้งร้านเป็นไฟล์เดียวในคลิกเดียวสำหรับย้ายเครื่อง
- **รองรับ 50 ทวิ ขาจ่าย (Outsource):** เปิดสวิตช์ในหน้า Settings เพื่อบันทึกและพิมพ์หนังสือรับรอง **50 ทวิ ขนาด A4** เมื่อจ้างฟรีแลนซ์/นิติบุคคล
- **ปุ่มลัด `คู่มือใช้งานฉบับเต็ม` ใน Sidebar:** เปิดเว็บคู่มือจากในแอปได้ทันที

---

## จุดเด่นสถาปัตยกรรม Dual-Edition

Repository นี้รวมทั้ง **Pro Consulting Stack** และ **Classroom Lite Edition** ไว้ครบในที่เดียว:

| Edition | เส้นทางไฟล์ | จุดประสงค์การใช้งาน |
| :--- | :--- | :--- |
| **Pro Stack (SPA)** | `src/` (Root) | React 18 + Vite + TypeScript + Tailwind CSS v3 + Firebase Web SDK v11 + Chart.js + PapaParse + Vitest พร้อมใช้ระดับ Production |
| **Classroom Lite** | [`classroom-lite/index.html`](classroom-lite/index.html) | เวอร์ชันไฟล์เดียว (Zero Build) เปิดใช้งานได้ทันทีในห้องอบรมหรือแจกผู้ประกอบการเริ่มต้น |
| **Seed Data (CSV)** | [`seed-data/`](seed-data) | ไฟล์ตัวอย่าง UTF-8 BOM (6 ไฟล์) สำหรับ Case A (`KKN Solo Studio` — บริการ) และ Case B (`Isan Craft & Snack` — ค้าปลีก/สต็อก) |
| **Documentation** | [`docs/`](docs) | [`SOLONEXOS_SCHEMA.md`](docs/SOLONEXOS_SCHEMA.md), [`FIREBASE_SETUP_5MIN.md`](docs/FIREBASE_SETUP_5MIN.md), [`ARCHITECTURE_PROMPT.md`](docs/ARCHITECTURE_PROMPT.md), [`SCALE_TO_ERPNEXT_ROADMAP.md`](docs/SCALE_TO_ERPNEXT_ROADMAP.md) |

---

## กฎเหล็ก Firebase Spark Plan (100% Free — No Credit Card)

1. **Client-Side Atomic Transactions Only:** ใช้ `runTransaction()` ของ Firestore Web SDK v11 ตัดสต็อกสินค้าและลงบัญชีฝั่ง Client (อ่านเอกสารให้ครบทุกบรรทัดก่อนเขียน — *All Reads Before Writes*) — **ไม่ใช้ Firebase Cloud Functions** (ซึ่งบังคับ Blaze Plan)
2. **Zero Cloud Storage Dependency:** ไม่ใช้ `firebase/storage` — การออกใบเสนอราคา / ใบแจ้งหนี้ / ใบเสร็จรับเงิน PDF ใช้ **`@media print` A4 ฟอนต์ Sarabun** ผ่าน Browser `Ctrl+P → Save as PDF` คมชัดและฟรี 100%
3. **Pure Static SPA:** Deploy ได้ฟรีบน Firebase Hosting หรือ GitHub Pages — ไม่ใช้ Next.js SSR
4. **Strict `uid` Isolation & Multi-User Org RBAC:** บังคับแยกข้อมูลรายบุคคลใต้ `users/{uid}/...` และรองรับทีมงานร่วมกันใต้ **`orgs/{orgId}/...` (4 บทบาท: `owner`, `accountant`, `staff`, `viewer`)** ตาม [`firestore.rules`](firestore.rules) พร้อม Field Validation และล็อก `stock_ledger` เป็น Append-only (`allow update: if false;`)

---

## โครงสร้างข้อมูล & ความสามารถ Phase 2 (ภายใต้ `users/{uid}/...` หรือ `orgs/{orgId}/...`)

1. `settings/profile` — ตั้งค่าร้านค้า, เลขผู้เสียภาษี 13 หลัก, **รหัสสาขา (`branchCode`)**, โหมดธุรกิจ (`service` / `retail`), **โหมด VAT 7%**, อัตรา WHT เริ่มต้น, บัญชีธนาคาร, **PromptPay ID** (สร้าง EMVCo QR บน A4 PDF แบบ Offline 100%) และรายชื่อสมาชิกทีม **RBAC**
2. `customers/{customerId}` — ลูกค้าและช่องทางขาย (`B2B`, `SME`, `Retail`, `Platform`) พร้อมรหัสสาขา
3. `items/{itemId}` — แพ็กเกจบริการ (`Service`) หรือสินค้าคุมสต็อก (`Product` พร้อม `current_stock` และ `reorder_point`)
4. `documents/{docId}` — เอกสารซื้อขาย `QT` / `INV` / **`CN` (ใบลดหนี้)** คุมสถานะ `Draft → Submitted → Partial (มัดจำ/งวด) → Paid / Cancelled` พร้อม **1-Click QT → INV**, **VAT 7% (แยกคำนวณ WHT จากฐานก่อน VAT)**, **Credit Note คืนสต็อก** และ **PromptPay QR + ประวัติรับชำระบนใบ A4**
5. `ledger/{entryId}` — สมุดบัญชีรายรับ-รายจ่าย (`INCOME` / `EXPENSE` + Input VAT ภาษีซื้อ), ยอดภาษีถูกหัก ณ ที่จ่าย (`wht_amount`) และบันทึกงวดรับชำระ / ใบลดหนี้อัตโนมัติ
6. `stock_ledger/{moveId}` — บัญชีเคลื่อนไหวสต็อกแบบ Append-only (`IN` / `OUT`) เพื่อ Audit Trail
7. **ศูนย์ภาษีไทย & e-Tax Bridge (`TaxCenterPage`):** สรุปรายงาน **ภ.พ.30 (ภาษีขาย–ภาษีซื้อ)** + Export `etax_summary.json`, ทะเบียนติดตามหนังสือรับรอง **50 ทวิ**, และโปรแกรมคำนวณเปรียบเทียบ **ภ.ง.ด.94 / ภ.ง.ด.90** (หักเหมา vs หักตามจริง) — ดูแผนขยายสู่ ERPNext v15 ได้ใน [`SCALE_TO_ERPNEXT_ROADMAP.md`](docs/SCALE_TO_ERPNEXT_ROADMAP.md)

### มาตรฐาน 1-Click CSV Bridge (ครบ 5 ตาราง · UTF-8 with BOM) & ERPNext v15 Migration Bundle
- **Import / Export หลัก (8 / 8 / 11 คอลัมน์):**
  - `customers.csv` (8 คอลัมน์): `customer_id, name, customer_type, phone, email, province, tax_id, notes`
  - `items.csv` (8 คอลัมน์): `item_id, name, item_type, unit, selling_price, cost_price, opening_stock, reorder_point`
  - `ledger.csv` (11 คอลัมน์): `entry_id, date, type, category, doc_ref, customer_id, description, amount, wht_amount, status, note`
- **Export สำหรับนักบัญชีเพิ่มเติม (2 ตาราง):**
  - `documents.csv` (18 คอลัมน์): ครบทั้ง `QT`, `INV`, `CN`, ยอด `paid_amount`, GP/Shipping/Ads และสถานะเอกสาร
  - `stock_ledger.csv` (8 คอลัมน์): บัญชีคุมสต็อกเข้า-ออกทั้งหมดสำหรับตรวจ Audit Trail
- **ERPNext v15 Migration Bundle (1-Click `.zip`):** ส่งออกชุดไฟล์ `00_IMPORT_GUIDE.txt` ถึง `08_journal_entry_opex.csv` รองรับทั้ง **Cutover Opening Balances** (`01_uom`, `02_customer`, `03_contact`, `04_item`, `05_stock_reconciliation`, `06_sales_invoice` ยอดค้าง) และ **Full Historical Replay** (เพิ่ม `07_payment_entry` พร้อมหัก WHT และ `08_journal_entry_opex` ลงบัญชีคู่สมดุล)

---

## Quickstart (รันบนเครื่องและทดสอบ)

ต้องมี Node.js 20+ (แนะนำ Node 22 LTS):

```bash
# 1. ติดตั้ง dependencies
npm install

# 2. รันโหมดพัฒนา (เปิด Demo Mode ได้ทันทีโดยไม่ต้องต่อ Firebase)
npm run dev

# 3. ตรวจสอบ TypeScript, Unit Tests, Spark Guardrails และ Build Production (PWA)
npm run typecheck
npm test
npm run check:spark
npm run build

# 4. สร้างไฟล์เดี่ยว Offline USB Kit (dist-offline/index.html — ฟีเจอร์ครบ P0+P1+P2)
npm run build:offline

# 5. รัน/สร้างเว็บคู่มือภาษาไทย VitePress (docs/)
npm run docs:dev        # ดูตัวอย่างคู่มือแบบ Live Reload
npm run docs:build      # สร้างเว็บคู่มือลง docs/.vitepress/dist
npm run build:pages     # รวม App (dist/) + Docs (dist/docs/) สำหรับ Deploy GitHub Pages
```

### Installable PWA & Offline USB Kit (สำหรับการฝึกอบรมและใช้งานจริง)
- **Installable PWA (`npm run build`):** มาพร้อม `manifest.webmanifest`, ไอคอนขนาด `192/512/maskable/apple-touch-icon` และ Service Worker (`sw.js`) แคช Application Shell อัตโนมัติ ทำให้ติดตั้งเป็นไอคอน Desktop/มือถือ (Windows, Mac, iOS, Android) และทำงานบน LocalStorage ได้แม้ไม่มีอินเทอร์เน็ต
- **Offline USB Single-File (`npm run build:offline`):** รวมทุกอย่างลงไฟล์เดียวที่ `dist-offline/index.html` สำหรับแจกใน USB Flash Drive เพื่อเปิด Demo Mode ได้ทันทีโดยไม่ต้องติดตั้งโปรแกรมหรือพึ่งอินเทอร์เน็ต (Firebase Cloud Auth ใช้ได้ผ่าน `http://localhost` / Hosting)

### ชุดข้อมูล Demo ในตัวแอป (Reconciled Seed Cases)
- **Case A — KKN Solo Studio (`service`):** 12 บิล (118,500 บาทรับรู้, ไม่นับ `Draft` `INV-A2701-12` 18,000 บาท), WHT 3,060 บาท, เงินสดรับสุทธิ 82,945 บาท, OpEx 24,900 บาท, กำไรสุทธิเกณฑ์คงค้าง 93,600 บาท, แจ้งเตือนบิลค้าง >15 วัน 2 บิล (21,500 บาท)
- **Case B — Isan Craft & Snack (`retail`):** 15 ออเดอร์, Gross Sales 144,630 บาท (ประมาณการทั้งปี 1,735,560 บาท — เฝ้าระวังใกล้เกณฑ์ VAT 1.8 ล้านบาท), หัก GP/ส่ง/แอดเหลือ Net Revenue 117,037 บาท, COGS 66,930 บาท, OpEx 20,000 บาท, กำไรสุทธิ 30,107 บาท, แจ้งเตือน Low Stock (`SKU-02`, `SKU-04`) และออเดอร์ขาดทุน (`ORD-B2701-05`, `ORD-B2701-13`)

---

## การเชื่อมต่อและ Deploy ขึ้น Firebase Hosting Spark Plan (ฟรี)

1. สร้างโปรเจกต์ Firebase (Spark Plan ฟรีไม่ต้องผูกบัตร) และเปิดใช้ **Authentication (Email/Password & Google)** + **Cloud Firestore**
2. นำ [`firestore.rules`](firestore.rules) ไปวางใน Firestore Rules (หรือรัน `firebase deploy --only firestore:rules`)
3. เลือกเชื่อมต่อได้ 2 วิธี:
   - **แบบพัฒนา/Deploy:** คัดลอก `.env.example` เป็น `.env` แล้วใส่ค่า `VITE_FIREBASE_*` จากนั้นรัน `npm run build` และ `firebase deploy`
   - **แบบวางผ่านหน้าเว็บ:** เปิดเมนู **ตั้งค่า & Firebase Spark** ในแอปแล้ววาง `firebaseConfig` เพื่อเข้าสู่ระบบและอัปโหลด Seed ทดสอบทันที

---

## สิทธิ์การใช้งานและข้อจำกัดความรับผิดชอบ

- **License / IP:** Proprietary / Private Repository — All Rights Reserved (SoloNexOS). สามารถเปลี่ยนเป็น Open-Source License (เช่น MIT) ได้ภายหลังเมื่อเปิดเป็น Public Repository
- **หมายเหตุ (Human-in-the-Loop):** ข้อมูลการคำนวณภาษี ภ.ง.ด. / ภาษีหัก ณ ที่จ่าย / เกณฑ์ VAT 1.8 ล้านบาทในระบบ SoloNexOS เป็นเพียงการประมาณการเบื้องต้นเพื่อช่วยตัดสินใจทางธุรกิจ ไม่ถือเป็นคำปรึกษาทางกฎหมายหรือภาษี โปรดตรวจสอบกับนักบัญชีหรือกรมสรรพากรทุกครั้งก่อนยื่นแบบ
