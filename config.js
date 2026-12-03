// ===== 會考複習站設定 =====
// teachers：可以登入老師後台的 Google 帳號（可以填好幾個）。
// 注意：要新增老師，Firebase 的 Firestore 規則也要加上同一個 email。
window.SITE_CONFIG = {
  siteName: "會考複習站",
  teachers: ["austin555542@gmail.com"],
  firebase: {
    apiKey: "AIzaSyDgEVDzUDV5vfXcKJLWbkpRGzxJv5cW03E",
    authDomain: "cap-review-ca05f.firebaseapp.com",
    projectId: "cap-review-ca05f",
    storageBucket: "cap-review-ca05f.firebasestorage.app",
    messagingSenderId: "186629140420",
    appId: "1:186629140420:web:f236e72d3d76f6bd40be91"
  }
};
