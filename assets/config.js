/*
 * ตั้งค่าการเชื่อมต่อ
 * นำ URL เว็บแอปจาก Google Apps Script (ลงท้ายด้วย /exec) มาใส่ใน API_URL
 * ถ้าเว้นว่าง ระบบจะทำงานแบบออฟไลน์ เก็บผลงานไว้ในเครื่องและส่งออกเป็นไฟล์ให้ครูนำเข้าภายหลัง
 */
window.APP_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbxqPqJqTC-iraJ8lnhAF4yvGwT2FIR54KkVsuu97ZBxkyq6Z9Y-3EvEXq774nvq_Y_D-Q/exec',
  CLASSES: ['ป.6/1', 'ป.6/2', 'ป.6/3', 'ป.6/4', 'ป.6/5'],
  STUDENT_REFRESH_SEC: 20,
  TEACHER_REFRESH_SEC: 15
};
