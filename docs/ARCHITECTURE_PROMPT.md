# SoloNexOS Architecture & Master Prompts (ปรับแต่ง Lite & ต่อยอด Pro Stack)

> **วัตถุประสงค์:** ชุด Master Prompt ภาษาไทย/อังกฤษสำหรับให้ผู้เรียนใช้กับ **Google AI Studio / Gemini (ฟรี)** หรือ **Antigravity** เพื่อปรับแต่ง **`SoloNexOS` Classroom Lite (`index.html`)** ให้เข้ากับธุรกิจเฉพาะทางของตนเอง หรือต่อยอดเป็นระบบ **Pro Stack (`React + Vite + TypeScript + Tailwind + Firebase Spark`)** ในช่วง In-depth Consulting (8 ราย)

---

## 1. ภาพรวมสถาปัตยกรรม Clean-Room: จาก ERPNext Logic สู่ SoloNexOS (Firebase Spark)

`SoloNexOS` ถอดแนวคิดการจัดการเอกสารและบัญชี (**Clean-Room Design**) จากโครงสร้าง **DocType** ของระบบ ERP Open-Source (`frappe/erpnext`) มาออกแบบใหม่ทั้งหมด 100% ให้ทำงานบน **Firebase Spark Plan ฟรี (ไม่ต้องผูกบัตรเครดิต)** ฝั่ง Client-Side โดยไม่ต้องพึ่งเซิร์ฟเวอร์ Python/MariaDB:

| แนวคิด DocType (ERPNext Logic) | โครงสร้างใน `SoloNexOS` (Firestore Path) | บทบาทและกฎธุรกิจ (Business Logic) |
| :--- | :--- | :--- |
| **Company / Global Defaults** | `users/{uid}/settings/profile` | กำหนด `businessMode` (`service` หรือ `retail`), อัตรา WHT เริ่มต้น (3%), เลขผู้เสียภาษี, ที่อยู่หัวเอกสาร |
| **Customer** | `users/{uid}/customers/{customerId}` | ฐานข้อมูลลูกค้า/ช่องทางขาย (`B2B`, `SME`, `Retail`, `Platform`), จังหวัด และเลขผู้เสียภาษี 13 หลัก |
| **Item** | `users/{uid}/items/{itemId}` | รองรับทั้ง `Service` (ซ่อนสต็อก) และ `Product` (ติดตาม `current_stock` และ `reorder_point`) |
| **Quotation / Sales Invoice** *(Submittable)* | `users/{uid}/documents/{docId}` | วงจรสถานะ **`Draft → Submitted → Paid / Cancelled`**; `Draft` ไม่นับรายได้/ไม่ตัดสต็อก, รองรับ **1-Click `QT → INV`** |
| **Payment Entry / GL Ledger** | `users/{uid}/ledger/{entryId}` | บันทึกรายรับ-รายจ่าย (`INCOME` / `EXPENSE`) พร้อม `wht_amount` เพื่อสรุป P&L และเกณฑ์ VAT 1.8 ล้านบาท |
| **Stock Ledger Entry** *(Append-only)* | `users/{uid}/stock_ledger/{moveId}` | บันทึกประวัติสต็อกเข้า-ออก (`IN` / `OUT`) ผ่าน **`runTransaction()`** ป้องกันข้อมูลสต็อกคลาดเคลื่อน |

### กฎเหล็กทางเทคนิค (Strict Firebase Spark Guardrails)
1. **ห้ามใช้ Firebase Cloud Functions และ Firebase Storage เด็ดขาด** (ป้องกันระบบบังคับอัปเกรดเป็น Blaze Plan / ผูกบัตรเครดิต)
2. **ห้ามใช้ Next.js (SSR)** — ใช้ Static SPA เท่านั้น (รันฟรีบน Firebase Hosting หรือเปิดไฟล์บน Browser)
3. **การตัดสต็อกและบันทึก Ledger แบบ Atomic:** ใช้ Client-Side **`runTransaction()`** ใน Firestore Web SDK v11
4. **การออกใบเสนอราคา / ใบแจ้งหนี้ PDF ภาษาไทย:** ใช้ **`@media print` + Google Font `Sarabun`** จาก Browser โดยตรง (ไม่สร้างไฟล์บน Server)
5. **ความปลอดภัยข้อมูล (Strict `uid` Isolation):** ข้อมูลทั้งหมดต้องอยู่ใต้ `users/{uid}/...` และตรวจสิทธิ์ `request.auth != null && request.auth.uid == userId` ใน `firestore.rules` (ห้ามเปิดกฎสาธารณะใน Production)
6. **Human-in-the-Loop:** แสดง Footer Disclaimer และให้มนุษย์ตรวจสอบความถูกต้องของภาษี/ตัวเลขก่อนนำไปใช้ทางบัญชีจริงทุกครั้ง

