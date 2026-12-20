<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#24591C">
<title>خطِّين — تعلّم كتابة الحروف العربية بالنسخ والرُّقعة</title>
<meta name="description" id="metaDesc" content="خطِّين: تعلّم كتابة الحروف العربية بخطَّي النسخ والرُّقعة — شاهد الحرف يُكتب بترتيب ضرباته، تتبّع بيدك، ثم اكتب بنفسك.">
<link rel="icon" href="favicon-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="favicon-64.png" type="image/png" sizes="64x64">
<link rel="icon" href="icon-512.png" type="image/png" sizes="512x512">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="خطِّين">
<meta property="og:title" id="ogTitle" content="خطِّين — تعلّم كتابة الحروف العربية بالنسخ والرقعة">
<meta property="og:description" id="ogDesc" content="شاهد الحرف يُكتب بترتيب ضرباته، تتبّع شكله بإصبعك، ثم اكتبه بنفسك.">
<meta property="og:image" content="share.jpg">
<meta property="og:image:width" content="733">
<meta property="og:image:height" content="1280">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="share.jpg">
<link rel="manifest" href="manifest.webmanifest">
<link rel="preload" as="font" type="font/woff2" crossorigin href="fonts/Tajawal-Regular.woff2">
<link rel="preload" as="font" type="font/woff2" crossorigin href="fonts/Tajawal-Bold.woff2">
<link rel="preload" as="font" type="font/woff2" crossorigin href="fonts/Lalezar-Regular.woff2">
<link rel="preload" as="image" href="logo-mark.png">
<script>try{document.documentElement.classList.add("booting");setTimeout(function(){document.documentElement.classList.remove("booting");},2500);}catch(e){}</script>
<script>try{var kth=localStorage.getItem("khattiin.theme");if(kth!=="dark"&&kth!=="light"){kth="light";}document.documentElement.setAttribute("data-theme",kth);}catch(e){}</script>
<link rel="stylesheet" href="style.css?v=b2026-12-19-1725">
</head>
<body>

<header class="topbar" id="topbar">
  <div class="topbar-left">
  <div class="langwrap" id="langWrap">
    <button class="langbtn" id="langBtn" type="button" aria-haspopup="true" aria-expanded="false" aria-label="اللغة" data-i18n-aria="langAria">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3.2 12h17.6M12 3c2.6 2.6 3.9 5.7 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.7-3.9-9S9.4 5.6 12 3z" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
      <span id="langLabel">العربية</span>
      <svg class="lang-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
    <div class="langmenu" id="langMenu" role="menu" hidden>
      <button class="langopt" type="button" role="menuitemradio" data-lang="ar" lang="ar">العربية</button>
      <button class="langopt" type="button" role="menuitemradio" data-lang="en" lang="en">English</button>
      <button class="langopt" type="button" role="menuitemradio" data-lang="es" lang="es">Español</button>
    </div>
  </div>
  <button class="sndbtn" id="sndBtn" type="button" aria-pressed="true" aria-label="كتم الصوت" data-i18n-aria="soundAria">
    <svg class="snd-on" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.6v12.8L7.2 14.5H4z" fill="currentColor"/><path d="M15.4 9.2a4 4 0 0 1 0 5.6M18 6.6a7.6 7.6 0 0 1 0 10.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>
    <svg class="snd-off" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.6v12.8L7.2 14.5H4z" fill="currentColor"/><path d="M15.6 9.4l5 5.2M20.6 9.4l-5 5.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>
  </button>
  <button class="sndbtn themebtn" id="themeBtn" type="button" aria-pressed="false" aria-label="الوضع الليلي">
    <svg class="th-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.3A8.6 8.6 0 0 1 9.7 3.5a8.8 8.8 0 1 0 10.8 10.8z" fill="currentColor"/></svg>
    <svg class="th-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 2.6v2.6M12 18.8v2.6M2.6 12h2.6M18.8 12h2.6M5.4 5.4l1.8 1.8M16.8 16.8l1.8 1.8M18.6 5.4l-1.8 1.8M7.2 16.8l-1.8 1.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>
  </button>
  </div>

  <a class="brand" href="#home" aria-label="خطِّين — الصفحة الرئيسية" data-i18n-aria="brandAria">
    <img class="brand-logo brand-logo-d" src="logo-mark.png" alt="خطِّين — النسخ والرُّقعة" width="563" height="399">
    <img class="brand-logo brand-logo-l" src="logo-mark-light.png" alt="" aria-hidden="true" width="563" height="399">
  </a>

  <button class="backbtn" id="backBtn" type="button" aria-label="العودة إلى الحروف" data-i18n-aria="back" hidden>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <span data-i18n="back">الحروف</span>
  </button>
