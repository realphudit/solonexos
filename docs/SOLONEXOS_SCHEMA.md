# SoloNexOS Technical Schema & Architecture Reference

> **หลักการออกแบบ:** Clean-Room Adaptation จากสถาปัตยกรรม DocType & Ledger ของ **ERPNext (`frappe/erpnext`)** มาทำงานแบบ Serverless Client-Side 100% บน **Firebase Spark Plan (ฟรี ไม่ต้องผูกบัตรเครดิต)**

---

## 1. การเทียบสถาปัตยกรรม ERPNext → SoloNexOS

| แนวคิดใน ERPNext (Frappe/MariaDB) | แนวคิดใน `SoloNexOS` (Firebase Spark) | เหตุผลสำหรับผู้ประกอบการรายเดี่ยว |
| :--- | :--- | :--- |
| **DocType: Customer** | Collection: `customers` | เก็บฐานข้อมูลลูกค้า/ช่องทางขาย, เลขผู้เสียภาษี (สำหรับออกบิล B2B/หัก ณ ที่จ่าย) |
| **DocType: Item** | Collection: `items` | รองรับทั้ง `Service` (ซ่อนสต็อก) และ `Product` (ติดตาม `stock_qty` และ `reorder_point`) |
| **DocType: Quotation & Sales Invoice**<br>*(Submittable: Draft → Submitted → Paid / Cancelled)* | Collection: `documents` | คุมสถานะเอกสารห้ามแก้ย้อนหลังมั่ว: `Draft` (ยังไม่นับรายได้/ไม่ตัดสต็อก) → `Submitted` (นับเป็นลูกหนี้ค้างรับ + ตัดสต็อกด้วย Transaction) → `Paid` (รับเงินเข้าบัญชี) |
| **DocType: Payment Entry & GL/Expense** | Collection: `ledger` | บัญชีรายรับ-รายจ่ายรวม พร้อมยอดภาษีถูกหัก ณ ที่จ่าย (`wht_amount`) เพื่อสรุป P&L และส่งนักบัญชี |
| **DocType: Stock Ledger Entry** | Collection: `stock_ledger` | บันทึกความเคลื่อนไหวสต็อกแบบ Append-only (`IN` / `OUT`) ผ่าน Firestore `runTransaction` ป้องกันสต็อกเพี้ยน |
| **Company / Global Defaults** | Document: `settings/profile` | ตั้งค่าโหมดธุรกิจ (`service` / `retail`), ชื่อร้าน, เลขผู้เสียภาษี, อัตรา WHT เริ่มต้น, ที่อยู่บนหัวใบเสนอราคา |

---

## 2. ข้อกำหนดความปลอดภัยสำหรับ Firebase Spark Plan ฟรี (No Credit Card)

1. **ห้ามใช้ Firebase Cloud Functions:** เพราะบังคับอัปเกรดเป็น Blaze Plan (ผูกบัตร) → การตัดสต็อกและลงบัญชีทั้งหมดทำบน Client ผ่าน `runTransaction()` ของ Firestore Web SDK v11
2. **ไม่พึ่งพา Firebase Storage:** โปรเจกต์ใหม่มักบังคับ Blaze สำหรับ Storage → รูปโลโก้ร้านเก็บเป็น URL หรือ Base64 ขนาดเล็ก และเอกสารใบเสนอราคา/ใบเสร็จ PDF ใช้ **Client-Side `@media print` (CSS Print to PDF ฟอนต์ Sarabun)** ฟรีและคมชัด
3. **ห้ามใช้ Next.js (SSR):** ใช้ **Static SPA** (Classroom Lite: Single-file `index.html` + Tailwind/ESM CDN | Pro Consulting Stack: React + Vite + TypeScript + Tailwind + Firebase Hosting)

---

## 3. โครงสร้าง Cloud Firestore Data Model

ข้อมูลทั้งหมดของผู้ใช้แต่ละคนถูกแยกขาดใต้ Root Path **`users/{uid}/...`** เพื่อความปลอดภัยสูงสุด:

