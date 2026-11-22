# คู่มือเปิดระบบ Firebase Spark ฟรีใน 5 นาที (สำหรับ `SoloNexOS`)

> **เป้าหมาย:** เชื่อมต่อเว็บแอป **`SoloNexOS`** (`index.html`) เข้ากับฐานข้อมูล **Cloud Firestore** และ **Google Sign-In** บน **Firebase Spark Plan (แผนฟรีตลอดชีพ — ไม่ต้องกรอกบัตรเครดิต)** เพื่อสำรองข้อมูลบนคลาวด์และซิงก์ข้ามอุปกรณ์ระหว่างมือถือกับคอมพิวเตอร์  
> **ข้อกำหนดสถาปัตยกรรมฟรี 100%:** ชุดระบบนี้ออกแบบให้ทำงานฝั่ง Client ล้วน **ไม่ใช้ Firebase Cloud Functions** และ **ไม่ใช้ Firebase Storage** เพื่อหลีกเลี่ยงเงื่อนไขการอัปเกรดเป็น Blaze Plan (ผูกบัตรเครดิต)

---

## สิ่งที่ต้องเตรียมก่อนเริ่ม (1 นาที)
1. บัญชี **Google Account** (Gmail) ที่ใช้งานได้ปกติ
2. ไฟล์ในโฟลเดอร์ `SoloNexOS_Starter/` ได้แก่ `index.html` และ `firestore.rules`
3. โปรแกรมเว็บเซิร์ฟเวอร์จำลองบนเครื่องสำหรับเปิด `index.html` เมื่อต้องการใช้ **Google Sign-In** (เช่น ส่วนเสริม **Live Server** ใน VS Code หรือคำสั่ง `python -m http.server 8080`)
   > *หมายเหตุ:* หากเปิดเพียง **โหมดทดลอง (LocalStorage Demo Mode)** สามารถดับเบิลคลิกเปิดไฟล์ `index.html` บนเบราว์เซอร์ได้ทันที แต่หากต้องการ **ล็อกอิน Google Sign-In เชื่อม Firebase จริง** เบราว์เซอร์กำหนดให้เปิดผ่าน `http://localhost` หรือ `https://` เท่านั้น (โปรโตคอล `file://` จะไม่สามารถเปิดหน้าต่าง Google Sign-In ได้)

---

## ขั้นตอนที่ 1: สร้างโปรเจกต์ Firebase (Spark Plan ฟรี ไม่ต้องผูกบัตร) — *1 นาที*