</header>

<main id="main">

  <!-- ============ الصفحة الرئيسية ============ -->
  <section id="view-home" class="view">
    <div class="hero">
      <h1 class="hero-title" data-i18n="heroTitle">تعلّم كتابة الحروف العربية</h1>
      <p class="hero-sub" data-i18n="heroSub">شاهد الحرف يُكتب بترتيب ضرباته، ثم تتبّع شكله بإصبعك، ثم اكتبه بنفسك على السبورة — بخطَّي النسخ والرُّقعة.</p>
      <ol class="steps">
        <li><span class="step-n">١</span><span data-i18n="step1">شاهد</span></li>
        <li><span class="step-n">٢</span><span data-i18n="step2">تتبّع</span></li>
        <li><span class="step-n">٣</span><span data-i18n="step3">اكتب بنفسك</span></li>
      </ol>
    </div>

    <div class="grid-head">
      <h2 class="section-title" data-i18n="lettersTitle">حروف الهجاء</h2>
      <div class="scriptseg" id="scriptSeg" role="group" aria-label="نوع الخط" data-i18n-aria="scriptAria">
        <button class="segbtn" type="button" data-script="naskh" data-i18n="naskh">النسخ</button>
        <button class="segbtn" type="button" data-script="ruq" data-i18n="ruqah">الرُّقعة</button>
      </div>
      <span class="section-note" data-i18n="lettersNote">٢٨ حرفًا</span>
    </div>
    <div class="letters" id="lettersGrid"></div>

    <div class="footer-brands">
      <a class="fbrand" id="fbrandKhattiin" href="https://t.me/kaatayn" target="_blank" rel="noopener">
        <span class="fbrand-plate"><img src="logo-mark.png" alt="خطِّين" width="563" height="399"></span>
        <b data-i18n="khattiinName">منصة خطِّين (النسخ والرُّقعة)</b>
        <span class="fbrand-cta">
          <svg class="tg" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.04 15.51l-.37 5.2c.53 0 .76-.23 1.03-.5l2.48-2.37 5.14 3.77c.94.52 1.61.25 1.86-.87l3.37-15.78c.3-1.4-.51-1.95-1.44-1.6L1.13 9.7c-1.36.53-1.34 1.29-.23 1.63l4.94 1.54L17.4 6.2c.54-.36 1.04-.16.63.2z"/></svg>
          <span data-i18n="brandCta">القناة على تليجرام</span>
        </span>
      </a>
      <a class="fbrand" id="fbrandShahrayn" href="https://t.me/shahrayyn" target="_blank" rel="noopener">
        <span class="fbrand-plate"><img src="shahrayn.png" alt="شهرين" width="320" height="320"></span>
        <b data-i18n="shahraynName">منصة شهرين</b>
        <span class="fbrand-cta">
          <svg class="tg" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.04 15.51l-.37 5.2c.53 0 .76-.23 1.03-.5l2.48-2.37 5.14 3.77c.94.52 1.61.25 1.86-.87l3.37-15.78c.3-1.4-.51-1.95-1.44-1.6L1.13 9.7c-1.36.53-1.34 1.29-.23 1.63l4.94 1.54L17.4 6.2c.54-.36 1.04-.16.63.2z"/></svg>
          <span data-i18n="brandCta">القناة على تليجرام</span>
        </span>
      </a>
    </div>

    <footer class="foot">
      <p data-i18n="footLine">خطُّ النسخ والرُّقعة — منفصل ومتصل</p>
      <p class="build-tag" id="buildTag">b2026-12-19-1725</p>
    </footer>
  </section>

  <!-- ============ صفحة الحرف ============ -->
  <section id="view-letter" class="view" hidden>
    <div class="letter-head">
      <div class="letter-title-wrap">
        <h1 class="letter-title" id="letterTitle">الباء</h1>
        <p class="letter-sub" id="letterSub">حرف <span id="letterForm">منفصل</span> — خط <span id="letterScript">النسخ</span></p>
      </div>
      <div class="letter-chip" id="letterChip" aria-hidden="true">ب</div>
    </div>

    <div class="scriptswitch" id="scriptSwitch" role="group" aria-label="نوع الخط" data-i18n-aria="scriptAria">
      <button class="sbtn is-on" type="button" data-script="naskh" data-i18n="naskh">النسخ</button>
      <button class="sbtn" type="button" data-script="ruq" data-i18n="ruqah">الرُّقعة</button>
    </div>

    <div class="formswitch" id="formSwitch" role="group" aria-label="شكل الحرف" data-i18n-aria="formAria">
      <button class="fbtn is-on" type="button" data-form="iso" data-i18n="iso">منفصل</button>
      <button class="fbtn" type="button" data-form="con" data-i18n="con">متصل</button>
    </div>

    <div class="tabs" role="tablist" aria-label="أوضاع التعلّم" data-i18n-aria="modesAria">
      <button class="tab is-on" role="tab" aria-selected="true" data-mode="watch" type="button"><span class="tab-n">١</span><span data-i18n="modeWatch">شاهد</span></button>
      <button class="tab" role="tab" aria-selected="false" data-mode="trace" type="button"><span class="tab-n">٢</span><span data-i18n="modeTrace">تتبّع</span></button>
      <button class="tab" role="tab" aria-selected="false" data-mode="write" type="button"><span class="tab-n">٣</span><span data-i18n="modeWrite">اكتب بنفسي</span></button>
      <button class="tab" role="tab" aria-selected="false" data-mode="examples" type="button"><span class="tab-n">٤</span><span data-i18n="modeExamples">أمثلة</span></button>
    </div>

    <div class="work">
    <div class="stage-wrap">
      <div class="stage" id="stage">
        <div class="board" id="board">
          <svg class="glyph-layer" id="glyphLayer" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
            <g id="boardGroup" transform="translate(50,50) scale(0.58) translate(-50,-50)">
            <line class="guide" x1="6" y1="74" x2="94" y2="74"/>
            <defs><clipPath id="inkClip"><text id="clipText" class="glyph" text-anchor="middle"></text></clipPath></defs>
            <g id="ghostGroup"></g>
            <g><g id="drawGroup"></g></g>
            <text class="glyph ghost" id="glyphGhost" x="0" y="0" text-anchor="middle"></text>
            <text class="glyph ink" id="glyphInk" x="0" y="0" text-anchor="middle"></text>
            <polyline class="pen-trail" id="penTrail" points=""/>
            <g id="marksGroup"></g>
            <circle class="pen" id="pen" cx="-20" cy="-20" r="4.6"/>
            </g>
            <g id="exGroup" aria-hidden="true"></g>
          </svg>
          <canvas id="canvas"></canvas>
        </div>
        <div class="expanel" id="exPanel" hidden></div>
        <div class="strokeinfo" id="strokeInfo" hidden></div>
      </div>
    </div>

    <div class="sidebar">
    <div class="controls" id="controls"></div>

    <div class="scorecard" id="scoreCard" hidden>
      <span class="score-num" id="scoreNum">٠٪</span>
      <span class="score-txt" id="scoreTxt"></span>
    </div>

    <nav class="letternav" aria-label="التنقل بين الحروف" data-i18n-aria="navAria">
      <button class="navbtn" id="prevLetter" type="button">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span id="prevName">السابق</span>
      </button>
      <button class="navbtn" id="nextLetter" type="button">
        <span id="nextName">التالي</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
    </nav>
    </div>
    </div>
  </section>

</main>

<script src="i18n.js?v=b2026-12-19-1725"></script>
<script src="words.js?v=b2026-12-19-1725"></script>
<script src="letters.js?v=b2026-12-19-1725"></script>
<script src="con2.js?v=b2026-12-19-1725"></script>
<script src="strokes.js?v=b2026-12-19-1725"></script>
<script src="app.js?v=b2026-12-19-1725"></script>
</body>
</html>
