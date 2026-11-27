import type {
  ToolCategoryId,
  ToolCategoryMeta,
  ToolDefinition,
} from "./types";

export const CATEGORIES: ToolCategoryMeta[] = [
  {
    id: "to-pdf",
    title: { ar: "تحويل إلى PDF", en: "Convert to PDF" },
    description: {
      ar: "حوّل مستندات Word وExcel وPowerPoint والصور والنصوص وصفحات الويب إلى PDF عالي الدقة.",
      en: "Convert Word, Excel, PowerPoint, images, HTML, and text files into crisp PDFs.",
    },
    accent: "from-blue-600 to-violet-600",
    icon: "FilePlus2",
  },
  {
    id: "from-pdf",
    title: { ar: "تحويل من PDF", en: "Convert from PDF" },
    description: {
      ar: "استخرج مستندات Word وExcel وPowerPoint والصور والنصوص (مع OCR ذكي) من ملفات PDF.",
      en: "Convert PDFs to Word, Excel, PowerPoint, high-res images, and text with smart OCR.",
    },
    accent: "from-violet-600 to-purple-600",
    icon: "FileOutput",
  },
  {
    id: "pdf-edit",
    title: { ar: "تعديل ومعالجة PDF", en: "Edit & Organize PDF" },
    description: {
      ar: "دمج، تقسيم، ضغط، تدوير، قص، حماية، توقيع، ترقيم، وإضافة علامة مائية ومقارنة PDF.",
      en: "Merge, split, compress, rotate, crop, protect, sign, watermark, and compare PDFs.",
    },
    accent: "from-indigo-600 to-blue-700",
    icon: "Layers",
  },
  {
    id: "image-tools",
    title: { ar: "أدوات الصور", en: "Image Tools" },
    description: {
      ar: "تحويل الصيغ، الضغط، تغيير الأبعاد، القص، التدوير، تحسين الجودة، وإزالة الخلفية بالذكاء الاصطناعي.",
      en: "Convert, compress, resize, crop, rotate, enhance quality, and remove image backgrounds.",
    },
    accent: "from-fuchsia-600 to-violet-600",
    icon: "Image",
  },
];

function stdSteps(
  uploadAr: string,
  uploadEn: string,
  optAr: string,
  optEn: string,
  doneAr: string,
  doneEn: string
): ToolDefinition["steps"] {
  return [
    {
      title: { ar: "ارفع الملفات", en: "Upload Files" },
      description: { ar: uploadAr, en: uploadEn },
    },
    {
      title: { ar: "اضبط الخيارات", en: "Configure Options" },
      description: { ar: optAr, en: optEn },
    },
    {
      title: { ar: "نفّذ وحمّل", en: "Process & Download" },
      description: { ar: doneAr, en: doneEn },
    },
  ];
}

