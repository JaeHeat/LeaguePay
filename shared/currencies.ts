export interface Currency {
  code: string;
  name: string;
  symbol: string;
  symbolPosition: "before" | "after";
  decimalSeparator: string;
  thousandsSeparator: string;
  decimalPlaces: number;
  stripeSupported: boolean;
}

export const SUPPORTED_CURRENCIES: Currency[] = [
  { code: "USD", name: "US Dollar", symbol: "$", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: ",", decimalPlaces: 2, stripeSupported: true },
  { code: "EUR", name: "Euro", symbol: "€", symbolPosition: "before", decimalSeparator: ",", thousandsSeparator: ".", decimalPlaces: 2, stripeSupported: true },
  { code: "GBP", name: "British Pound", symbol: "£", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: ",", decimalPlaces: 2, stripeSupported: true },
  { code: "CAD", name: "Canadian Dollar", symbol: "C$", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: ",", decimalPlaces: 2, stripeSupported: true },
  { code: "AUD", name: "Australian Dollar", symbol: "A$", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: ",", decimalPlaces: 2, stripeSupported: true },
  { code: "MXN", name: "Mexican Peso", symbol: "$", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: ",", decimalPlaces: 2, stripeSupported: true },
  { code: "BRL", name: "Brazilian Real", symbol: "R$", symbolPosition: "before", decimalSeparator: ",", thousandsSeparator: ".", decimalPlaces: 2, stripeSupported: true },
  { code: "JPY", name: "Japanese Yen", symbol: "¥", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: ",", decimalPlaces: 0, stripeSupported: true },
  { code: "CHF", name: "Swiss Franc", symbol: "CHF", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: "'", decimalPlaces: 2, stripeSupported: true },
  { code: "SEK", name: "Swedish Krona", symbol: "kr", symbolPosition: "after", decimalSeparator: ",", thousandsSeparator: " ", decimalPlaces: 2, stripeSupported: true },
  { code: "NOK", name: "Norwegian Krone", symbol: "kr", symbolPosition: "after", decimalSeparator: ",", thousandsSeparator: " ", decimalPlaces: 2, stripeSupported: true },
  { code: "DKK", name: "Danish Krone", symbol: "kr", symbolPosition: "after", decimalSeparator: ",", thousandsSeparator: ".", decimalPlaces: 2, stripeSupported: true },
  { code: "NZD", name: "New Zealand Dollar", symbol: "NZ$", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: ",", decimalPlaces: 2, stripeSupported: true },
  { code: "SGD", name: "Singapore Dollar", symbol: "S$", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: ",", decimalPlaces: 2, stripeSupported: true },
  { code: "HKD", name: "Hong Kong Dollar", symbol: "HK$", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: ",", decimalPlaces: 2, stripeSupported: true },
  { code: "PLN", name: "Polish Zloty", symbol: "zł", symbolPosition: "after", decimalSeparator: ",", thousandsSeparator: " ", decimalPlaces: 2, stripeSupported: true },
  { code: "CZK", name: "Czech Koruna", symbol: "Kč", symbolPosition: "after", decimalSeparator: ",", thousandsSeparator: " ", decimalPlaces: 2, stripeSupported: true },
  { code: "INR", name: "Indian Rupee", symbol: "₹", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: ",", decimalPlaces: 2, stripeSupported: true },
  { code: "ZAR", name: "South African Rand", symbol: "R", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: ",", decimalPlaces: 2, stripeSupported: true },
  { code: "PHP", name: "Philippine Peso", symbol: "₱", symbolPosition: "before", decimalSeparator: ".", thousandsSeparator: ",", decimalPlaces: 2, stripeSupported: true },
];

export const EXCHANGE_RATES: Record<string, number> = {
  USD: 1.0,
  EUR: 0.92,
  GBP: 0.79,
  CAD: 1.36,
  AUD: 1.53,
  MXN: 17.15,
  BRL: 4.97,
  JPY: 149.50,
  CHF: 0.88,
  SEK: 10.42,
  NOK: 10.58,
  DKK: 6.87,
  NZD: 1.64,
  SGD: 1.34,
  HKD: 7.82,
  PLN: 3.97,
  CZK: 23.12,
  INR: 83.12,
  ZAR: 18.65,
  PHP: 55.80,
};

export function getCurrency(code: string): Currency | undefined {
  return SUPPORTED_CURRENCIES.find(c => c.code === code);
}

export function convertAmount(amountCents: number, fromCurrency: string, toCurrency: string): number {
  if (fromCurrency === toCurrency) return amountCents;
  
  const fromRate = EXCHANGE_RATES[fromCurrency] || 1;
  const toRate = EXCHANGE_RATES[toCurrency] || 1;
  
  const usdAmount = amountCents / fromRate;
  return Math.round(usdAmount * toRate);
}