---

## 2. Prompt 1: ปรับแต่ง `SoloNexOS` Classroom Lite (`index.html`) ด้วย Google AI Studio / Gemini ฟรี

**วิธีใช้:** เปิดไฟล์ `SoloNexOS_Starter/index.html` คัดลอกโค้ดหรืออัปโหลดไฟล์เข้า **Google AI Studio / Gemini (ฟรี)** แล้ววาง Prompt ด้านล่างนี้พร้อมกรอกรายละเอียดในส่วน `[ข้อมูลธุรกิจของคุณ]` เพื่อให้ AI ช่วยปรับแต่งฟีเจอร์เพิ่มเติมโดยไม่ทำลายโครงสร้างเดิม

=== 📋 [COPY BLOCK START: Prompt 1 - ปรับแต่ง SoloNexOS Lite (index.html)] ===
คุณคือ Senior Full-Stack Web Architect ผู้เชี่ยวชาญด้านระบบบัญชีและ ERP ขนาดเล็กสำหรับผู้ประกอบการรายเดี่ยว (Solopreneur) ในประเทศไทย

ภารกิจ: ช่วยปรับปรุงและต่อยอดไฟล์ Single-File Web App `index.html` (`SoloNexOS` Classroom Lite) ที่แนบมานี้ให้เหมาะกับธุรกิจของฉัน โดยต้องรักษากฎเหล็กทางเทคนิคทั้งหมดไว้อย่างเคร่งครัด

[ข้อมูลธุรกิจของคุณ — แก้ไขช่องนี้ก่อนกดส่ง]
- ชื่อกิจการ / ประเภทธุรกิจ: [เช่น ร้านเบเกอรี่โฮมเมด / สตูดิโอรับถ่ายภาพ / ช่างซ่อมแอร์ / ร้านขายอุปกรณ์เกษตร]
- โหมดธุรกิจหลัก: [เลือก "service" หรือ "retail"]
- ฟีเจอร์หรือช่องข้อมูลที่ต้องการเพิ่ม:
  1. [เช่น เพิ่มช่อง "วันนัดส่งมอบงาน / วันหมดอายุสินค้า" ในหน้าสร้างเอกสาร]
  2. [เช่น เพิ่มการ์ดสรุปยอดขายแยกตามช่องทาง LINE OA / TikTok / หน้าร้าน]
  3. [เช่น ปรับหัวใบเสนอราคาให้แสดงช่องทางโอนเงิน PromptPay QR / เลขบัญชีร้าน]
- เกณฑ์แจ้งเตือน (Alert) ที่ต้องการเพิ่ม: [เช่น แจ้งเตือนสินค้าใกล้หมดอายุ หรือลูกค้าที่ยังไม่มัดจำ 50%]

ข้อกำหนดทางเทคนิคที่ห้ามละเมิด (Strict Constraints):
1. รักษาความเป็น Single-File HTML ที่เปิดรันได้ทันทีโดยไม่ต้องติดตั้ง Node.js ใช้เฉพาะ CDN ที่มีอยู่เดิม (Tailwind CSS CDN, Google Font Sarabun, Lucide Icons, Chart.js, PapaParse, Firebase Web SDK v11 ESM)
2. ห้ามใช้ Firebase Cloud Functions, ห้ามใช้ Firebase Storage, และห้ามสร้าง backend server แยก
3. ต้องทำงานได้ครบทั้ง 2 โหมดเหมือนเดิม:
   - Demo / LocalStorage Mode (โหลด Case A / Case B และบันทึกข้อมูลลง LocalStorage)
   - Firebase Spark Live Mode (อ่าน-เขียนใต้ path `users/${uid}/settings`, `customers`, `items`, `documents`, `ledger`, `stock_ledger` และตัดสต็อกด้วย `runTransaction()`)
4. รักษาโครงสร้าง CSV Bridge 1-Click Import/Export ให้รองรับ UTF-8 BOM และหัวคอลัมน์ตรงตามเดิม (`customers`: 8 คอลัมน์, `items`: 8 คอลัมน์, `ledger`: 11 คอลัมน์)
5. รักษาระบบ `@media print` สำหรับพิมพ์ PDF ภาษาไทยฟอนต์ Sarabun และคงข้อความ Footer Disclaimer ด้านล่างสุดของแอปและในใบพิมพ์ไว้เสมอ:
   "หมายเหตุ: ข้อมูลจำลองเพื่อการฝึกอบรม | ผลลัพธ์ทั้งหมดต้องได้รับการตรวจสอบและอนุมัติโดยมนุษย์ (Human-in-the-Loop) ก่อนนำไปใช้จริง"