export const TOOLS: ToolDefinition[] = [
  /* ===================== 1. TO PDF (8 tools) ===================== */
  {
    id: "word-to-pdf",
    slug: "word-to-pdf",
    category: "to-pdf",
    title: { ar: "Word إلى PDF", en: "Word to PDF" },
    shortDesc: {
      ar: "تحويل مستندات DOCX وDOC إلى PDF مع الحفاظ على التنسيق والخطوط العربية.",
      en: "Convert DOCX and DOC documents to PDF preserving layout and fonts.",
    },
    longDesc: {
      ar: "حوّل ملفات وورد إلى PDF بجودة طباعة احترافية مع دعم كامل للجداول والصور واتجاه النص العربي RTL.",
      en: "Turn Word documents into print-ready PDFs with full support for tables, images, and RTL Arabic typography.",
    },
    icon: "FileText",
    accentGradient: "from-blue-600 to-indigo-600",
    badgeBg: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    popular: true,
    acceptedExtensions: [".docx", ".doc"],
    acceptMime:
      ".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword",
    multiple: true,
    editorMode: "none",
    capabilityHint: "libreoffice_or_edge",
    steps: stdSteps(
      "اختر ملف أو أكثر بصيغة DOCX أو DOC.",
      "Select one or more DOCX or DOC files.",
      "راجع الملفات المرفوعة وتأكد من ترتيبها.",
      "Review your uploaded Word files.",
      "اضغط بدء التنفيذ وحمّل ملفات PDF فوراً.",
      "Click Process Now and download your PDFs."
    ),
    options: [],
    defaultOptions: {},
  },
  {
    id: "jpg-to-pdf",
    slug: "jpg-to-pdf",
    category: "to-pdf",
    title: { ar: "JPG إلى PDF", en: "JPG to PDF" },
    shortDesc: {
      ar: "تحويل صور JPG/JPEG إلى ملف PDF واحد أو عدة ملفات بالهوامش والمقاس المطلوب.",
      en: "Convert JPG/JPEG photos into a clean PDF with custom page size and margins.",
    },
    longDesc: {
      ar: "رتّب صور JPG الخاصة بك واختر حجم الصفحة والاتجاه لتحصل على ملف PDF منسق في ثوانٍ.",
      en: "Arrange your JPG photos, pick page size and orientation, and combine them into a polished PDF.",
    },
    icon: "FileImage",
    accentGradient: "from-violet-600 to-indigo-600",
    badgeBg: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    popular: true,
    acceptedExtensions: [".jpg", ".jpeg"],
    acceptMime: ".jpg,.jpeg,image/jpeg",
    multiple: true,
    editorMode: "page-grid",
    pageSelectionMode: "reorder",
    steps: stdSteps(
      "اسحب صور JPG وأفلتها في مساحة العمل.",
      "Drag and drop your JPG images.",
      "اختر حجم الصفحة والاتجاه والهوامش ورتّب الصور.",
      "Choose page size, orientation, margins, and reorder.",
      "أنشئ ملف PDF وحمّله بضغطة زر.",
      "Generate and download your PDF instantly."
    ),
    options: [
      {
        key: "page_size",
        type: "select",
        label: { ar: "حجم الصفحة", en: "Page Size" },
        defaultValue: "a4",
        choices: [
          { value: "fit", label: { ar: "ملائم لحجم الصورة", en: "Fit to Image" } },
          { value: "a4", label: { ar: "A4 قياسي", en: "A4 Standard" } },
          { value: "letter", label: { ar: "Letter أمريكي", en: "US Letter" } },
        ],
      },
      {
        key: "orientation",
        type: "select",
        label: { ar: "الاتجاه", en: "Orientation" },
        defaultValue: "auto",
        choices: [
          { value: "auto", label: { ar: "تلقائي", en: "Auto" } },
          { value: "portrait", label: { ar: "عمودي", en: "Portrait" } },
          { value: "landscape", label: { ar: "أفقي", en: "Landscape" } },
        ],
      },
      {
        key: "margin",
        type: "select",
        label: { ar: "الهوامش", en: "Margins" },
        defaultValue: "small",
        choices: [
          { value: "none", label: { ar: "بدون هوامش", en: "No Margin" } },
          { value: "small", label: { ar: "صغيرة", en: "Small" } },
          { value: "large", label: { ar: "كبيرة", en: "Large" } },
        ],
      },
    ],
    defaultOptions: { page_size: "a4", orientation: "auto", margin: "small" },
  },
  {
    id: "png-to-pdf",
    slug: "png-to-pdf",
    category: "to-pdf",
    title: { ar: "PNG إلى PDF", en: "PNG to PDF" },
    shortDesc: {
      ar: "دمج وتحويل صور PNG عالية الجودة مع الحفاظ على الوضوح إلى مستند PDF.",
      en: "Convert and combine crisp PNG graphics into a single PDF document.",
    },
    longDesc: {
      ar: "حوّل لقطات الشاشة والرسومات بصيغة PNG إلى PDF متوافق مع جميع الأجهزة مع تحكم كامل بالمقاس.",
      en: "Convert PNG screenshots and graphics into a universally compatible PDF with full layout controls.",
    },
    icon: "ImagePlus",
    accentGradient: "from-sky-600 to-violet-600",
    badgeBg: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
    acceptedExtensions: [".png"],
    acceptMime: ".png,image/png",
    multiple: true,
    editorMode: "page-grid",
    pageSelectionMode: "reorder",
    steps: stdSteps(
      "ارفع صورة أو عدة صور بصيغة PNG.",
      "Upload one or more PNG images.",
      "حدد ترتيب الصور وحجم الصفحة والهامش.",
      "Set image order, page size, and margins.",
      "ابدأ التحويل وحمّل ملف PDF الناتج.",
      "Run conversion and download your PDF."
    ),
    options: [
      {
        key: "page_size",
        type: "select",
        label: { ar: "حجم الصفحة", en: "Page Size" },
        defaultValue: "a4",
        choices: [
          { value: "fit", label: { ar: "ملائم لحجم الصورة", en: "Fit to Image" } },
          { value: "a4", label: { ar: "A4 قياسي", en: "A4 Standard" } },
          { value: "letter", label: { ar: "Letter", en: "US Letter" } },
        ],
      },
      {
        key: "orientation",
        type: "select",
        label: { ar: "الاتجاه", en: "Orientation" },
        defaultValue: "auto",
        choices: [
          { value: "auto", label: { ar: "تلقائي", en: "Auto" } },
          { value: "portrait", label: { ar: "عمودي", en: "Portrait" } },
          { value: "landscape", label: { ar: "أفقي", en: "Landscape" } },
        ],
      },
      {
        key: "margin",
        type: "select",
        label: { ar: "الهوامش", en: "Margins" },
        defaultValue: "small",
        choices: [
          { value: "none", label: { ar: "بدون هوامش", en: "No Margin" } },
          { value: "small", label: { ar: "صغيرة", en: "Small" } },
          { value: "large", label: { ar: "كبيرة", en: "Large" } },
        ],
      },
    ],
    defaultOptions: { page_size: "a4", orientation: "auto", margin: "small" },
  },
  {
    id: "images-to-pdf",
    slug: "images-to-pdf",
    category: "to-pdf",
    secondaryCategories: ["image-tools"],
    title: { ar: "جميع الصور إلى PDF", en: "Images to PDF" },
    shortDesc: {
      ar: "اجمع صور JPG وPNG وWEBP وBMP وTIFF معاً ورتّبها في ملف PDF واحد.",
      en: "Combine JPG, PNG, WEBP, BMP, and TIFF images into one ordered PDF.",
    },
    longDesc: {
      ar: "أداة مرنة لدمج أي مزيج من صيغ الصور في ملف PDF واحد مع إمكانية السحب لإعادة الترتيب.",
      en: "Flexible converter that merges any mix of image formats into one PDF with drag-and-drop ordering.",
    },
    icon: "Images",
    accentGradient: "from-violet-600 to-fuchsia-600",
    badgeBg: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    popular: true,
    acceptedExtensions: [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tiff", ".tif"],
    acceptMime: "image/jpeg,image/png,image/webp,image/bmp,image/tiff,.jpg,.jpeg,.png,.webp,.bmp,.tiff,.tif",
    multiple: true,
    editorMode: "page-grid",
    pageSelectionMode: "reorder",
    steps: stdSteps(
      "أضف أي مجموعة صور (JPG, PNG, WEBP, BMP, TIFF).",
      "Upload any mix of images (JPG, PNG, WEBP, BMP, TIFF).",
      "رتّب الصور بالسحب والإفلات واضبط المقاس.",
      "Drag to reorder images and set page layout.",
      "حوّل الصور إلى PDF وحمّل الملف مباشرة.",
      "Convert to PDF and download immediately."
    ),
    options: [
      {
        key: "page_size",
        type: "select",
        label: { ar: "حجم الصفحة", en: "Page Size" },
        defaultValue: "a4",
        choices: [
          { value: "fit", label: { ar: "ملائم للصورة", en: "Fit to Image" } },
          { value: "a4", label: { ar: "A4", en: "A4" } },
          { value: "letter", label: { ar: "Letter", en: "Letter" } },
        ],
      },
      {
        key: "orientation",
        type: "select",
        label: { ar: "الاتجاه", en: "Orientation" },
        defaultValue: "auto",
        choices: [
          { value: "auto", label: { ar: "تلقائي", en: "Auto" } },
          { value: "portrait", label: { ar: "عمودي", en: "Portrait" } },
          { value: "landscape", label: { ar: "أفقي", en: "Landscape" } },
        ],
      },
      {
        key: "margin",
        type: "select",
        label: { ar: "الهوامش", en: "Margins" },
        defaultValue: "small",
        choices: [
          { value: "none", label: { ar: "بدون", en: "None" } },
          { value: "small", label: { ar: "صغيرة", en: "Small" } },
          { value: "large", label: { ar: "كبيرة", en: "Large" } },
        ],
      },
    ],
    defaultOptions: { page_size: "a4", orientation: "auto", margin: "small" },
  },
  {
    id: "powerpoint-to-pdf",
    slug: "powerpoint-to-pdf",
    category: "to-pdf",
    title: { ar: "PowerPoint إلى PDF", en: "PowerPoint to PDF" },
    shortDesc: {
      ar: "تحويل عروض PPTX التقديمية إلى شرائح PDF واضحة وجاهزة للمشاركة.",
      en: "Convert PPTX presentations into clean, share-ready PDF slides.",
    },
    longDesc: {
      ar: "حافظ على تصميم الشرائح والأشكال والصور والجداول في ملف PDF يسهل طباعته وعرضه في أي مكان.",
      en: "Preserve slide layouts, shapes, images, and tables in a portable PDF format.",
    },
    icon: "Presentation",
    accentGradient: "from-orange-500 to-rose-600",
    badgeBg: "bg-orange-500/10 text-orange-600 dark:text-orange-400",
    acceptedExtensions: [".pptx", ".ppt"],
    acceptMime:
      ".pptx,.ppt,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint",
    multiple: true,
    editorMode: "none",
    capabilityHint: "libreoffice_or_native",
    steps: stdSteps(
      "ارفع عرضاً تقديمياً بصيغة PPTX أو PPT.",
      "Upload a PPTX or PPT presentation.",
      "تأكد من الملفات المراد تحويلها.",
      "Verify the files to convert.",
      "ابدأ التحويل لتحصل على ملف PDF للشرائح.",
      "Start conversion and download your PDF slides."
    ),
    options: [],
    defaultOptions: {},
  },
  {
    id: "excel-to-pdf",
    slug: "excel-to-pdf",
    category: "to-pdf",
    title: { ar: "Excel إلى PDF", en: "Excel to PDF" },
    shortDesc: {
      ar: "تحويل جداول البيانات XLSX وXLS إلى مستندات PDF منسقة بوضوح.",
      en: "Convert XLSX and XLS spreadsheets into cleanly formatted PDF tables.",
    },
    longDesc: {
      ar: "حوّل أوراق العمل والجداول المالية إلى PDF منظم قابل للطباعة دون تشويه الأعمدة أو النصوص العربية.",
      en: "Transform workbooks and financial tables into printable PDFs without broken columns.",
    },
    icon: "Sheet",
    accentGradient: "from-emerald-600 to-teal-600",
    badgeBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    acceptedExtensions: [".xlsx", ".xls"],
    acceptMime:
      ".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel",
    multiple: true,
    editorMode: "none",
    capabilityHint: "libreoffice_or_edge",
    steps: stdSteps(
      "اختر ملف جدول بيانات بصيغة XLSX أو XLS.",
      "Select an XLSX or XLS spreadsheet.",
      "اختر اتجاه الصفحة المناسب لعرض الأعمدة.",
      "Pick page orientation if needed.",
      "حوّل الجدول وحمّل ملف PDF فوراً.",
      "Convert and download your formatted PDF."
    ),
    options: [
      {
        key: "orientation",
        type: "select",
        label: { ar: "اتجاه الورقة", en: "Page Orientation" },
        defaultValue: "landscape",
        choices: [
          { value: "landscape", label: { ar: "أفقي (موصى به للجداول)", en: "Landscape (Recommended)" } },
          { value: "portrait", label: { ar: "عمودي", en: "Portrait" } },
        ],
      },
    ],
    defaultOptions: { orientation: "landscape" },
  },
  {
    id: "html-to-pdf",
    slug: "html-to-pdf",
    category: "to-pdf",
    title: { ar: "HTML إلى PDF", en: "HTML to PDF" },
    shortDesc: {
      ar: "تحويل ملفات أو أكواد HTML وCSS إلى صفحات PDF أنيقة مع تعقيم السكربتات.",
      en: "Render HTML files or markup into crisp PDF pages with script sanitization.",
    },
    longDesc: {
      ar: "ارفع ملف HTML أو الصق الكود مباشرة ليتم تحويله إلى مستند PDF مع دعم التنسيقات والخطوط العربية.",
      en: "Upload an HTML file or paste markup directly to produce a clean PDF with CSS and RTL support.",
    },
    icon: "Code2",
    accentGradient: "from-cyan-600 to-blue-600",
    badgeBg: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
    acceptedExtensions: [".html", ".htm"],
    acceptMime: ".html,.htm,text/html",
    multiple: true,
    allowTextCompose: "html",
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف HTML أو الصق الكود في المحرر.",
      "Upload an HTML file or paste markup directly.",
      "اختر حجم الصفحة والاتجاه.",
      "Pick page size and orientation.",
      "حوّل الكود إلى PDF وحمّل النتيجة.",
      "Render to PDF and download."
    ),
    options: [
      {
        key: "page_size",
        type: "select",
        label: { ar: "حجم الصفحة", en: "Page Size" },
        defaultValue: "a4",
        choices: [
          { value: "a4", label: { ar: "A4", en: "A4" } },
          { value: "letter", label: { ar: "Letter", en: "Letter" } },
        ],
      },
    ],
    defaultOptions: { page_size: "a4" },
  },
  {
    id: "txt-to-pdf",
    slug: "txt-to-pdf",
    category: "to-pdf",
    title: { ar: "نص TXT إلى PDF", en: "TXT to PDF" },
    shortDesc: {
      ar: "تحويل الملفات النصية إلى PDF مع تشكيل وربط الحروف العربية والاتجاه الصحيح.",
      en: "Convert plain TXT files to PDF with full Arabic shaping and BiDi RTL support.",
    },
    longDesc: {
      ar: "ارفع ملف TXT أو اكتب نصك مباشرة ليتم تنسيقه بخط واضح يدعم العربية والإنجليزية معاً.",
      en: "Upload a TXT file or compose text directly to render a crisp bilingual PDF.",
    },
    icon: "FileCode",
    accentGradient: "from-slate-600 to-indigo-600",
    badgeBg: "bg-slate-500/10 text-slate-700 dark:text-slate-300",
    acceptedExtensions: [".txt"],
    acceptMime: ".txt,text/plain",
    multiple: true,
    allowTextCompose: "txt",
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف TXT أو اكتب النص مباشرة.",
      "Upload a TXT file or type text directly.",
      "اختر حجم الخط ومقاس الصفحة.",
      "Select font size and page format.",
      "أنشئ ملف PDF متناسق وحمّله فوراً.",
      "Generate and download your PDF."
    ),
    options: [
      {
        key: "font_size",
        type: "number",
        label: { ar: "حجم الخط", en: "Font Size" },
        defaultValue: 12,
        min: 8,
        max: 28,
      },
      {
        key: "page_size",
        type: "select",
        label: { ar: "حجم الصفحة", en: "Page Size" },
        defaultValue: "a4",
        choices: [
          { value: "a4", label: { ar: "A4", en: "A4" } },
          { value: "letter", label: { ar: "Letter", en: "Letter" } },
        ],
      },
    ],
    defaultOptions: { font_size: 12, page_size: "a4" },
  },

  /* ===================== 2. FROM PDF (7 tools) ===================== */
  {
    id: "pdf-to-word",
    slug: "pdf-to-word",
    category: "from-pdf",
    title: { ar: "PDF إلى Word", en: "PDF to Word" },
    shortDesc: {
      ar: "تحويل ملفات PDF إلى مستندات DOCX قابلة للتعديل مع الحفاظ على البنية.",
      en: "Convert PDF files into editable DOCX Word documents.",
    },
    longDesc: {
      ar: "استخرج النصوص والفقرات والصور والجداول من PDF إلى ملف Word (.docx) يسهل تحريره.",
      en: "Transform PDF pages into editable Word (.docx) preserving paragraphs, tables, and graphics.",
    },
    icon: "FileSpreadsheet",
    accentGradient: "from-blue-600 to-violet-600",
    badgeBg: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    popular: true,
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: true,
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف PDF المراد تحويله إلى Word.",
      "Upload the PDF file you want to convert.",
      "انتظر المعاينة وتأكد من عدد الصفحات.",
      "Review the detected page count.",
      "ابدأ التحويل وحمّل ملف DOCX القابل للتعديل.",
      "Convert and download your editable DOCX file."
    ),
    options: [],
    defaultOptions: {},
  },
  {
    id: "pdf-to-jpg",
    slug: "pdf-to-jpg",
    category: "from-pdf",
    title: { ar: "PDF إلى JPG", en: "PDF to JPG" },
    shortDesc: {
      ar: "تحويل كل صفحة من PDF إلى صورة JPG عالية الدقة مع تحميل ZIP جماعي.",
      en: "Render every PDF page as a high-DPI JPG image with batch ZIP download.",
    },
    longDesc: {
      ar: "اختر دقة الوضوح (DPI) وحوّل صفحات PDF إلى صور JPG منفصلة أو ملف مضغوط ZIP.",
      en: "Pick output DPI and render PDF pages into crisp JPG images or a single ZIP archive.",
    },
    icon: "ImageDown",
    accentGradient: "from-amber-500 to-violet-600",
    badgeBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    popular: true,
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف PDF.",
      "Upload your PDF document.",
      "اختر دقة الصور (150 أو 200 أو 300 DPI).",
      "Choose rendering resolution (150, 200, or 300 DPI).",
      "حمّل الصور فردياً أو جميعها في ملف ZIP.",
      "Download images individually or all in a ZIP."
    ),
    options: [
      {
        key: "dpi",
        type: "select",
        label: { ar: "دقة التصدير (DPI)", en: "Resolution (DPI)" },
        defaultValue: "200",
        choices: [
          { value: "150", label: { ar: "150 DPI (سريع)", en: "150 DPI (Fast)" } },
          { value: "200", label: { ar: "200 DPI (متوازن)", en: "200 DPI (Balanced)" } },
          { value: "300", label: { ar: "300 DPI (طباعة فائقة)", en: "300 DPI (High Print)" } },
        ],
      },
      {
        key: "quality",
        type: "range",
        label: { ar: "جودة JPG (%)", en: "JPG Quality (%)" },
        defaultValue: 90,
        min: 50,
        max: 100,
        step: 5,
      },
    ],
    defaultOptions: { dpi: 200, quality: 90 },
  },
  {
    id: "pdf-to-png",
    slug: "pdf-to-png",
    category: "from-pdf",
    title: { ar: "PDF إلى PNG", en: "PDF to PNG" },
    shortDesc: {
      ar: "تصدير صفحات PDF كصور PNG بدون فقدان في التفاصيل الدقيقة.",
      en: "Export PDF pages as lossless PNG images with sharp text edges.",
    },
    longDesc: {
      ar: "مثالي للرسوم الهندسية والنصوص الدقيقة؛ استخرج كل صفحة كصورة PNG نقية بدقة تصل إلى 300 DPI.",
      en: "Ideal for diagrams and crisp typography; export each page as a lossless PNG up to 300 DPI.",
    },
    icon: "FileImage",
    accentGradient: "from-indigo-500 to-cyan-500",
    badgeBg: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف PDF.",
      "Upload your PDF file.",
      "حدد دقة التصدير المطلوبة.",
      "Select the export DPI.",
      "حمّل صور PNG منفصلة أو في ملف ZIP.",
      "Download individual PNGs or a ZIP archive."
    ),
    options: [
      {
        key: "dpi",
        type: "select",
        label: { ar: "دقة التصدير (DPI)", en: "Resolution (DPI)" },
        defaultValue: "200",
        choices: [
          { value: "150", label: { ar: "150 DPI", en: "150 DPI" } },
          { value: "200", label: { ar: "200 DPI", en: "200 DPI" } },
          { value: "300", label: { ar: "300 DPI", en: "300 DPI" } },
        ],
      },
    ],
    defaultOptions: { dpi: 200 },
  },
  {
    id: "pdf-to-powerpoint",
    slug: "pdf-to-powerpoint",
    category: "from-pdf",
    title: { ar: "PDF إلى PowerPoint", en: "PDF to PowerPoint" },
    shortDesc: {
      ar: "تحويل صفحات PDF إلى عرض تقديمي PPTX بشرائح منظمة.",
      en: "Convert PDF pages into a structured PowerPoint PPTX presentation.",
    },
    longDesc: {
      ar: "حوّل تقاريرك وملفات PDF إلى شرائح PowerPoint جاهزة للعرض مع تضمين النصوص في الملاحظات.",
      en: "Turn PDF reports into ready-to-present PPTX slides with extracted text notes.",
    },
    icon: "Presentation",
    accentGradient: "from-rose-500 to-orange-500",
    badgeBg: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: true,
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف PDF.",
      "Upload your PDF file.",
      "اضبط دقة شرائح العرض إن رغبت.",
      "Adjust slide rendering quality if needed.",
      "حمّل ملف PPTX النهائي.",
      "Download your PPTX presentation."
    ),
    options: [],
    defaultOptions: {},
  },
  {
    id: "pdf-to-excel",
    slug: "pdf-to-excel",
    category: "from-pdf",
    title: { ar: "PDF إلى Excel", en: "PDF to Excel" },
    shortDesc: {
      ar: "استخراج الجداول والبيانات من PDF إلى أوراق عمل Excel (XLSX).",
      en: "Extract tables and structured rows from PDF into Excel XLSX sheets.",
    },
    longDesc: {
      ar: "تعرّف على الجداول داخل ملفات PDF واستخرجها إلى مصنف Excel متعدد الأوراق منظم بدقة.",
      en: "Detect bordered and structured tables across PDF pages and export them to XLSX sheets.",
    },
    icon: "Table",
    accentGradient: "from-emerald-600 to-green-500",
    badgeBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: true,
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف PDF يحتوي على جداول أو بيانات.",
      "Upload a PDF containing tables or tabular data.",
      "يتم فحص الجداول في كل صفحة تلقائياً.",
      "Tables across pages are detected automatically.",
      "حمّل ملف XLSX الجاهز للتعديل والتحليل.",
      "Download the ready-to-edit XLSX workbook."
    ),
    options: [],
    defaultOptions: {},
  },
  {
    id: "pdf-to-text",
    slug: "pdf-to-text",
    category: "from-pdf",
    title: { ar: "PDF إلى نص (+ OCR)", en: "PDF to Text (+ OCR)" },
    shortDesc: {
      ar: "استخراج النص من ملفات PDF العادية والمصوّرة تلقائياً بتقنية OCR.",
      en: "Extract text from native or scanned PDFs with automatic OCR fallback.",
    },
    longDesc: {
      ar: "استخرج النصوص العربية والإنجليزية من أي PDF، مع تشغيل التعرف الضوئي OCR تلقائياً للصفحات الممسوحة ضوئياً.",
      en: "Extract Arabic & English text from PDFs, running OCR automatically on scanned image pages.",
    },
    icon: "ScanText",
    accentGradient: "from-violet-600 to-blue-600",
    badgeBg: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "none",
    capabilityHint: "ocr",
    steps: stdSteps(
      "ارفع ملف PDF نصياً أو ممسوحاً ضوئياً.",
      "Upload a text-based or scanned PDF.",
      "اختر لغة التعرف الضوئي عند الحاجة.",
      "Select OCR language preference if scanned.",
      "انسخ النص المستخرج مباشرة أو حمّله كملف TXT.",
      "Copy extracted text directly or download as TXT."
    ),
    options: [
      {
        key: "enable_ocr",
        type: "boolean",
        label: {
          ar: "تفعيل التعرف الضوئي OCR تلقائياً للصفحات المصوّرة",
          en: "Enable automatic OCR for scanned pages",
        },
        defaultValue: true,
      },
      {
        key: "ocr_lang",
        type: "select",
        label: { ar: "لغة OCR للصفحات المصورة", en: "OCR Language for Scanned Pages" },
        defaultValue: "ara+eng",
        choices: [
          { value: "ara+eng", label: { ar: "العربية + الإنجليزية", en: "Arabic + English" } },
          { value: "ara", label: { ar: "العربية فقط", en: "Arabic Only" } },
          { value: "eng", label: { ar: "الإنجليزية فقط", en: "English Only" } },
        ],
        showWhen: { key: "enable_ocr", equals: true },
      },
    ],
    defaultOptions: { enable_ocr: true, ocr_lang: "ara+eng" },
  },
  {
    id: "extract-pdf-images",
    slug: "extract-pdf-images",
    category: "from-pdf",
    title: { ar: "استخراج الصور من PDF", en: "Extract PDF Images" },
    shortDesc: {
      ar: "استخراج جميع الصور المضمّنة الأصلية داخل PDF بجودتها الكاملة بدون تكرار.",
      en: "Extract all original embedded images from a PDF at full resolution.",
    },
    longDesc: {
      ar: "احصل على كل الصور الفوتوغرافية والرسومات المخزنة داخل PDF في ملفات مستقلة أو أرشيف ZIP.",
      en: "Pull every embedded photo and graphic out of your PDF cleanly, deduplicated into a ZIP.",
    },
    icon: "Image",
    accentGradient: "from-purple-600 to-pink-600",
    badgeBg: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف PDF.",
      "Upload your PDF file.",
      "يتم مسح الملف واستخراج الصور الفريدة.",
      "The file is scanned for unique embedded images.",
      "حمّل الصور أو احصل عليها كلها في ملف ZIP.",
      "Download individual images or the full ZIP."
    ),
    options: [],
    defaultOptions: {},
  },

  /* ===================== 3. PDF EDIT (15 tools) ===================== */
  {
    id: "merge-pdf",
    slug: "merge-pdf",
    category: "pdf-edit",
    title: { ar: "دمج ملفات PDF", en: "Merge PDF" },
    shortDesc: {
      ar: "ادمج عدة ملفات PDF في مستند واحد بالترتيب الذي تريده بسهولة.",
      en: "Combine multiple PDF documents into a single file in any order.",
    },
    longDesc: {
      ar: "ارفع ملفين أو أكثر من PDF، رتّبها بالسحب والإفلات، ثم ادمجها في ملف واحد متكامل.",
      en: "Upload two or more PDFs, arrange their order via drag-and-drop, and merge into one file.",
    },
    icon: "Combine",
    accentGradient: "from-violet-600 to-indigo-600",
    badgeBg: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    popular: true,
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: true,
    minFiles: 2,
    editorMode: "page-grid",
    pageSelectionMode: "reorder",
    steps: stdSteps(
      "ارفع ملفين أو أكثر بصيغة PDF.",
      "Upload two or more PDF files.",
      "رتّب الملفات حسب التسلسل المطلوب.",
      "Reorder files to match your desired sequence.",
      "اضغط دمج وحمّل الملف الموحّد فوراً.",
      "Merge and download your combined PDF."
    ),
    options: [],
    defaultOptions: {},
  },
  {
    id: "split-pdf",
    slug: "split-pdf",
    category: "pdf-edit",
    title: { ar: "تقسيم PDF", en: "Split PDF" },
    shortDesc: {
      ar: "قسّم ملف PDF حسب نطاق الصفحات أو كل N صفحات أو إلى صفحات فردية.",
      en: "Split a PDF by page ranges, every N pages, or into single-page files.",
    },
    longDesc: {
      ar: "فصل صفحات PDF بسرعة إلى ملفات مستقلة حسب النطاقات (مثل 1-3, 4-8) أو كل صفحة لوحدها.",
      en: "Split a large PDF into separate documents by custom page ranges or fixed intervals.",
    },
    icon: "Scissors",
    accentGradient: "from-rose-600 to-violet-600",
    badgeBg: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
    popular: true,
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف PDF المراد تقسيمه.",
      "Upload the PDF document to split.",
      "اختر طريقة التقسيم (نطاقات مخصصة، كل N صفحات، أو صفحة بصفحة).",
      "Choose split mode (ranges, every N pages, or single pages).",
      "حمّل الملفات الناتجة أو أرشيف ZIP الكامل.",
      "Download split PDFs or the complete ZIP archive."
    ),
    options: [
      {
        key: "mode",
        type: "select",
        label: { ar: "طريقة التقسيم", en: "Split Mode" },
        defaultValue: "all",
        choices: [
          { value: "all", label: { ar: "كل صفحة في ملف مستقل", en: "Every Page Separately" } },
          { value: "every_n", label: { ar: "تقسيم كل N صفحات", en: "Every N Pages" } },
          { value: "ranges", label: { ar: "نطاقات مخصصة (مثال: 1-3, 4-6)", en: "Custom Ranges (e.g. 1-3, 4-6)" } },
        ],
      },
      {
        key: "every_n",
        type: "number",
        label: { ar: "عدد الصفحات في كل جزء", en: "Pages per Part" },
        defaultValue: 2,
        min: 1,
        max: 500,
        showWhen: { key: "mode", equals: "every_n" },
      },
      {
        key: "ranges",
        type: "text",
        label: { ar: "النطاقات", en: "Page Ranges" },
        defaultValue: "1-2, 3-4",
        placeholder: { ar: "مثال: 1-3, 4-6, 8", en: "Example: 1-3, 4-6, 8" },
        showWhen: { key: "mode", equals: "ranges" },
      },
    ],
    defaultOptions: { mode: "all", every_n: 2, ranges: "" },
  },
  {
    id: "compress-pdf",
    slug: "compress-pdf",
    category: "pdf-edit",
    title: { ar: "ضغط PDF", en: "Compress PDF" },
    shortDesc: {
      ar: "تقليص حجم ملف PDF بشكل ذكي مع عرض نسبة التوفير والحفاظ على الوضوح.",
      en: "Shrink PDF file size smartly with real compression ratio metrics.",
    },
    longDesc: {
      ar: "اختر مستوى الضغط (منخفض / متوسط / عالٍ) لتقليل حجم الصور وتدفقات البيانات داخل PDF.",
      en: "Select low, medium, or high compression to optimize streams and embedded images.",
    },
    icon: "Minimize2",
    accentGradient: "from-emerald-600 to-violet-600",
    badgeBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    popular: true,
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: true,
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف أو أكثر بصيغة PDF.",
      "Upload one or more PDF files.",
      "اختر مستوى الضغط المناسب بين الحجم والجودة.",
      "Choose your compression level.",
      "شاهد نسبة التوفير المحققة وحمّل الملف المضغوط.",
      "View exact space saved and download the compressed PDF."
    ),
    options: [
      {
        key: "level",
        type: "select",
        label: { ar: "مستوى الضغط", en: "Compression Level" },
        defaultValue: "medium",
        choices: [
          { value: "low", label: { ar: "منخفض (أعلى جودة)", en: "Low (Best Quality)" } },
          { value: "medium", label: { ar: "متوسط (توازن مثالي)", en: "Medium (Balanced)" } },
          { value: "high", label: { ar: "عالٍ (أصغر حجم ممكن)", en: "High (Maximum Savings)" } },
        ],
      },
    ],
    defaultOptions: { level: "medium" },
  },
  {
    id: "rotate-pdf",
    slug: "rotate-pdf",
    category: "pdf-edit",
    title: { ar: "تدوير صفحات PDF", en: "Rotate PDF" },
    shortDesc: {
      ar: "تدوير جميع صفحات PDF أو صفحات محددة بزاوية 90 أو 180 أو 270 درجة.",
      en: "Rotate all or selected PDF pages by 90, 180, or 270 degrees.",
    },
    longDesc: {
      ar: "اختر الصفحات التي تحتاج لتدوير مباشرة من شبكة المعاينة وحدد الزاوية المناسبة.",
      en: "Click pages directly in the visual grid to pick which ones to rotate and at what angle.",
    },
    icon: "RotateCw",
    accentGradient: "from-indigo-600 to-blue-600",
    badgeBg: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "page-grid",
    pageSelectionMode: "select-rotate",
    steps: stdSteps(
      "ارفع ملف PDF.",
      "Upload your PDF document.",
      "انقر على الصفحات المطلوبة أو اتركها لتدوير الكل، واختر الزاوية.",
      "Select specific pages (or all) and pick the rotation angle.",
      "نفّذ التدوير وحمّل الملف المصحح.",
      "Apply rotation and download."
    ),
    options: [
      {
        key: "angle",
        type: "select",
        label: { ar: "زاوية التدوير", en: "Rotation Angle" },
        defaultValue: "90",
        choices: [
          { value: "90", label: { ar: "90° مع عقارب الساعة", en: "90° Clockwise" } },
          { value: "180", label: { ar: "180° قلب رأسي", en: "180° Upside Down" } },
          { value: "270", label: { ar: "270° عكس عقارب الساعة", en: "270° Counter-Clockwise" } },
        ],
      },
    ],
    defaultOptions: { angle: 90, pages: [] },
  },
  {
    id: "delete-pdf-pages",
    slug: "delete-pdf-pages",
    category: "pdf-edit",
    title: { ar: "حذف صفحات PDF", en: "Delete PDF Pages" },
    shortDesc: {
      ar: "حدّد الصفحات غير المرغوب فيها بصرياً واحذفها من ملف PDF نهائياً.",
      en: "Visually select unwanted pages and remove them cleanly from your PDF.",
    },
    longDesc: {
      ar: "استعرض مصغرات جميع صفحات المستند، حدّد الصفحات الزائدة بنقرة واحدة، واحفظ الملف النظيف.",
      en: "Browse thumbnails of every page, click the ones to remove, and export the clean PDF.",
    },
    icon: "Trash2",
    accentGradient: "from-red-600 to-rose-600",
    badgeBg: "bg-red-500/10 text-red-600 dark:text-red-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "page-grid",
    pageSelectionMode: "select-delete",
    steps: stdSteps(
      "ارفع ملف PDF.",
      "Upload your PDF file.",
      "انقر على الصفحات المراد حذفها في شبكة الصفحات.",
      "Click the pages you want to delete in the grid.",
      "احذف الصفحات المحددة وحمّل المستند الجديد.",
      "Remove selected pages and download."
    ),
    options: [],
    defaultOptions: { pages: [] },
  },
  {
    id: "reorder-pdf-pages",
    slug: "reorder-pdf-pages",
    category: "pdf-edit",
    title: { ar: "إعادة ترتيب صفحات PDF", en: "Reorder PDF Pages" },
    shortDesc: {
      ar: "اسحب وأفلت مصغرات الصفحات لتغيير ترتيبها وحفظ الترتيب الجديد.",
      en: "Drag and drop page thumbnails to rearrange your PDF sequence.",
    },
    longDesc: {
      ar: "رتّب صفحات أي مستند PDF بسهولة عبر لوحة السحب والإفلات التفاعلية قبل التصدير.",
      en: "Visually drag page cards into any order you need and save a fresh PDF.",
    },
    icon: "ArrowUpDown",
    accentGradient: "from-violet-600 to-purple-600",
    badgeBg: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "page-grid",
    pageSelectionMode: "reorder",
    steps: stdSteps(
      "ارفع ملف PDF لعرض مصغرات صفحاته.",
      "Upload your PDF to view page thumbnails.",
      "اسحب الصفحات أو استخدم أزرار التحريك لترتيبها.",
      "Drag pages or use move buttons to reorder.",
      "احفظ الترتيب الجديد وحمّل الملف.",
      "Save the new order and download."
    ),
    options: [],
    defaultOptions: { order: [] },
  },
  {
    id: "extract-pdf-pages",
    slug: "extract-pdf-pages",
    category: "pdf-edit",
    title: { ar: "استخراج صفحات PDF", en: "Extract PDF Pages" },
    shortDesc: {
      ar: "اختر صفحات معينة من PDF واستخرجها في ملف PDF جديد أو ملفات منفصلة.",
      en: "Pick specific pages from a PDF and save them into a new document.",
    },
    longDesc: {
      ar: "حدّد الصفحات المطلوبة من المعاينة المرئية أو اكتب أرقامها لاستخلاصها بدقة.",
      en: "Click desired pages in the visual grid to extract them into a standalone PDF.",
    },
    icon: "FilePlus",
    accentGradient: "from-blue-600 to-cyan-600",
    badgeBg: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "page-grid",
    pageSelectionMode: "select-extract",
    steps: stdSteps(
      "ارفع ملف PDF.",
      "Upload your PDF document.",
      "انقر على الصفحات التي تريد الاحتفاظ بها.",
      "Click the pages you want to extract.",
      "اضغط تنفيذ وحمّل الملف المستخرج.",
      "Extract and download your new PDF."
    ),
    options: [
      {
        key: "separate_files",
        type: "boolean",
        label: { ar: "حفظ كل صفحة في ملف مستقل (ZIP)", en: "Save each page as a separate PDF (ZIP)" },
        defaultValue: false,
      },
    ],
    defaultOptions: { pages: [], separate_files: false },
  },
  {
    id: "add-page-numbers",
    slug: "add-page-numbers",
    category: "pdf-edit",
    title: { ar: "إضافة أرقام الصفحات", en: "Add Page Numbers" },
    shortDesc: {
      ar: "ترقيم صفحات PDF بأرقام إنجليزية أو عربية مع التحكم بالموضع والحجم واللون.",
      en: "Number PDF pages in Latin or Arabic digits with custom position and styling.",
    },
    longDesc: {
      ar: "اختر موضع الترقيم (الأسفل/الأعلى، يمين/وسط/يسار)، التنسيق (مثل 1 أو 1 / 10)، ونوع الأرقام.",
      en: "Customize placement, numbering format, starting index, font size, and color.",
    },
    icon: "Hash",
    accentGradient: "from-indigo-600 to-violet-600",
    badgeBg: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف PDF.",
      "Upload your PDF file.",
      "حدد موضع الرقم وصيغته ولغته وحجمه.",
      "Set position, format, numeral style, and font size.",
      "طبّق الترقيم وحمّل الملف المرقم.",
      "Apply page numbers and download."
    ),
    options: [
      {
        key: "position",
        type: "select",
        label: { ar: "موضع الترقيم", en: "Position" },
        defaultValue: "bottom-center",
        choices: [
          { value: "bottom-center", label: { ar: "أسفل الوسط", en: "Bottom Center" } },
          { value: "bottom-right", label: { ar: "أسفل اليمين", en: "Bottom Right" } },
          { value: "bottom-left", label: { ar: "أسفل اليسار", en: "Bottom Left" } },
          { value: "top-center", label: { ar: "أعلى الوسط", en: "Top Center" } },
          { value: "top-right", label: { ar: "أعلى اليمين", en: "Top Right" } },
          { value: "top-left", label: { ar: "أعلى اليسار", en: "Top Left" } },
        ],
      },
      {
        key: "format",
        type: "select",
        label: { ar: "صيغة الترقيم", en: "Format" },
        defaultValue: "{n} / {total}",
        choices: [
          { value: "{n}", label: { ar: "رقم فقط (1)", en: "Number only (1)" } },
          { value: "{n} / {total}", label: { ar: "1 / 10", en: "1 / 10" } },
          { value: "Page {n}", label: { ar: "Page 1", en: "Page 1" } },
          { value: "صفحة {n}", label: { ar: "صفحة 1", en: "صفحة 1" } },
        ],
      },
      {
        key: "numerals",
        type: "select",
        label: { ar: "نظام الأرقام", en: "Numeral System" },
        defaultValue: "latin",
        choices: [
          { value: "latin", label: { ar: "أرقام إنجليزية (1, 2, 3)", en: "Latin Digits (1, 2, 3)" } },
          { value: "arabic", label: { ar: "أرقام عربية (١، ٢، ٣)", en: "Eastern Arabic Digits (١, ٢, ٣)" } },
        ],
      },
      {
        key: "start_number",
        type: "number",
        label: { ar: "البدء من رقم", en: "Start From" },
        defaultValue: 1,
        min: 1,
        max: 10000,
      },
      {
        key: "font_size",
        type: "number",
        label: { ar: "حجم الخط", en: "Font Size" },
        defaultValue: 11,
        min: 7,
        max: 32,
      },
      {
        key: "color",
        type: "color",
        label: { ar: "لون النص", en: "Text Color" },
        defaultValue: "#334155",
      },
    ],
    defaultOptions: {
      position: "bottom-center",
      format: "{n}",
      numerals: "latin",
      start_number: 1,
      font_size: 11,
      color: "#334155",
    },
  },
  {
    id: "add-watermark",
    slug: "add-watermark",
    category: "pdf-edit",
    title: { ar: "إضافة علامة مائية", en: "Add Watermark" },
    shortDesc: {
      ar: "أضف علامة مائية نصية عربية/إنجليزية مع التحكم بالشفافية والزاوية واللون.",
      en: "Stamp custom text watermarks with opacity, rotation angle, and color control.",
    },
    longDesc: {
      ar: "احمِ ملكية مستنداتك بإضافة نص مثل 'سري' أو اسم شركتك في المنتصف أو بشكل متكرر على الصفحات.",
      en: "Protect documents by stamping centered or tiled text watermarks across all PDF pages.",
    },
    icon: "Stamp",
    accentGradient: "from-purple-600 to-indigo-600",
    badgeBg: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف PDF.",
      "Upload your PDF file.",
      "أدخل نص العلامة المائية واضبط الشفافية والزاوية واللون.",
      "Enter watermark text and adjust opacity, angle, and color.",
      "طبّق العلامة المائية وحمّل المستند.",
      "Apply watermark and download."
    ),
    options: [
      {
        key: "text",
        type: "text",
        label: { ar: "نص العلامة المائية", en: "Watermark Text" },
        defaultValue: "CONFIDENTIAL",
        placeholder: { ar: "مثال: سري للغاية / PDF Master", en: "e.g. CONFIDENTIAL" },
        required: true,
      },
      {
        key: "opacity",
        type: "range",
        label: { ar: "الشفافية", en: "Opacity" },
        defaultValue: 0.25,
        min: 0.05,
        max: 0.9,
        step: 0.05,
      },
      {
        key: "angle",
        type: "number",
        label: { ar: "زاوية الميل (درجة)", en: "Angle (Degrees)" },
        defaultValue: 45,
        min: -90,
        max: 90,
      },
      {
        key: "font_size",
        type: "number",
        label: { ar: "حجم الخط", en: "Font Size" },
        defaultValue: 48,
        min: 14,
        max: 120,
      },
      {
        key: "color",
        type: "color",
        label: { ar: "اللون", en: "Color" },
        defaultValue: "#7C3AED",
      },
      {
        key: "tile",
        type: "boolean",
        label: { ar: "تكرار العلامة على كامل الصفحة", en: "Tile across entire page" },
        defaultValue: false,
      },
    ],
    defaultOptions: {
      text: "CONFIDENTIAL",
      opacity: 0.25,
      angle: 45,
      font_size: 48,
      color: "#7C3AED",
      tile: false,
    },
  },
  {
    id: "protect-pdf",
    slug: "protect-pdf",
    category: "pdf-edit",
    title: { ar: "حماية PDF بكلمة مرور", en: "Protect PDF" },
    shortDesc: {
      ar: "تشفير ملف PDF بكلمة مرور قوية AES-256 وضبط صلاحيات الطباعة والنسخ.",
      en: "Encrypt PDFs with AES-256 passwords and restrict printing or copying.",
    },
    longDesc: {
      ar: "أمّن مستنداتك الحساسة بتشفير AES-256 قياسي مع إمكانية منع النسخ أو الطباعة بدون إذن.",
      en: "Secure sensitive documents with AES-256 encryption and customizable permission flags.",
    },
    icon: "Lock",
    accentGradient: "from-slate-700 to-violet-700",
    badgeBg: "bg-slate-500/10 text-slate-700 dark:text-slate-300",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف PDF.",
      "Upload your PDF document.",
      "أدخل كلمة مرور الفتح وحدد صلاحيات الطباعة والنسخ.",
      "Set a password and configure permissions.",
      "شفّر الملف وحمّل النسخة المحمية.",
      "Encrypt and download your protected PDF."
    ),
    options: [
      {
        key: "user_password",
        type: "password",
        label: { ar: "كلمة مرور الفتح", en: "Open Password" },
        defaultValue: "",
        placeholder: { ar: "أدخل كلمة مرور قوية...", en: "Enter a strong password..." },
        required: true,
      },
      {
        key: "owner_password",
        type: "password",
        label: { ar: "كلمة مرور الصلاحيات (اختياري)", en: "Owner Permissions Password (Optional)" },
        defaultValue: "",
        placeholder: { ar: "تُستخدم نفس كلمة الفتح إذا تُركت فارغة", en: "Defaults to open password if empty" },
      },
      {
        key: "allow_printing",
        type: "boolean",
        label: { ar: "السماح بالطباعة", en: "Allow Printing" },
        defaultValue: true,
      },
      {
        key: "allow_copying",
        type: "boolean",
        label: { ar: "السماح بنسخ النص", en: "Allow Copying Text" },
        defaultValue: false,
      },
    ],
    defaultOptions: {
      user_password: "",
      owner_password: "",
      allow_printing: true,
      allow_copying: false,
    },
  },
  {
    id: "unlock-pdf",
    slug: "unlock-pdf",
    category: "pdf-edit",
    title: { ar: "إزالة حماية PDF", en: "Unlock PDF" },
    shortDesc: {
      ar: "إزالة كلمة المرور والقيود من ملف PDF عند امتلاك كلمة المرور الصحيحة.",
      en: "Remove password protection and restrictions when you have the password.",
    },
    longDesc: {
      ar: "أدخل كلمة المرور الحالية لملف PDF المحمي لفك التشفير وحفظ نسخة مفتوحة للاستخدام الدائم.",
      en: "Enter the current password of your encrypted PDF to save an unlocked copy.",
    },
    icon: "Unlock",
    accentGradient: "from-teal-600 to-blue-600",
    badgeBg: "bg-teal-500/10 text-teal-600 dark:text-teal-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "none",
    steps: stdSteps(
      "ارفع ملف PDF المحمي بكلمة مرور.",
      "Upload the password-protected PDF.",
      "أدخل كلمة المرور الخاصة بالملف.",
      "Enter the document password.",
      "فك الحماية وحمّل النسخة غير المشفرة.",
      "Unlock and download your open PDF."
    ),
    options: [
      {
        key: "password",
        type: "password",
        label: { ar: "كلمة مرور الملف الحالية", en: "Current PDF Password" },
        defaultValue: "",
        placeholder: { ar: "أدخل كلمة المرور...", en: "Enter PDF password..." },
        required: true,
      },
    ],
    defaultOptions: { password: "" },
  },
  {
    id: "sign-pdf",
    slug: "sign-pdf",
    category: "pdf-edit",
    title: { ar: "توقيع PDF إلكترونياً", en: "Sign PDF" },
    shortDesc: {
      ar: "ارسم توقيعك أو اكتبه أو ارفعه كصورة وضعْه في الموضع الدقيق على الصفحة.",
      en: "Draw, type, or upload your signature and place it accurately on any page.",
    },
    longDesc: {
      ar: "لوحة توقيع متكاملة مع معاينة تفاعلية للصفحة لتحديد مكان وحجم التوقيع بدقة متناهية.",
      en: "Full signature studio with interactive page placement preview for exact sizing and coordinates.",
    },
    icon: "PenTool",
    accentGradient: "from-violet-600 to-blue-700",
    badgeBg: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    popular: true,
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "signature",
    steps: stdSteps(
      "ارفع مستند PDF لعرض صفحاته.",
      "Upload your PDF to preview its pages.",
      "ارسم توقيعك أو اكتبه، ثم اسحبه للموضع المطلوب.",
      "Draw or type your signature and drag it onto the page.",
      "ثبّت التوقيع وحمّل المستند الموقّع.",
      "Apply the signature and download the signed PDF."
    ),
    options: [],
    defaultOptions: {
      page: 1,
      x: 0.62,
      y: 0.78,
      width: 0.25,
      height: 0.1,
    },
  },
  {
    id: "edit-pdf",
    slug: "edit-pdf",
    category: "pdf-edit",
    title: { ar: "تعديل محتوى PDF", en: "Edit PDF" },
    shortDesc: {
      ar: "أضف نصوصاً وختوماً وصوراً فوق صفحات PDF مع تحديد الموضع والحجم واللون.",
      en: "Place custom text labels and images directly onto PDF pages interactively.",
    },
    longDesc: {
      ar: "محرر تفاعلي يتيح لك إضافة مربعات نص عربية/إنجليزية وصور في أي موضع على صفحات PDF.",
      en: "Interactive canvas allowing you to place bilingual text annotations and images on any page.",
    },
    icon: "Edit3",
    accentGradient: "from-blue-600 to-purple-600",
    badgeBg: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "pdf-edit",
    steps: stdSteps(
      "ارفع ملف PDF.",
      "Upload your PDF file.",
      "أضف نصوصاً أو صوراً وحرّكها فوق معاينة الصفحة.",
      "Add text or image overlays and drag them into position.",
      "احفظ التعديلات وحمّل ملف PDF المعدّل.",
      "Save changes and download your edited PDF."
    ),
    options: [],
    defaultOptions: { annotations: [] },
  },
  {
    id: "crop-pdf",
    slug: "crop-pdf",
    category: "pdf-edit",
    title: { ar: "قص هوامش PDF", en: "Crop PDF" },
    shortDesc: {
      ar: "اقتطاع الهوامش البيضاء الزائدة من صفحات PDF عبر المعاينة المرئية.",
      en: "Trim unwanted page margins interactively with a live visual crop overlay.",
    },
    longDesc: {
      ar: "اضبط هوامش القص من الجوانب الأربعة مع معاينة فورية لإطار القص قبل تطبيقه على المستند.",
      en: "Fine-tune crop margins on all four sides with a live preview frame before saving.",
    },
    icon: "Crop",
    accentGradient: "from-indigo-600 to-purple-600",
    badgeBg: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: false,
    editorMode: "pdf-edit",
    steps: stdSteps(
      "ارفع ملف PDF.",
      "Upload your PDF document.",
      "حدد هوامش القص من المعاينة التفاعلية.",
      "Adjust crop margins using the visual overlay.",
      "طبّق القص وحمّل الملف المقصوص.",
      "Apply crop and download."
    ),
    options: [],
    defaultOptions: { pages: "all", left: 0.05, top: 0.05, right: 0.95, bottom: 0.95 },
  },
  {
    id: "compare-pdf",
    slug: "compare-pdf",
    category: "pdf-edit",
    title: { ar: "مقارنة ملفين PDF", en: "Compare PDF" },
    shortDesc: {
      ar: "مقارنة ذكية للنصوص والاختلافات البصرية بين نسختين من ملف PDF.",
      en: "Compare two PDF versions with text diff and visual side-by-side highlights.",
    },
    longDesc: {
      ar: "ارفع النسخة الأصلية والنسخة المعدّلة لاكتشاف الإضافات والحذوفات النصية والبصرية في تقرير PDF وصور مقارنة.",
      en: "Upload an original and modified PDF to get a visual diff report and highlighted page comparisons.",
    },
    icon: "GitCompare",
    accentGradient: "from-fuchsia-600 to-indigo-600",
    badgeBg: "bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400",
    acceptedExtensions: [".pdf"],
    acceptMime: ".pdf,application/pdf",
    multiple: true,
    minFiles: 2,
    maxFiles: 2,
    editorMode: "compare",
    steps: stdSteps(
      "ارفع ملفي PDF (الأول الأصلي والثاني المعدّل).",
      "Upload two PDF files (original first, modified second).",
      "يتم تحليل النصوص والصفحات بصرياً ونصياً.",
      "Text and visual differences are analyzed page by page.",
      "اطّلع على ملخص الفروقات وحمّل تقرير المقارنة.",
      "Inspect the diff summary and download the report PDF."
    ),
    options: [],
    defaultOptions: {},
  },

  /* ===================== 4. IMAGE TOOLS (7 unique + images-to-pdf) ===================== */
  {
    id: "convert-image",
    slug: "convert-image",
    category: "image-tools",
    title: { ar: "تحويل صيغ الصور", en: "Convert Image" },
    shortDesc: {
      ar: "تحويل الصور بين JPG وPNG وWEBP وBMP وTIFF دفعة واحدة.",
      en: "Batch-convert images between JPG, PNG, WEBP, BMP, and TIFF.",
    },
    longDesc: {
      ar: "حوّل صورة أو عشرات الصور بسرعة إلى الصيغة المطلوبة مع تحكم في الجودة وتحميل جماعي ZIP.",
      en: "Convert single or batch images to your target format with quality control and ZIP download.",
    },
    icon: "RefreshCw",
    accentGradient: "from-violet-600 to-pink-600",
    badgeBg: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    acceptedExtensions: [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tiff"],
    acceptMime: "image/*,.jpg,.jpeg,.png,.webp,.bmp,.tiff",
    multiple: true,
    editorMode: "none",
    steps: stdSteps(
      "ارفع صورة أو مجموعة صور.",
      "Upload one or more images.",
      "اختر الصيغة المستهدفة وجودة الحفظ.",
      "Select the target format and quality.",
      "حمّل الصور المحوّلة فردياً أو في ZIP.",
      "Download converted images or ZIP archive."
    ),
    options: [
      {
        key: "target_format",
        type: "select",
        label: { ar: "الصيغة المستهدفة", en: "Target Format" },
        defaultValue: "png",
        choices: [
          { value: "png", label: { ar: "PNG (يدعم الشفافية)", en: "PNG (Lossless)" } },
          { value: "jpg", label: { ar: "JPG (حجم أصغر)", en: "JPG (Compact)" } },
          { value: "webp", label: { ar: "WEBP (للويب الحديث)", en: "WEBP (Modern Web)" } },
          { value: "bmp", label: { ar: "BMP", en: "BMP" } },
          { value: "tiff", label: { ar: "TIFF", en: "TIFF" } },
        ],
      },
      {
        key: "quality",
        type: "range",
        label: { ar: "الجودة (%)", en: "Quality (%)" },
        defaultValue: 90,
        min: 30,
        max: 100,
        step: 5,
      },
    ],
    defaultOptions: { target_format: "png", quality: 90 },
  },
  {
    id: "compress-image",
    slug: "compress-image",
    category: "image-tools",
    title: { ar: "ضغط الصور", en: "Compress Image" },
    shortDesc: {
      ar: "تقليل حجم الصور بنسبة كبيرة مع الحفاظ على النقاء البصري.",
      en: "Reduce image file sizes significantly while preserving visual clarity.",
    },
    longDesc: {
      ar: "اضغط صور JPG وPNG وWEBP مع عرض الحجم قبل وبعد ونسبة التوفير الدقيقة.",
      en: "Optimize JPG, PNG, and WEBP images with clear before/after file size savings.",
    },
    icon: "Minimize2",
    accentGradient: "from-emerald-500 to-teal-600",
    badgeBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    popular: true,
    acceptedExtensions: [".jpg", ".jpeg", ".png", ".webp"],
    acceptMime: "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp",
    multiple: true,
    editorMode: "none",
    steps: stdSteps(
      "ارفع الصور المراد ضغطها.",
      "Upload the images to compress.",
      "اضبط شريط الجودة لاختيار درجة الضغط.",
      "Adjust the quality slider.",
      "حمّل الصور المضغوطة وشاهد المساحة الموفّرة.",
      "Download compressed images and view saved space."
    ),
    options: [
      {
        key: "quality",
        type: "range",
        label: { ar: "جودة الصورة (%)", en: "Image Quality (%)" },
        defaultValue: 70,
        min: 20,
        max: 95,
        step: 5,
      },
    ],
    defaultOptions: { quality: 70 },
  },
  {
    id: "resize-image",
    slug: "resize-image",
    category: "image-tools",
    title: { ar: "تغيير أبعاد الصورة", en: "Resize Image" },
    shortDesc: {
      ar: "تعديل العرض والارتفاع بالبكسل أو النسبة المئوية مع خيار الحفاظ على التناسب.",
      en: "Resize images by exact pixel dimensions or percentage with aspect lock.",
    },
    longDesc: {
      ar: "غيّر مقاس الصور لمواقع الويب أو الشبكات الاجتماعية أو الطباعة بدقة عالية.",
      en: "Resize photos cleanly for web, social media, or print using high-quality Lanczos resampling.",
    },
    icon: "Maximize2",
    accentGradient: "from-blue-600 to-violet-600",
    badgeBg: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    acceptedExtensions: [".jpg", ".jpeg", ".png", ".webp", ".bmp"],
    acceptMime: "image/*,.jpg,.jpeg,.png,.webp,.bmp",
    multiple: false,
    editorMode: "image-edit",
    steps: stdSteps(
      "ارفع الصورة لمعاينة أبعادها الأصلية.",
      "Upload an image to inspect its current dimensions.",
      "أدخل العرض أو الارتفاع الجديد أو اختر نسبة مئوية.",
      "Specify target width, height, or percentage scale.",
      "طبّق التغيير وحمّل الصورة بالمقاس الجديد.",
      "Apply resize and download."
    ),
    options: [],
    defaultOptions: { mode: "pixels", percent: 50, width: 1200, height: 0, keep_aspect: true },
  },
  {
    id: "crop-image",
    slug: "crop-image",
    category: "image-tools",
    title: { ar: "قص الصورة", en: "Crop Image" },
    shortDesc: {
      ar: "قص أي جزء من الصورة بدقة باستخدام إطار القص التفاعلي المباشر.",
      en: "Crop any region of an image using an interactive visual crop frame.",
    },
    longDesc: {
      ar: "حدّد مستطيل القص مباشرة فوق الصورة أو أدخل الإحداثيات النسبية بدقة.",
      en: "Drag or adjust the crop frame directly over your photo preview.",
    },
    icon: "Crop",
    accentGradient: "from-purple-600 to-fuchsia-600",
    badgeBg: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
    acceptedExtensions: [".jpg", ".jpeg", ".png", ".webp", ".bmp"],
    acceptMime: "image/*,.jpg,.jpeg,.png,.webp,.bmp",
    multiple: false,
    editorMode: "image-edit",
    steps: stdSteps(
      "ارفع الصورة.",
      "Upload your image.",
      "حدّد منطقة القص داخل المحرر البصري.",
      "Adjust the crop rectangle in the preview.",
      "قص الصورة وحمّل النتيجة.",
      "Crop and download."
    ),
    options: [],
    defaultOptions: { x: 0.1, y: 0.1, width: 0.8, height: 0.8, normalized: true },
  },
  {
    id: "rotate-image",
    slug: "rotate-image",
    category: "image-tools",
    title: { ar: "تدوير وقلب الصورة", en: "Rotate & Flip Image" },
    shortDesc: {
      ar: "تدوير الصورة بأي زاوية أو قلبها أفقياً وعمودياً مع معاينة فورية.",
      en: "Rotate images by any angle and flip horizontally or vertically.",
    },
    longDesc: {
      ar: "شاهد تأثير التدوير والقلب مباشرة على الصورة قبل حفظ النسخة النهائية.",
      en: "Preview rotation and mirror flips live before exporting your updated image.",
    },
    icon: "RotateCw",
    accentGradient: "from-sky-600 to-indigo-600",
    badgeBg: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
    acceptedExtensions: [".jpg", ".jpeg", ".png", ".webp", ".bmp"],
    acceptMime: "image/*,.jpg,.jpeg,.png,.webp,.bmp",
    multiple: false,
    editorMode: "image-edit",
    steps: stdSteps(
      "ارفع الصورة.",
      "Upload your image.",
      "اختر زاوية التدوير أو القلب الأفقي/العمودي.",
      "Choose rotation angle or horizontal/vertical flip.",
      "حمّل الصورة المعدّلة.",
      "Download your rotated image."
    ),
    options: [],
    defaultOptions: { angle: 90, flip_horizontal: false, flip_vertical: false },
  },
  {
    id: "enhance-image",
    slug: "enhance-image",
    category: "image-tools",
    title: { ar: "تحسين جودة الصورة", en: "Enhance Image" },
    shortDesc: {
      ar: "رفع الحدة والتباين والإضاءة وتكبير الصورة 2x بوضوح فائق.",
      en: "Boost sharpness, contrast, brightness, and optionally upscale 2x.",
    },
    longDesc: {
      ar: "حسّن وضوح الصور الباهتة عبر فلاتر التباين والحدة والتوازن التلقائي مع خيار التكبير المضاعف.",
      en: "Sharpen soft photos with auto-contrast, brightness balance, and optional 2x upscaling.",
    },
    icon: "Sparkles",
    accentGradient: "from-violet-600 to-amber-500",
    badgeBg: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    acceptedExtensions: [".jpg", ".jpeg", ".png", ".webp"],
    acceptMime: "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp",
    multiple: false,
    editorMode: "image-edit",
    steps: stdSteps(
      "ارفع الصورة المراد تحسينها.",
      "Upload the image to enhance.",
      "اضبط مؤشرات الحدة والتباين والسطوع أو التكبير 2x.",
      "Tune sharpness, contrast, brightness, or 2x upscale.",
      "طبّق التحسين وحمّل الصورة عالية النقاء.",
      "Apply enhancements and download."
    ),
    options: [],
    defaultOptions: {
      sharpness: 1.4,
      contrast: 1.15,
      brightness: 1.05,
      autocontrast: true,
      upscale_2x: false,
    },
  },
  {
    id: "remove-background",
    slug: "remove-background",
    category: "image-tools",
    title: { ar: "إزالة خلفية الصورة", en: "Remove Background" },
    shortDesc: {
      ar: "إزالة الخلفية تلقائياً وإنتاج صورة PNG شفافة عالية الدقة.",
      en: "Automatically isolate subjects and export a transparent PNG.",
    },
    longDesc: {
      ar: "فصل العنصر الأساسي عن الخلفية بدقة وإنتاج ملف PNG بخلفية شفافة جاهز للتصميم.",
      en: "Cleanly separate the foreground subject from its background and download a transparent PNG.",
    },
    icon: "Wand2",
    accentGradient: "from-fuchsia-600 to-violet-700",
    badgeBg: "bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400",
    popular: true,
    acceptedExtensions: [".jpg", ".jpeg", ".png", ".webp"],
    acceptMime: "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp",
    multiple: false,
    editorMode: "none",
    capabilityHint: "rembg",
    steps: stdSteps(
      "ارفع صورة المنتج أو الشخص أو الشعار.",
      "Upload a photo, portrait, or product image.",
      "يعمل محرك إزالة الخلفية تلقائياً.",
      "The background removal engine isolates the subject.",
      "حمّل صورة PNG بخلفية شفافة بالكامل.",
      "Download your transparent PNG."
    ),
    options: [],
    defaultOptions: {},
  },
];

