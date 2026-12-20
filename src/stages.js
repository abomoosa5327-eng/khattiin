/* عدد المراحل المطبوع في الكراسة، لكل حرف ولكل خط — نقلًا عن الكراسة نفسها،
   مع رقم صفحة المصدر. النقاط مش مراحل.
   الرقعة: كراسة الخطاط (Alkhattat_Ruqaa_Booklet) — ج ح خ مفيش ليهم صفحة،
   واتجاههم من «خط الرقعة ١ - المنهج السعودي» بلا أرقام (null).
   النسخ: كراسة الخطاط (Alkhattat_Naskh_Booklet).
   المركّبة (ت ث ذ ز ش ض ظ) = الأصل + نقط، فعدد مراحلها عدد مراحل الأصل.
   ذ في النسخ مالهاش صفحة = د + نقطة. لا = شكل نهائي بلا مراحل. */
const STAGES = {
  ruq: {
    alif: 1, ba: 3, ta: 3, tha: 3,
    jeem: 3, hah: 3, khah: 3,
    dal: 2, dhal: 2, ra: 1, zay: 1,
    seen: 5, sheen: 5, sad: 5, dad: 5,
    tah: 3, zah: 3, ayn: 3, ghayn: 3,
    fa: 4, qaf: 5, kaf: 5, lam: 3, meem: 3,
    noon: 4, heh: 5, hah2: 5, waw: 3, ya: 4
  },
  naskh: {
    alif: 1, ba: 3, ta: 3, tha: 3,
    jeem: 4, hah: 4, khah: 4,
    dal: 2, dhal: 2, ra: 2, zay: 2,
    seen: 4, sheen: 4, sad: 4, dad: 4,
    tah: 4, zah: 4, ayn: 4, ghayn: 4,
    fa: 4, qaf: 3, kaf: 6, lam: 3, meem: 3,
    noon: 2, heh: 2, hah2: 2, waw: 3, ya: 3
  }
};

/* صفحة المصدر في الكراسة (رقم الصفحة في ملف الـPDF) */
const STAGE_SRC = {
  ruq: {
    alif: 7, ba: 8, ayn: 9, dal: 10, ra: 11, seen: 12, sad: 13, tah: 14,
    fa: 16, qaf: 17, kaf: 18, lam: 19, meem: 20, noon: 21, heh: 22, hah2: 22, waw: 23, ya: 24
  },
  naskh: {
    alif: 7, ba: 8, ta: 8, tha: 8, jeem: 9, hah: 9, khah: 9,
    dal: 10, ra: 11, zay: 11, seen: 12, sheen: 12, sad: 13, dad: 13,
    tah: 14, zah: 14, ayn: 15, ghayn: 15, fa: 16, qaf: 17, kaf: 18,
    lam: 19, meem: 20, noon: 21, heh: 22, hah2: 22, waw: 23, ya: 24
  }
};