### 3.1 `users/{uid}/settings/profile`
```json
{
  "shopName": "KKN Solo Studio",
  "ownerName": "คุณต้น",
  "businessMode": "service",        // "service" | "retail"
  "taxId": "1409900123456",
  "address": "86 ถ.มิตรภาพ ต.ในเมือง อ.เมือง จ.ขอนแก่น 40000",
  "phone": "081-234-5678",
  "defaultWhtRate": 0.03,           // 0.03 สำหรับงานบริการนิติบุคคล, 0 สำหรับขายสินค้า
  "vatRegistered": false,
  "updatedAt": "2027-01-31T10:00:00Z"
}
```

### 3.2 `users/{uid}/customers/{customerId}`
```json
{
  "customer_id": "CUST-A01",
  "name": "บริษัท ขอนแก่น ฟู้ดเทค จำกัด",
  "customer_type": "B2B",           // "B2B" | "SME" | "Retail" | "Platform"
  "phone": "043-221-889",
  "email": "mkt@kknfoodtech.co.th",
  "province": "ขอนแก่น",
  "tax_id": "0405561001234",
  "notes": "ลูกค้าประจำรายเดือน หัก ณ ที่จ่าย 3%"
}
```

### 3.3 `users/{uid}/items/{itemId}`
```json
{
  "item_id": "SKU-02",
  "name": "แจ่วบองสมุนไพรคั่วสุก สูตรอีสานแท้ (กระปุกแก้ว)",
  "item_type": "Product",           // "Service" | "Product"
  "unit": "กระปุก",
  "selling_price": 150.0,
  "cost_price": 62.0,
  "opening_stock": 140,
  "current_stock": 30,
  "reorder_point": 40
}
```

### 3.4 `users/{uid}/documents/{docId}`
```json
{
  "doc_id": "INV-A2701-02",
  "doc_type": "INV",                // "QT" (Quotation) | "INV" (Sales Invoice)
  "date": "2027-01-04",
  "due_date": "2027-01-11",
  "customer_id": "CUST-A03",
  "customer_name": "หจก. อีสาน อะกริ โปรดักส์",
  "items": [
    {
      "item_id": "SRV-01",
      "item_name": "ออกแบบ Branding & Logo Package",
      "qty": 1,
      "unit_price": 15000.0,
      "cost_price": 3000.0,
      "line_total": 15000.0
    }
  ],
  "gross_amount": 15000.0,
  "wht_rate": 0.03,
  "wht_amount": 450.0,
  "net_receivable": 14550.0,
  "gp_fee": 0.0,
  "shipping_cost": 0.0,
  "ad_spend": 0.0,
  "status": "Submitted",            // "Draft" | "Submitted" | "Paid" | "Cancelled"
  "paid_date": "",
  "stock_deducted": false
}
```

### 3.5 `users/{uid}/ledger/{entryId}`
```json
{
  "entry_id": "LED-A2701-01",
  "date": "2027-01-03",
  "type": "INCOME",                 // "INCOME" | "EXPENSE"
  "category": "รายได้ค่าบริการ",
  "doc_ref": "INV-A2701-01",
  "customer_id": "CUST-A01",
  "description": "ดูแลคอนเทนต์และยิงแอดรายเดือน - บริษัท ขอนแก่น ฟู้ดเทค จำกัด",
  "amount": 10000.0,
  "wht_amount": 300.0,
  "status": "Paid",                 // "Paid" | "Submitted"
  "note": "รับชำระแล้ว 2027-01-09"
}
```

### 3.6 `users/{uid}/stock_ledger/{moveId}`
```json
{
  "move_id": "STK-2701-001",
  "date": "2027-01-02",
  "item_id": "SKU-01",
  "doc_ref": "ORD-B2701-01",
  "direction": "OUT",               // "IN" | "OUT"
  "qty_change": -60,
  "balance_after": 170,
  "note": "ตัดสต็อกอัตโนมัติเมื่อ Submit เอกสาร"
}
```

---

## 4. ข้อกำหนดมาตรฐาน 1-Click CSV Bridge (เชื่อม Google Sheets ช่วงเช้า → `SoloNexOS` ช่วงบ่าย)

ไฟล์ CSV ทุกไฟล์ต้องเข้ารหัส **UTF-8 with BOM (`utf-8-sig`)** เพื่อให้เปิดใน Excel ภาษาไทยไม่เพี้ยน และชื่อหัวคอลัมน์ (Row 1) **ต้องตรงตัวอักษรภาษาอังกฤษทุกคอลัมน์ดังนี้เท่านั้น**:

