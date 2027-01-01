# คู่มือติดตั้ง SoloNexOS บน Firebase Hosting (Spark Plan ฟรี 100%)

คู่มือฉบับจับมือทำพร้อมภาพหน้าจอจริงทุกขั้นตอน สำหรับติดตั้ง **SoloNexOS** ขึ้น **Firebase Hosting + Cloud Firestore** บนแผน **Spark Plan (ฟรี 0 บาท ไม่ต้องผูกบัตรเครดิต)**

> [!TIP] เลือกวิธีที่เหมาะกับคุณ
> - **สำหรับผู้เข้าอบรมที่ไม่มี Node.js / Python:** ใช้ชุด `SoloNexOS_Deploy_Kit/` (ดับเบิลคลิก `Deploy_My_SoloNexOS.bat` รองรับทั้ง `firebase-tools-instant-win.exe` และ `firebase.exe`) หลังทำส่วนที่ 1–4 ด้านล่างเสร็จ
> - **สำหรับวิทยากร / TA / นักพัฒนา / Hermes Agent:** ใช้คำสั่ง `npm run build` และ `firebase deploy` จากโค้ดใน GitHub ตามคู่มือนี้จนจบ

---

## สิ่งที่ต้องเตรียมก่อนเริ่ม

1. **บัญชี Google** (แนะนำแยกบัญชีสำหรับทดสอบหรือบัญชีร้านโดยเฉพาะ)
2. **เครื่อง Windows 10/11** ที่ต่ออินเทอร์เน็ตได้
3. **Node.js (LTS)** *(เฉพาะกรณี deploy จากซอร์สโค้ด GitHub — ไม่จำเป็นหากใช้ `SoloNexOS_Deploy_Kit/`)*

---

## ส่วนที่ 1: สร้างโปรเจกต์ Firebase (Spark Plan ฟรี)