1. เปิดเว็บเบราว์เซอร์ไปที่ [Firebase Console](https://console.firebase.google.com/) และล็อกอินด้วยบัญชี Google ของคุณ
2. คลิก **Create a project** (หรือ **Add project**)
3. ตั้งชื่อโปรเจกต์ เช่น `solonexos-myshop` (ระบบจะสร้าง Project ID อัตโนมัติ) แล้วกด **Continue**
4. หน้า **Google Analytics for your Firebase project**: แนะนำให้ **ปิดสวิตช์ (Disable)** เพื่อให้สร้างโปรเจกต์ได้เร็วขึ้นและไม่ต้องตั้งค่าเพิ่ม แล้วกด **Create project**
5. รอประมาณ 15–30 วินาที เมื่อเสร็จแล้วกด **Continue**
6. **จุดตรวจสอบสำคัญ:** สังเกตที่มุมซ้ายล่างของหน้า Console ต้องแสดงป้ายคำว่า **`Spark (No-cost)`** — **ห้ามกดปุ่ม Upgrade** และไม่ต้องกรอกข้อมูลบัตรเครดิตใดๆ

---

## ขั้นตอนที่ 2: เปิดใช้งาน Authentication (Google Sign-In) และ Authorized Domains — *1 นาที*

1. ที่เมนูด้านซ้าย กดเลือก **Build → Authentication**
2. กดปุ่ม **Get started**
3. ในแท็บ **Sign-in method** เลือกผู้ให้บริการ **Google**
4. เปิดสวิตช์ **Enable**
5. ช่อง **Project support email** เลือกอีเมล Google ของคุณ จากนั้นกด **Save**
6. *(สำคัญมากสำหรับการรันทดสอบและขึ้นเว็บ)* ไปที่แท็บ **Settings → Authorized domains** ด้านบน
   - ตรวจสอบให้แน่ใจว่ามีโดเมน `localhost` และ `127.0.0.1` อยู่ในรายการแล้ว (ปกติระบบจะใส่ `localhost` ให้อัตโนมัติ หากขาดให้กด **Add domain** เพิ่มเข้าไป)
   - หากในอนาคตนำขึ้น Firebase Hosting หรือโดเมนร้านค้าจริง ให้กลับมาเพิ่มโดเมนนั้นในหน้านี้ด้วย (เช่น `solonexos-myshop.web.app`)

---

## ขั้นตอนที่ 3: สร้างฐานข้อมูล Cloud Firestore (Production Mode) — *1 นาที*

1. ที่เมนูด้านซ้าย กดเลือก **Build → Firestore Database**
2. กดปุ่ม **Create database**
3. หน้า **Name & Location**: เลือก Location เป็น **`asia-southeast1` (Singapore)** เพื่อให้เชื่อมต่อจากประเทศไทยได้เร็วที่สุด แล้วกด **Next**
4. หน้า **Security Rules**: **บังคับเลือก `Start in production mode`** แล้วกด **Create**
   > **คำเตือนความปลอดภัย:** ห้ามเลือก Test Mode หรือเปิดกฎสาธารณะที่ให้ใครก็ได้อ่าน/เขียนข้อมูลลูกค้าและบัญชีของร้านค้า

---

## ขั้นตอนที่ 4: คัดลอก `firestore.rules` ไป Publish — *1 นาที*

1. ในหน้า **Cloud Firestore** ให้คลิกไปที่แท็บ **Rules** ด้านบน
2. เปิดไฟล์ `firestore.rules` ที่อยู่ในโฟลเดอร์ `SoloNexOS_Starter/` ด้วย Notepad หรือ VS Code แล้วคัดลอกโค้ดทั้งหมด
3. นำไปวางทับโค้ดเดิมในช่องแก้ไข Rules บนหน้าเว็บ Firebase Console
   - ตรวจสอบว่ากฎขังสิทธิ์ทุก Collection (`settings`, `customers`, `items`, `documents`, `ledger`, `stock_ledger`) ไว้ใต้ `match /users/{userId}` ด้วยเงื่อนไข **`request.auth != null && request.auth.uid == userId`** เรียบร้อยแล้ว
4. กดปุ่ม **Publish** มุมขวาบน รอจนขึ้นข้อความยืนยันว่าเผยแพร่กฎแล้ว

---

## ขั้นตอนที่ 5: คัดลอก `firebaseConfig` มาเชื่อมต่อใน `SoloNexOS` — *1 นาที*

1. คลิกไอคอนรูปเฟือง ⚙️ (**Project Overview → Project settings**) ที่มุมซ้ายบน
2. เลื่อนลงมาที่หัวข้อ **Your apps** แล้วคลิกไอคอนเว็บ **`</>`**
3. ตั้งชื่อ App nickname เช่น `solonexos-web` (**ไม่ต้องติ๊ก** Firebase Hosting ในขั้นตอนนี้ก็ได้) แล้วกด **Register app**
4. ในกรอบโค้ด SDK ที่ปรากฏขึ้น ให้คัดลอกเฉพาะบล็อก **`firebaseConfig`** (ตั้งแต่ `{` จนถึง `}`) เช่น:
   ```json
   {
     "apiKey": "AIzaSy...",
     "authDomain": "solonexos-myshop.firebaseapp.com",
     "projectId": "solonexos-myshop",
     "storageBucket": "solonexos-myshop.firebasestorage.app",
     "messagingSenderId": "123456789012",
     "appId": "1:123456789012:web:abcdef123456"
   }
   ```
5. เปิดไฟล์ `SoloNexOS_Starter/index.html` ผ่าน Local Web Server (เปิด Terminal ในโฟลเดอร์ `SoloNexOS_Starter` แล้วรัน `python -m http.server 8080` จากนั้นเปิด `http://localhost:8080` บนเบราว์เซอร์)
6. ในแอป `SoloNexOS` ไปที่เมนู **ตั้งค่า (Settings)** → วาง `firebaseConfig` ลงในช่องตั้งค่า Firebase → กด **บันทึก Config & เชื่อมต่อ**
7. กดปุ่ม **เข้าสู่ระบบด้วย Google** → เลือกบัญชี Google ของคุณ → เมื่อสถานะเปลี่ยนเป็น **Live Mode (เชื่อมต่อแล้ว)** ให้ลองกดปุ่ม **"อัปโหลดข้อมูลปัจจุบันขึ้น Cloud (Sync Up)"** เพื่อส่งข้อมูลเข้า Firestore แล้วลองเปิดตรวจสอบในหน้า Firebase Console → Firestore Database ได้ทันที!

---

## การแก้ไขปัญหาที่พบบ่อยในห้องเรียน (Troubleshooting)

| อาการ / ข้อความแจ้งเตือน | สาเหตุที่พบบ่อย | วิธีแก้ไข |
| :--- | :--- | :--- |
| กดปุ่ม Google Sign-In แล้วไม่เด้งหน้าต่าง หรือแจ้ง `operation-not-supported-in-this-environment` | เปิดไฟล์ `index.html` แบบดับเบิลคลิกตรงๆ (URL ขึ้นต้นด้วย `file://`) | เปิดผ่าน Web Server จำลอง เช่น รัน `python -m http.server 8080` แล้วเข้า `http://localhost:8080` หรือใช้ Live Server ใน VS Code |
| แจ้งเตือน `auth/unauthorized-domain` | โดเมนที่เปิดเว็บไม่ได้อยู่ใน Authorized domains ของ Firebase Auth | เข้า Firebase Console → Authentication → Settings → Authorized domains แล้วเพิ่ม `localhost`, `127.0.0.1` หรือโดเมนที่ใช้จริง |
| แจ้งเตือน `Missing or insufficient permissions` | ยังไม่ได้ Publish ไฟล์ `firestore.rules` หรือลืมเลือก `users/{uid}/...` | ตรวจสอบแท็บ **Rules** ใน Firestore Console ว่าวางโค้ดจาก `firestore.rules` และกด **Publish** แล้ว |
| วาง `firebaseConfig` แล้วขึ้น JSON Invalid | คัดลอกคำว่า `const firebaseConfig =` หรือ `;` ติดมาด้วย | วางเฉพาะส่วนปีกกา `{ ... }` (แอป `SoloNexOS` รองรับทั้งรูปแบบ JSON และ JS Object จาก Firebase Console) |
| เปิดไฟล์ CSV ที่ Export จาก `SoloNexOS` ใน Excel แล้วภาษาไทยเพี้ยน | Excel เวอร์ชันเก่าบางเครื่องเปิด UTF-8 โดยไม่ตรวจจับ BOM | ไฟล์ที่ Export จาก `SoloNexOS` ใส่ UTF-8 BOM แล้ว หากยังเพี้ยนให้ใช้ Google Sheets → File → Import หรือ Excel → Data → From Text/CSV (เลือก `65001: Unicode UTF-8`) |

---

> หมายเหตุ: ข้อมูลจำลองเพื่อการฝึกอบรม | ผลลัพธ์ทั้งหมดต้องได้รับการตรวจสอบและอนุมัติโดยมนุษย์ (Human-in-the-Loop) ก่อนนำไปใช้จริง