### 4.1 `customers.csv` (8 คอลัมน์)
| ชื่อคอลัมน์ | ชนิดข้อมูล | ค่าตัวอย่าง | คำอธิบาย |
| :--- | :--- | :--- | :--- |
| `customer_id` | String (PK) | `CUST-A01` | รหัสลูกค้าห้ามซ้ำ |
| `name` | String | `บริษัท ขอนแก่น ฟู้ดเทค จำกัด` | ชื่อลูกค้า/บริษัท/ช่องทาง |
| `customer_type` | Enum | `B2B` / `SME` / `Retail` / `Platform` | ประเภทลูกค้า |
| `phone` | String | `043-221-889` | เบอร์โทรติดต่อ |
| `email` | String | `mkt@kknfoodtech.co.th` | อีเมล |
| `province` | String | `ขอนแก่น` | จังหวัด |
| `tax_id` | String | `0405561001234` | เลขผู้เสียภาษี 13 หลัก (เว้นว่างได้) |
| `notes` | String | `หัก ณ ที่จ่าย 3%` | หมายเหตุเงื่อนไขการค้า |

### 4.2 `items.csv` (8 คอลัมน์)
| ชื่อคอลัมน์ | ชนิดข้อมูล | ค่าตัวอย่าง | คำอธิบาย |
| :--- | :--- | :--- | :--- |
| `item_id` | String (PK) | `SKU-02` หรือ `SRV-01` | รหัสสินค้า/บริการ |
| `name` | String | `แจ่วบองสมุนไพรคั่วสุก` | ชื่อสินค้า/บริการ |
| `item_type` | Enum | `Product` หรือ `Service` | กำหนดว่าต้องคุมสต็อกหรือไม่ |
| `unit` | String | `กระปุก` หรือ `แพ็กเกจ` | หน่วยนับ |
| `selling_price` | Number | `150.00` | ราคาขายต่อหน่วย (บาท) |
| `cost_price` | Number | `62.00` | ต้นทุน/COGS ต่อหน่วย (บาท) |
| `opening_stock` | Integer | `140` (ใส่ `0` ถ้าเป็น Service) | สต็อกตั้งต้น |
| `reorder_point` | Integer | `40` (ใส่ `0` ถ้าเป็น Service) | จุดแจ้งเตือนสั่งซื้อซ้ำ |

### 4.3 `ledger.csv` (11 คอลัมน์)
| ชื่อคอลัมน์ | ชนิดข้อมูล | ค่าตัวอย่าง | คำอธิบาย |
| :--- | :--- | :--- | :--- |
| `entry_id` | String (PK) | `LED-A2701-01` | รหัสรายการบัญชี |
| `date` | Date (`YYYY-MM-DD`) | `2027-01-03` | วันที่เกิดรายการ |
| `type` | Enum | `INCOME` หรือ `EXPENSE` | ประเภทรายรับ/รายจ่าย |
| `category` | String | `รายได้ค่าบริการ` | หมวดหมู่บัญชี |
| `doc_ref` | String | `INV-A2701-01` | เลขที่บิล/ใบเสร็จอ้างอิง |
| `customer_id` | String | `CUST-A01` (เว้นว่างได้สำหรับรายจ่าย) | รหัสลูกค้าอ้างอิง |
| `description` | String | `ดูแลคอนเทนต์รายเดือน...` | รายละเอียดรายการ |
| `amount` | Number | `10000.00` | จำนวนเงินรวม (บาท — ค่าบวกเสมอ) |
| `wht_amount` | Number | `300.00` | ยอดภาษีถูกหัก ณ ที่จ่าย (บาท) |
| `status` | Enum | `Paid` หรือ `Submitted` | สถานะรับ-จ่ายเงินจริง |
| `note` | String | `ค้างชำระ >15 วัน` | หมายเหตุ |

---

## 5. Firestore Security Rules มาตรฐาน (Strict `uid` Isolation)

- ห้ามใช้ `allow read, write: if true;` เด็ดขาด (เสี่ยงข้อมูลลูกค้าและบัญชีรั่วไหล)
- ใช้กฎที่อนุญาตให้เจ้าของบัญชีที่ล็อกอินด้วย Firebase Auth เท่านั้นที่เข้าถึง Path `users/{userId}/...` ของตนเองได้ (`request.auth != null && request.auth.uid == userId`) พร้อมตรวจสอบ Field พื้นฐานฝั่ง Server Rules
