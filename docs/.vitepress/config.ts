import { defineConfig } from 'vitepress';

export default defineConfig({
  lang: 'th-TH',
  title: 'SoloNexOS',
  description:
    'คู่มือการใช้งานฉบับสมบูรณ์ SoloNexOS — Solo Operating System & Mini ERP ฟรี 100% บน Firebase Spark Plan | โครงการ DIPROM Solopreneur 2570',
  base: '/solonexos/docs/',
  cleanUrls: false,
  ignoreDeadLinks: [/^http:\/\/localhost/, /^http:\/\/127\.0\.0\.1/],
  head: [
    ['link', { rel: 'icon', type: 'image/png', href: '/solonexos/docs/favicon.png' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    [
      'link',
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap',
      },
    ],
    ['meta', { property: 'og:type', content: 'website' }],
    [
      'meta',
      {
        property: 'og:title',
        content: 'SoloNexOS Docs — คู่มือการใช้งาน Solo Operating System & Mini ERP',
      },
    ],
    [
      'meta',
      {
        property: 'og:description',
        content:
          'คู่มือภาษาไทยฉบับจับมือทำ สำหรับผู้ประกอบการรายเดี่ยว (Solopreneur) ฟรี 100% บน Firebase Spark Plan | โครงการ DIPROM Solopreneur 2570 (ศภ.5 ขอนแก่น)',
      },
    ],
  ],
  themeConfig: {
    logo: '/logo.png',
    siteTitle: 'SoloNexOS Docs',
    nav: [
      { text: 'เริ่มต้นใช้งาน', link: '/guide/getting-started' },
      { text: 'คู่มือใช้งาน', link: '/guide/sales-workflow' },
      { text: 'ภาษี & AI', link: '/tax/thai-tax-center' },
      { text: 'Firebase Spark', link: '/FIREBASE_SETUP_5MIN' },
      { text: 'โครงการ & ทีมวิทยากร', link: '/about/team-and-consulting' },
      {
        text: 'เปิดแอป SoloNexOS ↗',
        link: 'https://realphudit.github.io/solonexos/',
        target: '_blank',
        rel: 'noopener noreferrer',
      },
    ],
    sidebar: [
      {
        text: '1. เริ่มต้นใช้งาน (Getting Started)',
        collapsed: false,
        items: [
          { text: 'ติดตั้งและเริ่มต้นใน 3 นาที', link: '/guide/getting-started' },
          { text: '3 พื้นที่ทำงาน & การ Reset ข้อมูล', link: '/guide/workspaces-and-reset' },
          { text: 'ตั้งค่าร้าน, PromptPay QR & 50 ทวิ', link: '/guide/settings-promptpay' },
        ],
      },
      {
        text: '2. คู่มือใช้งานทีละขั้นตอน',
        collapsed: false,
        items: [
          { text: 'ลูกค้า, สินค้า/บริการ & สต็อกคงเหลือ', link: '/guide/customers-items-stock' },
          { text: 'วงจรขาย QT → INV → CN & PDF QR', link: '/guide/sales-workflow' },
          { text: 'บัญชีรายจ่าย & Dashboard P&L 5 ชั้น', link: '/guide/ledger-and-dashboard' },
        ],
      },
      {
        text: '3. ภาษีไทย ข้อมูล และ AI',
        collapsed: false,
        items: [
          { text: 'ศูนย์ภาษีไทย (ภ.พ.30 / 50 ทวิ / ภ.ง.ด.)', link: '/tax/thai-tax-center' },
          { text: 'CSV Bridge, JSON Backup & AI Copilot', link: '/data/csv-json-erpnext' },
        ],
      },
      {
        text: '4. คลาวด์และความปลอดภัย',
        collapsed: false,
        items: [
          { text: 'เชื่อมต่อ Firebase Spark ฟรีใน 5 นาที', link: '/FIREBASE_SETUP_5MIN' },
          { text: 'ติดตั้งขึ้น Firebase Hosting (ภาพครบทุกขั้น)', link: '/guide/deploy-firebase' },
          { text: 'คู่มือซ้อมสาธิตใช้งาน (สำหรับ TA)', link: '/guide/ta-walkthrough-demo' },
        ],
      },
      {
        text: '5. กรณีศึกษา & แก้ปัญหา',
        collapsed: false,
        items: [
          { text: 'ตัวเลขเฉลย Case A / B & การ์ดโจทย์', link: '/reference/case-studies' },
          { text: 'คำถามที่พบบ่อย & แก้ปัญหาหน้างาน', link: '/reference/faq-troubleshooting' },
        ],
      },
      {
        text: '6. สถาปัตยกรรมและต่อยอด',
        collapsed: true,
        items: [
          { text: 'โครงสร้างข้อมูล (Technical Schema)', link: '/SOLONEXOS_SCHEMA' },
          { text: 'แผนเติบโตสู่ ERPNext v15', link: '/SCALE_TO_ERPNEXT_ROADMAP' },
          { text: 'Master Prompts ปรับแต่งระบบ', link: '/ARCHITECTURE_PROMPT' },
        ],
      },
      {
        text: '7. โครงการ & ทีมวิทยากร',
        collapsed: false,
        items: [
          { text: 'DIPROM Solopreneur 2570 & ทีมที่ปรึกษา', link: '/about/team-and-consulting' },
        ],
      },
    ],
    socialLinks: [{ icon: 'github', link: 'https://github.com/realphudit/solonexos' }],
    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: 'ค้นหาในคู่มือ...',
            buttonAriaLabel: 'ค้นหาในคู่มือ',
          },
          modal: {
            noResultsText: 'ไม่พบหัวข้อที่ค้นหา',
            resetButtonTitle: 'ล้างคำค้น',
            footer: {
              selectText: 'เลือก',
              navigateText: 'เลื่อน',
              closeText: 'ปิด',
            },
          },
        },
        miniSearch: {
          searchOptions: {
            fuzzy: 0.2,
            prefix: true,
            boost: { title: 4, text: 2, titles: 1 },
          },
        },
      },
    },
    outline: {
      level: [2, 3],
      label: 'สารบัญหน้านี้',
    },
    docFooter: {
      prev: 'หน้าก่อนหน้า',
      next: 'หน้าถัดไป',
    },
    returnToTopLabel: 'กลับขึ้นด้านบน',
    sidebarMenuLabel: 'เมนูคู่มือ',
    darkModeSwitchLabel: 'ธีมสี',
    footer: {
      message:
        'โครงการ DIPROM Solopreneur 2570 (ศภ.5 ขอนแก่น) | ข้อมูลการคำนวณภาษีเป็นเพียงการประมาณการเบื้องต้น ไม่ถือเป็นคำปรึกษาทางกฎหมายหรือภาษี (Human-in-the-Loop)',
      copyright:
        'SoloNexOS — Solo Operating System & Mini ERP (Firebase Spark 100% Free Architecture)',
    },
  },
});
