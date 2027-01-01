import { LEGAL_ROUTES } from "./legal-routes.mjs";
export const SITE_NAME = "CalcaInfo";

export const HOME_ROUTE = Object.freeze({"path":"/","canonicalPath":"/","title":"CalcaInfo: Calculators, AI & Information","description":"CalcaInfo brings together smart calculators, AI-powered insights, practical online tools and useful information for better everyday decisions."});

export const COMMUNITY_ROUTE = Object.freeze({"path":"/community","canonicalPath":"/community","title":"CalcaInfo Community: Make Smarter Decisions Together","description":"Explore practical calculators and join the CalcaInfo community to talk about cars, technology, money, home costs, and everyday purchases."});

export const WEB_SHOP_ROUTE = Object.freeze({
  path: "/web-shop",
  canonicalPath: "/web-shop",
  title: "CalcaInfo Web Shop: Premium & Digital Economy",
  description: "Explore CalcaInfo Premium and Premium Lite options, digital CALC currency and WIP rewards in the CalcaInfo Web Shop.",
  pageType: "shop",
  heading: "Web Shop",
  intro: "Explore the CalcaInfo digital economy in one place. Review optional Premium memberships, CALC currency and WIP rewards for using community calculators.",
  highlights: [
    "Compare Premium and Premium Lite membership options.",
    "Review CALC and WIP balances and available digital options.",
    "Purchases are optional; community calculator access and rewards follow the published account rules."
  ],
  indexable: true,
  sectionId: "webShopSection"
});


export const BASIC_CALCULATOR_ROUTE = Object.freeze({
  "path": "/calculators/basic-calculator",
  "canonicalPath": "/calculators/basic-calculator",
  "type": "basic",
  "slug": "basic-calculator",
  "title": "Basic, Advanced & Scientific Calculator | CalcaInfo",
  "description": "Use CalcaInfo's basic, advanced and scientific calculator modes for everyday arithmetic and more detailed calculations.",
  "pageType": "calculator",
  "heading": "Basic, Advanced & Scientific Calculator",
  "intro": "Use the standard calculator for everyday arithmetic, then switch to Advanced or Scientific mode for additional operations.",
  "highlights": [
    "Choose Basic, Advanced or Scientific mode.",
    "Enter an expression using the on-screen controls or keyboard.",
    "Review the result and continue with another calculation."
  ],
  "indexable": true,
  "viewId": "calculatorApp"
});

