// Suggests a subcategory name from a merchant or note. Only a first guess: you can change it on the form.
export const KEYWORDS = [
  [/spbu|pertamina|shell\b/i, "Vehicle"], [/bluebird|blue bird|gocar|gojek|grab\b|taxi/i, "Daily Transportation"],
  [/alfamart|alfamidi|indomaret|yova mart|minimarket|supermarket/i, "Groceries"],
  [/pln|token listrik/i, "Utilities & Bills"], [/\bim3\b|telkomsel|indosat|xl axiata|pulsa|paket data/i, "Connectivity"],
  [/apple\.com|itunes|netflix|spotify|youtube|subscription/i, "Digital Services"], [/barber|salon|haircut|cukur/i, "Personal Services"], [/laundry/i, "Household Services"],
  [/fun city|bioskop|cinema|konser/i, "Entertainment"],
  [/coffee|kopi|koppi|cafe|kafe|resto|restaurant|warung|nasi|bakso|mie |mixue|sushi|ramen|burger|ayam|depot|angkringan|kitchen|bakul|kedai|go-?food|soto|coto|tahu|bakery|patisserie|oleh-oleh|dapur|sambal|chicken|pondok|esb /i, "Dining & Meals"],
];
export function suggest(text) { for (const [re, sub] of KEYWORDS) if (re.test(text || "")) return sub; return null; }
