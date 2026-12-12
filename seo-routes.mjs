export const SITE_NAME = "Worth It";

export const HOME_ROUTE = Object.freeze({"path":"/","canonicalPath":"/","title":"Worth It — Smart Decision Calculators","description":"Worth It Calculator - smart calculators for cars, money, technology, home and everyday purchases."});

export const COMMUNITY_ROUTE = Object.freeze({"path":"/community","canonicalPath":"/community","title":"Worth It Community — Make Smarter Decisions Together","description":"Explore practical calculators and join the Worth It community to talk about cars, technology, money, home costs, and everyday purchases."});

export const BASIC_CALCULATOR_ROUTE = Object.freeze({"path":"/calculators/basic-calculator","canonicalPath":"/calculators/basic-calculator","type":"basic","slug":"basic-calculator","title":"Basic, Advanced & Scientific Calculator | Worth It","description":"Use Worth It's basic, advanced and scientific calculator modes for everyday arithmetic and more detailed calculations."});

export const TOOL_ROUTES = Object.freeze([
  {
    "slug": "time-zone-converter",
    "path": "/tools/time-zone-converter",
    "title": "Time Zone Converter | Worth It",
    "description": "Compare local times in up to four cities, check hour differences, and understand daylight-saving changes."
  },
  {
    "slug": "date-calculator",
    "path": "/tools/date-calculator",
    "title": "Date Calculator | Worth It",
    "description": "Calculate date differences, add or subtract calendar or working days, and count down to a date and time."
  },
  {
    "slug": "text-toolkit",
    "path": "/tools/text-toolkit",
    "title": "Text Toolkit | Worth It",
    "description": "Count words, characters, sentences and lines, then find and replace text directly in your browser."
  },
  {
    "slug": "unit-converter",
    "path": "/tools/unit-converter",
    "title": "Unit Converter | Worth It",
    "description": "Convert length, weight, temperature, area, volume, speed and digital storage units."
  },
  {
    "slug": "json-toolkit",
    "path": "/tools/json-toolkit",
    "title": "JSON Toolkit | Worth It",
    "description": "Format JSON with readable indentation and check pasted JSON data in a simple browser-based tool."
  },
  {
    "slug": "timestamp-converter",
    "path": "/tools/timestamp-converter",
    "title": "Timestamp Converter | Worth It",
    "description": "Convert Unix timestamps in seconds or milliseconds to readable dates, and convert dates back to timestamps."
  },
  {
    "slug": "url-encoder-decoder",
    "path": "/tools/url-encoder-decoder",
    "title": "URL Encoder & Decoder | Worth It",
    "description": "Encode or decode text and URLs using URL-component or complete-URL encoding."
  },
  {
    "slug": "csv-json-converter",
    "path": "/tools/csv-json-converter",
    "title": "CSV to JSON Converter | Worth It",
    "description": "Convert CSV data to JSON or JSON arrays to CSV, with delimiter and header controls."
  },
  {
    "slug": "qr-code-generator",
    "path": "/tools/qr-code-generator",
    "title": "QR Code Generator | Worth It",
    "description": "Create QR codes for text, websites, Wi-Fi networks, email, phone numbers and contact cards."
  },
  {
    "slug": "image-toolbox",
    "path": "/tools/image-toolbox",
    "title": "Image Toolbox | Worth It",
    "description": "Resize, rotate, flip and convert images locally in your browser, with output format and quality options."
  },
  {
    "slug": "password-generator",
    "path": "/tools/password-generator",
    "title": "Password Generator | Worth It",
    "description": "Generate passwords locally and customize their length, lowercase, uppercase, number and symbol options."
  },
  {
    "slug": "pdf-toolkit",
    "path": "/tools/pdf-toolkit",
    "title": "PDF Toolkit | Worth It",
    "description": "Merge PDF files, extract selected pages, rotate pages and reorder or remove pages in your browser."
  },
  {
    "slug": "color-toolkit",
    "path": "/tools/color-toolkit",
    "title": "Color Toolkit | Worth It",
    "description": "Explore HEX, RGB and HSL values, colour harmonies, and WCAG text-contrast ratios."
  },
  {
    "slug": "text-diff-checker",
    "path": "/tools/text-diff-checker",
    "title": "Text Diff Checker | Worth It",
    "description": "Compare two text versions to find added, removed and unchanged lines, with whitespace and case options."
  }
]);