export const TOOL_ROUTES = Object.freeze([
  {
    "slug": "time-zone-converter",
    "path": "/tools/time-zone-converter",
    "title": "Time Zone Converter | CalcaInfo",
    "description": "Compare local times in up to four cities, check hour differences, and understand daylight-saving changes.",
    "pageType": "tool",
    "heading": "Time Zone Converter",
    "intro": "Compare the local time in several cities before arranging a call, meeting or trip. The converter uses your selected time zones and accounts for daylight-saving transitions.",
    "highlights": [
      "Compare a reference city with up to three additional cities.",
      "See local times and hour differences side by side.",
      "Account for daylight-saving changes."
    ],
    "indexable": true,
    "sectionId": "timeZoneToolSection"
  },
  {
    "slug": "date-calculator",
    "path": "/tools/date-calculator",
    "title": "Date Calculator | CalcaInfo",
    "description": "Calculate date differences, add or subtract calendar or working days, and count down to a date and time.",
    "pageType": "tool",
    "heading": "Date Calculator",
    "intro": "Work out date differences, plan deadlines and add working days without counting dates manually. You can enter your own holiday dates rather than relying on an assumed national calendar.",
    "highlights": [
      "Calculate calendar-day differences between dates.",
      "Add or subtract calendar days or working days.",
      "Exclude weekends and holidays you enter yourself."
    ],
    "indexable": true,
    "sectionId": "dateCalculatorSection"
  },
  {
    "slug": "text-toolkit",
    "path": "/tools/text-toolkit",
    "title": "Text Toolkit | CalcaInfo",
    "description": "Count words, characters, sentences and lines, then find and replace text directly in your browser.",
    "pageType": "tool",
    "heading": "Text Toolkit",
    "intro": "Inspect and edit text with practical counts and transformations. Text is processed in your browser, making the toolkit useful for everyday writing and data cleanup.",
    "highlights": [
      "Count words, characters, sentences, lines and reading time.",
      "Find and replace text, with an optional case-sensitive match.",
      "Clean, transform, sort and format text in your browser."
    ],
    "indexable": true,
    "sectionId": "textToolkitSection"
  },
  {
    "slug": "unit-converter",
    "path": "/tools/unit-converter",
    "title": "Unit Converter | CalcaInfo",
    "description": "Convert length, weight, temperature, area, volume, speed and digital storage units.",
    "pageType": "tool",
    "heading": "Unit Converter",
    "intro": "Convert common measurements in one place, from everyday length and weight to temperature, speed and digital storage. Select the measurement group, enter a value and choose the units.",
    "highlights": [
      "Convert length, weight, temperature, area, volume, speed and digital storage.",
      "Choose a value and its source and target units.",
      "Compare decimal and binary storage units where relevant."
    ],
    "indexable": true,
    "sectionId": "unitConverterSection"
  },
  {
    "slug": "json-toolkit",
    "path": "/tools/json-toolkit",
    "title": "JSON Toolkit | CalcaInfo",
    "description": "Format JSON with readable indentation and check pasted JSON data in a simple browser-based tool.",
    "pageType": "tool",
    "heading": "JSON Toolkit",
    "intro": "Make JSON easier to read by formatting pasted data with consistent indentation. The tool is intended for quick inspection and formatting in the browser.",
    "highlights": [
      "Paste JSON and choose readable indentation.",
      "Format valid JSON for easier inspection.",
      "Keep the input and output in the browser."
    ],
    "indexable": true,
    "sectionId": "jsonToolkitSection"
  },
  {
    "slug": "timestamp-converter",
    "path": "/tools/timestamp-converter",
    "title": "Timestamp Converter | CalcaInfo",
    "description": "Convert Unix timestamps in seconds or milliseconds to readable dates, and convert dates back to timestamps.",
    "pageType": "tool",
    "heading": "Timestamp Converter",
    "intro": "Translate Unix timestamps into readable dates and convert dates back into Unix values. The tool distinguishes seconds from milliseconds and lets you choose the display time zone.",
    "highlights": [
      "Convert Unix timestamps in seconds or milliseconds.",
      "Read results in device local time or UTC.",
      "Convert dates back into Unix seconds and milliseconds."
    ],
    "indexable": true,
    "sectionId": "timestampConverterSection"
  },
  {
    "slug": "url-encoder-decoder",
    "path": "/tools/url-encoder-decoder",
    "title": "URL Encoder & Decoder | CalcaInfo",
    "description": "Encode or decode text and URLs using URL-component or complete-URL encoding.",
    "pageType": "tool",
    "heading": "URL Encoder & Decoder",
    "intro": "Prepare text for use in URLs or decode an encoded value. Choose component-level or complete-URL encoding depending on how the value will be used.",
    "highlights": [
      "Choose whether to encode or decode.",
      "Use URL-component or complete-URL encoding.",
      "Process the supplied text locally in your browser."
    ],
    "indexable": true,
    "sectionId": "urlEncoderSection"
  },
  {
    "slug": "csv-json-converter",
    "path": "/tools/csv-json-converter",
    "title": "CSV to JSON Converter | CalcaInfo",
    "description": "Convert CSV data to JSON or JSON arrays to CSV, with delimiter and header controls.",
    "pageType": "tool",
    "heading": "CSV to JSON Converter",
    "intro": "Switch between common CSV and JSON representations without manually rewriting rows. The converter provides delimiter and header controls for typical data exports.",
    "highlights": [
      "Convert CSV rows into JSON or JSON arrays into CSV.",
      "Choose a delimiter and whether the first CSV row contains headers.",
      "Review and copy the converted result."
    ],
    "indexable": true,
    "sectionId": "csvJsonConverterSection"
  },
  {
    "slug": "qr-code-generator",
    "path": "/tools/qr-code-generator",
    "title": "QR Code Generator | CalcaInfo",
    "description": "Create QR codes for text, websites, Wi-Fi networks, email, phone numbers and contact cards.",
    "pageType": "tool",
    "heading": "QR Code Generator",
    "intro": "Create a QR code for a website, text, Wi-Fi connection, email address, phone number or contact card. Your entered content is encoded locally in the browser.",
    "highlights": [
      "Create QR codes for text, websites, Wi-Fi, email, phone numbers or contact cards.",
      "Choose an output size to suit the intended use.",
      "Download the generated QR code as PNG or SVG."
    ],
    "indexable": true,
    "sectionId": "qrCodeGeneratorSection"
  },
  {
    "slug": "image-toolbox",
    "path": "/tools/image-toolbox",
    "title": "Image Toolbox | CalcaInfo",
    "description": "Resize, rotate, flip and convert images locally in your browser, with output format and quality options.",
    "pageType": "tool",
    "heading": "Image Toolbox",
    "intro": "Make common image adjustments without uploading the original file to CalcaInfo. Resize, rotate, flip and convert supported formats in the browser.",
    "highlights": [
      "Resize, rotate and flip an image.",
      "Convert supported PNG, JPG, WebP and GIF input to a selected output format.",
      "Process the image locally in your browser."
    ],
    "indexable": true,
    "sectionId": "imageToolboxSection"
  },
  {
    "slug": "password-generator",
    "path": "/tools/password-generator",
    "title": "Password Generator | CalcaInfo",
    "description": "Generate passwords locally and customize their length, lowercase, uppercase, number and symbol options.",
    "pageType": "tool",
    "heading": "Password Generator",
    "intro": "Generate a random password using the character groups you choose. You can adjust the length and avoid transmitting the generated value to a server.",
    "highlights": [
      "Choose the length of the generated password.",
      "Include or exclude lowercase, uppercase, numbers and symbols.",
      "Generate passwords locally without sending them to CalcaInfo."
    ],
    "indexable": true,
    "sectionId": "passwordGeneratorSection"
  },
  {
    "slug": "pdf-toolkit",
    "path": "/tools/pdf-toolkit",
    "title": "PDF Toolkit | CalcaInfo",
    "description": "Merge PDF files, extract selected pages, rotate pages and reorder or remove pages in your browser.",
    "pageType": "tool",
    "heading": "PDF Toolkit",
    "intro": "Handle common PDF page operations in one browser tool. Merge files, extract page ranges, rotate pages or change their order while keeping document processing local.",
    "highlights": [
      "Merge multiple PDF files into one document.",
      "Extract selected pages, rotate pages, or reorder and remove pages.",
      "Process your PDF documents locally in the browser."
    ],
    "indexable": true,
    "sectionId": "pdfToolkitSection"
  },
  {
    "slug": "color-toolkit",
    "path": "/tools/color-toolkit",
    "title": "Color Toolkit | CalcaInfo",
    "description": "Explore HEX, RGB and HSL values, colour harmonies, and WCAG text-contrast ratios.",
    "pageType": "tool",
    "heading": "Color Toolkit",
    "intro": "Explore colour values and combinations, then check whether text and background colours have sufficient contrast for readability.",
    "highlights": [
      "Explore HEX, RGB and HSL colour values.",
      "View colour harmony suggestions.",
      "Check text and background contrast against WCAG ratios."
    ],
    "indexable": true,
    "sectionId": "colorToolkitSection"
  },
  {
    "slug": "text-diff-checker",
    "path": "/tools/text-diff-checker",
    "title": "Text Diff Checker | CalcaInfo",
    "description": "Compare two text versions to find added, removed and unchanged lines, with whitespace and case options.",
    "pageType": "tool",
    "heading": "Text Diff Checker",
    "intro": "Compare two versions of text to spot what changed. The comparison highlights additions, removals and unchanged lines, with optional whitespace and case handling.",
    "highlights": [
      "Compare an original text with an updated version.",
      "Optionally ignore letter case and extra whitespace.",
      "Review added, removed and unchanged lines."
    ],
    "indexable": true,
    "sectionId": "textDiffCheckerSection"
  },
  {
    "slug":"percentage-discount-calculator","path":"/tools/percentage-discount-calculator","title":"Percentage & Discount Calculator | CalcaInfo",
    "description":"Calculate percentages, discounts, sale prices, savings and percentage changes for everyday values and purchases.",
    "pageType": "tool","heading":"Percentage & Discount Calculator",
    "intro":"Calculate a percentage of any value, work out a discounted price and savings amount, or compare an original value with a new one to find the percentage increase or decrease.",
    "highlights":["Calculate any percentage of a value.","Find the final price and amount saved after a discount.","Measure percentage increases and decreases between two values."],
    "indexable":true,"sectionId":"percentageDiscountToolSection"
  },
  {
    "slug":"unit-price-comparator","path":"/tools/unit-price-comparator","title":"Unit Price Comparator | CalcaInfo",
    "description":"Compare package prices by kilogram, litre or item to find the better-value product and understand the unit cost.",
    "pageType": "tool","heading":"Unit Price Comparator",
    "intro":"Compare products with different package sizes by converting their prices to a common unit. Check the cost per kilogram, litre or item before choosing which option offers better value.",
    "highlights":["Compare package sizes in grams, kilograms, millilitres or litres.","Compare multipacks by price per item.","See the lower unit price and percentage difference."],
    "indexable":true,"sectionId":"unitPriceComparatorSection"
  },
  {
    "slug":"stopwatch-countdown-timer","path":"/tools/stopwatch-countdown-timer","title":"Stopwatch & Countdown Timer | CalcaInfo",
    "description":"Use a browser stopwatch with lap times or set a countdown timer with pause, reset and an end alert.",
    "pageType": "tool","heading":"Stopwatch & Countdown Timer",
    "intro":"Track elapsed time with a stopwatch and record lap intervals, or set a countdown for a task, workout or break. The timer runs locally in your browser and can alert you when the countdown ends.",
    "highlights":["Start, pause and reset a stopwatch.","Record lap times while the stopwatch is running.","Set a countdown with an optional sound alert when it reaches zero."],
    "indexable":true,"sectionId":"stopwatchCountdownSection"
  },
  {
    "slug":"aspect-ratio-calculator","path":"/tools/aspect-ratio-calculator","title":"Aspect Ratio Calculator | CalcaInfo",
    "description":"Calculate simplified image, video and screen aspect ratios and resize dimensions without changing proportions.",
    "pageType": "tool","heading":"Aspect Ratio Calculator",
    "intro":"Find the simplified aspect ratio of an image, video or screen from its width and height. Enter a new width to calculate the matching height while preserving the original proportions.",
    "highlights":["Calculate ratios such as 16:9, 9:16, 1:1, 4:3 and 21:9.","Use presets for video, photography and screens.","Calculate a matching height for a new width."],
    "indexable":true,"sectionId":"aspectRatioCalculatorSection"
  },
  {
    "slug":"markdown-previewer","path":"/tools/markdown-previewer","title":"Markdown Previewer | CalcaInfo",
    "description":"Write Markdown and preview headings, formatted text, lists, links, blockquotes and code blocks instantly.",
    "pageType": "tool","heading":"Markdown Previewer",
    "intro":"Write or paste Markdown and preview common formatting as you type. The preview supports headings, bold and italic text, lists, links, blockquotes and fenced code blocks without executing pasted HTML.",
    "highlights":["Preview headings, emphasis, inline code and strikethrough.","Format ordered and unordered lists, quotes and code blocks.","Keep Markdown text in the browser without uploading it."],
    "indexable":true,"sectionId":"markdownPreviewerSection"
  },
  {
    "slug":"random-list-picker","path":"/tools/random-list-picker","title":"Random List Picker | CalcaInfo",
    "description":"Pick random names or list entries, draw multiple unique items, avoid repeat picks and shuffle a custom list.",
    "pageType": "tool","heading":"Random List Picker",
    "intro":"Paste names or other choices on separate lines and randomly select one or more entries. Shuffle the list or avoid picking the same entry again until you reset the selection.",
    "highlights":["Pick one or multiple unique entries from a custom list.","Avoid repeating previously selected items until reset.","Shuffle the list locally without sending it anywhere."],
    "indexable":true,"sectionId":"randomListPickerSection"
  },
  {
    "slug": "barcode-generator",
    "path": "/tools/barcode-generator",
    "title": "Barcode Generator | CalcaInfo",
    "description": "Generate EAN-13 and UPC-A barcodes from a valid number, check digits and download the result as an SVG image.",
    "pageType": "tool",
    "heading": "Barcode Generator",
    "intro": "Create a retail barcode from an EAN-13 or UPC-A number. The generator calculates a missing check digit or verifies a supplied one before creating a downloadable SVG.",
    "highlights": [
      "Generate EAN-13 or UPC-A barcodes.",
      "Calculate or validate the final check digit.",
      "Download a clean SVG barcode generated in your browser."
    ],
    "indexable": true,
    "sectionId": "barcodeGeneratorSection"
  },
  {
    "slug": "uuid-generator",
    "path": "/tools/uuid-generator",
    "title": "UUID Generator | CalcaInfo",
    "description": "Create secure random UUID version 4 identifiers in your browser, one at a time or in batches of up to one hundred.",
    "pageType": "tool",
    "heading": "UUID Generator",
    "intro": "Generate random version 4 UUIDs for test records, software projects and other identifiers. The browser's cryptographically secure random-number generator creates each value locally.",
    "highlights": [
      "Generate one or up to 100 UUIDs at once.",
      "Use secure browser randomness for version 4 identifiers.",
      "Copy the generated IDs as a simple text list."
    ],
    "indexable": true,
    "sectionId": "uuidGeneratorSection"
  },
  {
    "slug": "sha-256-checksum-tool",
    "path": "/tools/sha-256-checksum-tool",
    "title": "SHA-256 Checksum Tool | CalcaInfo",
    "description": "Calculate SHA-256 checksums for pasted text or local files in your browser without uploading the original data.",
    "pageType": "tool",
    "heading": "SHA-256 Checksum Tool",
    "intro": "Calculate a SHA-256 digest for text or a selected local file. Use the result to compare file integrity or verify that two pieces of content match.",
    "highlights": [
      "Hash pasted text or a local file up to 20 MB.",
      "Use the browser's Web Crypto API for SHA-256.",
      "Copy the hexadecimal checksum without uploading your data."
    ],
    "indexable": true,
    "sectionId": "sha256ChecksumSection"
  },
  {
    "slug": "xml-formatter-validator",
    "path": "/tools/xml-formatter-validator",
    "title": "XML Formatter & Validator | CalcaInfo",
    "description": "Format XML documents with readable indentation and validate well-formed markup locally in your browser.",
    "pageType": "tool",
    "heading": "XML Formatter & Validator",
    "intro": "Paste XML to check whether its tags and document structure are well-formed, then display a consistently indented version. XML is parsed as data in the browser.",
    "highlights": [
      "Validate XML using the browser's XML parser.",
      "Format nested tags with readable indentation.",
      "Keep pasted XML in the current browser session."
    ],
    "indexable": true,
    "sectionId": "xmlFormatterSection"
  },
  {
    "slug": "yaml-json-converter",
    "path": "/tools/yaml-json-converter",
    "title": "YAML to JSON Converter | CalcaInfo",
    "description": "Convert common YAML mappings and lists to JSON, or turn JSON data into readable YAML directly in your browser.",
    "pageType": "tool",
    "heading": "YAML ↔ JSON Converter",
    "intro": "Switch between common YAML and JSON representations without rewriting configuration data by hand. This lightweight converter supports nested mappings, lists and common scalar types.",
    "highlights": [
      "Convert common YAML maps and lists into formatted JSON.",
      "Convert JSON objects and arrays into readable YAML.",
      "Process data locally; anchors and block scalars are not supported."
    ],
    "indexable": true,
    "sectionId": "yamlJsonConverterSection"
  },
  {
    "slug": "html-entity-encoder",
    "path": "/tools/html-entity-encoder",
    "title": "HTML Entity Encoder | CalcaInfo",
    "description": "Encode special HTML characters and decode common named or numeric entities while treating all supplied content as plain text.",
    "pageType": "tool",
    "heading": "HTML Entity Encoder",
    "intro": "Encode characters such as ampersands, angle brackets and quotation marks before placing text in HTML, or decode common named and numeric character references.",
    "highlights": [
      "Encode HTML-significant characters safely as text.",
      "Decode common named, decimal and hexadecimal entities.",
      "Optionally encode all non-ASCII characters as numeric references."
    ],
    "indexable": true,
    "sectionId": "htmlEntityEncoderSection"
  },
  {
    "slug": "css-gradient-generator",
    "path": "/tools/css-gradient-generator",
    "title": "CSS Gradient Generator | CalcaInfo",
    "description": "Create linear or radial CSS gradients, adjust colors and angle, preview the result and copy the generated CSS.",
    "pageType": "tool",
    "heading": "CSS Gradient Generator",
    "intro": "Build a two-color CSS gradient visually. Choose a linear or radial style, adjust the colors and angle, and copy the resulting background declaration.",
    "highlights": [
      "Create linear or radial two-color gradients.",
      "Adjust the gradient angle and color stops.",
      "Preview and copy the generated CSS locally."
    ],
    "indexable": true,
    "sectionId": "cssGradientGeneratorSection"
  },
  {
    "slug": "css-shadow-generator",
    "path": "/tools/css-shadow-generator",
    "title": "CSS Shadow Generator | CalcaInfo",
    "description": "Adjust CSS box-shadow offsets, blur, spread, color and opacity with an instant preview and copyable CSS output.",
    "pageType": "tool",
    "heading": "CSS Shadow Generator",
    "intro": "Tune a CSS box shadow through numeric controls and a live preview. Set horizontal and vertical offsets, blur, spread, color, opacity and inset mode.",
    "highlights": [
      "Adjust offsets, blur and spread values.",
      "Choose a color, opacity and inset mode.",
      "Preview and copy the CSS box-shadow declaration."
    ],
    "indexable": true,
    "sectionId": "cssShadowGeneratorSection"
  },
  {
    "slug": "qr-barcode-scanner",
    "path": "/tools/qr-barcode-scanner",
    "title": "QR & Barcode Scanner | CalcaInfo",
    "description": "Scan QR codes and supported barcodes from a camera or image in browsers that provide the native BarcodeDetector API.",
    "pageType": "tool",
    "heading": "QR & Barcode Scanner",
    "intro": "Read QR codes and supported product barcodes with a camera or image file. Scanning runs locally with the browser's BarcodeDetector API, so availability depends on the browser.",
    "highlights": [
      "Scan with the rear camera after granting permission.",
      "Scan a selected image without uploading it.",
      "Show decoded text and barcode format in the page."
    ],
    "indexable": true,
    "sectionId": "barcodeScannerSection"
  },
  {
    "slug": "favicon-app-icon-generator",
    "path": "/tools/favicon-app-icon-generator",
    "title": "Favicon & App Icon Generator | CalcaInfo",
    "description": "Create simple text or emoji favicons and app icons as PNG files in common browser, mobile and PWA sizes.",
    "pageType": "tool",
    "heading": "Favicon & App Icon Generator",
    "intro": "Create a compact icon from up to three characters or an emoji, choose foreground and background colors, and generate PNG versions for common web and app icon sizes.",
    "highlights": [
      "Customize icon text and background colors.",
      "Generate 16, 32, 48, 180, 192 and 512 pixel PNGs.",
      "Draw and download the icons locally in your browser."
    ],
    "indexable": true,
    "sectionId": "faviconGeneratorSection"
  }
]);