6. ให้ส่งมอบโค้ด `index.html` ฉบับสมบูรณ์ที่ปรับปรุงแล้ว พร้อมสรุปจุดที่แก้ไขเป็นข้อๆ (ภาษาไทย) และตรวจสอบให้แน่ใจว่าไม่มี JavaScript syntax error
=== 📋 [COPY BLOCK END] ===

---

## 3. Prompt 2: สร้างโปรเจกต์ Pro Stack เต็มรูปแบบ (React + Vite + TypeScript + Firebase Spark)

**วิธีใช้:** ใช้ใน **Antigravity**, **Google AI Studio**, หรือเครื่องมือเขียนโค้ด AI ในช่วง **In-depth Consulting (8 ราย)** เพื่อยกระดับจากไฟล์เดี่ยว `index.html` เป็นโปรเจกต์ TypeScript แบบโมดูลที่ดูแลระยะยาวและ Deploy ขึ้น **Firebase Hosting (Spark Plan ฟรี)** ได้อย่างเป็นระบบ

=== 📋 [COPY BLOCK START: Prompt 2 - สร้างโปรเจกต์ Pro Stack (React + Vite + TypeScript + Tailwind + Firebase Spark)] ===
Act as a Principal Frontend & Cloud Architect specializing in Clean-Room ERPNext-inspired systems for Thai Solopreneurs.

Build a production-grade, modular Static SPA project using the **Pro Stack**:
- **Frontend:** React 18 + Vite + TypeScript + Tailwind CSS (with Google Font `Sarabun`)
- **UI & Charts:** `lucide-react` + `chart.js` / `react-chartjs-2` + `papaparse` (with `@types/papaparse`)
- **Backend (100% Free Spark Plan):** Firebase Web SDK v11 (`firebase/app`, `firebase/auth`, `firebase/firestore`) + Firebase Hosting

### Business Context to Customize
- Business Name & Owner: [Specify business name & owner]
- Business Mode (`service` | `retail`): [Specify mode]
- Specific Thai Workflows Needed: [e.g., 3% WHT certificate tracking, 1.8M THB VAT threshold meter, PromptPay invoice print, multi-channel GP/Shipping/Ad deduction tracking]

### Clean-Room ERPNext Architecture & Firestore Data Model
All data MUST be isolated under `users/{uid}/...` with strict `firestore.rules` (`request.auth != null && request.auth.uid == userId` — NEVER use open public rules):
1. `users/{uid}/settings/profile`: `shopName`, `ownerName`, `businessMode` (`"service" | "retail"`), `taxId`, `address`, `phone`, `defaultWhtRate`, `vatRegistered`, `updatedAt`
2. `users/{uid}/customers/{customerId}`: `customer_id`, `name`, `customer_type` (`"B2B" | "SME" | "Retail" | "Platform"`), `phone`, `email`, `province`, `tax_id`, `notes`
3. `users/{uid}/items/{itemId}`: `item_id`, `name`, `item_type` (`"Service" | "Product"`), `unit`, `selling_price`, `cost_price`, `opening_stock`, `current_stock`, `reorder_point`
4. `users/{uid}/documents/{docId}`: `doc_id`, `doc_type` (`"QT" | "INV"`), `date`, `due_date`, `customer_id`, `customer_name`, `items[]`, `gross_amount`, `wht_rate`, `wht_amount`, `net_receivable`, `gp_fee`, `shipping_cost`, `ad_spend`, `status` (`"Draft" | "Submitted" | "Paid" | "Cancelled"`), `paid_date`, `stock_deducted`
5. `users/{uid}/ledger/{entryId}`: `entry_id`, `date`, `type` (`"INCOME" | "EXPENSE"`), `category`, `doc_ref`, `customer_id`, `description`, `amount`, `wht_amount`, `status` (`"Paid" | "Submitted"`), `note`
6. `users/{uid}/stock_ledger/{moveId}`: `move_id`, `date`, `item_id`, `doc_ref`, `direction` (`"IN" | "OUT"`), `qty_change`, `balance_after`, `note`

### Mandatory Functional Requirements
1. **Dual Mode Support:** LocalStorage Demo Mode (with pre-seeded Case A Service & Case B Retail datasets) AND Firebase Spark Live Mode (Google Sign-In + Firestore sync).
2. **Mode-Aware UI:** Hide stock/ROP columns in `service` mode; show `current_stock` vs `reorder_point` alerts in `retail` mode.
3. **Submittable Document Lifecycle & Atomic Stock Transaction:**
   - Support `Draft -> Submitted -> Paid / Cancelled` and **1-Click `QT -> INV`** conversion.
   - When submitting an `INV` in `retail` mode, execute Firestore **`runTransaction()`** (all reads before writes) to verify stock, decrement `current_stock`, append an `OUT` record in `stock_ledger`, set `stock_deducted: true`, and create the corresponding `ledger` entry atomically.