export const CALCULATOR_ROUTES = Object.freeze([
  {
    "type": "cars",
    "slug": "ev-vs-gas",
    "path": "/calculators/ev-vs-gas",
    "canonicalPath": "/calculators/ev-vs-gas",
    "title": "EV vs Gas Calculator | Worth It",
    "description": "Compare electric and gasoline vehicles over up to 10 years."
  },
  {
    "type": "savings",
    "slug": "savings",
    "path": "/calculators/savings",
    "canonicalPath": "/calculators/savings",
    "title": "Savings Calculator | Worth It",
    "description": "See how quickly your savings can grow with regular deposits."
  },
  {
    "type": "investment",
    "slug": "investment",
    "path": "/calculators/investment",
    "canonicalPath": "/calculators/investment",
    "title": "Investment Calculator | Worth It",
    "description": "Estimate future investment value using growth and regular contributions."
  },
  {
    "type": "loan",
    "slug": "loan",
    "path": "/calculators/loan",
    "canonicalPath": "/calculators/loan",
    "title": "Loan Calculator | Worth It",
    "description": "Calculate monthly payments, total interest and total repayment."
  },
  {
    "type": "purchase",
    "slug": "purchase-worth-it",
    "path": "/calculators/purchase-worth-it",
    "canonicalPath": "/calculators/purchase-worth-it",
    "title": "Purchase Worth It Calculator | Worth It",
    "description": "Compare the price of a purchase against how often you will use it."
  },
  {
    "type": "salary",
    "slug": "salary",
    "path": "/calculators/salary",
    "canonicalPath": "/calculators/salary",
    "title": "Salary Calculator | Worth It",
    "description": "Estimate yearly, monthly, weekly and hourly income."
  },
  {
    "type": "pc",
    "slug": "pc-upgrade",
    "path": "/calculators/pc-upgrade",
    "canonicalPath": "/calculators/pc-upgrade",
    "title": "PC Upgrade Calculator | Worth It",
    "description": "Compare upgrading your current PC against buying a new one."
  },
  {
    "type": "phone",
    "slug": "phone-upgrade",
    "path": "/calculators/phone-upgrade",
    "canonicalPath": "/calculators/phone-upgrade",
    "title": "Phone Upgrade Calculator | Worth It",
    "description": "Find out whether upgrading your phone makes financial sense."
  },
  {
    "type": "rent",
    "slug": "rent-vs-buy",
    "path": "/calculators/rent-vs-buy",
    "canonicalPath": "/calculators/rent-vs-buy",
    "title": "Rent vs Buy Calculator | Worth It",
    "description": "Compare long-term renting costs against buying a home."
  },
  {
    "type": "energy",
    "slug": "energy-cost",
    "path": "/calculators/energy-cost",
    "canonicalPath": "/calculators/energy-cost",
    "title": "Energy Cost Calculator | Worth It",
    "description": "Estimate electricity costs for appliances and everyday devices."
  },
  {
    "type": "solar",
    "slug": "solar",
    "path": "/calculators/solar",
    "canonicalPath": "/calculators/solar",
    "title": "Solar Calculator | Worth It",
    "description": "Estimate solar generation, savings and approximate payback period."
  },
  {
    "type": "heating",
    "slug": "heating",
    "path": "/calculators/heating",
    "canonicalPath": "/calculators/heating",
    "title": "Heating Cost Calculator | Worth It",
    "description": "Estimate seasonal heating costs from energy use and prices."
  },
  {
    "type": "ownership",
    "slug": "car-ownership-cost",
    "path": "/calculators/car-ownership-cost",
    "canonicalPath": "/calculators/car-ownership-cost",
    "title": "Car Ownership Cost Calculator | Worth It",
    "description": "Estimate the true yearly and long-term cost of owning a car."
  },
  {
    "type": "usednew",
    "slug": "used-vs-new-car",
    "path": "/calculators/used-vs-new-car",
    "canonicalPath": "/calculators/used-vs-new-car",
    "title": "Used vs New Car Calculator | Worth It",
    "description": "Compare the estimated long-term cost of buying used or new."
  },
  {
    "type": "carrepair",
    "slug": "car-repair-vs-replace",
    "path": "/calculators/car-repair-vs-replace",
    "canonicalPath": "/calculators/car-repair-vs-replace",
    "title": "Car Repair vs Replace Calculator | Worth It",
    "description": "Compare repairing your current car with replacing it."
  },
  {
    "type": "taxi",
    "slug": "car-vs-taxi",
    "path": "/calculators/car-vs-taxi",
    "canonicalPath": "/calculators/car-vs-taxi",
    "title": "Car vs Taxi Calculator | Worth It",
    "description": "Compare the yearly cost of owning a car with using taxis."
  },
  {
    "type": "publictransport",
    "slug": "car-vs-public-transport",
    "path": "/calculators/car-vs-public-transport",
    "canonicalPath": "/calculators/car-vs-public-transport",
    "title": "Car vs Public Transport Calculator | Worth It",
    "description": "Compare driving your car with public transport."
  },
  {
    "type": "creditcard",
    "slug": "credit-card-cost",
    "path": "/calculators/credit-card-cost",
    "canonicalPath": "/calculators/credit-card-cost",
    "title": "Credit Card Cost Calculator | Worth It",
    "description": "Estimate how much interest you pay on a credit card balance."
  },
  {
    "type": "debtpayoff",
    "slug": "debt-payoff",
    "path": "/calculators/debt-payoff",
    "canonicalPath": "/calculators/debt-payoff",
    "title": "Debt Payoff Calculator | Worth It",
    "description": "See how long it takes to pay off debt and how much interest you may save."
  },
  {
    "type": "emergency",
    "slug": "emergency-fund",
    "path": "/calculators/emergency-fund",
    "canonicalPath": "/calculators/emergency-fund",
    "title": "Emergency Fund Calculator | Worth It",
    "description": "Calculate your emergency savings target and how long it takes to reach it."
  },
  {
    "type": "buysubscribe",
    "slug": "buy-vs-subscribe",
    "path": "/calculators/buy-vs-subscribe",
    "canonicalPath": "/calculators/buy-vs-subscribe",
    "title": "Buy vs Subscribe Calculator | Worth It",
    "description": "Compare buying something once with paying a recurring subscription."
  },
  {
    "type": "repairreplace",
    "slug": "repair-vs-replace",
    "path": "/calculators/repair-vs-replace",
    "canonicalPath": "/calculators/repair-vs-replace",
    "title": "Repair vs Replace Calculator | Worth It",
    "description": "Compare repairing an item with replacing it."
  },
  {
    "type": "fuelcost",
    "slug": "fuel-cost",
    "path": "/calculators/fuel-cost",
    "canonicalPath": "/calculators/fuel-cost",
    "title": "Fuel Cost Calculator | Worth It",
    "description": "Estimate vehicle fuel expenses from fuel price, consumption and driving distance."
  },
  {
    "type": "depreciation",
    "slug": "car-depreciation",
    "path": "/calculators/car-depreciation",
    "canonicalPath": "/calculators/car-depreciation",
    "title": "Car Depreciation Calculator | Worth It",
    "description": "Estimate how a car's value may change over time using purchase price and depreciation assumptions."
  },
  {
    "type": "carloan",
    "slug": "car-loan",
    "path": "/calculators/car-loan",
    "canonicalPath": "/calculators/car-loan",
    "title": "Car Loan Calculator | Worth It",
    "description": "Estimate monthly car-loan payments, total interest and the overall cost of financing a vehicle."
  },
  {
    "type": "evcharging",
    "slug": "ev-charging-cost",
    "path": "/calculators/ev-charging-cost",
    "canonicalPath": "/calculators/ev-charging-cost",
    "title": "EV Charging Cost Calculator | Worth It",
    "description": "Estimate electric-vehicle charging costs using energy use, charging share and electricity prices."
  },
  {
    "type": "parkingcost",
    "slug": "parking-cost",
    "path": "/calculators/parking-cost",
    "canonicalPath": "/calculators/parking-cost",
    "title": "Parking Cost Calculator | Worth It",
    "description": "Calculate how daily, weekly or monthly parking fees affect your driving costs."
  },
  {
    "type": "inflation",
    "slug": "inflation",
    "path": "/calculators/inflation",
    "canonicalPath": "/calculators/inflation",
    "title": "Inflation Calculator | Worth It",
    "description": "See how inflation changes purchasing power and the future cost of everyday expenses."
  },
  {
    "type": "budget",
    "slug": "monthly-budget",
    "path": "/calculators/monthly-budget",
    "canonicalPath": "/calculators/monthly-budget",
    "title": "Monthly Budget Calculator | Worth It",
    "description": "Compare monthly income and expenses to understand your budget and available balance."
  },
  {
    "type": "networth",
    "slug": "net-worth",
    "path": "/calculators/net-worth",
    "canonicalPath": "/calculators/net-worth",
    "title": "Net Worth Calculator | Worth It",
    "description": "Estimate net worth by comparing assets with debts and other liabilities."
  },
  {
    "type": "discount",
    "slug": "discount",
    "path": "/calculators/discount",
    "canonicalPath": "/calculators/discount",
    "title": "Discount Calculator | Worth It",
    "description": "Calculate sale prices, savings and the final cost after a percentage discount."
  },
  {
    "type": "opportunity",
    "slug": "opportunity-cost",
    "path": "/calculators/opportunity-cost",
    "canonicalPath": "/calculators/opportunity-cost",
    "title": "Opportunity Cost Calculator | Worth It",
    "description": "Compare what you gain from one choice with the potential value of an alternative."
  },
  {
    "type": "laptopdesktop",
    "slug": "laptop-vs-desktop",
    "path": "/calculators/laptop-vs-desktop",
    "canonicalPath": "/calculators/laptop-vs-desktop",
    "title": "Laptop vs Desktop Calculator | Worth It",
    "description": "Compare the costs and practical trade-offs of buying a laptop or desktop computer."
  },
  {
    "type": "phonerepair",
    "slug": "phone-repair-vs-replace",
    "path": "/calculators/phone-repair-vs-replace",
    "canonicalPath": "/calculators/phone-repair-vs-replace",
    "title": "Phone Repair vs Replace Calculator | Worth It",
    "description": "Compare the cost of repairing your current phone with the cost of replacing it."
  },
  {
    "type": "cloudstorage",
    "slug": "cloud-vs-local-storage",
    "path": "/calculators/cloud-vs-local-storage",
    "canonicalPath": "/calculators/cloud-vs-local-storage",
    "title": "Cloud vs Local Storage Calculator | Worth It",
    "description": "Compare ongoing cloud-storage fees with the cost of storing files locally."
  },
  {
    "type": "internetplan",
    "slug": "internet-plan-cost",
    "path": "/calculators/internet-plan-cost",
    "canonicalPath": "/calculators/internet-plan-cost",
    "title": "Internet Plan Cost Calculator | Worth It",
    "description": "Compare internet plan pricing over time, including monthly fees and additional costs."
  },
  {
    "type": "appliance",
    "slug": "appliance-replacement",
    "path": "/calculators/appliance-replacement",
    "canonicalPath": "/calculators/appliance-replacement",
    "title": "Appliance Replacement Calculator | Worth It",
    "description": "Evaluate the cost of keeping, repairing or replacing an existing household appliance."
  },
  {
    "type": "watercost",
    "slug": "water-cost",
    "path": "/calculators/water-cost",
    "canonicalPath": "/calculators/water-cost",
    "title": "Water Cost Calculator | Worth It",
    "description": "Estimate household water costs from usage, rates and recurring charges."
  },
  {
    "type": "heatingcompare",
    "slug": "heating-system-comparison",
    "path": "/calculators/heating-system-comparison",
    "canonicalPath": "/calculators/heating-system-comparison",
    "title": "Heating System Comparison Calculator | Worth It",
    "description": "Compare estimated running costs across different home heating systems."
  },
  {
    "type": "rentafford",
    "slug": "rent-affordability",
    "path": "/calculators/rent-affordability",
    "canonicalPath": "/calculators/rent-affordability",
    "title": "Rent Affordability Calculator | Worth It",
    "description": "Estimate whether monthly rent fits within your income and other living expenses."
  },
  {
    "type": "evhybrid",
    "slug": "ev-vs-hybrid",
    "path": "/calculators/ev-vs-hybrid",
    "canonicalPath": "/calculators/ev-vs-hybrid",
    "title": "EV vs Hybrid Calculator | Worth It",
    "description": "Compare the estimated ownership and running costs of an electric vehicle and a hybrid."
  },
  {
    "type": "carinsurance",
    "slug": "car-insurance-cost",
    "path": "/calculators/car-insurance-cost",
    "canonicalPath": "/calculators/car-insurance-cost",
    "title": "Car Insurance Cost Calculator | Worth It",
    "description": "Estimate annual and long-term car insurance costs for your vehicle budget."
  },
  {
    "type": "compound",
    "slug": "compound-interest",
    "path": "/calculators/compound-interest",
    "canonicalPath": "/calculators/compound-interest",
    "title": "Compound Interest Calculator | Worth It",
    "description": "Estimate how an initial amount and regular contributions can grow through compound interest."
  },
  {
    "type": "savingsgoal",
    "slug": "savings-goal",
    "path": "/calculators/savings-goal",
    "canonicalPath": "/calculators/savings-goal",
    "title": "Savings Goal Calculator | Worth It",
    "description": "Calculate how much to save regularly and how long it may take to reach a savings target."
  },
  {
    "type": "priceincrease",
    "slug": "price-increase",
    "path": "/calculators/price-increase",
    "canonicalPath": "/calculators/price-increase",
    "title": "Price Increase Calculator | Worth It",
    "description": "Calculate how a price changes after a percentage increase or repeated annual rises."
  },
  {
    "type": "monitorupgrade",
    "slug": "monitor-upgrade",
    "path": "/calculators/monitor-upgrade",
    "canonicalPath": "/calculators/monitor-upgrade",
    "title": "Monitor Upgrade Calculator | Worth It",
    "description": "Compare keeping your current monitor with upgrading to a new display."
  },
  {
    "type": "storageupgrade",
    "slug": "storage-upgrade",
    "path": "/calculators/storage-upgrade",
    "canonicalPath": "/calculators/storage-upgrade",
    "title": "Storage Upgrade Calculator | Worth It",
    "description": "Compare storage upgrade options and their costs for your device or computer."
  },
  {
    "type": "electricitybill",
    "slug": "electricity-bill",
    "path": "/calculators/electricity-bill",
    "canonicalPath": "/calculators/electricity-bill",
    "title": "Electricity Bill Calculator | Worth It",
    "description": "Estimate an electricity bill from energy consumption, unit prices and fixed charges."
  },
  {
    "type": "renovation",
    "slug": "home-renovation-roi",
    "path": "/calculators/home-renovation-roi",
    "canonicalPath": "/calculators/home-renovation-roi",
    "title": "Home Renovation ROI Calculator | Worth It",
    "description": "Estimate renovation costs and compare them with potential home-value improvements or savings."
  },
  {
    "type": "mortgageafford",
    "slug": "mortgage-affordability",
    "path": "/calculators/mortgage-affordability",
    "canonicalPath": "/calculators/mortgage-affordability",
    "title": "Mortgage Affordability Calculator | Worth It",
    "description": "Estimate a manageable mortgage payment using income, debts, deposit and borrowing assumptions."
  }
]);

