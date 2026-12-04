/* ============================================================
 * ค่าเชื่อมต่อ Firebase  (ใส่ค่าโปรเจกต์ chem-snakes เดียวกับเกมบันไดงูแล้ว — ข้อมูลเกมนี้อยู่ใต้ mario/)
 *
 * วิธีใส่: ที่ Firebase Console > Project settings > Your apps > (Web app) > "SDK setup and configuration"
 * คัดลอกค่าในวงเล็บปีกกาของ firebaseConfig มาวางแทนค่าตัวอย่างด้านล่างทั้งก้อน
 * ต้องมีบรรทัด databaseURL ด้วย (ถ้าไม่มี ให้เปิดใช้ Realtime Database ก่อน)
 *
 * ตัวอย่างหลังแก้ (ค่าจริงของคุณจะต่างจากนี้):
 *   window.FIREBASE_CONFIG = {
 *     apiKey: "AIzaSy....",
 *     authDomain: "chem-snakes.firebaseapp.com",
 *     databaseURL: "https://chem-snakes-default-rtdb.asia-southeast1.firebasedatabase.app",
 *     projectId: "chem-snakes",
 *     appId: "1:123456789:web:abcdef"
 *   };
 *
 * ถ้ายังไม่แก้ไฟล์นี้ เกมจะทำงานใน "โหมดทดลองในเครื่อง" (ไม่ข้ามเครื่อง)
 * ============================================================ */
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDlhC-l82APprl4RIB9cuDwPgW9RfWi1P0",
  authDomain: "chem-snakes.firebaseapp.com",
  databaseURL: "https://chem-snakes-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "chem-snakes",
  appId: "1:810669126865:web:9e05ef57600491482041f0"
};