4. **Dashboard & Alerts:** KPI cards (Recognized Revenue, Total Expenses, Net Profit, AR + WHT 3% or VAT 1.8M Progress Meter), Chart.js visualization, and Actionable Alert Panel (Overdue > 15 days, Low Stock `<= reorder_point`, Negative-Margin Orders).
5. **1-Click CSV Bridge (UTF-8 BOM):** Import/Export `customers.csv` (8 cols), `items.csv` (8 cols), and `ledger.csv` (11 cols) via PapaParse with strict header validation and Firestore `writeBatch`.
6. **Thai A4 PDF Print:** Clean `@media print` layout using `Sarabun` font showing company header, Tax ID, itemized table, WHT 3% deduction, net amount, and signature block.
7. **Strict Free-Tier Guardrails:**
   - DO NOT use Firebase Cloud Functions, Firebase Storage, or Next.js SSR.
   - Include a mandatory Human-in-the-Loop footer disclaimer on screen and print views:
     `"หมายเหตุ: ข้อมูลจำลองเพื่อการฝึกอบรม | ผลลัพธ์ทั้งหมดต้องได้รับการตรวจสอบและอนุมัติโดยมนุษย์ (Human-in-the-Loop) ก่อนนำไปใช้จริง"`

### Output Format
Provide:
1. Complete directory tree (`src/types/`, `src/services/`, `src/hooks/`, `src/components/`, `src/pages/`, `firestore.rules`, `firebase.json`)
2. Full TypeScript source code for every core file (no `// TODO` placeholders)
3. Step-by-step setup & Firebase Hosting deploy commands (`npm install`, `npm run build`, `firebase deploy --only hosting,firestore:rules`) ready for pilot testing under human review.
=== 📋 [COPY BLOCK END] ===

---

## 4. Prompt 3 (เสริม): ตรวจทานความปลอดภัยและความถูกต้องทางบัญชี (Security & Logic Audit)

ใช้หลังให้ AI แก้ไขโค้ดทุกครั้ง เพื่อให้ AI อีกครั้งหนึ่งช่วยตรวจหาจุดเสี่ยงก่อนนำไปทดสอบ Pilot:

=== 📋 [COPY BLOCK START: Prompt 3 - ตรวจทานความปลอดภัยและสูตรคำนวณก่อนทดสอบ Pilot] ===
ช่วยตรวจสอบโค้ดแอป `SoloNexOS` และไฟล์ `firestore.rules` ที่แนบมานี้ ตามรายการตรวจสอบ 6 ข้อต่อไปนี้ (ตอบเป็นตาราง ผ่าน/ต้องแก้ พร้อมระบุบรรทัดและวิธีแก้):

1. **Firebase Spark Compliance:** มีการเรียกใช้ Cloud Functions, Firebase Storage หรือบริการที่บังคับ Blaze Plan หรือไม่?
2. **Firestore Security Rules:** ทุก Collection (`settings`, `customers`, `items`, `documents`, `ledger`, `stock_ledger`) ถูกจำกัดสิทธิ์ด้วย `request.auth != null && request.auth.uid == userId` และไม่มีกฎเปิดสาธารณะใช่หรือไม่?
3. **Atomic Transaction (`runTransaction`):** การตัดสต็อกเมื่อ Submit เอกสารอ่านค่า (`transaction.get`) ครบก่อนเขียน (`transaction.update/set`) และป้องกันสต็อกติดลบหรือไม่?
4. **Revenue Recognition & Tax Logic:** เอกสารสถานะ `Draft` ถูกกันออกจากการนับรายได้แล้วหรือไม่? การคำนวณ WHT 3% และเกณฑ์ยอดขายสะสมเทียบ 1.8 ล้านบาท/ปี ถูกต้องหรือไม่?
5. **CSV UTF-8 BOM & Schema:** การ Import/Export รองรับภาษาไทย (`\uFEFF`) และตรวจสอบชื่อคอลัมน์ครบ 8 / 8 / 11 คอลัมน์ตรงตามมาตรฐานหรือไม่?
6. **Human-in-the-Loop Disclaimer:** มีข้อความแจ้งเตือนผู้ใช้งานตรวจสอบผลลัพธ์ก่อนนำไปใช้จริงทั้งบนหน้าจอและหน้าพิมพ์ PDF แล้วหรือไม่?
=== 📋 [COPY BLOCK END] ===

---

> หมายเหตุ: ข้อมูลจำลองเพื่อการฝึกอบรม | ผลลัพธ์ทั้งหมดต้องได้รับการตรวจสอบและอนุมัติโดยมนุษย์ (Human-in-the-Loop) ก่อนนำไปใช้จริง