export interface ToolCardEntry {
  cardKey: string;
  category: ToolCategoryId;
  tool: ToolDefinition;
}

/**
 * All 38 UI tool cards across the 4 categories:
 * - to-pdf: 8
 * - from-pdf: 7
 * - pdf-edit: 15
 * - image-tools: 8 (7 image tools + images-to-pdf surfaced cleanly here too)
 */
export const TOOL_CARDS: ToolCardEntry[] = CATEGORIES.flatMap((cat) =>
  TOOLS.filter(
    (t) => t.category === cat.id || t.secondaryCategories?.includes(cat.id)
  ).map((tool) => ({
    cardKey: `${cat.id}:${tool.id}`,
    category: cat.id,
    tool,
  }))
);

export function getToolBySlug(slug: string): ToolDefinition | undefined {
  return TOOLS.find((t) => t.slug === slug || t.id === slug);
}

export function getToolsByCategory(category: ToolCategoryId): ToolDefinition[] {
  return TOOLS.filter(
    (t) => t.category === category || t.secondaryCategories?.includes(category)
  );
}

export function getPopularTools(): ToolDefinition[] {
  return TOOLS.filter((t) => t.popular);
}

export function searchTools(
  query: string,
  category: ToolCategoryId | "all" = "all"
): ToolDefinition[] {
  const pool = category === "all" ? TOOLS : getToolsByCategory(category);
  const q = query.trim().toLowerCase();
  if (!q) return pool;
  return pool.filter(
    (t) =>
      t.id.toLowerCase().includes(q) ||
      t.title.ar.toLowerCase().includes(q) ||
      t.title.en.toLowerCase().includes(q) ||
      t.shortDesc.ar.toLowerCase().includes(q) ||
      t.shortDesc.en.toLowerCase().includes(q)
  );
}