export const CALCULATOR_ROUTES = Object.freeze([
  {
    "type": "cars",
    "slug": "ev-vs-gas",
    "path": "/calculators/ev-vs-gas",
    "canonicalPath": "/calculators/ev-vs-gas",
    "title": "EV vs Gas Calculator | CalcaInfo",
    "description": "Compare electric and gasoline vehicles over up to 10 years.",
    "pageType": "calculator",
    "heading": "EV vs Gas Calculator",
    "indexable": true,
    "intro": "Compare the estimated long-term cost of an electric vehicle with a gasoline car using your own purchase, energy, fuel and annual ownership assumptions.",
    "highlights": [
      "Enter purchase prices for both vehicles.",
      "Add charging or fuel prices, annual distance and recurring ownership costs.",
      "Compare total costs, estimated savings and the break-even point over the selected period."
    ],
    "viewId": "carsApp"
  },
  {
    "type": "savings",
    "slug": "savings",
    "path": "/calculators/savings",
    "canonicalPath": "/calculators/savings",
    "title": "Savings Calculator | CalcaInfo",
    "description": "See how quickly your savings can grow with regular deposits.",
    "pageType": "calculator",
    "heading": "Savings Calculator",
    "indexable": true,
    "intro": "Estimate how an opening balance and regular monthly deposits may grow over a chosen period. Adjust the interest assumption to see how it changes the projected balance.",
    "highlights": [
      "Set your starting savings and regular monthly deposit.",
      "Choose an annual interest assumption and a time horizon.",
      "Compare the projected balance with the amount contributed."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "investment",
    "slug": "investment",
    "path": "/calculators/investment",
    "canonicalPath": "/calculators/investment",
    "title": "Investment Calculator | CalcaInfo",
    "description": "Estimate future investment value using growth and regular contributions.",
    "pageType": "calculator",
    "heading": "Investment Calculator",
    "indexable": true,
    "intro": "Explore the potential future value of an investment using an initial amount, regular contributions, an assumed growth rate and a selected time horizon.",
    "highlights": [
      "Enter an initial investment and regular contributions.",
      "Adjust the assumed growth rate and investment period.",
      "Review the estimated future value and growth."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "loan",
    "slug": "loan",
    "path": "/calculators/loan",
    "canonicalPath": "/calculators/loan",
    "title": "Loan Calculator | CalcaInfo",
    "description": "Calculate monthly payments, total interest and total repayment.",
    "pageType": "calculator",
    "heading": "Loan Calculator",
    "indexable": true,
    "intro": "Estimate a loan's monthly payment and overall repayment cost. Adjust the loan amount, interest rate and term to compare different borrowing assumptions.",
    "highlights": [
      "Enter the loan amount, interest rate and repayment term.",
      "Review the estimated monthly instalment.",
      "Compare total repayment with the principal borrowed."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "purchase",
    "slug": "purchase-worth-it",
    "path": "/calculators/purchase-worth-it",
    "canonicalPath": "/calculators/purchase-worth-it",
    "title": "Purchase Value Calculator | CalcaInfo",
    "description": "Compare the price of a purchase against how often you will use it.",
    "pageType": "calculator",
    "heading": "Purchase Value Calculator",
    "indexable": true,
    "intro": "Estimate the cost per use of a purchase by comparing its upfront price with how often and how long you expect to use it.",
    "highlights": [
      "Enter the purchase price and expected use.",
      "Estimate the cost for each use over the expected lifetime.",
      "Compare alternatives with different prices or usage."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "salary",
    "slug": "salary",
    "path": "/calculators/salary",
    "canonicalPath": "/calculators/salary",
    "title": "Salary Calculator | CalcaInfo",
    "description": "Estimate yearly, monthly, weekly and hourly income.",
    "pageType": "calculator",
    "heading": "Salary Calculator",
    "indexable": true,
    "intro": "Break down an income amount into common time periods so yearly, monthly, weekly and hourly figures are easier to compare.",
    "highlights": [
      "Enter the income amount and its time period.",
      "View the equivalent amount over common pay periods.",
      "Use the same unit when comparing offers or work schedules."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "pc",
    "slug": "pc-upgrade",
    "path": "/calculators/pc-upgrade",
    "canonicalPath": "/calculators/pc-upgrade",
    "title": "PC Upgrade Calculator | CalcaInfo",
    "description": "Compare upgrading your current PC against buying a new one.",
    "pageType": "calculator",
    "heading": "PC Upgrade Calculator",
    "indexable": true,
    "intro": "Compare the cost of upgrading an existing computer with the cost of replacing it with a new system.",
    "highlights": [
      "Enter the estimated upgrade and replacement costs.",
      "Compare the available options using the calculator's assumptions.",
      "Review the estimated cost difference before deciding."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "phone",
    "slug": "phone-upgrade",
    "path": "/calculators/phone-upgrade",
    "canonicalPath": "/calculators/phone-upgrade",
    "title": "Phone Upgrade Calculator | CalcaInfo",
    "description": "Find out whether upgrading your phone makes financial sense.",
    "pageType": "calculator",
    "heading": "Phone Upgrade Calculator",
    "indexable": true,
    "intro": "Compare the estimated cost of keeping your current phone with the cost of upgrading to another device.",
    "highlights": [
      "Compare the cost of keeping the current phone with an upgrade.",
      "Include the purchase and ownership assumptions requested by the calculator.",
      "Review the estimated financial difference between the choices."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "rent",
    "slug": "rent-vs-buy",
    "path": "/calculators/rent-vs-buy",
    "canonicalPath": "/calculators/rent-vs-buy",
    "title": "Rent vs Buy Calculator | CalcaInfo",
    "description": "Compare long-term renting costs against buying a home.",
    "pageType": "calculator",
    "heading": "Rent vs Buy Calculator",
    "indexable": true,
    "intro": "Compare long-term renting costs with the estimated costs of buying a home over the same period.",
    "highlights": [
      "Enter the relevant rental and purchase assumptions.",
      "Compare costs over the same time horizon.",
      "Review the estimated difference between renting and buying."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "energy",
    "slug": "energy-cost",
    "path": "/calculators/energy-cost",
    "canonicalPath": "/calculators/energy-cost",
    "title": "Energy Cost Calculator | CalcaInfo",
    "description": "Estimate electricity costs for appliances and everyday devices.",
    "pageType": "calculator",
    "heading": "Energy Cost Calculator",
    "indexable": true,
    "intro": "Estimate the cost of running an appliance or device from its electricity use, operating time and energy price.",
    "highlights": [
      "Enter the device's energy use and the electricity price.",
      "Set how long the device runs.",
      "Estimate the resulting energy cost over the calculator's time periods."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "solar",
    "slug": "solar",
    "path": "/calculators/solar",
    "canonicalPath": "/calculators/solar",
    "title": "Solar Calculator | CalcaInfo",
    "description": "Estimate solar generation, savings and approximate payback period.",
    "pageType": "calculator",
    "heading": "Solar Calculator",
    "indexable": true,
    "intro": "Estimate potential solar generation, electricity savings and an approximate system payback period using your assumptions.",
    "highlights": [
      "Enter the solar system and energy assumptions requested by the calculator.",
      "Estimate generation and potential electricity savings.",
      "Review the approximate payback period, not a guaranteed return."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "heating",
    "slug": "heating",
    "path": "/calculators/heating",
    "canonicalPath": "/calculators/heating",
    "title": "Heating Cost Calculator | CalcaInfo",
    "description": "Estimate seasonal heating costs from energy use and prices.",
    "pageType": "calculator",
    "heading": "Heating Cost Calculator",
    "indexable": true,
    "intro": "Estimate seasonal heating costs from expected energy use and the price of the selected energy source.",
    "highlights": [
      "Enter expected heating energy use and price assumptions.",
      "Choose the comparison period used by the calculator.",
      "Estimate the seasonal heating cost."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "ownership",
    "slug": "car-ownership-cost",
    "path": "/calculators/car-ownership-cost",
    "canonicalPath": "/calculators/car-ownership-cost",
    "title": "Car Ownership Cost Calculator | CalcaInfo",
    "description": "Estimate the true yearly and long-term cost of owning a car.",
    "pageType": "calculator",
    "heading": "Car Ownership Cost Calculator",
    "indexable": true,
    "intro": "Estimate the total cost of owning a car by including purchase and resale values alongside recurring running expenses.",
    "highlights": [
      "Enter the purchase price and estimated resale value.",
      "Add fuel or energy, maintenance, insurance and registration costs.",
      "Review yearly and total ownership costs."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "usednew",
    "slug": "used-vs-new-car",
    "path": "/calculators/used-vs-new-car",
    "canonicalPath": "/calculators/used-vs-new-car",
    "title": "Used vs New Car Calculator | CalcaInfo",
    "description": "Compare the estimated long-term cost of buying used or new.",
    "pageType": "calculator",
    "heading": "Used vs New Car Calculator",
    "indexable": true,
    "intro": "Compare the estimated long-term cost of buying a used car with buying a new one.",
    "highlights": [
      "Enter the expected used-car and new-car costs.",
      "Include the relevant recurring ownership assumptions.",
      "Compare estimated costs over the selected ownership period."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "carrepair",
    "slug": "car-repair-vs-replace",
    "path": "/calculators/car-repair-vs-replace",
    "canonicalPath": "/calculators/car-repair-vs-replace",
    "title": "Car Repair vs Replace Calculator | CalcaInfo",
    "description": "Compare repairing your current car with replacing it.",
    "pageType": "calculator",
    "heading": "Car Repair vs Replace Calculator",
    "indexable": true,
    "intro": "Compare the estimated cost of repairing a current car with replacing it, including future expenses where available.",
    "highlights": [
      "Enter the repair and replacement assumptions.",
      "Include future costs where the calculator requests them.",
      "Compare the estimated cost of each option."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "taxi",
    "slug": "car-vs-taxi",
    "path": "/calculators/car-vs-taxi",
    "canonicalPath": "/calculators/car-vs-taxi",
    "title": "Car vs Taxi Calculator | CalcaInfo",
    "description": "Compare the yearly cost of owning a car with using taxis.",
    "pageType": "calculator",
    "heading": "Car vs Taxi Calculator",
    "indexable": true,
    "intro": "Compare the yearly cost of owning and running a car with the expected cost of using taxis.",
    "highlights": [
      "Enter the cost assumptions for private car use and taxi travel.",
      "Use a consistent yearly comparison period.",
      "Compare the estimated yearly totals."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "publictransport",
    "slug": "car-vs-public-transport",
    "path": "/calculators/car-vs-public-transport",
    "canonicalPath": "/calculators/car-vs-public-transport",
    "title": "Car vs Public Transport Calculator | CalcaInfo",
    "description": "Compare driving your car with public transport.",
    "pageType": "calculator",
    "heading": "Car vs Public Transport Calculator",
    "indexable": true,
    "intro": "Compare the estimated yearly cost of driving a car with the cost of using public transport.",
    "highlights": [
      "Enter car ownership and running costs alongside public transport expenses.",
      "Use the same annual travel assumptions when comparing.",
      "Review the estimated yearly cost difference."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "creditcard",
    "slug": "credit-card-cost",
    "path": "/calculators/credit-card-cost",
    "canonicalPath": "/calculators/credit-card-cost",
    "title": "Credit Card Cost Calculator | CalcaInfo",
    "description": "Estimate how much interest you pay on a credit card balance.",
    "pageType": "calculator",
    "heading": "Credit Card Cost Calculator",
    "indexable": true,
    "intro": "Estimate the interest cost of a credit-card balance under different balance and repayment assumptions.",
    "highlights": [
      "Enter the card balance and interest assumption.",
      "Set the repayment details requested by the calculator.",
      "Estimate interest and the cost of clearing the balance."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "debtpayoff",
    "slug": "debt-payoff",
    "path": "/calculators/debt-payoff",
    "canonicalPath": "/calculators/debt-payoff",
    "title": "Debt Payoff Calculator | CalcaInfo",
    "description": "See how long it takes to pay off debt and how much interest you may save.",
    "pageType": "calculator",
    "heading": "Debt Payoff Calculator",
    "indexable": true,
    "intro": "Estimate how long it may take to repay a debt and how payment changes affect the interest paid.",
    "highlights": [
      "Enter the current debt, interest and payment assumptions.",
      "Compare standard and additional payment amounts.",
      "Estimate the payoff time and interest cost."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "emergency",
    "slug": "emergency-fund",
    "path": "/calculators/emergency-fund",
    "canonicalPath": "/calculators/emergency-fund",
    "title": "Emergency Fund Calculator | CalcaInfo",
    "description": "Calculate your emergency savings target and how long it takes to reach it.",
    "pageType": "calculator",
    "heading": "Emergency Fund Calculator",
    "indexable": true,
    "intro": "Estimate an emergency savings target from essential expenses and the amount of time you want the fund to cover.",
    "highlights": [
      "Enter essential monthly living expenses.",
      "Choose how many months of expenses the fund should cover.",
      "Review the target amount and savings gap."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "buysubscribe",
    "slug": "buy-vs-subscribe",
    "path": "/calculators/buy-vs-subscribe",
    "canonicalPath": "/calculators/buy-vs-subscribe",
    "title": "Buy vs Subscribe Calculator | CalcaInfo",
    "description": "Compare buying something once with paying a recurring subscription.",
    "pageType": "calculator",
    "heading": "Buy vs Subscribe Calculator",
    "indexable": true,
    "intro": "Compare a one-time purchase with recurring subscription payments over the same period.",
    "highlights": [
      "Enter the one-time purchase cost and subscription fee.",
      "Choose the period over which you expect to use the service or item.",
      "Compare the total cost of both options."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "repairreplace",
    "slug": "repair-vs-replace",
    "path": "/calculators/repair-vs-replace",
    "canonicalPath": "/calculators/repair-vs-replace",
    "title": "Repair vs Replace Calculator | CalcaInfo",
    "description": "Compare repairing an item with replacing it.",
    "pageType": "calculator",
    "heading": "Repair vs Replace Calculator",
    "indexable": true,
    "intro": "Compare repairing an item with replacing it, using estimated repair, replacement and ongoing costs.",
    "highlights": [
      "Enter repair and replacement costs.",
      "Include expected ongoing costs and useful-life assumptions.",
      "Compare the estimated cost of keeping or replacing the item."
    ],
    "viewId": "genericApp"
  },
  {
    "type": "fuelcost",
    "slug": "fuel-cost",
    "path": "/calculators/fuel-cost",
    "canonicalPath": "/calculators/fuel-cost",
    "title": "Fuel Cost Calculator | CalcaInfo",
    "description": "Estimate vehicle fuel expenses from fuel price, consumption and driving distance.",
    "pageType": "calculator",
    "heading": "Fuel Cost Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "depreciation",
    "slug": "car-depreciation",
    "path": "/calculators/car-depreciation",
    "canonicalPath": "/calculators/car-depreciation",
    "title": "Car Depreciation Calculator | CalcaInfo",
    "description": "Estimate how a car's value may change over time using purchase price and depreciation assumptions.",
    "pageType": "calculator",
    "heading": "Car Depreciation Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "carloan",
    "slug": "car-loan",
    "path": "/calculators/car-loan",
    "canonicalPath": "/calculators/car-loan",
    "title": "Car Loan Calculator | CalcaInfo",
    "description": "Estimate monthly car-loan payments, total interest and the overall cost of financing a vehicle.",
    "pageType": "calculator",
    "heading": "Car Loan Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "evcharging",
    "slug": "ev-charging-cost",
    "path": "/calculators/ev-charging-cost",
    "canonicalPath": "/calculators/ev-charging-cost",
    "title": "EV Charging Cost Calculator | CalcaInfo",
    "description": "Estimate electric-vehicle charging costs using energy use, charging share and electricity prices.",
    "pageType": "calculator",
    "heading": "EV Charging Cost Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "parkingcost",
    "slug": "parking-cost",
    "path": "/calculators/parking-cost",
    "canonicalPath": "/calculators/parking-cost",
    "title": "Parking Cost Calculator | CalcaInfo",
    "description": "Calculate how daily, weekly or monthly parking fees affect your driving costs.",
    "pageType": "calculator",
    "heading": "Parking Cost Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "inflation",
    "slug": "inflation",
    "path": "/calculators/inflation",
    "canonicalPath": "/calculators/inflation",
    "title": "Inflation Calculator | CalcaInfo",
    "description": "See how inflation changes purchasing power and the future cost of everyday expenses.",
    "pageType": "calculator",
    "heading": "Inflation Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "budget",
    "slug": "monthly-budget",
    "path": "/calculators/monthly-budget",
    "canonicalPath": "/calculators/monthly-budget",
    "title": "Monthly Budget Calculator | CalcaInfo",
    "description": "Compare monthly income and expenses to understand your budget and available balance.",
    "pageType": "calculator",
    "heading": "Monthly Budget Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "networth",
    "slug": "net-worth",
    "path": "/calculators/net-worth",
    "canonicalPath": "/calculators/net-worth",
    "title": "Net Worth Calculator | CalcaInfo",
    "description": "Estimate net worth by comparing assets with debts and other liabilities.",
    "pageType": "calculator",
    "heading": "Net Worth Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "discount",
    "slug": "discount",
    "path": "/calculators/discount",
    "canonicalPath": "/calculators/discount",
    "title": "Discount Calculator | CalcaInfo",
    "description": "Calculate sale prices, savings and the final cost after a percentage discount.",
    "pageType": "calculator",
    "heading": "Discount Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "opportunity",
    "slug": "opportunity-cost",
    "path": "/calculators/opportunity-cost",
    "canonicalPath": "/calculators/opportunity-cost",
    "title": "Opportunity Cost Calculator | CalcaInfo",
    "description": "Compare what you gain from one choice with the potential value of an alternative.",
    "pageType": "calculator",
    "heading": "Opportunity Cost Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "laptopdesktop",
    "slug": "laptop-vs-desktop",
    "path": "/calculators/laptop-vs-desktop",
    "canonicalPath": "/calculators/laptop-vs-desktop",
    "title": "Laptop vs Desktop Calculator | CalcaInfo",
    "description": "Compare the costs and practical trade-offs of buying a laptop or desktop computer.",
    "pageType": "calculator",
    "heading": "Laptop vs Desktop Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "phonerepair",
    "slug": "phone-repair-vs-replace",
    "path": "/calculators/phone-repair-vs-replace",
    "canonicalPath": "/calculators/phone-repair-vs-replace",
    "title": "Phone Repair vs Replace Calculator | CalcaInfo",
    "description": "Compare the cost of repairing your current phone with the cost of replacing it.",
    "pageType": "calculator",
    "heading": "Phone Repair vs Replace Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "cloudstorage",
    "slug": "cloud-vs-local-storage",
    "path": "/calculators/cloud-vs-local-storage",
    "canonicalPath": "/calculators/cloud-vs-local-storage",
    "title": "Cloud vs Local Storage Calculator | CalcaInfo",
    "description": "Compare ongoing cloud-storage fees with the cost of storing files locally.",
    "pageType": "calculator",
    "heading": "Cloud vs Local Storage Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "internetplan",
    "slug": "internet-plan-cost",
    "path": "/calculators/internet-plan-cost",
    "canonicalPath": "/calculators/internet-plan-cost",
    "title": "Internet Plan Cost Calculator | CalcaInfo",
    "description": "Compare internet plan pricing over time, including monthly fees and additional costs.",
    "pageType": "calculator",
    "heading": "Internet Plan Cost Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "appliance",
    "slug": "appliance-replacement",
    "path": "/calculators/appliance-replacement",
    "canonicalPath": "/calculators/appliance-replacement",
    "title": "Appliance Replacement Calculator | CalcaInfo",
    "description": "Evaluate the cost of keeping, repairing or replacing an existing household appliance.",
    "pageType": "calculator",
    "heading": "Appliance Replacement Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "watercost",
    "slug": "water-cost",
    "path": "/calculators/water-cost",
    "canonicalPath": "/calculators/water-cost",
    "title": "Water Cost Calculator | CalcaInfo",
    "description": "Estimate household water costs from usage, rates and recurring charges.",
    "pageType": "calculator",
    "heading": "Water Cost Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "heatingcompare",
    "slug": "heating-system-comparison",
    "path": "/calculators/heating-system-comparison",
    "canonicalPath": "/calculators/heating-system-comparison",
    "title": "Heating System Comparison Calculator | CalcaInfo",
    "description": "Compare estimated running costs across different home heating systems.",
    "pageType": "calculator",
    "heading": "Heating System Comparison Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "rentafford",
    "slug": "rent-affordability",
    "path": "/calculators/rent-affordability",
    "canonicalPath": "/calculators/rent-affordability",
    "title": "Rent Affordability Calculator | CalcaInfo",
    "description": "Estimate whether monthly rent fits within your income and other living expenses.",
    "pageType": "calculator",
    "heading": "Rent Affordability Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "evhybrid",
    "slug": "ev-vs-hybrid",
    "path": "/calculators/ev-vs-hybrid",
    "canonicalPath": "/calculators/ev-vs-hybrid",
    "title": "EV vs Hybrid Calculator | CalcaInfo",
    "description": "Compare the estimated ownership and running costs of an electric vehicle and a hybrid.",
    "pageType": "calculator",
    "heading": "EV vs Hybrid Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "carinsurance",
    "slug": "car-insurance-cost",
    "path": "/calculators/car-insurance-cost",
    "canonicalPath": "/calculators/car-insurance-cost",
    "title": "Car Insurance Cost Calculator | CalcaInfo",
    "description": "Estimate annual and long-term car insurance costs for your vehicle budget.",
    "pageType": "calculator",
    "heading": "Car Insurance Cost Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "compound",
    "slug": "compound-interest",
    "path": "/calculators/compound-interest",
    "canonicalPath": "/calculators/compound-interest",
    "title": "Compound Interest Calculator | CalcaInfo",
    "description": "Estimate how an initial amount and regular contributions can grow through compound interest.",
    "pageType": "calculator",
    "heading": "Compound Interest Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "savingsgoal",
    "slug": "savings-goal",
    "path": "/calculators/savings-goal",
    "canonicalPath": "/calculators/savings-goal",
    "title": "Savings Goal Calculator | CalcaInfo",
    "description": "Calculate how much to save regularly and how long it may take to reach a savings target.",
    "pageType": "calculator",
    "heading": "Savings Goal Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "priceincrease",
    "slug": "price-increase",
    "path": "/calculators/price-increase",
    "canonicalPath": "/calculators/price-increase",
    "title": "Price Increase Calculator | CalcaInfo",
    "description": "Calculate how a price changes after a percentage increase or repeated annual rises.",
    "pageType": "calculator",
    "heading": "Price Increase Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "monitorupgrade",
    "slug": "monitor-upgrade",
    "path": "/calculators/monitor-upgrade",
    "canonicalPath": "/calculators/monitor-upgrade",
    "title": "Monitor Upgrade Calculator | CalcaInfo",
    "description": "Compare keeping your current monitor with upgrading to a new display.",
    "pageType": "calculator",
    "heading": "Monitor Upgrade Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "storageupgrade",
    "slug": "storage-upgrade",
    "path": "/calculators/storage-upgrade",
    "canonicalPath": "/calculators/storage-upgrade",
    "title": "Storage Upgrade Calculator | CalcaInfo",
    "description": "Compare storage upgrade options and their costs for your device or computer.",
    "pageType": "calculator",
    "heading": "Storage Upgrade Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "electricitybill",
    "slug": "electricity-bill",
    "path": "/calculators/electricity-bill",
    "canonicalPath": "/calculators/electricity-bill",
    "title": "Electricity Bill Calculator | CalcaInfo",
    "description": "Estimate an electricity bill from energy consumption, unit prices and fixed charges.",
    "pageType": "calculator",
    "heading": "Electricity Bill Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "renovation",
    "slug": "home-renovation-roi",
    "path": "/calculators/home-renovation-roi",
    "canonicalPath": "/calculators/home-renovation-roi",
    "title": "Home Renovation ROI Calculator | CalcaInfo",
    "description": "Estimate renovation costs and compare them with potential home-value improvements or savings.",
    "pageType": "calculator",
    "heading": "Home Renovation ROI Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  },
  {
    "type": "mortgageafford",
    "slug": "mortgage-affordability",
    "path": "/calculators/mortgage-affordability",
    "canonicalPath": "/calculators/mortgage-affordability",
    "title": "Mortgage Affordability Calculator | CalcaInfo",
    "description": "Estimate a manageable mortgage payment using income, debts, deposit and borrowing assumptions.",
    "pageType": "calculator",
    "heading": "Mortgage Affordability Calculator",
    "indexable": false,
    "intro": "",
    "highlights": [],
    "availability": "not-implemented",
    "viewId": null
  }
]);

const ROUTES = new Map([
 [HOME_ROUTE.path, HOME_ROUTE],
 [COMMUNITY_ROUTE.path, COMMUNITY_ROUTE],
 [WEB_SHOP_ROUTE.path, WEB_SHOP_ROUTE],
 [BASIC_CALCULATOR_ROUTE.path, BASIC_CALCULATOR_ROUTE],
 ...LEGAL_ROUTES.map(route=>[route.path,route]),
 ...TOOL_ROUTES.map(route=>[route.path,route]),
 ...CALCULATOR_ROUTES.map(route=>[route.path,route])
]);

const LEGACY_CALCULATOR_ROUTES = new Map(
 CALCULATOR_ROUTES.map((route,index)=>["/calculator/"+(index+1),route])
);
LEGACY_CALCULATOR_ROUTES.set("/calculator/0",BASIC_CALCULATOR_ROUTE);

export function normalizeSeoPath(pathname) {
 let path=String(pathname||"/").split(/[?#]/,1)[0];
 if(!path.startsWith("/")) path="/"+path;
 if(path!=="/") path=path.replace(/\/+$/,"");
 return path||"/";
}

export function getSeoRoute(pathname) {
 const path=normalizeSeoPath(pathname);
 const route = ROUTES.get(path) || LEGACY_CALCULATOR_ROUTES.get(path);
 if(route) return route;
 const ugcMatch = path.match(/^\/calculator\/ugc\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i);
 if(ugcMatch){
  const canonicalPath = "/calculator/ugc/" + ugcMatch[1].toLowerCase();
  return Object.freeze({
   path: canonicalPath,
   canonicalPath,
   title: "Community Calculator | CalcaInfo",
   description: "This community calculator is available to signed-in CalcaInfo members.",
   indexable: false
  });
 }
 return null;
}

export function getSitemapRoutes() {
 return [
  HOME_ROUTE, COMMUNITY_ROUTE, WEB_SHOP_ROUTE, BASIC_CALCULATOR_ROUTE,
  ...LEGAL_ROUTES,
  ...TOOL_ROUTES.filter(route=>route.indexable!==false),
  ...CALCULATOR_ROUTES.filter(route=>route.indexable===true)
 ];
}

export function getCalculatorTypeForSlug(slug) {
 const normalized=String(slug||"").toLowerCase();
 if(normalized==="basic-calculator") return "basic";
 return CALCULATOR_ROUTES.find(route=>route.slug===normalized)?.type||null;
}

export function getCalculatorSlugForType(type) {
 const normalized=String(type||"").toLowerCase();
 if(["basic","advanced","scientific"].includes(normalized)) return "basic-calculator";
 return CALCULATOR_ROUTES.find(route=>route.type===normalized)?.slug||null;
}
