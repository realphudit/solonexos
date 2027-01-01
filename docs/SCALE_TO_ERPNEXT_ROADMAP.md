# แผนการเติบโตของธุรกิจ: SoloNexOS → Multi-User SME → ERPNext v15

> เอกสารสถาปัตยกรรมและการขยายขอบเขต (Scale-Up Playbook) สำหรับผู้ประกอบการไทยที่เริ่มต้นด้วย **SoloNexOS** (ฟรี 100% บน Firebase Spark Plan) และเติบโตสู่ระดับองค์กรอย่างต่อเนื่องโดยไม่ต้องทิ้งข้อมูลเดิม

---

## ภาพรวมเส้นทางการเติบโต 3 ระยะ (3-Stage ERP Scaling Path)

| ระยะ | ขนาดธุรกิจ & รายได้ต่อปี | แพลตฟอร์มและค่าใช้จ่าย | ฟีเจอร์หลักที่ใช้งานได้ใน SoloNexOS |
| :--- | :--- | :--- | :--- |
| **Stage 1: Solo Foundation** | ผู้ประกอบการรายเดี่ยว 1–2 คน<br>รายได้ `0 – 1.8 ล้านบาท/ปี` | **SoloNexOS (LocalStorage / Firebase Spark Free)**<br>ค่า Infrastructure: **฿0/เดือน** (Zero Credit Card) | • `QT → INV → Partial → Paid / CN / Cancel`<br>• คุมสต็อก Append-only + PromptPay QR Offline A4<br>• เตือน VAT 1.8M, Overdue `due_date`, Low Stock, Order Margin |
| **Stage 2: Micro-SME Bridge** | เริ่มมีทีมงาน 2–10 คน หรือ **จด VAT 7%**<br>รายได้ `1.8M – 10 ล้านบาท/ปี` | **SoloNexOS (`orgs/{orgId}` + RBAC + Tax Center)** บน Spark Free หรือ **Spark → Firebase Blaze / Supabase (`StorageAdapter`)** | • Multi-User RBAC 4 บทบาท (`Owner`, `Accountant`, `Staff`, `Viewer`) บน `orgs/{orgId}` คุมสิทธิ์ระดับ Server ด้วย `firestore.rules`<br>• เอกสาร VAT 7% (แยกคำนวณ WHT จากฐานก่อน VAT)<br>• ศูนย์ภาษี **ภ.พ.30 (ภาษีขาย/ภาษีซื้อ)** + **50 ทวิ Tracker** + **ประมาณการ ภ.ง.ด.90/94** + **e-Tax JSON Bridge** |
| **Stage 3: SME Graduation** | องค์กรเต็มรูปแบบ 10–50+ คน<br>รายได้ `10M – 50M+ บาท/ปี` | **Self-Hosted / Cloud ERPNext v15 + `erpnext_thailand`**<br>(เชื่อมต่อ Double-Entry GL, FIFO Valuation, BOM, HR/Payroll เต็มรูปแบบ) | • กด **1-Click Export `ERPNext v15 Bundle (.zip)`** ในหน้า CSV Bridge<br>• ย้ายข้อมูลแบบ Cutover Opening Balances หรือ Full Historical Replay เข้า **ERPNext v15 Data Import** ภายใน ~2–4 ชั่วโมง |

---

## เมื่อไรควร Swap `StorageAdapter` หรือ Graduate สู่ ERPNext?

อย่า Over-Build ให้ผู้ประกอบการแบกต้นทุนซอฟต์แวร์ตั้งแต่ยังไม่จำเป็น — ให้ย้ายขั้นเมื่อเจอ **Hard Triggers** เหล่านี้เท่านั้น:

1. **ต้องการ Webhook แบบอัตโนมัติ (Shopee/TikTok/LINE OA/ตรวจสลิปธนาคาร API)** หรือต้องอัปโหลดไฟล์ PDF/สลิปขึ้น Cloud (`firebase/storage` + `Cloud Functions`) → อัปเกรด `Firebase Spark` เป็น **Blaze** หรือเขียน Adapter ตัวใหม่ `SupabaseAdapter implements StorageAdapter` ภายใต้สัญญาใน [src/services/storageAdapter.ts](https://github.com/realphudit/solonexos/blob/main/src/services/storageAdapter.ts) โดย **ไม่ต้องแก้ Domain Logic ใน `src/domain/*`**
2. **มีหลายคลังสินค้า (Multi-Warehouse), ผลิตสินค้าแบบ BOM หลายชั้น, Batch/Lot FEFO, หรือปิดงบการเงิน/Double-Entry GL เต็มรูปในองค์กร** → ใช้ **ERPNext v15 Bundle Exporter** ใน [src/domain/erpnextExporter.ts](https://github.com/realphudit/solonexos/blob/main/src/domain/erpnextExporter.ts) ย้ายขึ้น ERPNext v15 + โมดูลภาษีไทย (`erpnext_thailand`)

---

## ขั้นตอนการย้ายข้อมูลสู่ ERPNext v15 (Migration Runbook)

1. เตรียม Company และ Chart of Accounts (THB) ใน ERPNext v15 (แนะนำติดตั้ง `erpnext_thailand` หากต้องออกใบกำกับภาษี/ภ.พ.30/ภ.ง.ด.3/53 อัตโนมัติ)
2. ใน SoloNexOS ไปที่เมนู **1-Click CSV Bridge → ERPNext v15 Migration Bundle**
3. เลือกโหมด:
   - **Cutover Opening Balances (แนะนำ):** ส่งออก `00_IMPORT_GUIDE.txt` ถึง `06_sales_invoice.csv` นำเข้าเฉพาะ Master + สต็อกคงเหลือปัจจุบัน + บิลค้างรับ (`Submitted` / `Partial`) พร้อมตารางภาษี `taxes.*` สำหรับบิล VAT 7%
   - **Full Historical Replay:** เพิ่ม `07_payment_entry.csv` (กระทบยอด `paid_amount + WHT deductions === allocated_amount` ทั้งกรณี VAT 7% และนอกระบบ VAT) และ `08_journal_entry_opex.csv` (รายการบัญชีคู่สมดุล Dr = Cr ที่คัดแถวสังเคราะห์ออกแล้ว)
4. นำเข้าไฟล์ตามลำดับหมายเลข `01` → `08` ใน ERPNext Data Import Tool และเปิด **"Submit After Import"** สำหรับไฟล์ `05` ถึง `08`

---

## ขอบเขตสิทธิ์ Multi-User RBAC (`orgs/{orgId}` ใน `firestore.rules`)

| บทบาท | Settings / Team | Customers & Items / Stock | Documents (Draft/Submit) | Payment / CN / 50 ทวิ | Cancel Bill | Ledger OpEx / VAT ซื้อ | Tax Center Export |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `owner` | Full | Full | Full | Full | ✓ | Full | ✓ |
| `accountant` | — | Read | Read | ✓ | — | ✓ | ✓ |
| `staff` | — | ✓ | ✓ | ✓ (รับชำระ) | — | Read | — |
| `viewer` | — | Read | Read | — | — | Read | ✓ |

> **Spark Security Guarantee:** สิทธิ์ทั้งหมดถูกตรวจซ้ำฝั่ง Server บน `firestore.rules` ทุก Request และ `stock_ledger` ถูกล็อก `allow update: if false;` เพื่อป้องกันการแก้ไขประวัติสต็อกย้อนหลังครับ
