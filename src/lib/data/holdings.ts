/**
 * The portfolio itself: 26 holdings transcribed from `8byte-xl.xlsx`.
 *
 * This is static reference data, so it lives in source rather than being parsed
 * from the spreadsheet at runtime: it keeps startup free of file I/O and makes
 * the numbers reviewable in a diff.
 *
 * Sector subtotals verified against the spreadsheet's own SUM rows:
 *   Financials 328,450 · Technology 337,820 · Consumer 263,565
 *   Power 158,860 · Pipes 198,656 · Others 255,709
 *   Grand total 1,543,060 (cell E35)
 *
 * The spreadsheet's three sold positions (rows 38–40) are deliberately excluded,
 * the dashboard reports current holdings only.
 */

import type { Holding } from "@/lib/types";

/**
 * Note on `exchangeCode`: the spreadsheet mixes NSE alphabetic tickers with BSE
 * numeric scrip codes in a single column, which is why each row also records
 * which format it uses. See `resolveSymbols` for the reconciliation.
 */
export const HOLDINGS: Holding[] = [
  // --- Financials -----------------------------------------------------------
  { id: "hdfc-bank", name: "HDFC Bank", purchasePrice: 1490, quantity: 50, exchangeCode: "HDFCBANK", exchange: "NSE", sector: "Financials" },
  { id: "bajaj-finance", name: "Bajaj Finance", purchasePrice: 6466, quantity: 15, exchangeCode: "BAJFINANCE", exchange: "NSE", sector: "Financials" },
  { id: "icici-bank", name: "ICICI Bank", purchasePrice: 780, quantity: 84, exchangeCode: "532174", exchange: "BSE", sector: "Financials" },
  { id: "bajaj-housing", name: "Bajaj Housing", purchasePrice: 130, quantity: 504, exchangeCode: "544252", exchange: "BSE", sector: "Financials" },
  { id: "savani-financials", name: "Savani Financials", purchasePrice: 24, quantity: 1080, exchangeCode: "511577", exchange: "BSE", sector: "Financials" },

  // --- Technology -----------------------------------------------------------
  { id: "affle-india", name: "Affle India", purchasePrice: 1151, quantity: 50, exchangeCode: "AFFLE", exchange: "NSE", sector: "Technology" },
  { id: "lti-mindtree", name: "LTI Mindtree", purchasePrice: 4775, quantity: 16, exchangeCode: "LTIM", exchange: "NSE", sector: "Technology" },
  { id: "kpit-tech", name: "KPIT Tech", purchasePrice: 672, quantity: 61, exchangeCode: "542651", exchange: "BSE", sector: "Technology" },
  { id: "tata-tech", name: "Tata Tech", purchasePrice: 1072, quantity: 63, exchangeCode: "544028", exchange: "BSE", sector: "Technology" },
  { id: "bls-eservices", name: "BLS E-Services", purchasePrice: 232, quantity: 191, exchangeCode: "544107", exchange: "BSE", sector: "Technology" },
  { id: "tanla", name: "Tanla", purchasePrice: 1134, quantity: 45, exchangeCode: "532790", exchange: "BSE", sector: "Technology" },

  // --- Consumer -------------------------------------------------------------
  { id: "dmart", name: "DMart", purchasePrice: 3777, quantity: 27, exchangeCode: "DMART", exchange: "NSE", sector: "Consumer" },
  { id: "tata-consumer", name: "Tata Consumer", purchasePrice: 845, quantity: 90, exchangeCode: "532540", exchange: "BSE", sector: "Consumer" },
  { id: "pidilite", name: "Pidilite", purchasePrice: 2376, quantity: 36, exchangeCode: "500331", exchange: "BSE", sector: "Consumer" },

  // --- Power ----------------------------------------------------------------
  { id: "tata-power", name: "Tata Power", purchasePrice: 224, quantity: 225, exchangeCode: "500400", exchange: "BSE", sector: "Power" },
  { id: "kpi-green", name: "KPI Green", purchasePrice: 875, quantity: 50, exchangeCode: "542323", exchange: "BSE", sector: "Power" },
  { id: "suzlon", name: "Suzlon", purchasePrice: 44, quantity: 450, exchangeCode: "532667", exchange: "BSE", sector: "Power" },
  { id: "gensol", name: "Gensol", purchasePrice: 998, quantity: 45, exchangeCode: "542851", exchange: "BSE", sector: "Power" },

  // --- Pipes ----------------------------------------------------------------
  { id: "hariom-pipes", name: "Hariom Pipes", purchasePrice: 580, quantity: 60, exchangeCode: "543517", exchange: "BSE", sector: "Pipes" },
  { id: "astral", name: "Astral", purchasePrice: 1517, quantity: 56, exchangeCode: "ASTRAL", exchange: "NSE", sector: "Pipes" },
  { id: "polycab", name: "Polycab", purchasePrice: 2818, quantity: 28, exchangeCode: "542652", exchange: "BSE", sector: "Pipes" },

  // --- Others ---------------------------------------------------------------
  { id: "clean-science", name: "Clean Science", purchasePrice: 1610, quantity: 32, exchangeCode: "543318", exchange: "BSE", sector: "Others" },
  { id: "deepak-nitrite", name: "Deepak Nitrite", purchasePrice: 2248, quantity: 27, exchangeCode: "506401", exchange: "BSE", sector: "Others" },
  { id: "fine-organic", name: "Fine Organic", purchasePrice: 4284, quantity: 16, exchangeCode: "541557", exchange: "BSE", sector: "Others" },
  { id: "gravita", name: "Gravita", purchasePrice: 2037, quantity: 8, exchangeCode: "533282", exchange: "BSE", sector: "Others" },
  { id: "sbi-life", name: "SBI Life", purchasePrice: 1197, quantity: 49, exchangeCode: "540719", exchange: "BSE", sector: "Others" },
];

/**
 * Sector display order, matching the spreadsheet's top-to-bottom layout.
 *
 * Kept explicit rather than derived so the dashboard's sector order stays
 * stable regardless of how `HOLDINGS` is sorted or filtered.
 */
export const SECTOR_ORDER = [
  "Financials",
  "Technology",
  "Consumer",
  "Power",
  "Pipes",
  "Others",
] as const;
