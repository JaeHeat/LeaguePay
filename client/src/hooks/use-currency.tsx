import { useQuery } from "@tanstack/react-query";
import { SUPPORTED_CURRENCIES, formatCurrency, formatMultiCurrency, convertAmount, getCurrency } from "@shared/currencies";

interface UserSettings {
  preferredCurrency: string;
  country: string | null;
}

export function useCurrency() {
  const { data: userSettings } = useQuery<UserSettings>({
    queryKey: ["/api/user/settings"],
  });

  const userCurrency = userSettings?.preferredCurrency || "USD";

  const format = (amountCents: number, baseCurrency: string = "USD") => {
    return formatCurrency(amountCents, baseCurrency);
  };

  const formatWithConversion = (amountCents: number, baseCurrency: string = "USD") => {
    if (baseCurrency === userCurrency) {
      return formatCurrency(amountCents, baseCurrency);
    }
    return formatMultiCurrency(amountCents, baseCurrency, userCurrency);
  };

  const convert = (amountCents: number, fromCurrency: string, toCurrency: string = userCurrency) => {
    return convertAmount(amountCents, fromCurrency, toCurrency);
  };

  return {
    userCurrency,
    format,
    formatWithConversion,
    convert,
    currencies: SUPPORTED_CURRENCIES,
    getCurrency,
  };
}
