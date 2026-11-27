/* Board data & rule constants for GLOBAL BILLIONAIRE (from the rules PDF). */

const GAME_NAME = 'Global Billionaire';
const START_CASH = 30000;
const PASS_START_BONUS = 1800;
const CARD_LIMIT = 10000;
const CARD_INSTALLMENT = 2000;
const CARD_INSTALLMENTS = 6;
const JAIL_FINE = 500;
const JAIL_CARD_FINE = 3000;
const JAIL_MAX_TRIES = 3;
const PASSPORT_FEE = 5000;
const PASSPORT_ROUNDS = 2; // rounds around the board before a lost passport comes back
const PARTY_AMOUNT = 200;
const RESORT_AMOUNT = 200;
const CUSTOM_PER_COUNTRY = 120;
const CUSTOM_MAX = 1200;
const TRAVEL_PER_COUNTRY = 50;
const TRAVEL_MAX = 500;
const GROUP_DOUBLE_AT = 3; // own 3+ countries of a colour → double base rent
const BOARD_SIZE = 36;
const MAX_BUILD = 4; // 1-3 houses, 4 = hotel

const PLAYER_COLORS = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00'];

const GROUPS = {
  red: { name: 'Red group', color: '#d32f2f' },
  blue: { name: 'Blue group', color: '#1e88e5' },
  green: { name: 'Green group', color: '#2e9d4a' },
  gold: { name: 'Gold group', color: '#d4a017' },
};

const round50 = (n) => Math.round(n / 50) * 50;

// rents = [base, 1 house, 2 houses, 3 houses, hotel] exactly as printed on the purchase cards
function country(name, price, group, rents, houseCost, mortgage, capital, flag, landmark, place) {
  return { name, type: 'country', price, group, rents, houseCost, mortgage, capital, flag, landmark, place };
}

function utility(name, price, baseRent, pairedRent, pair, mortgage, icon) {
  return { name, type: 'utility', price, baseRent, pairedRent, pair, mortgage, icon };
}

const special = (name, type, icon) => ({ name, type, icon });

/*
 * Index 0 = DEPARTURE (upper-right corner). Play goes clockwise:
 * down the right side → Resort → along the bottom → Party House → up the left side → Jail → along the top.
 */
const BOARD = [
  special('Departure', 'start', '🛫'),
  country('Egypt', 3800, 'green', [400, 1850, 3700, 5650, 7100], 3800, 1800, 'Cairo · EGP', 'eg', 'pyramids', 'Great Pyramid of Giza'),
  utility('Satellite', 2400, 700, 1450, 'Waterways', 1500, '🛰️'),
  country('Saudi Arabia', 6600, 'green', [850, 2300, 4600, 6900, 8350], 6600, 3350, 'Riyadh · SAR', 'sa', 'hegra', 'Hegra (Mada\'in Salih)'),
  country('China', 5400, 'blue', [700, 2300, 4600, 6900, 8350], 5400, 2700, 'Beijing · CNY', 'cn', 'wall', 'Great Wall of China'),
  country('USA', 10200, 'gold', [1300, 2900, 5750, 8650, 10100], 10200, 6000, 'Washington, D.C. · USD', 'us', 'liberty', 'Statue of Liberty'),
  country('France', 3000, 'red', [400, 1850, 3700, 5650, 7100], 3000, 1500, 'Paris · EUR', 'fr', 'eiffel', 'Eiffel Tower'),
  country('Iran', 3000, 'green', [400, 1850, 3700, 5650, 7100], 3000, 1500, 'Tehran · IRR', 'ir', 'azadi', 'Azadi Tower'),
  special('Resort', 'resort', '🏝️'),
  country('Australia', 4000, 'gold', [600, 2050, 4000, 6050, 7500], 4000, 2400, 'Canberra · AUD', 'au', 'opera', 'Sydney Opera House'),
  country('Italy', 4200, 'red', [650, 1750, 3500, 5150, 6600], 2400, 1200, 'Rome · EUR', 'it', 'colosseum', 'Colosseum'),
  special('Opportunity', 'opportunity', '🚪'),
  country('Canada', 4800, 'gold', [700, 2050, 4000, 6050, 7500], 4800, 2400, 'Ottawa · CAD', 'ca', 'cntower', 'CN Tower'),
  country('Brazil', 3000, 'gold', [350, 1850, 3700, 5650, 7100], 3000, 1550, 'Brasília · BRL', 'br', 'redeemer', 'Christ the Redeemer'),
  special('World', 'world', '🌍'),
  country('Singapore', 3600, 'blue', [500, 1850, 3700, 5650, 7100], 3600, 1800, 'Singapore · SGD', 'sg', 'merlion', 'Merlion Park'),
  utility('Petroleum', 6600, 700, 1450, 'Airways', 1550, '🛢️'),
  utility('Railways', 11400, 2150, 3600, 'Roadways', 6000, '🚄'),
  special('Party House', 'party', '🎉'),
  country('Malaysia', 1800, 'green', [300, 1750, 3500, 5150, 6600], 1800, 950, 'Kuala Lumpur · MYR', 'my', 'petronas', 'Petronas Twin Towers'),
  country('Mexico', 4800, 'gold', [650, 2600, 5150, 7800, 9250], 4800, 2400, 'Mexico City · MXN', 'mx', 'chichen', 'Chichén Itzá'),
  utility('Roadways', 4200, 1150, 2150, 'Railways', 2150, '🚌'),
  special('Travel Duty', 'travel', '🧳'),
  country('England', 3000, 'red', [350, 2450, 4900, 7300, 8750], 8400, 3000, 'London · GBP', 'gb', 'bigben', 'Big Ben'),
  country('Iraq', 6000, 'green', [800, 2150, 4300, 6500, 7900], 6000, 3000, 'Baghdad · IQD', 'iq', 'ziggurat', 'Ziggurat of Ur'),
  country('Germany', 4200, 'red', [600, 2050, 4000, 6050, 7500], 4200, 2100, 'Berlin · EUR', 'de', 'brandenburg', 'Brandenburg Gate'),
  special('Jail', 'jail', '🚔'),
  country('India', 5400, 'blue', [800, 2200, 4450, 6700, 8150], 6600, 3300, 'New Delhi · INR', 'in', 'taj', 'Taj Mahal'),
  country('Hong Kong', 2400, 'blue', [350, 1750, 3500, 5150, 6600], 3000, 1200, 'Hong Kong · HKD', 'hk', 'hongkong', 'Victoria Harbour'),
  special('Opportunity', 'opportunity', '🚪'),
  country('Japan', 3000, 'blue', [500, 1800, 3600, 5400, 6850], 3000, 1500, 'Tokyo · JPY', 'jp', 'fuji', 'Mount Fuji'),
  special('World', 'world', '🌍'),
  country('Switzerland', 4200, 'red', [500, 2450, 4900, 7300, 8750], 7800, 3950, 'Bern · CHF', 'ch', 'matterhorn', 'Matterhorn'),
  special('Customs Duty', 'custom', '🛃'),
  utility('Airways', 12600, 2150, 3600, 'Petroleum', 6600, '✈️'),
  utility('Waterways', 11400, 2050, 3200, 'Satellite', 2400, '🚢'),
];