เข้าไปที่ [Firebase Console](https://console.firebase.google.com/) แล้วล็อกอินด้วยบัญชี Google ของคุณ จากนั้นกด **Create a new Firebase project**

### 1.1 ตั้งชื่อโปรเจกต์
พิมพ์ชื่อโปรเจกต์ (เช่น `my-shop-solonexos` หรือในตัวอย่างใช้ `solonexos-demo-2027`) ระบบจะสร้าง **Project ID** ให้อัตโนมัติ แล้วกด **Continue**

![หน้าแรกสร้างโปรเจกต์ Firebase](/images/firebase/fb-01-create-project-step1.png)

![กรอกชื่อโปรเจกต์และดู Project ID](/images/firebase/fb-02-project-name.png)

### 1.2 ปิด Google Analytics (เพื่อให้เริ่มเร็วและไม่ซับซ้อน)
ปิดสวิตช์ **Enable Google Analytics for this project** แล้วกด **Create project**

![ปิด Google Analytics](/images/firebase/fb-03-analytics-off.png)

### 1.3 รอสร้างโปรเจกต์เสร็จ แล้วกด Continue
![สร้างโปรเจกต์ Firebase สำเร็จ](/images/firebase/fb-04-project-ready.png)

![หน้า Project Overview แผน Spark ฟรี](/images/firebase/fb-05-project-overview.png)

---

## ส่วนที่ 2: เปิดใช้งาน Google Sign-in (Authentication)

1. จากเมนูซ้ายเลือก **Authentication** แล้วกด **Get started**

![หน้า Authentication ก่อนเริ่มใช้งาน](/images/firebase/fb-06-auth-landing.png)

2. ที่แท็บ **Sign-in method** เลือก **Google** → เปิดสวิตช์ **Enable** → กรอกชื่อแสดงผลร้าน/โปรเจกต์ → เลือก **Support email** → กด **Save**

![ตั้งค่า Google Sign-in (ปิดบังอีเมล)](/images/firebase/fb-07-google-auth-config-redacted.png)

3. ตรวจสอบให้สถานะของ Google ขึ้นเป็น **Enabled**

![Google Sign-in เปิดใช้งานแล้ว](/images/firebase/fb-08-google-auth-enabled.png)

---

## ส่วนที่ 3: สร้างฐานข้อมูล Cloud Firestore (`asia-southeast1`)

1. จากเมนูซ้ายเลือก **Firestore Database** แล้วกด **Create database**

![หน้าเริ่มต้น Cloud Firestore](/images/firebase/fb-09-firestore-landing.png)

2. เลือก **Standard edition** (ใช้งานบนแผน Spark ฟรีได้) แล้วกด **Next**

![เลือก Standard edition](/images/firebase/fb-10-firestore-edition.png)

3. เลือก Location เป็น **`asia-southeast1` (Singapore)** เพื่อให้ตอบสนองเร็วที่สุดสำหรับประเทศไทย แล้วกด **Next**

![เลือก Location asia-southeast1](/images/firebase/fb-11-firestore-location.png)

4. เลือก **Start in production mode** *(ปลอดภัยกว่า — เพราะเราจะอัปโหลด `firestore.rules` จริงในขั้นตอน Deploy)* แล้วกด **Create**

![เลือก Start in production mode](/images/firebase/fb-12-firestore-prod-mode.png)

5. เมื่อเสร็จแล้วจะเห็นหน้า **Data** พร้อมข้อความ `Your database is ready to go.`

![สร้าง Firestore Database สำเร็จ](/images/firebase/fb-13-firestore-ready.png)

---

## ส่วนที่ 4: ลงทะเบียน Web App & ดูค่า `firebaseConfig`

1. กดรูปเฟืองข้าง Project Overview → **Project settings**

![หน้า Project settings](/images/firebase/fb-14-project-settings.png)

2. หัวข้อ **Your apps** กดไอคอนเว็บ **`</>`** → ตั้งชื่อ เช่น **`SoloNexOS Web`** → กด **Register app** *(ไม่ต้องติ๊ก Firebase Hosting ตอนนี้ก็ได้ เราจะ Deploy ผ่าน CLI)*

![ลงทะเบียน Web App](/images/firebase/fb-15-register-web-app.png)

3. ระบบจะแสดงหน้า **Add Firebase SDK** พร้อมบล็อก **`firebaseConfig`** 5 ค่าที่ต้องใช้:
   - `apiKey`
   - `authDomain`
   - `projectId`
   - `messagingSenderId`
   - `appId`

![หน้า Add Firebase SDK (ปิดบังคีย์จริง)](/images/firebase/fb-16-sdk-config-redacted.png)

![ตัวอย่างบล็อก firebaseConfig ใน Project settings (ปิดบังคีย์จริง)](/images/firebase/fb-17-settings-app-registered-redacted.png)

> [!WARNING] กฎความปลอดภัยสำคัญ
> - **ห้าม** commit หรือแชร์ไฟล์ `.env.local` ที่มีค่าจริงขึ้น GitHub / กลุ่ม LINE / ภาพแคปหน้าจอสาธารณะ
> - **ห้าม** เปิด `allow read, write: if true` ใน `firestore.rules`

---

## ส่วนที่ 5: ล็อกอิน Firebase CLI บนเครื่อง (ทำครั้งเดียว)

1. ค้นหาและเปิด **Windows PowerShell** จากเมนู Start

![ค้นหา Windows PowerShell](/images/firebase/cli-01-open-powershell.jpg)

![หน้าต่าง Windows PowerShell](/images/firebase/cli-02-powershell-window.png)

2. เข้าไปยังโฟลเดอร์โปรเจกต์ `solonexos` แล้วรันคำสั่งล็อกอิน *(ใช้ `login:add` หากมีบัญชีอื่นล็อกอินค้างอยู่)*:

```powershell
cd C:\Users\User\Documents\solonexos
npx firebase login:add
```

![รันคำสั่ง npx firebase login:add](/images/firebase/cli-03-run-login-add.png)

3. เบราว์เซอร์จะเปิดหน้าให้เลือกบัญชี Google ที่เป็นเจ้าของโปรเจกต์ และกด **Allow**

![เลือกบัญชี Google (ปิดบังอีเมล)](/images/firebase/cli-04-choose-account-redacted.png)

![กด Allow เพื่อให้สิทธิ์ Firebase CLI (ปิดบังอีเมล)](/images/firebase/cli-05-allow-access-redacted.png)

4. เมื่อขึ้น **Woohoo! Firebase CLI Login Successful** ให้ปิดหน้าต่างเบราว์เซอร์ได้

![Firebase CLI Login สำเร็จ](/images/firebase/cli-06-login-success.png)

![ผลลัพธ์ใน PowerShell หลังล็อกอินสำเร็จ (ปิดบังอีเมลและ OAuth URL)](/images/firebase/cli-07-login-terminal-redacted.png)

---

## ส่วนที่ 6: ตั้งค่าไฟล์ `.env.local` (ไม่ถูก Commit ขึ้น Git)

1. คัดลอกไฟล์ `.env.example` เป็น `.env.local` (ไฟล์ `.env.local` อยู่ใน `.gitignore` แล้ว)
2. คลิกขวาที่ `.env.local` → **Edit in Notepad** (หรือพิมพ์ `notepad .env.local` ใน PowerShell)

![เปิดไฟล์ .env.local ด้วย Notepad](/images/firebase/env-01-open-with-notepad.png)

![หน้าตาไฟล์ .env.local ก่อนกรอกค่า](/images/firebase/env-02-empty-template.png)

3. นำค่าจริงจากบล็อก `firebaseConfig` (ส่วนที่ 4) มาวางหลังเครื่องหมาย `=` **โดยไม่ต้องใส่เครื่องหมายคำพูด `"` หรือลูกน้ำ `,`**

![ตัวอย่างตำแหน่งที่ต้องนำค่าจาก Firebase Console มาแทนที่](/images/firebase/env-03-fill-values-example.png)

```env
VITE_FIREBASE_API_KEY=AIzaSy...(ค่าจริงของคุณ)
VITE_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789012
VITE_FIREBASE_APP_ID=1:123456789012:web:abcdef123456
```

4. กด **File → Save** (`Ctrl + S`) แล้วปิด Notepad

![บันทึกไฟล์ .env.local](/images/firebase/env-04-save-file.png)

---

## ส่วนที่ 7: Build & Deploy ขึ้น Firebase Hosting + Firestore Rules

รันคำสั่งต่อไปนี้ใน PowerShell (เปลี่ยน `solonexos-demo-2027` เป็น Project ID ของคุณ และเปลี่ยน `<your-email>` เป็นบัญชีที่ล็อกอินไว้):

```powershell
# 1. ตรวจสอบโค้ดและความปลอดภัยแผน Spark
npm run typecheck
npm run check:spark
npm run test

# 2. Build เวอร์ชัน Production
npm run build

# 3. Deploy Hosting + Firestore Rules ไปเฉพาะโปรเจกต์ที่ต้องการ
npx firebase deploy --only hosting,firestore:rules `
  --project solonexos-demo-2027 `
  --account <your-email>
```

ผลลัพธ์เมื่อสำเร็จจะแสดง `Deploy complete!` พร้อมลิงก์ **`Hosting URL: https://<projectId>.web.app`**

---

## ส่วนที่ 8: ตรวจสอบหลัง Deploy (Hosting, Rules & Live App)

1. เปิด **Firebase Console → Hosting** ตรวจให้เห็นสถานะ Release ล่าสุดและโดเมน `.web.app`

![หน้า Firebase Hosting หลัง Deploy สำเร็จ](/images/firebase/fb-18-hosting-live.png)

2. เปิด **Firestore Database → Rules** ตรวจให้เห็น `rules_version = '2'` และกติกาความปลอดภัยของ **SoloNexOS**

![หน้า Firestore Rules ที่ Deploy แล้ว](/images/firebase/fb-19-firestore-rules.png)

3. เปิดลิงก์ **`https://<projectId>.web.app`** ตรวจว่าหน้าจอ Dashboard โหลดได้ปกติ ไม่มี Error

![หน้าแอป SoloNexOS ที่ Deploy ขึ้น Firebase Hosting จริง](/images/firebase/fb-20-live-app.png)

---

## เช็กลิสต์ทดสอบก่อนนำไปใช้จริง (Smoke Test)

- [ ] เปิด `https://<projectId>.web.app` ได้และไม่มี Console Error
- [ ] กดปุ่ม **เชื่อมต่อ Firebase Spark Live** แล้วล็อกอิน Google ได้
- [ ] สลับแท็บ **ร้านของฉัน (ว่าง)** และทดลอง **Export `.json` Backup → Reset → Restore**
- [ ] ทดลอง **Oversell Guard** (ขายเกินสต็อกระบบต้องบล็อก) และออก **CN คืนสต็อก**
- [ ] พิมพ์ใบแจ้งหนี้ **A4 PDF PromptPay QR** และทดลองสแกน QR

> [!NOTE] การลบโปรเจกต์ทดสอบหลังอบรมเสร็จ
> ไปที่ **Firebase Console → Project settings → General → Delete project** เพื่อเก็บกวาดโปรเจกต์สาธิตออกจากบัญชีได้อย่างสะอาดครับ

---

*หมายเหตุ: ข้อมูลจำลองเพื่อการฝึกอบรม | ผลลัพธ์ด้านบัญชี/ภาษีต้องได้รับการตรวจสอบโดยมนุษย์ (Human-in-the-Loop) ก่อนนำไปใช้จริง*