export function suggestToolsForFile(file: File): ToolDefinition[] {
  const name = file.name.toLowerCase();
  const ext = name.includes(".") ? `.${name.split(".").pop()}` : "";
  const mime = (file.type || "").toLowerCase();

  if (ext === ".pdf" || mime === "application/pdf") {
    const ids = [
      "compress-pdf",
      "pdf-to-word",
      "pdf-to-jpg",
      "merge-pdf",
      "split-pdf",
      "sign-pdf",
      "edit-pdf",
      "protect-pdf",
    ];
    return ids.map((id) => getToolBySlug(id)!).filter(Boolean);
  }
  if (ext === ".docx" || ext === ".doc") {
    return [getToolBySlug("word-to-pdf")!].filter(Boolean);
  }
  if (ext === ".xlsx" || ext === ".xls") {
    return [getToolBySlug("excel-to-pdf")!].filter(Boolean);
  }
  if (ext === ".pptx" || ext === ".ppt") {
    return [getToolBySlug("powerpoint-to-pdf")!].filter(Boolean);
  }
  if (ext === ".html" || ext === ".htm") {
    return [getToolBySlug("html-to-pdf")!].filter(Boolean);
  }
  if (ext === ".txt") {
    return [getToolBySlug("txt-to-pdf")!].filter(Boolean);
  }
  if (
    [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tiff"].includes(ext) ||
    mime.startsWith("image/")
  ) {
    const ids = [
      ext === ".png" ? "png-to-pdf" : ext === ".jpg" || ext === ".jpeg" ? "jpg-to-pdf" : "images-to-pdf",
      "images-to-pdf",
      "compress-image",
      "remove-background",
      "convert-image",
      "resize-image",
      "crop-image",
      "enhance-image",
    ];
    const seen = new Set<string>();
    return ids
      .filter((id) => {
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map((id) => getToolBySlug(id)!)
      .filter(Boolean);
  }
  return getPopularTools();
}
