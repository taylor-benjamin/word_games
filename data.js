'use strict';

// Secret words for Word Hunt (all 5 letters)
const WORDS = `about above actor adult agent alarm album alien apple arena armor award bacon badge beach
beard berry blade blank blaze blend bloom board bonus brain brave bread brick bride brush cabin camel
candy cargo charm chase cheek chess chief child chili cider cliff climb clock cloud coach coral couch
crane crown crumb curve dance delta diary ditch dough draft drama dream drift eagle earth elbow ember
empty fable faith feast fence fever field flame flask float flood flour focus forge frame frost fruit
ghost giant glass globe glove grain grape grass gravy guard guest happy heart honey horse hotel house
ivory jelly jewel joker juice knife label laser lemon light linen llama lucky lunar magic mango maple
march medal melon metal mouse music nerve noble novel ocean olive onion opera orbit otter paint panda
paper party pasta peach pearl piano pilot pizza plant plaza polar pouch pride prize quest quiet quilt
radar raven river robot roast royal salad sauce scarf scout shade shark sheep shell shine skate skirt
slice smile snack snake solar spark spice spoon sport squad steam stone storm story sugar sunny swamp
sweet table tiger toast tower track train treat trend truck tulip uncle unity vapor venom video vivid
voice wagon whale wheat world yacht youth zebra`.split(/\s+/).filter(Boolean);

// Scramble words (picked to avoid other common anagrams)
const SCRAMBLE = `blanket captain dolphin freedom giraffe journey kitchen mystery octopus pancake quarter
rainbow thunder umbrella volcano whistle pumpkin cabbage balloon chicken diamond fantasy gallery harvest
iceberg jackpot kingdom library monster network orchard penguin pyramid rooster scooter uniform vampire
wizard zombie puzzle rocket candle banana cactus castle cookie dragon falcon garlic hammer island jungle
kitten ladder magnet napkin pirate rabbit saddle tomato turkey violin window yogurt zipper button circus
donkey guitar helmet insect jacket lizard muffin noodle pickle quartz ribbon tunnel velvet wallet beetle
cherry coffee`.split(/\s+/).filter(Boolean);

// Link Four puzzles: 4 groups of 4, easiest first
const g = (name, words) => ({ name, words: words.split(' ') });
const GRIDS = [
  [g('Pizza toppings', 'PEPPERONI MUSHROOM OLIVE ONION'), g('Planets', 'MARS VENUS SATURN MERCURY'),
   g('Card games', 'POKER BRIDGE RUMMY HEARTS'), g('___ball', 'FOOT BASKET DODGE SNOW')],
  [g('Fish', 'SALMON TUNA COD TROUT'), g('Chess pieces', 'KING QUEEN BISHOP ROOK'),
   g('Bee things', 'HIVE HONEY WAX STING'), g('Things with keys', 'PIANO KEYBOARD MAP LOCK')],
  [g('Coffee drinks', 'LATTE MOCHA ESPRESSO CAPPUCCINO'), g('Dog breeds', 'POODLE BEAGLE BOXER PUG'),
   g('Weather', 'THUNDER HAIL SLEET FOG'), g('Shades of blue', 'NAVY TEAL COBALT SKY')],
  [g('Tropical fruit', 'MANGO PAPAYA KIWI LYCHEE'), g('Units of time', 'SECOND MINUTE DECADE CENTURY'),
   g('Very hot things', 'STOVE LAVA SUN CHILI'), g('___fly', 'BUTTER DRAGON FIRE HOUSE')],
  [g('Instruments', 'VIOLIN TRUMPET FLUTE CELLO'), g('Cheeses', 'BRIE CHEDDAR GOUDA FETA'),
   g('Up in the sky', 'CLOUD KITE COMET MOON'), g('___cake', 'CUP PAN CHEESE SPONGE')],
  [g('Shapes', 'CIRCLE SQUARE TRIANGLE OVAL'), g('Joints', 'ELBOW KNEE ANKLE WRIST'),
   g('Desserts', 'BROWNIE PIE SUNDAE MOUSSE'), g('Sports with nets', 'TENNIS VOLLEYBALL HOCKEY BADMINTON')],
  [g('Pasta', 'PENNE RAVIOLI LASAGNA FUSILLI'), g('Sea creatures', 'SHARK OCTOPUS WHALE SQUID'),
   g('Has wheels', 'SKATEBOARD TRAIN WAGON BIKE'), g('Superpowers', 'FLIGHT STRENGTH SPEED INVISIBILITY')],
  [g('Gems', 'RUBY EMERALD SAPPHIRE DIAMOND'), g('Breakfast', 'WAFFLE PANCAKE BAGEL OMELET'),
   g('Rainbow colors', 'RED ORANGE YELLOW VIOLET'), g('Camping gear', 'TENT LANTERN COMPASS CANTEEN')],
];

module.exports = { WORDS, SCRAMBLE, GRIDS };