const JAIL_INDEX = BOARD.findIndex((t) => t.type === 'jail');
const PARTY_INDEX = BOARD.findIndex((t) => t.type === 'party');

// WORLD: odd total = penalty, even total = reward
const WORLD_CARDS = {
  2: { text: 'Collect $500 from each other player for your anniversary', act: 'collectEach', amt: 500 },
  3: { text: 'Go to Jail', act: 'jail' },
  4: { text: 'Collect a $2,500 contest prize', act: 'receive', amt: 2500 },
  5: { text: 'Pay $2,500 in school and medical fees', act: 'pay', amt: 2500 },
  6: { text: 'Collect a $2,000 income tax refund', act: 'receive', amt: 2000 },
  7: { text: 'Hand your passport to the bank', act: 'passport' },
  8: { text: 'Move to Party House and collect $200 from each other player', act: 'party' },
  9: { text: 'Pay $50 per house and $100 per hotel for repairs', act: 'repair', house: 50, hotel: 100 },
  10: { text: 'Collect $1,500 in interest on shares', act: 'receive', amt: 1500 },
  11: { text: 'Pay a $1,500 insurance premium', act: 'pay', amt: 1500 },
  12: { text: 'Collect $3,000 from selling shares', act: 'receive', amt: 3000 },
};

// OPPORTUNITY: even total = penalty, odd total = reward
const OPPORTUNITY_CARDS = {
  2: { text: 'Pay $2,000 for a stock-market loss', act: 'pay', amt: 2000 },
  3: { text: 'Collect $2,500 in lottery winnings', act: 'receive', amt: 2500 },
  4: { text: 'Pay a $1,000 driving fine', act: 'pay', amt: 1000 },
  5: { text: 'Collect a $1,000 crossword prize', act: 'receive', amt: 1000 },
  6: { text: 'Pay $1,500 for house repairs', act: 'pay', amt: 1500 },
  7: { text: 'Collect $120 rent from each other player for your properties', act: 'collectEach', amt: 120 },
  8: { text: 'Pay $3,000 for fire damage to your warehouse', act: 'pay', amt: 3000 },
  9: { text: 'Collect a $2,000 jackpot', act: 'receive', amt: 2000 },
  10: { text: 'Go to Jail', act: 'jail' },
  11: { text: 'Collect a $1,500 export award', act: 'receive', amt: 1500 },
  12: { text: 'Pay $200 for car repairs', act: 'pay', amt: 200 },
};

const isProperty = (t) => t.type === 'country' || t.type === 'utility';