export function formatCurrency(amountCents: number, currencyCode: string, options?: { showCode?: boolean }): string {
  const currency = getCurrency(currencyCode) || SUPPORTED_CURRENCIES[0];
  const amount = amountCents / 100;
  
  const formattedNumber = amount.toLocaleString(undefined, {
    minimumFractionDigits: currency.decimalPlaces,
    maximumFractionDigits: currency.decimalPlaces,
  });
  
  let result: string;
  if (currency.symbolPosition === "before") {
    result = `${currency.symbol}${formattedNumber}`;
  } else {
    result = `${formattedNumber} ${currency.symbol}`;
  }
  
  if (options?.showCode) {
    result += ` ${currency.code}`;
  }
  
  return result;
}

export function formatMultiCurrency(amountCents: number, baseCurrency: string, displayCurrency: string): string {
  if (baseCurrency === displayCurrency) {
    return formatCurrency(amountCents, baseCurrency);
  }
  
  const convertedAmount = convertAmount(amountCents, baseCurrency, displayCurrency);
  const baseFormatted = formatCurrency(amountCents, baseCurrency);
  const convertedFormatted = formatCurrency(convertedAmount, displayCurrency);
  
  return `${baseFormatted} (~${convertedFormatted})`;
}

export function getCountryCurrency(countryCode: string): string {
  const countryToCurrency: Record<string, string> = {
    US: "USD", CA: "CAD", MX: "MXN", BR: "BRL",
    GB: "GBP", DE: "EUR", FR: "EUR", IT: "EUR", ES: "EUR", NL: "EUR", BE: "EUR", AT: "EUR", IE: "EUR", PT: "EUR", GR: "EUR", FI: "EUR",
    CH: "CHF", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", CZ: "CZK",
    AU: "AUD", NZ: "NZD", JP: "JPY", SG: "SGD", HK: "HKD", IN: "INR", PH: "PHP",
    ZA: "ZAR",
  };
  return countryToCurrency[countryCode] || "USD";
}

export interface PayoutBreakdown {
  grossAmountCents: number;
  platformFeeCents: number;
  platformFeePercent: number;
  stripeFeeEstimateCents: number;
  fxFeeCents: number;
  fxFeePercent: number;
  netAmountCents: number;
  requiresFxConversion: boolean;
  sourceCurrency: string;
  destinationCurrency: string;
}

export function calculatePayoutBreakdown(
  grossAmountCents: number,
  sourceCurrency: string,
  destinationCurrency: string,
  stripeAccountCountry: string = "US"
): PayoutBreakdown {
  const platformFeePercent = 0;
  const platformFeeCents = 0;
  
  const requiresFxConversion = sourceCurrency !== destinationCurrency;
  
  const fxFeePercent = requiresFxConversion 
    ? (stripeAccountCountry === "US" ? 1.0 : 2.0)
    : 0;
  const fxFeeCents = Math.round(grossAmountCents * (fxFeePercent / 100));
  
  const stripeFeeEstimateCents = 25;
  
  const netAmountCents = grossAmountCents - platformFeeCents - stripeFeeEstimateCents - fxFeeCents;
  
  return {
    grossAmountCents,
    platformFeeCents,
    platformFeePercent,
    stripeFeeEstimateCents,
    fxFeeCents,
    fxFeePercent,
    netAmountCents,
    requiresFxConversion,
    sourceCurrency,
    destinationCurrency,
  };
}

export function formatPayoutBreakdown(breakdown: PayoutBreakdown): string[] {
  const lines: string[] = [];
  
  lines.push(`Prize: ${formatCurrency(breakdown.grossAmountCents, breakdown.sourceCurrency)}`);
  
  if (breakdown.stripeFeeEstimateCents > 0) {
    lines.push(`Stripe payout fee: -${formatCurrency(breakdown.stripeFeeEstimateCents, breakdown.sourceCurrency)}`);
  }
  
  if (breakdown.requiresFxConversion && breakdown.fxFeeCents > 0) {
    lines.push(`FX conversion (${breakdown.fxFeePercent}%): -${formatCurrency(breakdown.fxFeeCents, breakdown.sourceCurrency)}`);
  }
  
  const convertedNet = breakdown.requiresFxConversion
    ? convertAmount(breakdown.netAmountCents, breakdown.sourceCurrency, breakdown.destinationCurrency)
    : breakdown.netAmountCents;
  
  lines.push(`You receive: ${formatCurrency(convertedNet, breakdown.destinationCurrency)}`);
  
  return lines;
}