const ROUTES = new Map([
  [HOME_ROUTE.path, HOME_ROUTE],
  [COMMUNITY_ROUTE.path, COMMUNITY_ROUTE],
  [BASIC_CALCULATOR_ROUTE.path, BASIC_CALCULATOR_ROUTE],
  ...TOOL_ROUTES.map((route) => [route.path, route]),
  ...CALCULATOR_ROUTES.map((route) => [route.path, route])
]);

const LEGACY_CALCULATOR_ROUTES = new Map(
  CALCULATOR_ROUTES.map((route, index) => ["/calculator/" + (index + 1), route])
);
LEGACY_CALCULATOR_ROUTES.set("/calculator/0", BASIC_CALCULATOR_ROUTE);

export function normalizeSeoPath(pathname) {
  let path = String(pathname || "/").split(/[?#]/, 1)[0];
  if (!path.startsWith("/")) path = "/" + path;
  if (path !== "/") path = path.replace(/\/+$/, "");
  return path || "/";
}

export function getSeoRoute(pathname) {
  const path = normalizeSeoPath(pathname);
  return ROUTES.get(path) || LEGACY_CALCULATOR_ROUTES.get(path) || null;
}

export function getSitemapRoutes() {
  return [HOME_ROUTE, COMMUNITY_ROUTE, BASIC_CALCULATOR_ROUTE, ...TOOL_ROUTES, ...CALCULATOR_ROUTES];
}

export function getCalculatorTypeForSlug(slug) {
  const normalized = String(slug || "").toLowerCase();
  if (normalized === "basic-calculator") return "basic";
  return CALCULATOR_ROUTES.find((route) => route.slug === normalized)?.type || null;
}

export function getCalculatorSlugForType(type) {
  const normalized = String(type || "").toLowerCase();
  if (["basic", "advanced", "scientific"].includes(normalized)) return "basic-calculator";
  return CALCULATOR_ROUTES.find((route) => route.type === normalized)?.slug || null;
}
