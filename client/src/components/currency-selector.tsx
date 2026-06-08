import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SUPPORTED_CURRENCIES } from "@shared/currencies";

interface CurrencySelectorProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export function CurrencySelector({ value, onChange, disabled, className }: CurrencySelectorProps) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger className={className} data-testid="select-currency">
        <SelectValue placeholder="Select currency" />
      </SelectTrigger>
      <SelectContent>
        {SUPPORTED_CURRENCIES.map((currency) => (
          <SelectItem key={currency.code} value={currency.code} data-testid={`currency-${currency.code}`}>
            <span className="flex items-center gap-2">
              <span className="font-mono text-muted-foreground">{currency.symbol}</span>
              <span>{currency.code}</span>
              <span className="text-muted-foreground">- {currency.name}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

interface CurrencyDisplayProps {
  amountCents: number;
  baseCurrency?: string;
  showConversion?: boolean;
  userCurrency?: string;
  className?: string;
}

export function CurrencyDisplay({ 
  amountCents, 
  baseCurrency = "USD", 
  showConversion = false,
  userCurrency,
  className 
}: CurrencyDisplayProps) {
  const currency = SUPPORTED_CURRENCIES.find(c => c.code === baseCurrency) || SUPPORTED_CURRENCIES[0];
  const amount = amountCents / 100;
  
  const formattedAmount = amount.toLocaleString(undefined, {
    minimumFractionDigits: currency.decimalPlaces,
    maximumFractionDigits: currency.decimalPlaces,
  });

  const displayValue = currency.symbolPosition === "before" 
    ? `${currency.symbol}${formattedAmount}`
    : `${formattedAmount} ${currency.symbol}`;

  if (showConversion && userCurrency && userCurrency !== baseCurrency) {
    const targetCurrency = SUPPORTED_CURRENCIES.find(c => c.code === userCurrency);
    if (targetCurrency) {
      const rates: Record<string, number> = {
        USD: 1.0, EUR: 0.92, GBP: 0.79, CAD: 1.36, AUD: 1.53, MXN: 17.15, BRL: 4.97, JPY: 149.50,
        CHF: 0.88, SEK: 10.42, NOK: 10.58, DKK: 6.87, NZD: 1.64, SGD: 1.34, HKD: 7.82,
        PLN: 3.97, CZK: 23.12, INR: 83.12, ZAR: 18.65, PHP: 55.80,
      };
      const fromRate = rates[baseCurrency] || 1;
      const toRate = rates[userCurrency] || 1;
      const convertedCents = Math.round((amountCents / fromRate) * toRate);
      const convertedAmount = convertedCents / 100;
      
      const formattedConverted = convertedAmount.toLocaleString(undefined, {
        minimumFractionDigits: targetCurrency.decimalPlaces,
        maximumFractionDigits: targetCurrency.decimalPlaces,
      });
      
      const convertedDisplay = targetCurrency.symbolPosition === "before"
        ? `${targetCurrency.symbol}${formattedConverted}`
        : `${formattedConverted} ${targetCurrency.symbol}`;

      return (
        <span className={className} data-testid="currency-display">
          {displayValue} <span className="text-muted-foreground">(~{convertedDisplay})</span>
        </span>
      );
    }
  }

  return <span className={className} data-testid="currency-display">{displayValue}</span>;
}
