# Design direction: calm, clean and denser (A+)

Chosen by Dheny on 12 Oct 2026 from four moods. Base is "A, calm and clean", with more data, symbols, account badges and a happier palette. Not paper.

## Mood
Professional with a friendly tone. White cards on a soft blue-grey ground. One strong accent. Warm colour only where it carries meaning (spending). Rounded shapes, generous tap targets, numbers aligned in columns.

## Colour tokens
| Token | Light | Dark | Use |
|---|---|---|---|
| ground | #F4F6FB | #0F1220 | page background |
| surface | #FFFFFF | #181C30 | cards, inputs, bottom bar |
| text | #141A2E | #EEF0FA | main text |
| muted | #55607A | #A4ACC8 | secondary text (at least 4.5:1 on ground and surface) |
| primary | #4F46E5 | #8B85FF | buttons, active tab, selected day |
| primary soft | #ECEBFD | #262B52 | active tab pill, soft fills |
| income | #0F766E | #5EEAD4 | money in |
| spent | #C2410C | #FDBA74 | increases in spending, warnings |
| danger | #C93A3F | #FF8A80 | delete, deficits |
Dark mode follows Telegram's colour scheme.

## Category and chart colours
Nine hues that differ in lightness as well as hue, so they stay readable for colour-blind eyes. Each icon badge is a soft tint with a darker icon of the same hue.
indigo #4F46E5, teal #0D9488, amber #D97706, coral #E5484D, violet #7C3AED, sky #0284C7, green #4D7C0F, pink #DB2777, slate #94A3B8 (Other).

## Type
Manrope (open licence, Google Fonts), weights 500 to 800. Tabular numerals for every amount. Sizes: page title 22 / 800, section title 15 / 800, body 14 to 15, captions 11 to 12. Amounts compact in cards (Rp 8,0 jt), full in lists (Rp 8.015.682).

## Shape and density
Cards radius 16, tiles 12 to 14, badges about a third of their size. Row height at least 46 for list rows, tap targets at least 44. Dense first screens: three or four numbers up top, then a ranked list with icon, amount, share, bar and change from last month.

## Navigation
Fixed bottom bar with five tabs: Log, Transfer, Ledger, Calendar, Dashboard. Icon above label. The active tab sits in a soft pill. The bar hides while editing an entry.

## Symbols (stage 2)
Own line icons, 24 px grid, stroke 1.8, round caps. One icon per category and subcategory, one per asset class, shown in a tinted badge. No emoji.
| Name | Icon | Hue |
|---|---|---|
| Entertainment and lifestyle, Entertainment, Hobbies, Memberships | spark | violet |
| Family and social, Family, Social and gifts | family | pink |
| Financial obligations, Debt and financing, Other deductions | bank | indigo |
| Insurance | shield | teal |
| Investment costs | trend | indigo |
| Taxes and fees | receipt | slate |
| Gadget and connectivity, Devices | phone | sky |
| Connectivity | wifi | sky |
| Digital services | cloud | sky |
| Giving, Giving and social | heart | pink |
| Religious giving | moon | violet |
| Health and wellness, Medical | pulse | coral |
| Fitness and wellness | pulse | teal |
| Household, Housing | home | teal |
| Household consumption, Household goods, Household services | cart | teal |
| Maintenance and improvement | tool | amber |
| Utilities and bills | bolt | amber |
| Meals, Dining and meals | food | amber |
| Groceries | cart | green |
| Mobility, Daily transportation | bus | sky |
| Travel | plane | sky |
| Vehicle | car | sky |
| Others, Major one-time events | star | violet |
| Personal care, Personal goods | bag | pink |
| Personal services | scissors | pink |
| Self development, Learning and education | book | indigo |
| Professional development | briefcase | indigo |
| Income categories | briefcase, coin, wallet | teal |
| Transfer | swap | sky |
Asset classes: Cash wallet (amber), Investment trend (indigo), Property home (teal), Vehicle car (sky), Retirement plan umbrella (violet), Liability bank (coral). Emergency funds: IDR shield (teal), foreign coin (amber).

## Account badges and logos (stage 2)
A round badge beside each account name. By default a coloured monogram. If `logos/<name>.svg` or `.png` exists, the logo is used. Naming rule and the list of files: see the document "Logos and assets".

## Calendar
Month grid, Sunday first. Shade by size of the day's value (five levels, relative to the biggest day), a Spent, Income or Net switch, today underlined, selected day outlined, transfer-only days marked "swap". Tap a day to list its entries with Edit and Delete.

## Motion and states
Quiet. No decorative animation. Every list has a loading, an empty and an error state with a Try again button.

## Accessibility
Real buttons, labels on icon-only buttons, text at least 4.5:1, state never by colour alone (percent and sign always shown), a spoken label on every calendar day.

## Status
Built (stage 1): colour system and dark mode, Manrope, bottom bar, calendar. Next (stage 2): category and asset icons, account badges and logo support, the denser Cashflow screen, restyled Log and Assets screens.
